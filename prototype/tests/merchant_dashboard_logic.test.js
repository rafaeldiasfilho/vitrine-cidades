"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const dashboard = require("../src/merchant_dashboard_logic.js");

const OPEN_EVERY_EVENING = { sun: [["18:00", "23:00"]], mon: [["18:00", "23:00"]], tue: [["18:00", "23:00"]], wed: [["18:00", "23:00"]],
  thu: [["18:00", "23:00"]], fri: [["18:00", "00:30"]], sat: [["18:00", "00:30"]] };

function buildStore(overrides) {
  return Object.assign({
    businessSlug: "lanche-teste", merchantPlan: "pro", paymentMethods: ["Pix", "Dinheiro"], deliveryAvailable: true, pickupAvailable: true,
    deliveryFeeCents: 500, weeklyHours: OPEN_EVERY_EVENING,
    menuSections: [{ sectionName: "Lanches", products: [
      { productSlug: "x-salada", productName: "X-salada", priceCents: 1800, inShowcase: true },
      { productSlug: "suco", productName: "Suco", priceCents: 900 }
    ] }]
  }, overrides || {});
}

const FRIDAY_EVENING = new Date(2026, 11, 4, 21, 30); /* local time, like the app */

test("same store and day always give the same history (numbers never change on reload)", () => {
  const first = dashboard.generateDemoSalesHistory(buildStore(), FRIDAY_EVENING, 60);
  const second = dashboard.generateDemoSalesHistory(buildStore(), FRIDAY_EVENING, 60);
  assert.equal(first.code, "SUCCESS_HISTORY_BUILT");
  assert.deepEqual(first, second);
  assert.equal(first.days.length, 60);
  assert.equal(first.days[59].dateKey, "2026-12-04");
});

test("yesterday stays the same tomorrow: a day's orders do not depend on the reference date", () => {
  const today = dashboard.generateDemoSalesHistory(buildStore(), FRIDAY_EVENING, 30);
  const tomorrow = dashboard.generateDemoSalesHistory(buildStore(), new Date(2026, 11, 5, 23, 0), 30);
  const thursdayToday = today.days.find((day) => day.dateKey === "2026-12-03");
  const thursdayTomorrow = tomorrow.days.find((day) => day.dateKey === "2026-12-03");
  assert.deepEqual(thursdayTomorrow.orders.map((order) => order.totalCents), thursdayToday.orders.map((order) => order.totalCents));
});

test("today only has orders up to the current time", () => {
  const history = dashboard.generateDemoSalesHistory(buildStore(), FRIDAY_EVENING, 10);
  const todayOrders = history.days[history.days.length - 1].orders;
  todayOrders.forEach((order) => assert.ok(order.placedAtMs <= FRIDAY_EVENING.getTime()));
  const earlyHistory = dashboard.generateDemoSalesHistory(buildStore(), new Date(2026, 11, 4, 9, 0), 10);
  assert.equal(earlyHistory.days[earlyHistory.days.length - 1].orders.length, 0, "before opening there is nothing yet");
});

test("closed weekdays have no orders, and orders fall inside opening hours", () => {
  const history = dashboard.generateDemoSalesHistory(buildStore({ weeklyHours: Object.assign({}, OPEN_EVERY_EVENING, { mon: [] }) }), FRIDAY_EVENING, 28);
  history.days.filter((day) => day.weekdayIndex === 1).forEach((day) => assert.equal(day.orders.length, 0));
  history.days.forEach((day) => day.orders.forEach((order) => {
    const hour = new Date(order.placedAtMs).getHours();
    assert.ok(hour >= 18 && hour <= 23, "hour " + hour);
  }));
});

test("order totals add up: items plus delivery fee only when delivered", () => {
  const history = dashboard.generateDemoSalesHistory(buildStore(), FRIDAY_EVENING, 30);
  const allOrders = history.days.flatMap((day) => day.orders);
  assert.ok(allOrders.length > 50);
  allOrders.forEach((order) => {
    const itemsTotal = order.items.reduce((sum, orderItem) => sum + orderItem.quantity * orderItem.unitPriceCents, 0);
    assert.equal(order.itemsTotalCents, itemsTotal);
    assert.equal(order.deliveryFeeCents, order.deliveryMode === "delivery" ? 500 : 0);
    assert.equal(order.totalCents, itemsTotal + order.deliveryFeeCents);
  });
});

test("pickup-only store never charges delivery", () => {
  const history = dashboard.generateDemoSalesHistory(buildStore({ deliveryAvailable: false }), FRIDAY_EVENING, 20);
  history.days.flatMap((day) => day.orders).forEach((order) => assert.equal(order.deliveryMode, "pickup"));
});

test("missing store or bad date is reported, not thrown", () => {
  assert.equal(dashboard.generateDemoSalesHistory(null, FRIDAY_EVENING).code, "ERROR_MISSING_BUSINESS");
  assert.equal(dashboard.generateDemoSalesHistory(buildStore(), new Date("nada")).code, "ERROR_INVALID_DATE");
});

test("period summary and change against the period before", () => {
  const history = dashboard.generateDemoSalesHistory(buildStore(), FRIDAY_EVENING, 30);
  const lastWeek = dashboard.summarizeHistoryPeriod(history, 7, 1);
  const manualRevenue = history.days.slice(22, 29).flatMap((day) => day.orders).reduce((sum, order) => sum + order.totalCents, 0);
  assert.equal(lastWeek.dayCount, 7);
  assert.equal(lastWeek.revenueCents, manualRevenue);
  assert.equal(lastWeek.averageTicketCents, Math.round(manualRevenue / lastWeek.orderCount));
  assert.deepEqual(dashboard.computePeriodChange(150, 100), { code: "SUCCESS_CHANGE_COMPUTED", percentChange: 50, direction: "up" });
  assert.equal(dashboard.computePeriodChange(80, 100).direction, "down");
  assert.equal(dashboard.computePeriodChange(10, 0).code, "ERROR_NO_BASELINE");
});

test("daily series and product ranking cover the same days as the summary", () => {
  const history = dashboard.generateDemoSalesHistory(buildStore(), FRIDAY_EVENING, 30);
  const series = dashboard.buildDailySalesSeries(history, 7, 1);
  assert.equal(series.length, 7);
  assert.equal(series[6].dateKey, "2026-12-03");
  const summary = dashboard.summarizeHistoryPeriod(history, 7, 1);
  assert.equal(series.reduce((sum, point) => sum + point.revenueCents, 0), summary.revenueCents);
  const productRows = dashboard.rankProductsForPeriod(history, 7, 1);
  assert.equal(productRows.length, 2);
  assert.ok(productRows[0].clickCount >= productRows[1].clickCount, "most clicked first");
  assert.equal(productRows.reduce((sum, productRow) => sum + productRow.clickCount, 0), summary.productClicks);
  productRows.forEach((productRow) => assert.ok(productRow.clickCount >= productRow.unitsSold, "every sale had at least one look"));
});

test("busy hours grid only lists hours with orders and finds the peak", () => {
  const history = dashboard.generateDemoSalesHistory(buildStore(), FRIDAY_EVENING, 40);
  const grid = dashboard.buildPeakHoursGrid(history, 28, 1);
  assert.equal(grid.rows.length, 7);
  assert.equal(grid.rows[0].weekdayLabel, "Seg");
  grid.hours.forEach((hour) => assert.ok(hour >= 18 && hour <= 23));
  const total = grid.rows.reduce((sum, row) => sum + row.cells.reduce((rowSum, cell) => rowSum + cell.orderCount, 0), 0);
  assert.equal(total, dashboard.summarizeHistoryPeriod(history, 28, 1).orderCount);
  assert.equal(grid.peakCell.orderCount, grid.maxCount);
});

test("order history: newest first, search by product or payment, pages", () => {
  const history = dashboard.generateDemoSalesHistory(buildStore(), FRIDAY_EVENING, 30);
  const firstPage = dashboard.listOrderHistory(history, { pageSize: 10 });
  assert.equal(firstPage.orders.length, 10);
  for (let orderIndex = 1; orderIndex < firstPage.orders.length; orderIndex += 1) {
    assert.ok(firstPage.orders[orderIndex - 1].placedAtMs >= firstPage.orders[orderIndex].placedAtMs);
  }
  const sucoOrders = dashboard.listOrderHistory(history, { searchText: "SUCO", pageSize: 1000 });
  assert.ok(sucoOrders.totalCount > 0);
  sucoOrders.orders.forEach((order) => assert.ok(order.items.some((orderItem) => orderItem.productName === "Suco")));
  assert.equal(dashboard.listOrderHistory(history, { searchText: "pizza" }).totalCount, 0);
  assert.equal(dashboard.listOrderHistory(history, { page: 999, pageSize: 10 }).page, firstPage.pageCount);
});

test("CSV: semicolons, decimal comma, and no cell runs as a spreadsheet formula", () => {
  const csvText = dashboard.buildOrdersCsvText([{
    orderCode: "P1204-01", placedAtMs: new Date(2026, 11, 4, 20, 5).getTime(), deliveryMode: "delivery", paymentMethodName: "=HYPERLINK(\"x\")",
    items: [{ productName: "X-salada; duplo", quantity: 2, unitPriceCents: 1800 }], itemsTotalCents: 3600, deliveryFeeCents: 500, totalCents: 4100
  }]);
  const rows = csvText.split("\r\n");
  assert.equal(rows[0], "Pedido;Data;Hora;Itens;Entrega;Pagamento;Produtos (R$);Taxa (R$);Total (R$)");
  assert.match(rows[1], /^P1204-01;04\/12\/2026;20:05;"2x X-salada; duplo";Entrega;/);
  assert.match(rows[1], /;"'=HYPERLINK\(""x""\)";/);
  assert.match(rows[1], /;36,00;5,00;41,00$/);
});

test("what each plan sees on the dashboard", () => {
  const freeAccess = dashboard.resolveDashboardAccess(buildStore({ merchantPlan: "free" }));
  assert.deepEqual([freeAccess.canSeeTrends, freeAccess.canSeeReports, freeAccess.recentOrderLimit], [false, false, 5]);
  assert.deepEqual(freeAccess.periodOptions, [7]);
  const plusAccess = dashboard.resolveDashboardAccess(buildStore({ merchantPlan: "plus" }));
  assert.deepEqual([plusAccess.canSeeTrends, plusAccess.canSeeReports], [true, false]);
  assert.deepEqual(plusAccess.periodOptions, [7, 30, 90]);
  const proAccess = dashboard.resolveDashboardAccess(buildStore({ merchantPlan: "pro" }));
  assert.deepEqual([proAccess.canSeeTrends, proAccess.canSeeReports, proAccess.recentOrderLimit], [true, true, null]);
});

test("stored activity is validated: broken or foreign events are dropped, and the list is capped", () => {
  assert.equal(dashboard.validateStoredActivityEvents({ not: "a list" }).code, "ERROR_INVALID_ACTIVITY");
  const loaded = dashboard.validateStoredActivityEvents([
    { eventType: "product_click", businessSlug: "lanche-teste", productSlug: "suco", atMs: 1 },
    { eventType: "product_click", businessSlug: "lanche-teste", atMs: 1 },
    { eventType: "order", businessSlug: "lanche-teste", atMs: 1, totalCents: 100, items: [{ productSlug: "suco", productName: "Suco", quantity: 0, unitPriceCents: 100 }] },
    { eventType: "hack", businessSlug: "x", atMs: 1 }, null, "texto"
  ]);
  assert.equal(loaded.events.length, 1);
  let events = [];
  for (let eventIndex = 0; eventIndex < dashboard.ACTIVITY_EVENT_LIMIT + 20; eventIndex += 1) {
    events = dashboard.appendActivityEvent(events, { eventType: "product_click", businessSlug: "a", productSlug: "b", atMs: eventIndex }).events;
  }
  assert.equal(events.length, dashboard.ACTIVITY_EVENT_LIMIT);
  assert.equal(events[events.length - 1].atMs, dashboard.ACTIVITY_EVENT_LIMIT + 19);
});

test("LGPD: an order event keeps products and total only, never the customer's name, phone or address", () => {
  const eventResult = dashboard.buildOrderActivityEvent(buildStore(), [
    { productSlug: "x-salada", productName: "X-salada", quantity: 1, unitPriceCents: 1800, customerName: "Ana", deliveryAddressLine: "Rua A" }
  ], "delivery", "Pix", 2300, FRIDAY_EVENING);
  assert.equal(eventResult.code, "SUCCESS_EVENT_BUILT");
  const storedText = JSON.stringify(eventResult.activityEvent);
  assert.doesNotMatch(storedText, /Ana|Rua A|customer|address|phone/i);
  assert.equal(dashboard.buildOrderActivityEvent(buildStore(), [], "delivery", "Pix", 0, FRIDAY_EVENING).code, "ERROR_EMPTY_ORDER");
});

test("this device's clicks and orders join the right day, marked as tests, and only for their store", () => {
  const history = dashboard.generateDemoSalesHistory(buildStore(), FRIDAY_EVENING, 10);
  const todayBefore = history.days[9];
  const orderEvent = dashboard.buildOrderActivityEvent(buildStore(), [{ productSlug: "suco", productName: "Suco", quantity: 2, unitPriceCents: 900 }],
    "delivery", "Pix", 2300, new Date(2026, 11, 4, 21, 0)).activityEvent;
  const merged = dashboard.mergeLocalActivityIntoHistory(history, [
    orderEvent,
    { eventType: "product_click", businessSlug: "lanche-teste", productSlug: "suco", atMs: new Date(2026, 11, 4, 20, 59).getTime() },
    { eventType: "product_click", businessSlug: "outra-loja", productSlug: "suco", atMs: new Date(2026, 11, 4, 20, 59).getTime() },
    { eventType: "product_click", businessSlug: "lanche-teste", productSlug: "suco", atMs: new Date(2025, 0, 1).getTime() }
  ]);
  const todayAfter = merged.days[9];
  assert.equal(todayAfter.orders.length, todayBefore.orders.length + 1);
  const testOrder = todayAfter.orders.find((order) => order.isLocalTest);
  assert.equal(testOrder.totalCents, 2300);
  assert.equal(testOrder.deliveryFeeCents, 500);
  assert.equal(todayAfter.productClicks.suco, todayBefore.productClicks.suco + 1);
  assert.equal(history.days[9].orders.length, todayBefore.orders.length, "the original history is not changed");
});

test("axis ticks are round and cover the maximum; compact money for tight places", () => {
  assert.deepEqual(dashboard.buildNiceAxisTicks(394), [0, 100, 200, 300, 400]);
  const ticks = dashboard.buildNiceAxisTicks(1686);
  assert.ok(ticks[ticks.length - 1] >= 1686 && ticks.length <= 6);
  assert.deepEqual(dashboard.buildNiceAxisTicks(0), [0, 1]);
  assert.equal(dashboard.formatCompactBRL(39400), "R$ 394");
  assert.equal(dashboard.formatCompactBRL(168600), "R$ 1,7 mil");
  assert.equal(dashboard.formatCompactBRL(200000), "R$ 2 mil");
});

test("visit funnel never grows from one step to the next", () => {
  const history = dashboard.generateDemoSalesHistory(buildStore(), FRIDAY_EVENING, 40);
  for (const dayCount of [1, 7, 30]) {
    const steps = dashboard.buildVisitFunnel(dashboard.summarizeHistoryPeriod(history, dayCount, dayCount === 1 ? 0 : 1));
    assert.equal(steps.length, 3);
    assert.ok(steps[0].stepCount >= steps[1].stepCount && steps[1].stepCount >= steps[2].stepCount, "day count " + dayCount);
    assert.equal(steps[0].keptFromPreviousPercent, null);
  }
  const emptySteps = dashboard.buildVisitFunnel({ storeVisits: 0, productViewers: 0, orderCount: 0 });
  assert.deepEqual(emptySteps.map((step) => step.shareOfFirstPercent), [0, 0, 0]);
});

test("payment and delivery shares add up to 100 and count every order", () => {
  const history = dashboard.generateDemoSalesHistory(buildStore(), FRIDAY_EVENING, 40);
  const orderMix = dashboard.buildOrderMixForPeriod(history, 30, 1);
  assert.equal(orderMix.orderTotal, dashboard.summarizeHistoryPeriod(history, 30, 1).orderCount);
  for (const rows of [orderMix.payments, orderMix.deliveryModes]) {
    assert.equal(rows.reduce((sum, row) => sum + row.sharePercent, 0), 100);
    assert.equal(rows.reduce((sum, row) => sum + row.orderCount, 0), orderMix.orderTotal);
    for (let rowIndex = 1; rowIndex < rows.length; rowIndex += 1) { assert.ok(rows[rowIndex - 1].orderCount >= rows[rowIndex].orderCount); }
  }
});

test("month goal: this month only, suggested from last month when unset, owner's goal when set", () => {
  const history = dashboard.generateDemoSalesHistory(buildStore(), FRIDAY_EVENING, 60);
  const decemberRevenue = history.days.filter((day) => day.dateKey.startsWith("2026-12")).flatMap((day) => day.orders).reduce((sum, order) => sum + order.totalCents, 0);
  const suggested = dashboard.buildMonthGoalProgress(history, FRIDAY_EVENING, null);
  assert.equal(suggested.monthRevenueCents, decemberRevenue);
  assert.equal(suggested.isGoalSet, false);
  assert.equal(suggested.goalCents % 10000, 0, "rounded to R$ 100");
  assert.ok(suggested.goalCents >= suggested.previousMonthRevenueCents);
  assert.equal(suggested.daysLeft, 27);
  const custom = dashboard.buildMonthGoalProgress(history, FRIDAY_EVENING, decemberRevenue);
  assert.deepEqual([custom.isGoalSet, custom.isGoalReached, custom.progressPercent], [true, true, 100]);
});

test("goal typed by the owner: Brazilian formats accepted, anything else refused", () => {
  assert.equal(dashboard.parseGoalInputToCents("8.500").goalCents, 850000);
  assert.equal(dashboard.parseGoalInputToCents("R$ 8.500,50").goalCents, 850050);
  assert.equal(dashboard.parseGoalInputToCents("8500").goalCents, 850000);
  for (const badText of ["", "abc", "0", "-10", "8,5,0", "1e9"]) {
    assert.equal(dashboard.parseGoalInputToCents(badText).code, "ERROR_INVALID_GOAL", badText);
  }
});

test("tips speak plainly and never pass three", () => {
  const history = dashboard.generateDemoSalesHistory(buildStore(), FRIDAY_EVENING, 60);
  const tips = dashboard.buildOwnerTips(history, 30, 1);
  assert.ok(tips.length >= 1 && tips.length <= 3);
  tips.forEach((tip) => { assert.ok(["product", "best_day", "quiet_day"].includes(tip.tipKind)); assert.doesNotMatch(tip.tipText, /undefined|NaN/); });
  assert.deepEqual(dashboard.buildOwnerTips({ days: [], productCatalog: {} }, 7, 1), []);
});

/* Bug 05/12 (Revisor de telas): #/dono/<farmácia> mostrava as vendas da Lanchonete do Trevo sem avisar. */
test("regressão: link do painel de uma farmácia não cai no painel de outra loja", () => {
  const foodSlugs = ["lanchonete-do-trevo-demo", "sushi-hana-demo"];
  const allSlugs = foodSlugs.concat(["farmacia-central-demo"]);
  assert.deepEqual(dashboard.resolveOwnerDashboardRoute("farmacia-central-demo", foodSlugs, allSlugs), { code: "ERROR_SHOP_WITHOUT_DASHBOARD", businessSlug: "farmacia-central-demo" });
  assert.deepEqual(dashboard.resolveOwnerDashboardRoute("sushi-hana-demo", foodSlugs, allSlugs), { code: "SUCCESS_FOOD_SHOP", businessSlug: "sushi-hana-demo" });
  assert.equal(dashboard.resolveOwnerDashboardRoute("", foodSlugs, allSlugs).code, "SUCCESS_NO_SHOP_IN_LINK");
  assert.equal(dashboard.resolveOwnerDashboardRoute("nao-existe", foodSlugs, allSlugs).code, "ERROR_UNKNOWN_SHOP");
});
