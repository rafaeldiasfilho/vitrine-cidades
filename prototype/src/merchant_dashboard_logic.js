"use strict";
/* Owner dashboard ("Painel do dono"): sales, product clicks and order history. Pure, no DOM.
   Demo only: there is no backend, so the history is made up from a seeded random generator. The same store and day
   always give the same orders, so yesterday's numbers never change on reload and today's grow as the clock runs.
   Orders and product clicks made on this device are merged in (see merchant_activity_state.js), with no customer data. */

var merchantPlanForDashboard = (typeof module !== "undefined" && module.exports) ? require("./merchant_plan_logic.js") : {
  isMerchantFeatureEnabled: isMerchantFeatureEnabled, resolveMerchantPlan: resolveMerchantPlan
};

var DASHBOARD_HISTORY_DAYS = 365;
var DASHBOARD_WEEKDAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
var DASHBOARD_WEEKDAY_LABELS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
var DASHBOARD_MONTH_LABELS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
var ACTIVITY_EVENT_LIMIT = 300;

/* ---------- seeded random ---------- */

function hashTextToSeed(seedText) {
  var hashValue = 2166136261;
  for (var charIndex = 0; charIndex < seedText.length; charIndex += 1) {
    hashValue ^= seedText.charCodeAt(charIndex);
    hashValue = Math.imul(hashValue, 16777619);
  }
  return hashValue >>> 0;
}

/* mulberry32: small, fast and good enough for demo numbers. */
function createSeededRandom(seedText) {
  var stateValue = hashTextToSeed(String(seedText));
  return function nextRandom() {
    stateValue = (stateValue + 0x6D2B79F5) >>> 0;
    var mixed = stateValue;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- dates (local time, like the rest of the app) ---------- */

function padTwoDigits(numberValue) { return (numberValue < 10 ? "0" : "") + numberValue; }

function buildDateKey(dateValue) {
  return dateValue.getFullYear() + "-" + padTwoDigits(dateValue.getMonth() + 1) + "-" + padTwoDigits(dateValue.getDate());
}

function startOfLocalDay(dateValue) { return new Date(dateValue.getFullYear(), dateValue.getMonth(), dateValue.getDate()); }

function addLocalDays(dateValue, dayCount) {
  return new Date(dateValue.getFullYear(), dateValue.getMonth(), dateValue.getDate() + dayCount);
}

function formatShortDateLabel(dateValue) { return dateValue.getDate() + " " + DASHBOARD_MONTH_LABELS[dateValue.getMonth()]; }

function parseClockMinutes(clockText) {
  var clockParts = String(clockText).split(":");
  return Number(clockParts[0]) * 60 + Number(clockParts[1] || 0);
}

/* ---------- products ---------- */

function listDashboardProducts(business) {
  var products = [];
  (business && business.menuSections || []).forEach(function (menuSection) {
    (menuSection.products || []).forEach(function (menuProduct) { products.push(menuProduct); });
  });
  return products;
}

function buildProductWeights(business, products) {
  return products.map(function (menuProduct) {
    var productRandom = createSeededRandom(business.businessSlug + "|weight|" + menuProduct.productSlug);
    /* Showcase products sell more: the demo shows why a highlight is worth it. */
    return (0.3 + productRandom() * 1.2) * (menuProduct.inShowcase ? 1.6 : 1);
  });
}

function pickWeightedIndex(weights, randomValue) {
  var weightTotal = weights.reduce(function (sum, weight) { return sum + weight; }, 0);
  var target = randomValue * weightTotal;
  for (var weightIndex = 0; weightIndex < weights.length; weightIndex += 1) {
    target -= weights[weightIndex];
    if (target < 0) { return weightIndex; }
  }
  return weights.length - 1;
}

/* Opening windows of one weekday, in minutes; a window past midnight stops at 24:00 for the day's orders. */
function listOpeningWindows(business, weekdayIndex) {
  var weeklyHours = business.weeklyHours;
  if (!weeklyHours) { return [[600, 1320]]; }
  return (weeklyHours[DASHBOARD_WEEKDAY_KEYS[weekdayIndex]] || []).map(function (hourPair) {
    var opensAt = parseClockMinutes(hourPair[0]);
    var closesAt = parseClockMinutes(hourPair[1]);
    if (closesAt <= opensAt) { closesAt = 24 * 60; }
    return [opensAt, closesAt];
  }).filter(function (windowPair) { return windowPair[1] - windowPair[0] >= 30; });
}

/* ---------- generated history ---------- */

function generateDemoDay(business, dayStart, daysAgo, products, productWeights) {
  var dateKey = buildDateKey(dayStart);
  var dayRandom = createSeededRandom(business.businessSlug + "|day|" + dateKey);
  var storeRandom = createSeededRandom(business.businessSlug + "|store");
  var baseOrders = 5 + storeRandom() * 7;
  var weekdayIndex = dayStart.getDay();
  var openingWindows = listOpeningWindows(business, weekdayIndex);
  var productClicks = {};
  products.forEach(function (menuProduct) { productClicks[menuProduct.productSlug] = 0; });
  var dayResult = { dateKey: dateKey, dayStartMs: dayStart.getTime(), weekdayIndex: weekdayIndex, orders: [], productClicks: productClicks, storeVisits: 0, productViewers: 0 };
  if (openingWindows.length === 0 || products.length === 0) { return dayResult; }

  var weekendBoost = (weekdayIndex === 0 || weekdayIndex === 5 || weekdayIndex === 6) ? 1.5 : 1;
  var growthTrend = 0.7 + 0.3 * (1 - daysAgo / DASHBOARD_HISTORY_DAYS);
  var orderCount = Math.max(0, Math.round(baseOrders * weekendBoost * growthTrend * (0.7 + dayRandom() * 0.6)));
  var paymentMethods = business.paymentMethods && business.paymentMethods.length ? business.paymentMethods : ["Pix"];

  for (var orderIndex = 0; orderIndex < orderCount; orderIndex += 1) {
    var openingWindow = openingWindows[Math.floor(dayRandom() * openingWindows.length)];
    var windowShare = (dayRandom() + dayRandom()) / 2; /* triangular: busier in the middle of the shift */
    var orderMinute = Math.floor(openingWindow[0] + windowShare * (openingWindow[1] - openingWindow[0] - 1));
    var itemCount = 1 + (dayRandom() < 0.45 ? 1 : 0) + (dayRandom() < 0.15 ? 1 : 0);
    var orderItems = [];
    for (var itemIndex = 0; itemIndex < itemCount; itemIndex += 1) {
      var menuProduct = products[pickWeightedIndex(productWeights, dayRandom())];
      var quantity = dayRandom() < 0.8 ? 1 : 2;
      var existingItem = orderItems.filter(function (orderItem) { return orderItem.productSlug === menuProduct.productSlug; })[0];
      if (existingItem) { existingItem.quantity += quantity; continue; }
      orderItems.push({ productSlug: menuProduct.productSlug, productName: menuProduct.productName, quantity: quantity, unitPriceCents: menuProduct.priceCents });
    }
    var canDeliver = business.deliveryAvailable !== false;
    var canPickUp = Boolean(business.pickupAvailable);
    var deliveryMode = canDeliver && (!canPickUp || dayRandom() < 0.6) ? "delivery" : "pickup";
    var itemsTotalCents = orderItems.reduce(function (sum, orderItem) { return sum + orderItem.quantity * orderItem.unitPriceCents; }, 0);
    var deliveryFeeCents = deliveryMode === "delivery" ? (business.deliveryFeeCents || 0) : 0;
    dayResult.orders.push({
      orderCode: "P" + dateKey.slice(5).replace("-", "") + "-" + padTwoDigits(orderIndex + 1),
      placedAtMs: dayStart.getTime() + orderMinute * 60000,
      items: orderItems, deliveryMode: deliveryMode, paymentMethodName: paymentMethods[Math.floor(dayRandom() * paymentMethods.length)],
      itemsTotalCents: itemsTotalCents, deliveryFeeCents: deliveryFeeCents, totalCents: itemsTotalCents + deliveryFeeCents, isLocalTest: false
    });
    orderItems.forEach(function (orderItem) { productClicks[orderItem.productSlug] += orderItem.quantity; });
  }
  dayResult.orders.sort(function (first, second) { return first.placedAtMs - second.placedAtMs; });

  /* Clicks: every sale had a few looks before it, and some looks never became a sale. */
  products.forEach(function (menuProduct, productIndex) {
    var soldUnits = productClicks[menuProduct.productSlug];
    var lookFactor = 0.8 + createSeededRandom(business.businessSlug + "|looks|" + menuProduct.productSlug)() * 1.2; /* some products get looked at more than bought */
    productClicks[menuProduct.productSlug] = Math.round(soldUnits * (2.5 + dayRandom() * 2) * lookFactor + productWeights[productIndex] * dayRandom() * 6);
  });
  var clickTotal = products.reduce(function (sum, menuProduct) { return sum + productClicks[menuProduct.productSlug]; }, 0);
  /* Funnel per day: visits ≥ people who opened a product ≥ orders (each order had at least 2.5 looks). */
  dayResult.productViewers = Math.round(clickTotal * 0.7);
  dayResult.storeVisits = Math.round(clickTotal * (1.4 + dayRandom() * 0.4) + orderCount * 2);
  return dayResult;
}

/* Builds dayCount days ending today; today's orders stop at referenceDate's time. */
function generateDemoSalesHistory(business, referenceDate, dayCount) {
  if (!business || !business.businessSlug) { return { code: "ERROR_MISSING_BUSINESS", days: [], productCatalog: {} }; }
  if (!(referenceDate instanceof Date) || isNaN(referenceDate.getTime())) { return { code: "ERROR_INVALID_DATE", days: [], productCatalog: {} }; }
  var totalDays = Number.isInteger(dayCount) && dayCount > 0 ? dayCount : DASHBOARD_HISTORY_DAYS;
  var products = listDashboardProducts(business);
  var productWeights = buildProductWeights(business, products);
  var productCatalog = {};
  products.forEach(function (menuProduct) {
    productCatalog[menuProduct.productSlug] = { productName: menuProduct.productName, productEmoji: menuProduct.productEmoji || "", soldOut: Boolean(menuProduct.soldOut) };
  });
  var today = startOfLocalDay(referenceDate);
  var days = [];
  for (var daysAgo = totalDays - 1; daysAgo >= 0; daysAgo -= 1) {
    days.push(generateDemoDay(business, addLocalDays(today, -daysAgo), daysAgo, products, productWeights));
  }
  var todayResult = days[days.length - 1];
  var nowMs = referenceDate.getTime();
  var dayShare = Math.min(1, Math.max(0, (nowMs - todayResult.dayStartMs) / 86400000));
  var keptOrders = todayResult.orders.filter(function (order) { return order.placedAtMs <= nowMs; });
  var keptShare = todayResult.orders.length ? keptOrders.length / todayResult.orders.length : dayShare;
  todayResult.orders = keptOrders;
  Object.keys(todayResult.productClicks).forEach(function (productSlug) {
    todayResult.productClicks[productSlug] = Math.round(todayResult.productClicks[productSlug] * keptShare);
  });
  todayResult.storeVisits = Math.round(todayResult.storeVisits * keptShare);
  todayResult.productViewers = Math.min(todayResult.storeVisits, Math.round(todayResult.productViewers * keptShare));
  return { code: "SUCCESS_HISTORY_BUILT", businessSlug: business.businessSlug, days: days, productCatalog: productCatalog };
}

/* ---------- activity recorded on this device ---------- */

function isValidActivityEvent(activityEvent) {
  if (!activityEvent || typeof activityEvent !== "object") { return false; }
  if (typeof activityEvent.businessSlug !== "string" || !Number.isFinite(activityEvent.atMs)) { return false; }
  if (activityEvent.eventType === "product_click") { return typeof activityEvent.productSlug === "string"; }
  if (activityEvent.eventType === "order") {
    return Array.isArray(activityEvent.items) && activityEvent.items.length > 0 && Number.isInteger(activityEvent.totalCents) &&
      activityEvent.items.every(function (orderItem) {
        return orderItem && typeof orderItem.productSlug === "string" && typeof orderItem.productName === "string" &&
          Number.isInteger(orderItem.quantity) && orderItem.quantity > 0 && Number.isInteger(orderItem.unitPriceCents);
      });
  }
  return false;
}

/* Stored text is untrusted: keep only well-formed events, newest last, at most ACTIVITY_EVENT_LIMIT. */
function validateStoredActivityEvents(parsedValue) {
  if (!Array.isArray(parsedValue)) { return { code: "ERROR_INVALID_ACTIVITY", events: [] }; }
  return { code: "SUCCESS_ACTIVITY_LOADED", events: parsedValue.filter(isValidActivityEvent).slice(-ACTIVITY_EVENT_LIMIT) };
}

/* Only what the dashboard needs: never the customer's name, phone or address (LGPD). */
function buildOrderActivityEvent(business, cartItems, deliveryMode, paymentMethodName, totalCents, atDate) {
  if (!business || !Array.isArray(cartItems) || cartItems.length === 0) { return { code: "ERROR_EMPTY_ORDER" }; }
  var activityEvent = {
    eventType: "order", businessSlug: business.businessSlug, atMs: atDate.getTime(),
    deliveryMode: deliveryMode === "delivery" ? "delivery" : "pickup", paymentMethodName: String(paymentMethodName || ""),
    totalCents: totalCents,
    items: cartItems.map(function (cartItem) {
      return { productSlug: cartItem.productSlug, productName: cartItem.productName, quantity: cartItem.quantity, unitPriceCents: cartItem.unitPriceCents };
    })
  };
  return isValidActivityEvent(activityEvent) ? { code: "SUCCESS_EVENT_BUILT", activityEvent: activityEvent } : { code: "ERROR_INVALID_ORDER" };
}

function appendActivityEvent(events, activityEvent) {
  if (!isValidActivityEvent(activityEvent)) { return { code: "ERROR_INVALID_EVENT", events: events }; }
  return { code: "SUCCESS_EVENT_ADDED", events: events.concat([activityEvent]).slice(-ACTIVITY_EVENT_LIMIT) };
}

/* Returns a new history with this store's local events added to their days, marked isLocalTest. */
function mergeLocalActivityIntoHistory(history, events) {
  if (!history || !Array.isArray(history.days)) { return history; }
  var daysByKey = {};
  var mergedDays = history.days.map(function (day) {
    var dayCopy = Object.assign({}, day, { orders: day.orders.slice(), productClicks: Object.assign({}, day.productClicks) });
    daysByKey[day.dateKey] = dayCopy;
    return dayCopy;
  });
  var localCounter = 0;
  (events || []).forEach(function (activityEvent) {
    if (activityEvent.businessSlug !== history.businessSlug) { return; }
    var day = daysByKey[buildDateKey(new Date(activityEvent.atMs))];
    if (!day) { return; }
    if (activityEvent.eventType === "product_click") {
      day.productClicks[activityEvent.productSlug] = (day.productClicks[activityEvent.productSlug] || 0) + 1;
      day.storeVisits += 1;
      day.productViewers += 1;
      return;
    }
    localCounter += 1;
    var itemsTotalCents = activityEvent.items.reduce(function (sum, orderItem) { return sum + orderItem.quantity * orderItem.unitPriceCents; }, 0);
    day.orders.push({
      orderCode: "T-" + padTwoDigits(localCounter), placedAtMs: activityEvent.atMs, items: activityEvent.items,
      deliveryMode: activityEvent.deliveryMode, paymentMethodName: activityEvent.paymentMethodName,
      itemsTotalCents: itemsTotalCents, deliveryFeeCents: Math.max(0, activityEvent.totalCents - itemsTotalCents),
      totalCents: activityEvent.totalCents, isLocalTest: true
    });
    day.orders.sort(function (first, second) { return first.placedAtMs - second.placedAtMs; });
  });
  return Object.assign({}, history, { days: mergedDays });
}

/* ---------- summaries ---------- */

/* The dayCount days that end offsetDays before today (offset 0 = ending today). */
function sliceHistoryDays(history, dayCount, offsetDays) {
  var endIndex = history.days.length - (offsetDays || 0);
  return history.days.slice(Math.max(0, endIndex - dayCount), Math.max(0, endIndex));
}

function summarizeHistoryPeriod(history, dayCount, offsetDays) {
  var periodDays = sliceHistoryDays(history, dayCount, offsetDays);
  var summary = { dayCount: periodDays.length, orderCount: 0, revenueCents: 0, averageTicketCents: 0, storeVisits: 0, productViewers: 0, productClicks: 0 };
  periodDays.forEach(function (day) {
    summary.orderCount += day.orders.length;
    summary.revenueCents += day.orders.reduce(function (sum, order) { return sum + order.totalCents; }, 0);
    summary.storeVisits += day.storeVisits;
    summary.productViewers += day.productViewers || 0;
    summary.productClicks += Object.keys(day.productClicks).reduce(function (sum, productSlug) { return sum + day.productClicks[productSlug]; }, 0);
  });
  summary.averageTicketCents = summary.orderCount ? Math.round(summary.revenueCents / summary.orderCount) : 0;
  return summary;
}

/* Signed change against the period before; null when there is nothing to compare with. */
function computePeriodChange(currentValue, previousValue) {
  if (!Number.isFinite(currentValue) || !Number.isFinite(previousValue) || previousValue <= 0) { return { code: "ERROR_NO_BASELINE", percentChange: null, direction: "none" }; }
  var percentChange = Math.round(((currentValue - previousValue) / previousValue) * 100);
  return { code: "SUCCESS_CHANGE_COMPUTED", percentChange: percentChange, direction: percentChange > 0 ? "up" : (percentChange < 0 ? "down" : "flat") };
}

function buildDailySalesSeries(history, dayCount, offsetDays) {
  return sliceHistoryDays(history, dayCount, offsetDays || 0).map(function (day) {
    var dayDate = new Date(day.dayStartMs);
    return {
      dateKey: day.dateKey, dateLabel: formatShortDateLabel(dayDate), weekdayLabel: DASHBOARD_WEEKDAY_LABELS[day.weekdayIndex],
      orderCount: day.orders.length, storeVisits: day.storeVisits, revenueCents: day.orders.reduce(function (sum, order) { return sum + order.totalCents; }, 0)
    };
  });
}

/* Per product in the period: clicks, units sold, revenue, and clicks that became a sale. Most clicked first. */
function rankProductsForPeriod(history, dayCount, offsetDays) {
  var rowsBySlug = {};
  Object.keys(history.productCatalog).forEach(function (productSlug) {
    var catalogEntry = history.productCatalog[productSlug];
    rowsBySlug[productSlug] = { productSlug: productSlug, productName: catalogEntry.productName, productEmoji: catalogEntry.productEmoji,
      clickCount: 0, unitsSold: 0, revenueCents: 0, conversionPercent: null };
  });
  sliceHistoryDays(history, dayCount, offsetDays || 0).forEach(function (day) {
    Object.keys(day.productClicks).forEach(function (productSlug) {
      if (rowsBySlug[productSlug]) { rowsBySlug[productSlug].clickCount += day.productClicks[productSlug]; }
    });
    day.orders.forEach(function (order) {
      order.items.forEach(function (orderItem) {
        var productRow = rowsBySlug[orderItem.productSlug];
        if (!productRow) { return; }
        productRow.unitsSold += orderItem.quantity;
        productRow.revenueCents += orderItem.quantity * orderItem.unitPriceCents;
      });
    });
  });
  return Object.keys(rowsBySlug).map(function (productSlug) {
    var productRow = rowsBySlug[productSlug];
    productRow.conversionPercent = productRow.clickCount > 0 ? Math.min(100, Math.round((productRow.unitsSold / productRow.clickCount) * 100)) : null;
    return productRow;
  }).sort(function (first, second) { return second.clickCount - first.clickCount || second.unitsSold - first.unitsSold; });
}

/* Orders by weekday × hour, only over the hours that had any order. */
function buildPeakHoursGrid(history, dayCount, offsetDays) {
  var countsByWeekday = DASHBOARD_WEEKDAY_LABELS.map(function () { var hourCounts = []; for (var hourIndex = 0; hourIndex < 24; hourIndex += 1) { hourCounts.push(0); } return hourCounts; });
  sliceHistoryDays(history, dayCount, offsetDays || 0).forEach(function (day) {
    day.orders.forEach(function (order) { countsByWeekday[day.weekdayIndex][new Date(order.placedAtMs).getHours()] += 1; });
  });
  var usedHours = [];
  for (var hourIndex = 0; hourIndex < 24; hourIndex += 1) {
    if (countsByWeekday.some(function (hourCounts) { return hourCounts[hourIndex] > 0; })) { usedHours.push(hourIndex); }
  }
  var maxCount = 0;
  var peakCell = null;
  var rows = [1, 2, 3, 4, 5, 6, 0].map(function (weekdayIndex) {
    return { weekdayIndex: weekdayIndex, weekdayLabel: DASHBOARD_WEEKDAY_LABELS[weekdayIndex], cells: usedHours.map(function (hour) {
      var orderCount = countsByWeekday[weekdayIndex][hour];
      if (orderCount > maxCount) { maxCount = orderCount; peakCell = { weekdayLabel: DASHBOARD_WEEKDAY_LABELS[weekdayIndex], hour: hour, orderCount: orderCount }; }
      return { hour: hour, orderCount: orderCount };
    }) };
  });
  return { hours: usedHours, rows: rows, maxCount: maxCount, peakCell: peakCell };
}

/* Newest first, with a text search over order code, product names and payment. */
function listOrderHistory(history, options) {
  var searchText = String(options && options.searchText || "").trim().toLocaleLowerCase("pt-BR");
  var pageSize = options && Number.isInteger(options.pageSize) && options.pageSize > 0 ? options.pageSize : 20;
  var maxDays = options && Number.isInteger(options.maxDays) ? options.maxDays : history.days.length;
  var allOrders = [];
  sliceHistoryDays(history, maxDays, 0).forEach(function (day) { allOrders = allOrders.concat(day.orders); });
  allOrders.sort(function (first, second) { return second.placedAtMs - first.placedAtMs; });
  if (searchText) {
    allOrders = allOrders.filter(function (order) {
      var haystack = [order.orderCode, order.paymentMethodName, order.deliveryMode === "delivery" ? "entrega" : "retirada"]
        .concat(order.items.map(function (orderItem) { return orderItem.productName; })).join(" ").toLocaleLowerCase("pt-BR");
      return haystack.indexOf(searchText) !== -1;
    });
  }
  var pageCount = Math.max(1, Math.ceil(allOrders.length / pageSize));
  var page = Math.min(pageCount, Math.max(1, options && Number.isInteger(options.page) ? options.page : 1));
  return { totalCount: allOrders.length, page: page, pageCount: pageCount, allOrders: allOrders, orders: allOrders.slice((page - 1) * pageSize, page * pageSize) };
}

function quoteCsvCell(cellValue) {
  var cellText = String(cellValue);
  if (/^[=+\-@]/.test(cellText)) { cellText = "'" + cellText; } /* a spreadsheet must not run a cell as a formula */
  return /[";\n]/.test(cellText) ? '"' + cellText.replace(/"/g, '""') + '"' : cellText;
}

function formatCentsForCsv(cents) { return (cents / 100).toFixed(2).replace(".", ","); }

/* Semicolon CSV with decimal comma: opens straight in Excel/LibreOffice set to Portuguese. */
function buildOrdersCsvText(orders) {
  var headerRow = ["Pedido", "Data", "Hora", "Itens", "Entrega", "Pagamento", "Produtos (R$)", "Taxa (R$)", "Total (R$)"];
  var dataRows = orders.map(function (order) {
    var placedAt = new Date(order.placedAtMs);
    return [order.orderCode, buildDateKey(placedAt).split("-").reverse().join("/"), padTwoDigits(placedAt.getHours()) + ":" + padTwoDigits(placedAt.getMinutes()),
      order.items.map(function (orderItem) { return orderItem.quantity + "x " + orderItem.productName; }).join(", "),
      order.deliveryMode === "delivery" ? "Entrega" : "Retirada", order.paymentMethodName,
      formatCentsForCsv(order.itemsTotalCents), formatCentsForCsv(order.deliveryFeeCents), formatCentsForCsv(order.totalCents)];
  });
  return [headerRow].concat(dataRows).map(function (row) { return row.map(quoteCsvCell).join(";"); }).join("\r\n");
}

/* ---------- funnel, payment split, month goal, tips ---------- */

/* Visits → opened a product → ordered, with the share kept at each step. */
/* Every number on the owner's screen: name, definition, the event that creates it and its limit (spec v1.1, 17.4).
   needs is the lowest access the number appears with: "base", "trends" or "reports"; hiddenWith, the access that replaces it. */
var OWNER_METRIC_DEFINITIONS = [
  { metricKey: "revenue", needs: "base", metricName: "Faturamento", definition: "Soma do valor dos pedidos que você marcou como entregues no período.",
    originEvent: "Você marca o pedido como entregue.", limitation: "Não é dinheiro recebido pelo app: a Vitrine não recebe pagamento. Pedido que não foi marcado não entra." },
  { metricKey: "orders", needs: "base", metricName: "Pedidos", definition: "Quantidade de pedidos que você marcou como entregues no período.",
    originEvent: "Você marca o pedido como entregue.", limitation: "Carrinho montado, WhatsApp aberto e pedido recebido não contam; só o que você conclui." },
  { metricKey: "ticket", needs: "base", metricName: "Ticket médio", definition: "Faturamento dividido pela quantidade de pedidos entregues.",
    originEvent: "Calculado a partir dos dois números acima.", limitation: "Com poucos pedidos, um pedido grande muda muito a média." },
  { metricKey: "visits", needs: "trends", metricName: "Visitas na loja", definition: "Quantas vezes alguém abriu a página da sua loja.",
    originEvent: "A página da loja é aberta.", limitation: "A mesma pessoa pode contar mais de uma vez; não é número de pessoas." },
  { metricKey: "productClicks", needs: "trends", metricName: "Produtos mais vistos", definition: "Quantas vezes cada produto foi aberto no cardápio.",
    originEvent: "Alguém toca no produto.", limitation: "Abrir o produto não quer dizer que a pessoa pediu. WhatsApp aberto não quer dizer mensagem enviada." },
  { metricKey: "funnel", needs: "trends", metricName: "Da visita ao pedido", definition: "Quantos seguem da visita, para abrir um produto, para um pedido entregue.",
    originEvent: "Visita, produto aberto e pedido entregue.", limitation: "Cada passo é uma contagem separada; pedidos entregues podem ter começado fora do app." },
  { metricKey: "chart", needs: "trends", metricName: "Pedidos entregues por dia ou semana", definition: "Os pedidos entregues do período, agrupados por dia (ou por semana em 90 dias).",
    originEvent: "Você marca o pedido como entregue.", limitation: "Conta o dia em que você marcou, não o dia em que o cliente pediu." },
  { metricKey: "peak", needs: "reports", metricName: "Horário de movimento", definition: "Dias e horas em que mais pedidos foram entregues.",
    originEvent: "Você marca o pedido como entregue.", limitation: "Mostra quando você marca, que pode ser depois do pedido." },
  { metricKey: "weekChart", needs: "base", hiddenWith: "trends", metricName: "Pedidos entregues nos últimos 7 dias", definition: "Uma coluna por dia, de 7 dias atrás até ontem, com quantos pedidos você entregou.",
    originEvent: "Você marca o pedido como entregue.", limitation: "Hoje não entra porque o dia ainda não acabou; ele fica na fita de hoje." },
  { metricKey: "weekGoal", needs: "base", metricName: "Meta da semana", definition: "Quantos pedidos entregues você quer de segunda a domingo, e quantos já foram.",
    originEvent: "Você marca o pedido como entregue; a meta é você quem escreve.", limitation: "Sem meta escrita, a sugestão é a média das 4 últimas semanas mais 10%. Conta pedidos, não dinheiro." },
  { metricKey: "previousPeriod", needs: "reports", metricName: "Período anterior no gráfico", definition: "A marca clara atrás de cada coluna é o mesmo dia da semana (ou a mesma semana) no período logo antes.",
    originEvent: "Os mesmos pedidos entregues, só que do período anterior.", limitation: "Feriado, chuva ou loja fechada num dos dois períodos mudam a comparação." },
  { metricKey: "monthlyHistory", needs: "reports", metricName: "Pedidos entregues por mês", definition: "Valor dos pedidos entregues em cada mês dos últimos 12, e a diferença para o mês anterior.",
    originEvent: "Você marca o pedido como entregue.", limitation: "O mês atual ainda não fechou e não é comparado. Não é dinheiro recebido pelo app." }
];

function listOwnerMetricDefinitions(access) {
  var allowed = { base: true, trends: !!(access && access.canSeeTrends), reports: !!(access && access.canSeeReports) };
  /* hiddenWith: a number replaced by a fuller one on bigger plans (the 7-day columns give way to the period chart). */
  return OWNER_METRIC_DEFINITIONS.filter(function (metric) { return allowed[metric.needs] && !(metric.hiddenWith && allowed[metric.hiddenWith]); });
}

function buildVisitFunnel(summary) {
  var steps = [
    { stepLabel: "Visitaram a loja", stepCount: summary.storeVisits },
    { stepLabel: "Abriram um produto", stepCount: Math.min(summary.storeVisits, summary.productViewers) },
    { stepLabel: "Fizeram pedido", stepCount: Math.min(summary.productViewers, summary.orderCount) }
  ];
  return steps.map(function (step, stepIndex) {
    var previousCount = stepIndex === 0 ? step.stepCount : steps[stepIndex - 1].stepCount;
    return Object.assign({}, step, {
      shareOfFirstPercent: steps[0].stepCount > 0 ? Math.round((step.stepCount / steps[0].stepCount) * 100) : 0,
      keptFromPreviousPercent: stepIndex === 0 || previousCount === 0 ? null : Math.round((step.stepCount / previousCount) * 100)
    });
  });
}

/* How the period's orders were paid and received; largest first, shares add up to 100. */
function buildOrderMixForPeriod(history, dayCount, offsetDays) {
  var paymentCounts = {};
  var deliveryCounts = { delivery: 0, pickup: 0 };
  var orderTotal = 0;
  sliceHistoryDays(history, dayCount, offsetDays || 0).forEach(function (day) {
    day.orders.forEach(function (order) {
      orderTotal += 1;
      paymentCounts[order.paymentMethodName] = (paymentCounts[order.paymentMethodName] || 0) + 1;
      deliveryCounts[order.deliveryMode === "delivery" ? "delivery" : "pickup"] += 1;
    });
  });
  function toShares(countsByLabel) {
    var rows = Object.keys(countsByLabel).filter(function (label) { return countsByLabel[label] > 0; }).map(function (label) {
      return { label: label, orderCount: countsByLabel[label], sharePercent: orderTotal ? Math.round((countsByLabel[label] / orderTotal) * 100) : 0 };
    }).sort(function (first, second) { return second.orderCount - first.orderCount; });
    var shareSum = rows.reduce(function (sum, row) { return sum + row.sharePercent; }, 0);
    if (rows.length && shareSum !== 100) { rows[0].sharePercent += 100 - shareSum; } /* rounding goes to the biggest part */
    return rows;
  }
  return { orderTotal: orderTotal, payments: toShares(paymentCounts),
    deliveryModes: toShares({ "Entrega": deliveryCounts.delivery, "Retirada": deliveryCounts.pickup }) };
}

/* This calendar month so far against a goal; with no goal set, suggests last month's total plus 10%, rounded to R$ 100. */
function buildMonthGoalProgress(history, referenceDate, goalCents) {
  var monthPrefix = buildDateKey(referenceDate).slice(0, 7);
  var previousMonthPrefix = buildDateKey(new Date(referenceDate.getFullYear(), referenceDate.getMonth() - 1, 1)).slice(0, 7);
  var monthRevenueCents = 0;
  var previousMonthRevenueCents = 0;
  history.days.forEach(function (day) {
    var dayRevenue = day.orders.reduce(function (sum, order) { return sum + order.totalCents; }, 0);
    if (day.dateKey.indexOf(monthPrefix) === 0) { monthRevenueCents += dayRevenue; }
    if (day.dateKey.indexOf(previousMonthPrefix) === 0) { previousMonthRevenueCents += dayRevenue; }
  });
  var suggestedGoalCents = Math.max(10000, Math.round((previousMonthRevenueCents * 1.1) / 10000) * 10000);
  var isGoalSet = Number.isInteger(goalCents) && goalCents > 0;
  var activeGoalCents = isGoalSet ? goalCents : suggestedGoalCents;
  var daysInMonth = new Date(referenceDate.getFullYear(), referenceDate.getMonth() + 1, 0).getDate();
  return {
    monthRevenueCents: monthRevenueCents, previousMonthRevenueCents: previousMonthRevenueCents, goalCents: activeGoalCents, isGoalSet: isGoalSet,
    suggestedGoalCents: suggestedGoalCents, progressPercent: Math.round((monthRevenueCents / activeGoalCents) * 100),
    daysLeft: daysInMonth - referenceDate.getDate(), isGoalReached: monthRevenueCents >= activeGoalCents,
    projectedMonthCents: Math.round((monthRevenueCents / referenceDate.getDate()) * daysInMonth)
  };
}

/* ---------- week goal (orders, Monday to Sunday) ---------- */

var WEEK_GOAL_WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

function startOfMondayWeek(dateValue) {
  var dayStart = startOfLocalDay(dateValue);
  return addLocalDays(dayStart, -((dayStart.getDay() + 6) % 7));
}

function countOrdersOnDateKey(daysByKey, dateKey) { return daysByKey[dateKey] ? daysByKey[dateKey].orders.length : 0; }

/* This week's delivered orders against a goal in orders. Unset goal: the last 4 closed weeks' average + 10%, rounded up to 5. */
function buildWeekGoalProgress(history, referenceDate, goalOrders) {
  if (!history || !Array.isArray(history.days)) { return { code: "ERROR_MISSING_HISTORY" }; }
  var daysByKey = {};
  history.days.forEach(function (day) { daysByKey[day.dateKey] = day; });
  var weekStart = startOfMondayWeek(referenceDate);
  var todayKey = buildDateKey(referenceDate);
  var weekOrderCount = 0;
  var days = WEEK_GOAL_WEEKDAY_ORDER.map(function (weekdayIndex, dayOffset) {
    var dayDate = addLocalDays(weekStart, dayOffset);
    var dateKey = buildDateKey(dayDate);
    var dayState = dateKey === todayKey ? "today" : (dateKey < todayKey ? "past" : "future");
    var orderCount = dayState === "future" ? null : countOrdersOnDateKey(daysByKey, dateKey);
    if (orderCount !== null) { weekOrderCount += orderCount; }
    return { dateKey: dateKey, dateLabel: formatShortDateLabel(dayDate), weekdayLabel: DASHBOARD_WEEKDAY_LABELS[weekdayIndex], dayState: dayState, orderCount: orderCount };
  });
  var closedWeekTotals = [1, 2, 3, 4].map(function (weeksBack) {
    var total = 0;
    for (var dayOffset = 0; dayOffset < 7; dayOffset += 1) { total += countOrdersOnDateKey(daysByKey, buildDateKey(addLocalDays(weekStart, dayOffset - 7 * weeksBack))); }
    return total;
  });
  var averageWeek = closedWeekTotals.reduce(function (sum, total) { return sum + total; }, 0) / closedWeekTotals.length;
  var suggestedGoalOrders = Math.max(5, Math.ceil((averageWeek * 1.1) / 5) * 5);
  var isGoalSet = Number.isInteger(goalOrders) && goalOrders > 0;
  var activeGoal = isGoalSet ? goalOrders : suggestedGoalOrders;
  var daysLeftIncludingToday = days.filter(function (day) { return day.dayState !== "past"; }).length;
  var ordersMissing = Math.max(0, activeGoal - weekOrderCount);
  return {
    code: "SUCCESS_WEEK_GOAL_BUILT", days: days, weekOrderCount: weekOrderCount, goalOrders: activeGoal, isGoalSet: isGoalSet,
    suggestedGoalOrders: suggestedGoalOrders, closedWeekAverage: Math.round(averageWeek),
    progressPercent: Math.round((weekOrderCount / activeGoal) * 100), isGoalReached: weekOrderCount >= activeGoal,
    ordersMissing: ordersMissing, daysLeftIncludingToday: daysLeftIncludingToday,
    ordersPerDayNeeded: ordersMissing && daysLeftIncludingToday ? Math.ceil(ordersMissing / daysLeftIncludingToday) : 0
  };
}

/* "40" or "35 pedidos" → 40 orders; a fraction, zero or a huge number is an error, never a guess. */
function parseWeekGoalInput(goalText) {
  var cleanText = String(goalText || "").trim().replace(/\s*pedidos?$/i, "");
  if (!/^\d{1,4}$/.test(cleanText)) { return { code: "ERROR_INVALID_WEEK_GOAL" }; }
  var goalOrders = Number(cleanText);
  if (goalOrders < 1 || goalOrders > 9999) { return { code: "ERROR_INVALID_WEEK_GOAL" }; }
  return { code: "SUCCESS_WEEK_GOAL_PARSED", goalOrders: goalOrders };
}

/* ---------- last 12 months (Pro) ---------- */

/* Calendar months ending with the current one (marked partial). Each closed month is compared with the one before. */
function buildMonthlyHistorySeries(history, referenceDate, monthCount) {
  var totalMonths = Number.isInteger(monthCount) && monthCount > 0 ? monthCount : 12;
  var monthsByKey = {};
  history.days.forEach(function (day) {
    var monthKey = day.dateKey.slice(0, 7);
    if (!monthsByKey[monthKey]) { monthsByKey[monthKey] = { orderCount: 0, revenueCents: 0 }; }
    monthsByKey[monthKey].orderCount += day.orders.length;
    monthsByKey[monthKey].revenueCents += day.orders.reduce(function (sum, order) { return sum + order.totalCents; }, 0);
  });
  var months = [];
  for (var monthsBack = totalMonths - 1; monthsBack >= 0; monthsBack -= 1) {
    var monthStart = new Date(referenceDate.getFullYear(), referenceDate.getMonth() - monthsBack, 1);
    var monthKey = buildDateKey(monthStart).slice(0, 7);
    var monthTotals = monthsByKey[monthKey] || { orderCount: 0, revenueCents: 0 };
    months.push({ monthKey: monthKey, monthLabel: DASHBOARD_MONTH_LABELS[monthStart.getMonth()], year: monthStart.getFullYear(),
      orderCount: monthTotals.orderCount, revenueCents: monthTotals.revenueCents, isPartial: monthsBack === 0, changePercent: null });
  }
  months.forEach(function (month, monthIndex) {
    if (monthIndex === 0 || month.isPartial) { return; }
    var change = computePeriodChange(month.revenueCents, months[monthIndex - 1].revenueCents);
    month.changePercent = change.percentChange;
  });
  return months;
}

/* "R$ 1.500" or "1500,50" typed by the owner → cents; anything else is an error, never a guess. */
function parseGoalInputToCents(goalText) {
  var cleanText = String(goalText || "").replace(/R\$|\s/g, "");
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(cleanText)) { return { code: "ERROR_INVALID_GOAL" }; }
  var goalCents = Math.round(Number(cleanText.replace(/\./g, "").replace(",", ".")) * 100);
  if (!(goalCents > 0) || goalCents > 100000000) { return { code: "ERROR_INVALID_GOAL" }; }
  return { code: "SUCCESS_GOAL_PARSED", goalCents: goalCents };
}

/* Plain-language tips for the owner, from the period's own numbers. At most three, most useful first. */
function buildOwnerTips(history, dayCount, offsetDays) {
  var tips = [];
  var productRows = rankProductsForPeriod(history, dayCount, offsetDays).filter(function (productRow) { return productRow.clickCount >= 20; });
  if (productRows.length >= 2) {
    var averageConversion = productRows.reduce(function (sum, productRow) { return sum + productRow.conversionPercent; }, 0) / productRows.length;
    var weakest = productRows.slice().sort(function (first, second) { return first.conversionPercent - second.conversionPercent; })[0];
    if (weakest.conversionPercent < averageConversion * 0.75) {
      tips.push({ tipKind: "product", tipText: "Muita gente abre “" + weakest.productName + "” (" + weakest.clickCount + " cliques), mas " +
        (weakest.unitsSold === 0 ? "ninguém pediu" : "só " + weakest.conversionPercent + "% pedem") + ". Vale conferir a foto, a descrição e o preço." });
    }
  }
  var revenueByWeekday = [0, 0, 0, 0, 0, 0, 0];
  var openDaysByWeekday = [0, 0, 0, 0, 0, 0, 0];
  sliceHistoryDays(history, Math.max(dayCount, 28), offsetDays || 0).forEach(function (day) {
    if (day.orders.length === 0) { return; }
    openDaysByWeekday[day.weekdayIndex] += 1;
    revenueByWeekday[day.weekdayIndex] += day.orders.reduce(function (sum, order) { return sum + order.totalCents; }, 0);
  });
  var weekdayAverages = revenueByWeekday.map(function (revenue, weekdayIndex) {
    return { weekdayIndex: weekdayIndex, averageCents: openDaysByWeekday[weekdayIndex] ? Math.round(revenue / openDaysByWeekday[weekdayIndex]) : null };
  }).filter(function (entry) { return entry.averageCents !== null; }).sort(function (first, second) { return second.averageCents - first.averageCents; });
  var weekdayNames = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  if (weekdayAverages.length >= 3) {
    var bestDay = weekdayAverages[0];
    var quietDay = weekdayAverages[weekdayAverages.length - 1];
    tips.push({ tipKind: "best_day", tipText: weekdayNames[bestDay.weekdayIndex].charAt(0).toUpperCase() + weekdayNames[bestDay.weekdayIndex].slice(1) +
      " é o seu dia mais forte: em média " + formatCompactBRL(bestDay.averageCents) + " por dia aberto." });
    if (quietDay.averageCents < bestDay.averageCents * 0.6) {
      tips.push({ tipKind: "quiet_day", tipText: "Na " + weekdayNames[quietDay.weekdayIndex] + " o movimento é o mais fraco (" + formatCompactBRL(quietDay.averageCents) +
        "). Um destaque do dia ou um combo pode puxar pedidos." });
    }
  }
  return tips.slice(0, 3);
}

/* ---------- what each plan sees ---------- */

function resolveDashboardAccess(business) {
  var planName = merchantPlanForDashboard.resolveMerchantPlan(business).planName;
  var canSeeTrends = merchantPlanForDashboard.isMerchantFeatureEnabled(business, "weekly_stats");
  var canSeeReports = merchantPlanForDashboard.isMerchantFeatureEnabled(business, "sales_reports");
  return {
    planName: planName, canSeeTrends: canSeeTrends, canSeeReports: canSeeReports,
    periodOptions: canSeeTrends ? [7, 30, 90] : [7],
    recentOrderLimit: canSeeTrends ? null : 5,
    historyDays: canSeeTrends ? DASHBOARD_HISTORY_DAYS : 7,
    /* History charts by plan: Grátis sees its last 7 days in plain columns; Plus the 7/30/90-day chart;
       Pro the same chart with the period before behind it, plus the last 12 months. Everyone can set a week goal. */
    historyChart: canSeeTrends ? "period_chart" : "week_columns",
    comparePreviousPeriod: canSeeReports,
    monthlyHistoryMonths: canSeeReports ? 12 : 0,
    canSetWeekGoal: true
  };
}

/* "R$ 1,2 mil" for axis ticks and tiles that need to stay short. */
function formatCompactBRL(cents) {
  var reais = cents / 100;
  if (Math.abs(reais) >= 1000) {
    var thousands = reais / 1000;
    return "R$ " + (thousands >= 100 ? Math.round(thousands) : thousands.toFixed(1).replace(/\.0$/, "").replace(".", ",")) + " mil";
  }
  return "R$ " + Math.round(reais);
}

/* Clean axis ticks: 0 and up to 4 round steps covering maxValue. */
function buildNiceAxisTicks(maxValue) {
  if (!Number.isFinite(maxValue) || maxValue <= 0) { return [0, 1]; }
  var roughStep = maxValue / 4;
  var magnitude = Math.pow(10, Math.floor(Math.log10(roughStep)));
  var niceStep = [1, 2, 2.5, 5, 10].map(function (factor) { return factor * magnitude; }).filter(function (step) { return step >= roughStep; })[0];
  var ticks = [];
  for (var tickValue = 0; tickValue < maxValue + niceStep; tickValue += niceStep) { ticks.push(Math.round(tickValue * 100) / 100); if (tickValue >= maxValue) { break; } }
  return ticks;
}

/* Which shop #/dono/<slug> shows. Only food shops have a sales dashboard; a pharmacy link used to fall silently on
   another shop's numbers, so it now gets its own answer and the screen explains it. */
function resolveOwnerDashboardRoute(routeParam, foodBusinessSlugs, allBusinessSlugs) {
  if (!routeParam) { return { code: "SUCCESS_NO_SHOP_IN_LINK" }; }
  if ((foodBusinessSlugs || []).indexOf(routeParam) !== -1) { return { code: "SUCCESS_FOOD_SHOP", businessSlug: routeParam }; }
  if ((allBusinessSlugs || []).indexOf(routeParam) !== -1) { return { code: "ERROR_SHOP_WITHOUT_DASHBOARD", businessSlug: routeParam }; }
  return { code: "ERROR_UNKNOWN_SHOP" };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    resolveOwnerDashboardRoute: resolveOwnerDashboardRoute,
    OWNER_METRIC_DEFINITIONS: OWNER_METRIC_DEFINITIONS, listOwnerMetricDefinitions: listOwnerMetricDefinitions,
    DASHBOARD_HISTORY_DAYS: DASHBOARD_HISTORY_DAYS, ACTIVITY_EVENT_LIMIT: ACTIVITY_EVENT_LIMIT,
    createSeededRandom: createSeededRandom, buildDateKey: buildDateKey, generateDemoSalesHistory: generateDemoSalesHistory,
    validateStoredActivityEvents: validateStoredActivityEvents, buildOrderActivityEvent: buildOrderActivityEvent,
    appendActivityEvent: appendActivityEvent, mergeLocalActivityIntoHistory: mergeLocalActivityIntoHistory,
    summarizeHistoryPeriod: summarizeHistoryPeriod, computePeriodChange: computePeriodChange,
    buildDailySalesSeries: buildDailySalesSeries, rankProductsForPeriod: rankProductsForPeriod, buildPeakHoursGrid: buildPeakHoursGrid,
    listOrderHistory: listOrderHistory, buildOrdersCsvText: buildOrdersCsvText, resolveDashboardAccess: resolveDashboardAccess,
    formatCompactBRL: formatCompactBRL, buildNiceAxisTicks: buildNiceAxisTicks,
    buildVisitFunnel: buildVisitFunnel, buildOrderMixForPeriod: buildOrderMixForPeriod, buildMonthGoalProgress: buildMonthGoalProgress,
    parseGoalInputToCents: parseGoalInputToCents, buildOwnerTips: buildOwnerTips,
    buildWeekGoalProgress: buildWeekGoalProgress, parseWeekGoalInput: parseWeekGoalInput, buildMonthlyHistorySeries: buildMonthlyHistorySeries
  };
}
