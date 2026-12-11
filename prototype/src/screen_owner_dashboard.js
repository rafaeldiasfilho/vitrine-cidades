"use strict";
/* "Painel do dono" (#/dono, also #/administrador and #/admin): today's cash tape, sales by day, most viewed products,
   busy hours and the full order history. Numbers come from merchant_dashboard_logic.js (made-up, seeded per store)
   plus this device's own clicks and orders. What shows depends on the store's plan (resolveDashboardAccess). */

var OWNER_DASHBOARD_PERIOD_DAYS = 7;
var OWNER_DASHBOARD_HISTORY_STATE = { searchText: "", shownCount: 15 };
var OWNER_DASHBOARD_ROUTE_NAMES = ["dono", "administrador", "admin"];
/* Period numbers stop at yesterday: a half-finished today would always look like a drop. Today lives on the cash tape. */
var OWNER_PERIOD_OFFSET_DAYS = 1;

function formatClockTime(timeMs) {
  var timeValue = new Date(timeMs);
  return String(timeValue.getHours()).padStart(2, "0") + ":" + String(timeValue.getMinutes()).padStart(2, "0");
}

function formatLongDate(dateValue) {
  return dateValue.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
}

function summarizeOrderItems(order) {
  return order.items.map(function (orderItem) { return orderItem.quantity + "× " + orderItem.productName; }).join(", ");
}

/* Tabs shared with the menu/plan panel (#/painel), so both screens read as one owner area. */
function buildOwnerAreaTabsHtml(activeTab, businessSlug) {
  var slugPath = businessSlug ? "/" + encodeURIComponent(businessSlug) : "";
  var tabs = [
    { tabName: "sales", label: "Pedidos", href: "#/dono" + slugPath },
    { tabName: "menu", label: arePlanScreensArchived() ? "Cardápio" : "Cardápio e plano", href: "#/painel" },
    { tabName: "look", label: "Aparência", href: "#/aparencia" }
  ];
  return '<nav class="owner-tabs" aria-label="Painel do dono">' + tabs.map(function (tab) {
    return '<a class="owner-tab' + (tab.tabName === activeTab ? " is-current" : "") + '" href="' + tab.href + '"' +
      (tab.tabName === activeTab ? ' aria-current="page"' : "") + ">" + tab.label + "</a>";
  }).join("") + "</nav>";
}

function buildChangeBadgeHtml(currentValue, previousValue, canSeeReports) {
  if (!canSeeReports) { return ""; }
  var change = computePeriodChange(currentValue, previousValue);
  if (change.code !== "SUCCESS_CHANGE_COMPUTED") { return '<span class="owner-tile-delta">sem base para comparar</span>'; }
  var arrow = change.direction === "up" ? "▲" : (change.direction === "down" ? "▼" : "=");
  var wordText = change.direction === "up" ? "subiu " : (change.direction === "down" ? "caiu " : "igual, ");
  return '<span class="owner-tile-delta delta-' + change.direction + '"><span aria-hidden="true">' + arrow + "</span> " +
    '<span class="visually-hidden">' + wordText + "</span>" + Math.abs(change.percentChange) + "%" +
    '<span class="visually-hidden"> em relação aos ' + OWNER_DASHBOARD_PERIOD_DAYS + " dias anteriores</span></span>";
}

/* ---------- today: the cash tape ---------- */

function buildCashTapeHtml(business, history, referenceDate) {
  var todayOrders = history.days[history.days.length - 1].orders.slice().reverse();
  var todaySummary = summarizeHistoryPeriod(history, 1, 0);
  var shownOrders = todayOrders.slice(0, 6);
  var rowsHtml = shownOrders.map(function (order) {
    return '<li class="tape-row"><span class="tape-time">' + formatClockTime(order.placedAtMs) + "</span>" +
      '<span class="tape-items">' + escapeHtmlText(summarizeOrderItems(order)) + (order.isLocalTest ? ' <span class="test-tag">seu teste</span>' : "") + "</span>" +
      '<span class="tape-value">' + formatPriceCentsAsBRL(order.totalCents) + "</span></li>";
  }).join("");
  var emptyHtml = todayOrders.length === 0 ? '<li class="tape-row tape-empty">Nenhum pedido ainda hoje. Quando chegar, ele aparece aqui.</li>' : "";
  var moreHtml = todayOrders.length > shownOrders.length ? '<li class="tape-row tape-more">e mais ' + (todayOrders.length - shownOrders.length) + " pedidos hoje</li>" : "";
  return '<section class="cash-tape" aria-labelledby="cash-tape-title">' +
    '<div class="tape-head"><span class="tape-store">' + escapeHtmlText(business.businessName) + "</span>" +
    '<span class="tape-date">' + escapeHtmlText(formatLongDate(referenceDate)) + ", até " + formatClockTime(referenceDate.getTime()) + "</span></div>" +
    '<h2 class="tape-title" id="cash-tape-title">Pedidos entregues hoje</h2>' +
    '<p class="tape-subtotal owner-metric-note">Conta só o pedido que você marcou como entregue. Visita, clique e WhatsApp aberto não são venda.</p>' +
    '<p class="tape-total"><span aria-hidden="true">' + formatPriceCentsAsBRL(todaySummary.revenueCents) + '</span><span class="visually-hidden">' +
    formatPriceCentsAsBRL(todaySummary.revenueCents) + "</span></p>" +
    '<p class="tape-subtotal">' + todaySummary.orderCount + (todaySummary.orderCount === 1 ? " pedido" : " pedidos") +
    (todaySummary.orderCount ? ", ticket médio de " + formatPriceCentsAsBRL(todaySummary.averageTicketCents) : "") + "</p>" +
    '<ol class="tape-rows">' + rowsHtml + emptyHtml + moreHtml + "</ol></section>";
}

/* ---------- period tiles ---------- */

function buildPeriodTilesHtml(history, access) {
  var periodDays = OWNER_DASHBOARD_PERIOD_DAYS;
  var current = summarizeHistoryPeriod(history, periodDays, OWNER_PERIOD_OFFSET_DAYS);
  var previous = summarizeHistoryPeriod(history, periodDays, OWNER_PERIOD_OFFSET_DAYS + periodDays);
  var dailySeries = buildDailySalesSeries(history, periodDays, OWNER_PERIOD_OFFSET_DAYS);
  var tiles = [
    { label: "Faturamento", value: formatPriceCentsAsBRL(current.revenueCents), now: current.revenueCents, before: previous.revenueCents,
      trend: dailySeries.map(function (dayPoint) { return dayPoint.revenueCents; }) },
    { label: "Pedidos", value: String(current.orderCount), now: current.orderCount, before: previous.orderCount,
      trend: dailySeries.map(function (dayPoint) { return dayPoint.orderCount; }) },
    { label: "Ticket médio", value: formatPriceCentsAsBRL(current.averageTicketCents), now: current.averageTicketCents, before: previous.averageTicketCents,
      trend: dailySeries.map(function (dayPoint) { return dayPoint.orderCount ? dayPoint.revenueCents / dayPoint.orderCount : null; }) }
  ];
  if (access.canSeeTrends) {
    tiles.push({ label: "Visitas na loja", value: current.storeVisits.toLocaleString("pt-BR"), now: current.storeVisits, before: previous.storeVisits,
      trend: dailySeries.map(function (dayPoint) { return dayPoint.storeVisits; }) });
  }
  return '<div class="owner-tiles">' + tiles.map(function (tile) {
    return '<div class="owner-tile"><span class="owner-tile-label">' + tile.label + "</span>" +
      '<span class="owner-tile-value">' + tile.value + "</span>" + buildChangeBadgeHtml(tile.now, tile.before, access.canSeeReports) +
      (access.canSeeTrends ? buildSparklineSvg(tile.trend) : "") + "</div>";
  }).join("") + "</div>" +
    (access.canSeeReports ? '<p class="owner-tiles-note">As setas comparam com os ' + periodDays + " dias anteriores.</p>" : "") +
    buildOwnerMetricDefinitionsHtml(access);
}

/* Spec v1.1, 17.4: no number without its name, what it measures, where it comes from and what it does not say. */
function buildOwnerMetricDefinitionsHtml(access) {
  return '<details class="manager-definitions owner-definitions"><summary>Como cada número é calculado</summary><dl>' +
    listOwnerMetricDefinitions(access).map(function (metric) {
      return "<dt>" + escapeHtmlText(metric.metricName) + "</dt><dd>" + escapeHtmlText(metric.definition) +
        " <em>Origem:</em> " + escapeHtmlText(metric.originEvent) + " <em>Limite:</em> " + escapeHtmlText(metric.limitation) + "</dd>";
    }).join("") + "</dl></details>";
}

function buildPeriodSwitchHtml(access) {
  if (access.periodOptions.length < 2) { return ""; }
  return '<div class="owner-period" role="radiogroup" aria-label="Período">' + access.periodOptions.map(function (dayCount) {
    var isCurrent = dayCount === OWNER_DASHBOARD_PERIOD_DAYS;
    return '<button type="button" class="owner-period-option" role="radio" aria-checked="' + isCurrent + '" data-period-days="' + dayCount + '"' +
      (isCurrent ? "" : ' tabindex="-1"') + ">" + dayCount + " dias</button>";
  }).join("") + "</div>";
}

/* Day-by-day trend under a tile: one 2px line, last day marked. Days with no value (closed) break the line. */
function buildSparklineSvg(values) {
  var sparkWidth = 120, sparkHeight = 26, padding = 3;
  var numericValues = values.filter(function (value) { return value !== null; });
  if (numericValues.length < 2) { return ""; }
  var maxValue = Math.max.apply(null, numericValues);
  var minValue = Math.min.apply(null, numericValues);
  var range = maxValue - minValue || 1;
  var stepX = (sparkWidth - padding * 2) / (values.length - 1);
  var pathText = "";
  var lastPoint = null;
  values.forEach(function (value, valueIndex) {
    if (value === null) { lastPoint = null; return; }
    var pointX = padding + valueIndex * stepX;
    var pointY = padding + (sparkHeight - padding * 2) * (1 - (value - minValue) / range);
    pathText += (lastPoint ? "L" : "M") + pointX.toFixed(1) + "," + pointY.toFixed(1);
    lastPoint = [pointX, pointY];
  });
  var endDot = lastPoint && values[values.length - 1] !== null ? '<circle class="spark-dot" cx="' + lastPoint[0].toFixed(1) + '" cy="' + lastPoint[1].toFixed(1) + '" r="3"></circle>' : "";
  return '<svg class="owner-spark" viewBox="0 0 ' + sparkWidth + " " + sparkHeight + '" width="' + sparkWidth + '" height="' + sparkHeight + '" aria-hidden="true" focusable="false">' +
    '<path class="spark-line" d="' + pathText + '"></path>' + endDot + "</svg>";
}

/* ---------- month goal ---------- */

var OWNER_GOAL_STORAGE_KEY = "vitrine-demo-month-goal-v1";

function loadOwnerMonthGoals() {
  try {
    var storedGoals = JSON.parse(window.localStorage.getItem(OWNER_GOAL_STORAGE_KEY) || "{}");
    return storedGoals && typeof storedGoals === "object" && !Array.isArray(storedGoals) ? storedGoals : {};
  } catch (storageError) { return {}; }
}

function saveOwnerMonthGoal(businessSlug, goalCents) {
  var storedGoals = loadOwnerMonthGoals();
  storedGoals[businessSlug] = goalCents;
  try { window.localStorage.setItem(OWNER_GOAL_STORAGE_KEY, JSON.stringify(storedGoals)); } catch (storageError) { /* demo goes on */ }
}

function buildMonthGoalHtml(business, history, referenceDate) {
  var storedGoal = loadOwnerMonthGoals()[business.businessSlug];
  var goal = buildMonthGoalProgress(history, referenceDate, Number.isInteger(storedGoal) ? storedGoal : null);
  var meterWidth = Math.min(100, goal.progressPercent);
  var paceText = goal.isGoalReached ? "Meta batida. Dá para subir a meta do mês que vem."
    : "No ritmo atual, o mês fecha em " + formatCompactBRL(goal.projectedMonthCents) + (goal.projectedMonthCents >= goal.goalCents ? ", acima da meta." : ". Faltam " +
      formatCompactBRL(goal.goalCents - goal.monthRevenueCents) + " em " + goal.daysLeft + (goal.daysLeft === 1 ? " dia." : " dias."));
  var monthName = referenceDate.toLocaleDateString("pt-BR", { month: "long" });
  return '<section class="owner-card owner-goal" aria-labelledby="owner-goal-title"><h2 class="owner-card-title" id="owner-goal-title">Meta de ' + escapeHtmlText(monthName) + "</h2>" +
    '<p class="goal-numbers"><span class="goal-value">' + formatPriceCentsAsBRL(goal.monthRevenueCents) + '</span> <span class="goal-of">de ' + formatPriceCentsAsBRL(goal.goalCents) + "</span></p>" +
    '<div class="goal-meter" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.min(100, goal.progressPercent) + '" aria-label="Meta do mês: ' + goal.progressPercent + '%">' +
    '<span class="goal-meter-fill' + (goal.isGoalReached ? " is-reached" : "") + '" style="width:' + meterWidth + '%"></span></div>' +
    '<p class="goal-pace">' + goal.progressPercent + "%. " + escapeHtmlText(paceText) + "</p>" +
    '<details class="goal-edit"><summary>' + (goal.isGoalSet ? "Mudar a meta" : "Definir a meta (sugestão: mês passado + 10%)") + "</summary>" +
    '<form class="goal-form" id="owner-goal-form" novalidate><label class="field-label" for="owner-goal-input">Meta do mês em reais</label>' +
    '<div class="goal-form-row"><input id="owner-goal-input" class="field-input" inputmode="decimal" autocomplete="off" value="' + escapeHtmlText(formatPriceCentsAsBRL(goal.goalCents).replace("R$", "").trim()) +
    '" aria-describedby="owner-goal-error"><button type="submit" class="ghost-button">Salvar meta</button></div>' +
    '<p class="field-error-text" id="owner-goal-error" role="alert"></p></form></details></section>';
}

/* ---------- week goal (every plan): orders, Monday to Sunday ---------- */

var OWNER_WEEK_GOAL_STORAGE_KEY = "vitrine-demo-week-goal-v1";

function loadOwnerWeekGoals() {
  try {
    var storedGoals = JSON.parse(window.localStorage.getItem(OWNER_WEEK_GOAL_STORAGE_KEY) || "{}");
    return storedGoals && typeof storedGoals === "object" && !Array.isArray(storedGoals) ? storedGoals : {};
  } catch (storageError) { return {}; }
}

function saveOwnerWeekGoal(businessSlug, goalOrders) {
  var storedGoals = loadOwnerWeekGoals();
  storedGoals[businessSlug] = goalOrders;
  try { window.localStorage.setItem(OWNER_WEEK_GOAL_STORAGE_KEY, JSON.stringify(storedGoals)); } catch (storageError) { /* demo goes on */ }
}

function pluralOrders(orderCount) { return orderCount + (orderCount === 1 ? " pedido" : " pedidos"); }

/* Seven day boxes: a filled box is a day that reached the daily pace of the goal; future days stay empty. */
function buildWeekGoalHtml(business, history, referenceDate) {
  var storedGoal = loadOwnerWeekGoals()[business.businessSlug];
  var week = buildWeekGoalProgress(history, referenceDate, Number.isInteger(storedGoal) ? storedGoal : null);
  var dailyPace = Math.ceil(week.goalOrders / 7);
  var daysHtml = week.days.map(function (day) {
    var reachedPace = day.orderCount !== null && day.orderCount >= dailyPace;
    var countText = day.orderCount === null ? "–" : String(day.orderCount);
    var spokenText = day.weekdayLabel + ", " + day.dateLabel + ": " + (day.orderCount === null ? "ainda não chegou" :
      pluralOrders(day.orderCount) + (day.dayState === "today" ? " até agora" : "") + (reachedPace ? ", no ritmo da meta" : ""));
    return '<li class="week-day is-' + day.dayState + (reachedPace ? " is-on-pace" : "") + '">' +
      '<span class="week-day-label" aria-hidden="true">' + (day.dayState === "today" ? "Hoje" : day.weekdayLabel) + "</span>" +
      '<span class="week-day-count" aria-hidden="true">' + countText + "</span>" +
      '<span class="visually-hidden">' + escapeHtmlText(spokenText) + "</span></li>";
  }).join("");
  var paceText = week.isGoalReached ? "Meta da semana batida. Dá para subir a meta da próxima."
    : "Faltam " + pluralOrders(week.ordersMissing) + " em " + week.daysLeftIncludingToday + (week.daysLeftIncludingToday === 1 ? " dia (hoje)" : " dias, contando hoje") +
      ": uns " + week.ordersPerDayNeeded + " por dia.";
  return '<section class="owner-card owner-goal owner-week-goal" aria-labelledby="owner-week-goal-title"><h2 class="owner-card-title" id="owner-week-goal-title">Meta da semana</h2>' +
    '<p class="goal-numbers"><span class="goal-value">' + week.weekOrderCount + '</span> <span class="goal-of">de ' + pluralOrders(week.goalOrders) + " entregues, de segunda a domingo</span></p>" +
    '<ol class="week-days">' + daysHtml + "</ol>" +
    '<div class="goal-meter" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.min(100, week.progressPercent) + '" aria-label="Meta da semana: ' + week.progressPercent + '%">' +
    '<span class="goal-meter-fill' + (week.isGoalReached ? " is-reached" : "") + '" style="width:' + Math.min(100, week.progressPercent) + '%"></span></div>' +
    '<p class="goal-pace">' + Math.min(100, week.progressPercent) + "%. " + escapeHtmlText(paceText) + "</p>" +
    '<p class="week-goal-legend"><span class="week-legend-box" aria-hidden="true"></span>Dia cheio: chegou a ' + pluralOrders(dailyPace) + ", o ritmo da meta.</p>" +
    '<details class="goal-edit"><summary>' + (week.isGoalSet ? "Mudar a meta da semana" : "Definir a meta da semana (sugestão: " + pluralOrders(week.suggestedGoalOrders) + ")") + "</summary>" +
    '<form class="goal-form" id="owner-week-goal-form" novalidate><label class="field-label" for="owner-week-goal-input">Pedidos entregues na semana</label>' +
    '<div class="goal-form-row"><input id="owner-week-goal-input" class="field-input" inputmode="numeric" autocomplete="off" value="' + week.goalOrders +
    '" aria-describedby="owner-week-goal-error owner-week-goal-hint"><button type="submit" class="ghost-button">Salvar meta</button></div>' +
    '<p class="field-hint-text" id="owner-week-goal-hint">Nas últimas 4 semanas a média foi de ' + pluralOrders(week.closedWeekAverage) + ".</p>" +
    '<p class="field-error-text" id="owner-week-goal-error" role="alert"></p></form></details></section>';
}

/* ---------- history chart for Grátis: the last 7 closed days in plain columns ---------- */

function buildWeekColumnsHtml(history) {
  var dailySeries = buildDailySalesSeries(history, 7, OWNER_PERIOD_OFFSET_DAYS);
  var maxOrders = Math.max.apply(null, dailySeries.map(function (dayPoint) { return dayPoint.orderCount; }).concat([1]));
  var bestDay = dailySeries.reduce(function (best, dayPoint) { return dayPoint.orderCount > best.orderCount ? dayPoint : best; }, dailySeries[0]);
  var columnsHtml = dailySeries.map(function (dayPoint, dayIndex) {
    var isYesterday = dayIndex === dailySeries.length - 1;
    return '<li class="week-column' + (dayPoint === bestDay && dayPoint.orderCount > 0 ? " is-best" : "") + '">' +
      '<span class="week-column-value">' + dayPoint.orderCount + "</span>" +
      '<span class="week-column-track"><span class="week-column-bar" style="height:' + Math.round((dayPoint.orderCount / maxOrders) * 100) + '%"></span></span>' +
      '<span class="week-column-label">' + (isYesterday ? "ontem" : dayPoint.weekdayLabel) + "</span>" +
      '<span class="visually-hidden">' + escapeHtmlText(dayPoint.weekdayLabel + ", " + dayPoint.dateLabel + ": " + pluralOrders(dayPoint.orderCount)) + "</span></li>";
  }).join("");
  var summaryText = bestDay && bestDay.orderCount > 0 ? "Dia mais forte: " + bestDay.weekdayLabel.toLowerCase() + ", " + bestDay.dateLabel + ", com " + pluralOrders(bestDay.orderCount) + "."
    : "Nenhum pedido entregue nestes 7 dias.";
  return '<section class="owner-card owner-week-chart" aria-labelledby="owner-week-chart-title"><h2 class="owner-card-title" id="owner-week-chart-title">Pedidos entregues nos últimos 7 dias</h2>' +
    '<ol class="week-columns">' + columnsHtml + "</ol>" + '<p class="owner-lead week-columns-summary">' + escapeHtmlText(summaryText) + "</p></section>";
}

/* ---------- last 12 months (Pro) ---------- */

function buildMonthlyHistoryHtml(history, referenceDate, monthCount) {
  var months = buildMonthlyHistorySeries(history, referenceDate, monthCount);
  var maxRevenue = Math.max.apply(null, months.map(function (month) { return month.revenueCents; }).concat([1]));
  var closedMonths = months.filter(function (month) { return !month.isPartial; });
  var bestMonth = closedMonths.reduce(function (best, month) { return !best || month.revenueCents > best.revenueCents ? month : best; }, null);
  var lastClosed = closedMonths[closedMonths.length - 1];
  var columnsHtml = months.map(function (month) {
    var isBest = month === bestMonth && month.revenueCents > 0;
    var showValue = isBest; /* one label only: neighbours' labels would run into each other on a phone */
    return '<li class="month-column' + (month.isPartial ? " is-partial" : "") + (isBest ? " is-best" : "") + '">' +
      '<span class="month-column-value" aria-hidden="true">' + (showValue ? formatCompactBRL(month.revenueCents).replace("R$ ", "") : "") + "</span>" +
      '<span class="month-column-track"><span class="month-column-bar" style="height:' + Math.max(2, Math.round((month.revenueCents / maxRevenue) * 100)) + '%"></span></span>' +
      '<span class="month-column-label" aria-hidden="true">' + month.monthLabel + "</span>" +
      '<span class="visually-hidden">' + escapeHtmlText(month.monthLabel + " de " + month.year + ": " + formatPriceCentsAsBRL(month.revenueCents) + ", " + pluralOrders(month.orderCount) +
        (month.isPartial ? ", mês ainda aberto" : "")) + "</span></li>";
  }).join("");
  function longMonthName(month) { return new Date(month.year, Number(month.monthKey.slice(5)) - 1, 1).toLocaleDateString("pt-BR", { month: "long" }); }
  var summaryParts = [];
  if (bestMonth) { summaryParts.push("Melhor mês: " + longMonthName(bestMonth) + ", " + formatCompactBRL(bestMonth.revenueCents) + "."); }
  if (lastClosed && lastClosed.changePercent !== null) {
    var lastClosedName = longMonthName(lastClosed);
    summaryParts.push(lastClosedName.charAt(0).toUpperCase() + lastClosedName.slice(1) + " fechou " +
      (lastClosed.changePercent === 0 ? "igual a " : Math.abs(lastClosed.changePercent) + "% " + (lastClosed.changePercent > 0 ? "acima de " : "abaixo de ")) +
      longMonthName(months[months.indexOf(lastClosed) - 1]) + ".");
  }
  var currentMonth = months[months.length - 1];
  summaryParts.push(longMonthName(currentMonth).charAt(0).toUpperCase() + longMonthName(currentMonth).slice(1) + " até hoje: " + formatCompactBRL(currentMonth.revenueCents) + ".");
  var tableHtml = '<details class="owner-table-view"><summary>Ver em tabela</summary><table class="owner-table"><thead><tr><th scope="col">Mês</th><th scope="col">Pedidos entregues</th>' +
    '<th scope="col">Valor</th><th scope="col">Contra o mês anterior</th></tr></thead><tbody>' + months.slice().reverse().map(function (month) {
      return "<tr><td>" + month.monthLabel + "/" + String(month.year).slice(2) + (month.isPartial ? " (até hoje)" : "") + "</td><td>" + month.orderCount + "</td><td>" +
        formatPriceCentsAsBRL(month.revenueCents) + "</td><td>" + (month.changePercent === null ? "–" : (month.changePercent > 0 ? "+" : "") + month.changePercent + "%") + "</td></tr>";
    }).join("") + "</tbody></table></details>";
  return '<section class="owner-card owner-months" aria-labelledby="owner-months-title"><h2 class="owner-card-title" id="owner-months-title">Últimos 12 meses</h2>' +
    '<p class="owner-lead">Valor dos pedidos entregues em cada mês. O mês de agora, listrado, ainda não fechou.</p>' +
    '<ol class="month-columns">' + columnsHtml + "</ol>" + '<p class="owner-lead month-columns-summary">' + escapeHtmlText(summaryParts.join(" ")) + "</p>" + tableHtml + "</section>";
}

/* ---------- tips, funnel, how people pay ---------- */

function buildOwnerTipsHtml(history) {
  var tips = buildOwnerTips(history, OWNER_DASHBOARD_PERIOD_DAYS, OWNER_PERIOD_OFFSET_DAYS);
  if (tips.length === 0) { return ""; }
  var tipIcons = { product: "🔎", best_day: "📈", quiet_day: "💡" };
  return '<section class="owner-card owner-tips" aria-labelledby="owner-tips-title"><h2 class="owner-card-title" id="owner-tips-title">Dicas para esta semana</h2><ul class="tip-list">' +
    tips.map(function (tip) { return '<li class="tip-row"><span class="tip-icon" aria-hidden="true">' + tipIcons[tip.tipKind] + "</span><span>" + escapeHtmlText(tip.tipText) + "</span></li>"; }).join("") +
    "</ul></section>";
}

function buildVisitFunnelHtml(history) {
  var funnelSteps = buildVisitFunnel(summarizeHistoryPeriod(history, OWNER_DASHBOARD_PERIOD_DAYS, OWNER_PERIOD_OFFSET_DAYS));
  var lastStep = funnelSteps[funnelSteps.length - 1];
  return '<section class="owner-card" aria-labelledby="owner-funnel-title"><h2 class="owner-card-title" id="owner-funnel-title">Da visita ao pedido</h2>' +
    '<ol class="funnel-list">' + funnelSteps.map(function (step, stepIndex) {
      return '<li class="funnel-step funnel-step-' + stepIndex + '">' +
        (step.keptFromPreviousPercent === null ? "" : '<span class="funnel-kept">' + step.keptFromPreviousPercent + "% seguiram</span>") +
        '<span class="funnel-label"><span>' + step.stepLabel + '</span><strong>' + step.stepCount.toLocaleString("pt-BR") + "</strong></span>" +
        '<span class="funnel-track"><span class="funnel-bar" style="width:' + Math.max(2, step.shareOfFirstPercent) + '%"></span></span></li>';
    }).join("") + "</ol>" +
    '<p class="owner-lead funnel-summary">' + lastStep.shareOfFirstPercent + "% de quem visitou a loja fez pedido.</p></section>";
}

function buildOrderMixHtml(history) {
  var orderMix = buildOrderMixForPeriod(history, OWNER_DASHBOARD_PERIOD_DAYS, OWNER_PERIOD_OFFSET_DAYS);
  function rowsHtml(rows) {
    return rows.map(function (row) {
      return '<li class="mix-row"><span class="mix-label">' + escapeHtmlText(row.label) + '</span><span class="mix-track"><span class="mix-bar" style="width:' + row.sharePercent + '%"></span></span>' +
        '<span class="mix-value">' + row.sharePercent + "%</span></li>";
    }).join("");
  }
  return '<section class="owner-card" aria-labelledby="owner-mix-title"><h2 class="owner-card-title" id="owner-mix-title">Como pagam e recebem</h2>' +
    '<h3 class="mix-heading">Pagamento</h3><ul class="mix-list">' + rowsHtml(orderMix.payments) + "</ul>" +
    '<h3 class="mix-heading">Entrega ou retirada</h3><ul class="mix-list">' + rowsHtml(orderMix.deliveryModes) + "</ul>" +
    '<p class="owner-lead">' + orderMix.orderTotal.toLocaleString("pt-BR") + " pedidos no período.</p></section>";
}

/* ---------- sales chart (columns) ---------- */

/* 90 days in daily columns would be hairlines: group them by week instead. */
function buildChartSeries(history, extraOffsetDays) {
  var dailySeries = buildDailySalesSeries(history, OWNER_DASHBOARD_PERIOD_DAYS, OWNER_PERIOD_OFFSET_DAYS + (extraOffsetDays || 0));
  if (OWNER_DASHBOARD_PERIOD_DAYS <= 31) {
    return { unitLabel: "dia", points: dailySeries.map(function (dayPoint) {
      return { label: dayPoint.dateLabel, longLabel: dayPoint.weekdayLabel + ", " + dayPoint.dateLabel, revenueCents: dayPoint.revenueCents, orderCount: dayPoint.orderCount };
    }) };
  }
  var weekPoints = [];
  for (var endIndex = dailySeries.length; endIndex > 0; endIndex -= 7) {
    var weekDays = dailySeries.slice(Math.max(0, endIndex - 7), endIndex);
    weekPoints.unshift({
      label: weekDays[0].dateLabel, longLabel: "Semana de " + weekDays[0].dateLabel + " a " + weekDays[weekDays.length - 1].dateLabel,
      revenueCents: weekDays.reduce(function (sum, dayPoint) { return sum + dayPoint.revenueCents; }, 0),
      orderCount: weekDays.reduce(function (sum, dayPoint) { return sum + dayPoint.orderCount; }, 0)
    });
  }
  return { unitLabel: "semana", points: weekPoints };
}

/* Bug 10/12 (Dona Lurdes): going back 30 days put a Wednesday against a closed Monday. The shift is rounded up to
   whole weeks, so every column is compared with the same weekday. */
function computePreviousPeriodOffsetDays(periodDays) { return Math.ceil(periodDays / 7) * 7; }

/* Pro: the period right before, same length, laid behind each column so the owner sees "more or less than before". */
function buildChartSeriesForAccess(history, access) {
  var chartSeries = buildChartSeries(history, 0);
  if (!access.comparePreviousPeriod) { return chartSeries; }
  var previousSeries = buildChartSeries(history, computePreviousPeriodOffsetDays(OWNER_DASHBOARD_PERIOD_DAYS));
  if (previousSeries.points.length !== chartSeries.points.length) { return chartSeries; }
  chartSeries.previousPoints = previousSeries.points;
  return chartSeries;
}

function buildSalesChartTableHtml(chartSeries) {
  var previousPoints = chartSeries.previousPoints;
  return '<details class="owner-table-view"><summary>Ver em tabela</summary><table class="owner-table"><thead><tr><th scope="col">' +
    (chartSeries.unitLabel === "dia" ? "Dia" : "Semana") + '</th><th scope="col">Pedidos entregues</th><th scope="col">Valor</th>' +
    (previousPoints ? '<th scope="col">Período anterior</th>' : "") + "</tr></thead><tbody>" +
    chartSeries.points.map(function (point, pointIndex) {
      return "<tr><td>" + escapeHtmlText(point.longLabel) + "</td><td>" + point.orderCount + "</td><td>" + formatPriceCentsAsBRL(point.revenueCents) + "</td>" +
        (previousPoints ? "<td>" + formatPriceCentsAsBRL(previousPoints[pointIndex].revenueCents) + "</td>" : "") + "</tr>";
    }).join("") + "</tbody></table></details>";
}

function buildChartLegendHtml(chartSeries) {
  if (!chartSeries.previousPoints) { return ""; }
  return '<p class="chart-legend"><span class="chart-legend-item"><span class="chart-legend-swatch is-current" aria-hidden="true"></span>Este período</span>' +
    '<span class="chart-legend-item"><span class="chart-legend-swatch is-previous" aria-hidden="true"></span>' + computePreviousPeriodOffsetDays(OWNER_DASHBOARD_PERIOD_DAYS) + " dias antes, mesmo dia da semana</span></p>";
}

function drawSalesChart(chartElement, chartSeries) {
  var points = chartSeries.points;
  var chartWidth = Math.max(260, chartElement.clientWidth || 320);
  var chartHeight = 190;
  var plotLeft = 58, plotRight = 8, plotTop = 22, plotBottom = 26;
  var plotWidth = chartWidth - plotLeft - plotRight;
  var plotHeight = chartHeight - plotTop - plotBottom;
  var previousPoints = chartSeries.previousPoints || null;
  var maxReais = Math.max.apply(null, points.concat(previousPoints || []).map(function (point) { return point.revenueCents / 100; }).concat([1]));
  var ticks = buildNiceAxisTicks(maxReais);
  var axisMax = ticks[ticks.length - 1];
  var slotWidth = plotWidth / points.length;
  var barWidth = Math.max(3, Math.min(24, slotWidth - 2));
  function yFor(reais) { return plotTop + plotHeight - (reais / axisMax) * plotHeight; }

  var gridHtml = ticks.map(function (tickValue) {
    var tickY = yFor(tickValue);
    return '<line class="chart-grid" x1="' + plotLeft + '" x2="' + (chartWidth - plotRight) + '" y1="' + tickY + '" y2="' + tickY + '"></line>' +
      '<text class="chart-tick" x="' + (plotLeft - 8) + '" y="' + (tickY + 4) + '" text-anchor="end">' + formatCompactBRL(tickValue * 100) + "</text>";
  }).join("");
  var maxIndex = 0;
  points.forEach(function (point, pointIndex) { if (point.revenueCents > points[maxIndex].revenueCents) { maxIndex = pointIndex; } });
  var barsHtml = points.map(function (point, pointIndex) {
    var barX = plotLeft + pointIndex * slotWidth + (slotWidth - barWidth) / 2;
    var barTop = yFor(point.revenueCents / 100);
    var barHeight = plotTop + plotHeight - barTop;
    var radius = Math.min(4, barWidth / 2, barHeight);
    var barPath = barHeight <= 0 ? "" : "M" + barX + "," + (plotTop + plotHeight) + "V" + (barTop + radius) +
      "Q" + barX + "," + barTop + " " + (barX + radius) + "," + barTop + "H" + (barX + barWidth - radius) +
      "Q" + (barX + barWidth) + "," + barTop + " " + (barX + barWidth) + "," + (barTop + radius) + "V" + (plotTop + plotHeight) + "Z";
    return '<path class="chart-bar" data-point-index="' + pointIndex + '" d="' + barPath + '"></path>';
  }).join("");
  /* Previous period: a lighter, wider column behind each one, no rounded top, so the current one stays the figure. */
  var previousBarsHtml = previousPoints ? previousPoints.map(function (point, pointIndex) {
    var ghostWidth = Math.min(slotWidth - 1, barWidth + 6);
    var ghostX = plotLeft + pointIndex * slotWidth + (slotWidth - ghostWidth) / 2;
    var ghostTop = yFor(point.revenueCents / 100);
    var ghostHeight = plotTop + plotHeight - ghostTop;
    return ghostHeight <= 0 ? "" : '<rect class="chart-bar-previous" x="' + ghostX + '" y="' + ghostTop + '" width="' + ghostWidth + '" height="' + ghostHeight + '"></rect>';
  }).join("") : "";
  var labelEvery = Math.ceil(points.length / 5);
  var xLabelsHtml = points.map(function (point, pointIndex) {
    var isLast = pointIndex === points.length - 1;
    /* Bug 10/12: with 30 days, "4 dez" sat on top of "ontem"; a label too close to the last one is left out. */
    if (!isLast && (pointIndex % labelEvery !== 0 || points.length - 1 - pointIndex < labelEvery)) { return ""; }
    var labelX = plotLeft + pointIndex * slotWidth + slotWidth / 2;
    return '<text class="chart-tick" x="' + labelX + '" y="' + (chartHeight - 6) + '" text-anchor="' + (isLast ? "end" : "middle") + '">' +
      (isLast && chartSeries.unitLabel === "dia" ? "ontem" : escapeHtmlText(point.label)) + "</text>";
  }).join("");
  var maxPoint = points[maxIndex];
  var maxLabelX = Math.min(chartWidth - plotRight, Math.max(plotLeft + 20, plotLeft + maxIndex * slotWidth + slotWidth / 2));
  var maxLabelHtml = maxPoint.revenueCents > 0 ? '<text class="chart-value-label" x="' + maxLabelX + '" y="' + (yFor(maxPoint.revenueCents / 100) - 7) +
    '" text-anchor="middle">' + formatCompactBRL(maxPoint.revenueCents) + "</text>" : "";

  chartElement.innerHTML = '<svg class="owner-chart-svg" width="' + chartWidth + '" height="' + chartHeight + '" viewBox="0 0 ' + chartWidth + " " + chartHeight + '"' +
    ' tabindex="0" role="img" aria-label="Valor dos pedidos entregues por ' + chartSeries.unitLabel + '. Use as setas para ouvir cada ' + chartSeries.unitLabel + '. A maior foi ' +
    escapeHtmlText(maxPoint.longLabel) + ", " + formatPriceCentsAsBRL(maxPoint.revenueCents) + '.">' +
    gridHtml + previousBarsHtml + barsHtml + maxLabelHtml + xLabelsHtml +
    '<rect class="chart-hit" x="' + plotLeft + '" y="' + plotTop + '" width="' + plotWidth + '" height="' + (plotHeight + plotBottom) + '"></rect></svg>' +
    '<div class="chart-tooltip" role="status" aria-live="polite" hidden></div>';

  var svgElement = chartElement.querySelector("svg");
  var tooltipElement = chartElement.querySelector(".chart-tooltip");
  var activeIndex = -1;
  function showPoint(pointIndex) {
    activeIndex = Math.max(0, Math.min(points.length - 1, pointIndex));
    var point = points[activeIndex];
    chartElement.querySelectorAll(".chart-bar").forEach(function (barElement) {
      barElement.classList.toggle("is-dimmed", Number(barElement.getAttribute("data-point-index")) !== activeIndex);
    });
    tooltipElement.hidden = false;
    tooltipElement.innerHTML = "<strong>" + escapeHtmlText(point.longLabel) + "</strong><span>" + formatPriceCentsAsBRL(point.revenueCents) + "</span><span>" +
      point.orderCount + (point.orderCount === 1 ? " pedido" : " pedidos") + "</span>" +
      (previousPoints ? '<span class="chart-tooltip-previous">Antes: ' + formatPriceCentsAsBRL(previousPoints[activeIndex].revenueCents) + "</span>" : "");
    var centerX = plotLeft + activeIndex * slotWidth + slotWidth / 2;
    var tooltipWidth = tooltipElement.offsetWidth || 140;
    tooltipElement.style.left = Math.max(0, Math.min(chartWidth - tooltipWidth, centerX - tooltipWidth / 2)) + "px";
  }
  function hidePoint() {
    activeIndex = -1;
    tooltipElement.hidden = true;
    chartElement.querySelectorAll(".chart-bar").forEach(function (barElement) { barElement.classList.remove("is-dimmed"); });
  }
  svgElement.addEventListener("pointermove", function (pointerEvent) {
    var svgBox = svgElement.getBoundingClientRect();
    var pointerX = (pointerEvent.clientX - svgBox.left) * (chartWidth / svgBox.width);
    if (pointerX < plotLeft) { return; }
    showPoint(Math.floor((pointerX - plotLeft) / slotWidth));
  });
  svgElement.addEventListener("pointerleave", hidePoint);
  svgElement.addEventListener("blur", hidePoint);
  svgElement.addEventListener("keydown", function (keyEvent) {
    var moveBy = { ArrowRight: 1, ArrowLeft: -1 }[keyEvent.key];
    if (keyEvent.key === "Home") { keyEvent.preventDefault(); showPoint(0); return; }
    if (keyEvent.key === "End") { keyEvent.preventDefault(); showPoint(points.length - 1); return; }
    if (keyEvent.key === "Escape") { hidePoint(); return; }
    if (!moveBy) { return; }
    keyEvent.preventDefault();
    showPoint(activeIndex === -1 ? points.length - 1 : activeIndex + moveBy);
  });
}

/* ---------- products ---------- */

function buildProductRankingHtml(history, access) {
  var productRows = rankProductsForPeriod(history, OWNER_DASHBOARD_PERIOD_DAYS, OWNER_PERIOD_OFFSET_DAYS).slice(0, 8);
  var maxClicks = Math.max.apply(null, productRows.map(function (productRow) { return productRow.clickCount; }).concat([1]));
  return '<ol class="product-rank">' + productRows.map(function (productRow) {
    var barShare = Math.round((productRow.clickCount / maxClicks) * 100);
    var detailParts = [productRow.unitsSold + (productRow.unitsSold === 1 ? " vendido" : " vendidos"), formatPriceCentsAsBRL(productRow.revenueCents)];
    if (access.canSeeReports && productRow.conversionPercent !== null) { detailParts.push(productRow.conversionPercent + "% das olhadas viraram pedido"); }
    return '<li class="product-rank-row"><span class="product-rank-emoji" aria-hidden="true">' + escapeHtmlText(productRow.productEmoji) + "</span>" +
      '<span class="product-rank-body"><span class="product-rank-name">' + escapeHtmlText(productRow.productName) + "</span>" +
      '<span class="product-rank-track"><span class="product-rank-bar" style="width:' + barShare + '%"></span>' +
      '<span class="product-rank-value">' + productRow.clickCount.toLocaleString("pt-BR") + " cliques</span></span>" +
      '<span class="product-rank-detail">' + detailParts.join(", ") + "</span></span></li>";
  }).join("") + "</ol>";
}

/* ---------- busy hours (Pro) ---------- */

function buildPeakHoursHtml(history) {
  /* A week is too few orders to show a pattern: the grid looks at least 4 weeks back. */
  var peakDays = Math.max(28, OWNER_DASHBOARD_PERIOD_DAYS);
  var peakGrid = buildPeakHoursGrid(history, peakDays, OWNER_PERIOD_OFFSET_DAYS);
  if (peakGrid.hours.length === 0) { return '<p class="muted-text owner-pad">Sem pedidos neste período.</p>'; }
  /* Five ordered steps of the accent over the card; empty cells stay a quiet track. */
  function stepFor(orderCount) { return orderCount === 0 ? 0 : Math.min(5, Math.ceil((orderCount / peakGrid.maxCount) * 5)); }
  var headHtml = "<tr><th scope=\"col\"><span class=\"visually-hidden\">Dia</span></th>" + peakGrid.hours.map(function (hour) {
    return '<th scope="col" class="heat-hour">' + (hour % 2 === 0 ? hour + "h" : '<span class="visually-hidden">' + hour + "h</span>") + "</th>";
  }).join("") + "</tr>";
  var bodyHtml = peakGrid.rows.map(function (row) {
    return '<tr><th scope="row" class="heat-day">' + row.weekdayLabel + "</th>" + row.cells.map(function (cell) {
      var cellText = row.weekdayLabel + " " + cell.hour + "h: " + cell.orderCount + (cell.orderCount === 1 ? " pedido" : " pedidos");
      return '<td class="heat-cell heat-step-' + stepFor(cell.orderCount) + '" title="' + cellText + '"><span class="visually-hidden">' + cellText + "</span></td>";
    }).join("") + "</tr>";
  }).join("");
  var peakText = peakGrid.peakCell ? "Mais movimento: " + peakGrid.peakCell.weekdayLabel.toLowerCase() + " às " + peakGrid.peakCell.hour + "h (" +
    peakGrid.peakCell.orderCount + " pedidos nesse horário nas últimas " + Math.round(peakDays / 7) + " semanas). Bom horário para ter mais gente no balcão." : "";
  return '<p class="owner-lead">' + escapeHtmlText(peakText) + "</p>" +
    '<div class="heat-scroll"><table class="heat-table"><caption class="visually-hidden">Pedidos por dia da semana e hora</caption><thead>' + headHtml + "</thead><tbody>" + bodyHtml + "</tbody></table></div>" +
    '<div class="heat-legend" aria-hidden="true"><span>menos</span>' + [1, 2, 3, 4, 5].map(function (step) { return '<span class="heat-cell heat-step-' + step + '"></span>'; }).join("") + "<span>mais</span></div>";
}

/* ---------- order history ---------- */

function buildOrderRowHtml(order) {
  var placedLabel = new Date(order.placedAtMs).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) + " " + formatClockTime(order.placedAtMs);
  var itemLinesHtml = order.items.map(function (orderItem) {
    return "<li><span>" + orderItem.quantity + "× " + escapeHtmlText(orderItem.productName) + "</span><span>" + formatPriceCentsAsBRL(orderItem.quantity * orderItem.unitPriceCents) + "</span></li>";
  }).join("") + (order.deliveryFeeCents ? "<li><span>Taxa de entrega</span><span>" + formatPriceCentsAsBRL(order.deliveryFeeCents) + "</span></li>" : "");
  return '<li class="history-item"><details class="history-details"><summary class="history-row">' +
    '<span class="history-when">' + escapeHtmlText(placedLabel) + '</span><span class="history-main"><span class="history-items">' + escapeHtmlText(summarizeOrderItems(order)) + "</span>" +
    '<span class="history-meta">' + escapeHtmlText(order.orderCode) + ", " + (order.deliveryMode === "delivery" ? "entrega" : "retirada") + ", " + escapeHtmlText(order.paymentMethodName) +
    (order.isLocalTest ? ' <span class="test-tag">seu teste</span>' : "") + "</span></span>" +
    '<span class="history-total">' + formatPriceCentsAsBRL(order.totalCents) + "</span></summary>" +
    '<div class="history-receipt"><ul class="history-lines">' + itemLinesHtml + '</ul><p class="history-receipt-total"><span>Total</span><span>' + formatPriceCentsAsBRL(order.totalCents) + "</span></p>" +
    '<p class="history-receipt-note">Pago com ' + escapeHtmlText(order.paymentMethodName) + ", " + (order.deliveryMode === "delivery" ? "para entrega" : "retirada no balcão") + ".</p></div></details></li>";
}

function buildHistoryListHtml(history, access) {
  if (!access.canSeeTrends) {
    var recentOrders = listOrderHistory(history, { maxDays: access.historyDays, pageSize: access.recentOrderLimit }).orders;
    return '<ol class="history-list">' + recentOrders.map(buildOrderRowHtml).join("") + "</ol>" +
      (arePlanScreensArchived() ? '<p class="owner-lock-note">Aqui aparecem os 5 últimos pedidos.</p>' :
      '<p class="owner-lock-note">No Grátis aparecem os 5 últimos pedidos. O histórico completo, com busca, vem no Plus. <a href="#/planos">Comparar planos</a></p>');
  }
  var historyResult = listOrderHistory(history, { searchText: OWNER_DASHBOARD_HISTORY_STATE.searchText, pageSize: OWNER_DASHBOARD_HISTORY_STATE.shownCount });
  var countText = historyResult.totalCount.toLocaleString("pt-BR") + (historyResult.totalCount === 1 ? " pedido" : " pedidos") +
    (OWNER_DASHBOARD_HISTORY_STATE.searchText ? " com “" + OWNER_DASHBOARD_HISTORY_STATE.searchText + "”" : " nos últimos 12 meses");
  var listHtml = historyResult.orders.length ? '<ol class="history-list">' + historyResult.orders.map(buildOrderRowHtml).join("") + "</ol>"
    : '<div class="owner-empty"><p class="owner-empty-title">Nenhum pedido com “' + escapeHtmlText(OWNER_DASHBOARD_HISTORY_STATE.searchText) + '”</p>' +
      '<p class="muted-text">Tente o nome de um produto, “entrega” ou “Pix”.</p><button type="button" class="ghost-button" data-clear-history-search>Limpar busca</button></div>';
  var moreHtml = historyResult.totalCount > historyResult.orders.length ? '<button type="button" class="ghost-button history-more" id="history-more-button">Mostrar mais pedidos</button>' : "";
  return '<p class="muted-text owner-pad" id="history-count" aria-live="polite">' + escapeHtmlText(countText) + "</p>" + listHtml + moreHtml;
}

/* One tap filters: how the order came and how it was paid, plus the store's best seller. */
function buildHistoryQuickFilters(business) {
  var filters = [];
  if (business.deliveryAvailable !== false) { filters.push("Entrega"); }
  if (business.pickupAvailable) { filters.push("Retirada"); }
  return filters.concat(business.paymentMethods || []).slice(0, 6);
}

/* The one entrance moment: the cash tape total counts up from zero when the dashboard opens (not on every re-render). */
function countUpCashTapeTotal(screenRootElement, totalCents) {
  var totalElement = screenRootElement.querySelector(".tape-total");
  if (!totalElement || totalCents <= 0 || readPrefersReducedMotion() || typeof window.requestAnimationFrame !== "function") { return; }
  var startedAt = null;
  var durationMs = 700;
  /* Only the visible copy counts; screen readers read the final value from the hidden copy. */
  function step(frameTime) {
    if (startedAt === null) { startedAt = frameTime; }
    var progress = Math.min(1, (frameTime - startedAt) / durationMs);
    var eased = 1 - Math.pow(1 - progress, 3);
    totalElement.firstChild.textContent = formatPriceCentsAsBRL(Math.round((totalCents * eased) / 100) * 100);
    if (progress < 1) { window.requestAnimationFrame(step); return; }
    totalElement.firstChild.textContent = formatPriceCentsAsBRL(totalCents);
  }
  window.requestAnimationFrame(step);
}

function downloadOrdersCsv(business, history) {
  var csvText = buildOrdersCsvText(listOrderHistory(history, { searchText: OWNER_DASHBOARD_HISTORY_STATE.searchText, pageSize: 100000 }).allOrders);
  var csvBlob = new Blob(["﻿" + csvText], { type: "text/csv;charset=utf-8" }); /* BOM: Excel reads the accents right */
  var linkElement = document.createElement("a");
  linkElement.href = URL.createObjectURL(csvBlob);
  linkElement.download = "pedidos-" + business.businessSlug + ".csv";
  document.body.appendChild(linkElement);
  linkElement.click();
  window.setTimeout(function () { URL.revokeObjectURL(linkElement.href); linkElement.remove(); }, 1000);
  showToastMessage("Planilha baixada.");
}

/* ---------- screen ---------- */

function buildLockedSectionHtml(titleText, bodyText, planLabel) {
  if (arePlanScreensArchived()) { return ""; } /* plan screens archived: no locked teaser that points nowhere */
  return '<div class="owner-locked"><span class="owner-locked-icon" aria-hidden="true">🔒</span><div><p class="owner-locked-title">' + escapeHtmlText(titleText) +
    '</p><p class="owner-locked-body">' + escapeHtmlText(bodyText) + ' <a href="#/planos">Ver o plano ' + planLabel + "</a></p></div></div>";
}

function buildOwnerHeaderHtml(business) {
  var businessOptions = DEMO_FOOD_BUSINESSES.map(function (foodBusiness) {
    return '<option value="' + escapeHtmlText(foodBusiness.businessSlug) + '"' + (foodBusiness.businessSlug === business.businessSlug ? " selected" : "") + ">" +
      escapeHtmlText(foodBusiness.businessName) + "</option>";
  }).join("");
  var currentPlan = resolveMerchantPlan(business).planName;
  var planOptions = MERCHANT_PLAN_ORDER.map(function (planName) {
    return '<option value="' + planName + '"' + (planName === currentPlan ? " selected" : "") + ">" + MERCHANT_PLAN_LABELS[planName] + "</option>";
  }).join("");
  return '<div class="screen-header"><a class="back-button" href="#/" aria-label="Voltar">←</a><h1 class="screen-title">Painel do dono</h1></div>' +
    buildOwnerAreaTabsHtml("sales", business.businessSlug) +
    '<div class="owner-pickers"><div class="field-group"><label class="field-label" for="owner-business-select">Loja (exemplo)</label>' +
    '<select id="owner-business-select" class="field-select">' + businessOptions + "</select></div>" +
    '<div class="field-group plan-view-switch"><label class="field-label" for="owner-plan-select">Ver como plano</label>' +
    '<select id="owner-plan-select" class="field-select">' + planOptions + "</select></div></div>";
}

/* A pharmacy has no sales dashboard yet (pharmacies stay a showcase only); say so instead of showing another shop. */
function buildShopWithoutDashboardHtml(business) {
  return '<div class="screen-header"><a class="back-button" href="#/loja/' + encodeURIComponent(business.businessSlug) + '" aria-label="Voltar">←</a>' +
    '<h1 class="screen-title">Painel do dono</h1></div>' +
    '<div class="empty-state"><div class="empty-state-emoji" aria-hidden="true">📊</div>' +
    '<p class="owner-no-dashboard-title"><strong>' + escapeHtmlText(business.businessName) + "</strong> ainda não tem painel de pedidos.</p>" +
    "<p>No protótipo, o painel é só para lanchonetes, doces, sorveterias e restaurantes. Farmácias, salões, oficinas e lojas de varejo ficam só como vitrine por enquanto (salão, oficina e varejo recebem horário, orçamento e perguntas direto no WhatsApp).</p></div>" +
    '<a class="primary-button empty-state-action" href="#/dono/' + encodeURIComponent(DEMO_FOOD_BUSINESSES[0].businessSlug) + '">Ver o painel de exemplo</a>';
}

function renderOwnerDashboardScreen(screenRootElement, routeParam, isRerender) {
  var routeResult = resolveOwnerDashboardRoute(routeParam,
    DEMO_FOOD_BUSINESSES.map(function (foodBusiness) { return foodBusiness.businessSlug; }),
    getAllDemoBusinesses().map(function (anyBusiness) { return anyBusiness.businessSlug; }));
  if (routeResult.code === "ERROR_SHOP_WITHOUT_DASHBOARD") {
    screenRootElement.innerHTML = buildShopWithoutDashboardHtml(findDemoBusinessBySlug(routeResult.businessSlug));
    return;
  }
  var routeBusiness = routeParam ? DEMO_FOOD_BUSINESSES.filter(function (foodBusiness) { return foodBusiness.businessSlug === routeParam; })[0] : null;
  var business = routeBusiness || findDemoBusinessBySlug(MERCHANT_PANEL_BUSINESS_SLUG) || DEMO_FOOD_BUSINESSES[0];
  if (!Array.isArray(business.menuSections)) { business = DEMO_FOOD_BUSINESSES[0]; }
  MERCHANT_PANEL_BUSINESS_SLUG = business.businessSlug;
  var access = resolveDashboardAccess(business);
  if (access.periodOptions.indexOf(OWNER_DASHBOARD_PERIOD_DAYS) === -1) { OWNER_DASHBOARD_PERIOD_DAYS = access.periodOptions[0]; }
  var referenceDate = new Date();
  var history = mergeLocalActivityIntoHistory(generateDemoSalesHistory(business, referenceDate), loadMerchantActivityEvents());
  var nextPlanLabel = access.canSeeTrends ? MERCHANT_PLAN_LABELS.pro : MERCHANT_PLAN_LABELS.plus;

  var chartSeries = access.historyChart === "period_chart" ? buildChartSeriesForAccess(history, access) : null;
  var weekColumnsHtml = access.historyChart === "week_columns" ? buildWeekColumnsHtml(history) : "";
  var trendsHtml = access.canSeeTrends
    ? '<section class="owner-card owner-chart-card" aria-labelledby="owner-chart-title"><h2 class="owner-card-title" id="owner-chart-title">Pedidos entregues por ' +
      (OWNER_DASHBOARD_PERIOD_DAYS > 31 ? "semana" : "dia") + '</h2><div class="owner-chart" id="owner-sales-chart"></div>' + buildChartLegendHtml(chartSeries) + buildSalesChartTableHtml(chartSeries) + "</section>" +
      '<section class="owner-card" aria-labelledby="owner-products-title"><h2 class="owner-card-title" id="owner-products-title">Produtos mais vistos</h2>' +
      '<p class="owner-lead">Cada clique é alguém que abriu o produto no cardápio.</p>' + buildProductRankingHtml(history, access) + "</section>" +
      '<div class="owner-pair">' + buildVisitFunnelHtml(history) + buildOrderMixHtml(history) + "</div>"
    : arePlanScreensArchived() ? "" : '<section class="owner-card">' + buildLockedSectionHtml("Gráfico de 30 e 90 dias e cliques por produto", "Veja quais produtos o povo mais olha e quantos pedidos entregou em cada dia do mês.", MERCHANT_PLAN_LABELS.plus) + "</section>";
  var monthlyHtml = access.monthlyHistoryMonths > 0 ? buildMonthlyHistoryHtml(history, referenceDate, access.monthlyHistoryMonths) : "";
  var reportsHtml = access.canSeeReports
    ? monthlyHtml + '<section class="owner-card" aria-labelledby="owner-peak-title"><h2 class="owner-card-title" id="owner-peak-title">Horário de movimento</h2>' + buildPeakHoursHtml(history) + "</section>"
    : arePlanScreensArchived() ? "" : '<section class="owner-card">' + buildLockedSectionHtml("Últimos 12 meses, horário de movimento e comparação", "Veja mês a mês o que foi entregue, o dia e a hora que mais chegam pedidos, e o período anterior atrás de cada coluna.", MERCHANT_PLAN_LABELS.pro) + "</section>";
  var csvButtonHtml = access.canSeeReports ? '<button type="button" class="ghost-button" id="owner-csv-button">Baixar planilha</button>' : "";
  var searchHtml = access.canSeeTrends ? '<div class="field-group history-search"><label class="field-label" for="history-search-input">Buscar no histórico</label>' +
    '<input id="history-search-input" class="field-input" type="search" autocomplete="off" placeholder="Produto, código, Pix, entrega…" value="' + escapeHtmlText(OWNER_DASHBOARD_HISTORY_STATE.searchText) + '"></div>' +
    '<div class="history-chips" role="group" aria-label="Filtros rápidos">' + buildHistoryQuickFilters(business).map(function (filterText) {
      return '<button type="button" class="history-chip" data-history-filter="' + escapeHtmlText(filterText) + '" aria-pressed="' +
        (OWNER_DASHBOARD_HISTORY_STATE.searchText.toLocaleLowerCase("pt-BR") === filterText.toLocaleLowerCase("pt-BR")) + '">' + escapeHtmlText(filterText) + "</button>";
    }).join("") + "</div>" : "";

  screenRootElement.innerHTML = '<div class="owner-dashboard">' + buildOwnerHeaderHtml(business) +
    '<div class="owner-grid">' +
    '<div class="owner-col-today">' + buildOwnerInboxHtml(business) + buildOwnerCommunityCardHtml(business) + buildCashTapeHtml(business, history, referenceDate) +
    (access.canSetWeekGoal ? buildWeekGoalHtml(business, history, referenceDate) : "") + (access.canSeeTrends ? buildMonthGoalHtml(business, history, referenceDate) : "") +
    (access.canSeeReports ? buildOwnerTipsHtml(history) : "") + "</div>" +
    '<div class="owner-col-period"><div class="owner-period-head"><div><h2 class="owner-section-title">Últimos ' + OWNER_DASHBOARD_PERIOD_DAYS + ' dias</h2><p class="owner-period-hint">até ontem, dia fechado</p></div>' + buildPeriodSwitchHtml(access) + "</div>" +
    buildPeriodTilesHtml(history, access) + weekColumnsHtml + trendsHtml + "</div>" +
    '<div class="owner-col-wide">' + reportsHtml +
    '<section class="owner-card" aria-labelledby="owner-history-title"><div class="owner-card-head"><h2 class="owner-card-title" id="owner-history-title">Histórico de pedidos</h2>' + csvButtonHtml + "</div>" +
    searchHtml + '<div id="owner-history-list">' + buildHistoryListHtml(history, access) + "</div></section></div>" +
    "</div>" +
    '<div class="demo-footer-note">Demonstração: os números são inventados para esta loja fictícia, sempre os mesmos para cada dia. ' +
    "Os produtos que você abrir e os pedidos que gerar neste aparelho entram marcados como “seu teste”, sem nome, telefone ou endereço. Os pedidos pelo app ficam só neste aparelho e somem em 2 dias." +
    '<br><button type="button" class="link-button" id="owner-clear-tests">Apagar meus testes desta loja</button></div></div>';
  if (!access.canSeeTrends && !arePlanScreensArchived()) {
    screenRootElement.querySelector(".owner-col-period").insertAdjacentHTML("beforeend", '<p class="owner-lock-note">Seu plano: ' + MERCHANT_PLAN_LABELS[access.planName] +
      ". O " + nextPlanLabel + " mostra 30 e 90 dias, visitas e cliques. <a href=\"#/planos\">Comparar planos</a></p>");
  }

  if (!isRerender) {
    countUpCashTapeTotal(screenRootElement, summarizeHistoryPeriod(history, 1, 0).revenueCents);
    screenRootElement.querySelector(".cash-tape").classList.add("is-printing");
  }
  var chartElement = document.getElementById("owner-sales-chart");
  if (chartElement && chartSeries) {
    drawSalesChart(chartElement, chartSeries);
    var lastChartWidth = chartElement.clientWidth;
    var resizeHandler = function () {
      if (Math.abs(chartElement.clientWidth - lastChartWidth) < 8) { return; }
      lastChartWidth = chartElement.clientWidth;
      drawSalesChart(chartElement, chartSeries);
    };
    window.addEventListener("resize", resizeHandler);
    registerRouteCleanup(function () { window.removeEventListener("resize", resizeHandler); });
  }

  wireOwnerInbox(business);
  if (!isRerender) { watchAppOrdersFromOtherTabs(function () { refreshOwnerInbox(business); }); }
  document.getElementById("owner-business-select").addEventListener("change", function (changeEvent) {
    MERCHANT_PANEL_BUSINESS_SLUG = changeEvent.target.value;
    OWNER_DASHBOARD_HISTORY_STATE = { searchText: "", shownCount: 15 };
    window.location.hash = "#/dono/" + encodeURIComponent(changeEvent.target.value);
  });
  document.getElementById("owner-plan-select").addEventListener("change", function (changeEvent) {
    var switchResult = setMerchantPlanInBusiness(findDemoBusinessBySlug(MERCHANT_PANEL_BUSINESS_SLUG), changeEvent.target.value);
    if (switchResult.code !== "SUCCESS_PLAN_UPDATED") { showToastMessage("Não deu para trocar o plano."); return; }
    replaceDemoFoodBusiness(switchResult.business);
    renderOwnerDashboardScreen(screenRootElement, MERCHANT_PANEL_BUSINESS_SLUG, true);
    document.getElementById("owner-plan-select").focus();
    showToastMessage("Pronto: o painel agora mostra o que o plano " + MERCHANT_PLAN_LABELS[changeEvent.target.value] + " vê.");
  });
  var periodButtons = Array.prototype.slice.call(screenRootElement.querySelectorAll("[data-period-days]"));
  periodButtons.forEach(function (periodButton, buttonIndex) {
    periodButton.addEventListener("click", function () {
      OWNER_DASHBOARD_PERIOD_DAYS = Number(periodButton.getAttribute("data-period-days"));
      renderOwnerDashboardScreen(screenRootElement, MERCHANT_PANEL_BUSINESS_SLUG, true);
      var chosenButton = screenRootElement.querySelector('[data-period-days="' + OWNER_DASHBOARD_PERIOD_DAYS + '"]');
      if (chosenButton) { chosenButton.focus(); }
    });
    periodButton.addEventListener("keydown", function (keyEvent) {
      var moveBy = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[keyEvent.key];
      if (!moveBy) { return; }
      keyEvent.preventDefault();
      periodButtons[(buttonIndex + moveBy + periodButtons.length) % periodButtons.length].click();
    });
  });
  function refreshHistoryList() {
    document.getElementById("owner-history-list").innerHTML = buildHistoryListHtml(history, access);
    attachHistoryMoreButton();
    var clearButton = screenRootElement.querySelector("[data-clear-history-search]");
    if (clearButton) { clearButton.addEventListener("click", function () { applyHistorySearch(""); document.getElementById("history-search-input").focus(); }); }
    screenRootElement.querySelectorAll("[data-history-filter]").forEach(function (chipButton) {
      chipButton.setAttribute("aria-pressed", String(OWNER_DASHBOARD_HISTORY_STATE.searchText.toLocaleLowerCase("pt-BR") === chipButton.getAttribute("data-history-filter").toLocaleLowerCase("pt-BR")));
    });
  }
  function applyHistorySearch(searchText) {
    OWNER_DASHBOARD_HISTORY_STATE.searchText = searchText;
    OWNER_DASHBOARD_HISTORY_STATE.shownCount = 15;
    var searchField = document.getElementById("history-search-input");
    if (searchField && searchField.value !== searchText) { searchField.value = searchText; }
    refreshHistoryList();
  }
  screenRootElement.querySelectorAll("[data-history-filter]").forEach(function (chipButton) {
    chipButton.addEventListener("click", function () {
      var filterText = chipButton.getAttribute("data-history-filter");
      applyHistorySearch(chipButton.getAttribute("aria-pressed") === "true" ? "" : filterText);
    });
  });
  function attachHistoryMoreButton() {
    var moreButton = document.getElementById("history-more-button");
    if (!moreButton) { return; }
    moreButton.addEventListener("click", function () {
      var firstNewIndex = OWNER_DASHBOARD_HISTORY_STATE.shownCount;
      OWNER_DASHBOARD_HISTORY_STATE.shownCount += 30;
      refreshHistoryList();
      var newRow = screenRootElement.querySelectorAll(".history-row")[firstNewIndex];
      if (newRow) { newRow.focus(); } /* each row is a <summary>, focusable on its own */
    });
  }
  attachHistoryMoreButton();
  var searchInput = document.getElementById("history-search-input");
  if (searchInput) {
    searchInput.addEventListener("input", function () { applyHistorySearch(searchInput.value); });
  }
  var goalForm = document.getElementById("owner-goal-form");
  if (goalForm) {
    goalForm.addEventListener("submit", function (submitEvent) {
      submitEvent.preventDefault();
      var goalInput = document.getElementById("owner-goal-input");
      var parseResult = parseGoalInputToCents(goalInput.value);
      var errorElement = document.getElementById("owner-goal-error");
      if (parseResult.code !== "SUCCESS_GOAL_PARSED") {
        errorElement.textContent = "Escreva a meta em reais, por exemplo 8.500 ou 8500,00.";
        errorElement.classList.add("error-visible");
        goalInput.setAttribute("aria-invalid", "true");
        goalInput.focus();
        return;
      }
      saveOwnerMonthGoal(business.businessSlug, parseResult.goalCents);
      renderOwnerDashboardScreen(screenRootElement, business.businessSlug, true);
      showToastMessage("Meta salva: " + formatPriceCentsAsBRL(parseResult.goalCents) + " neste mês.");
    });
  }
  var weekGoalForm = document.getElementById("owner-week-goal-form");
  if (weekGoalForm) {
    weekGoalForm.addEventListener("submit", function (submitEvent) {
      submitEvent.preventDefault();
      var weekGoalInput = document.getElementById("owner-week-goal-input");
      var weekParse = parseWeekGoalInput(weekGoalInput.value);
      var weekErrorElement = document.getElementById("owner-week-goal-error");
      if (weekParse.code !== "SUCCESS_WEEK_GOAL_PARSED") {
        weekErrorElement.textContent = "Escreva quantos pedidos, só o número. Por exemplo: 40.";
        weekErrorElement.classList.add("error-visible");
        weekGoalInput.setAttribute("aria-invalid", "true");
        weekGoalInput.focus();
        return;
      }
      saveOwnerWeekGoal(business.businessSlug, weekParse.goalOrders);
      renderOwnerDashboardScreen(screenRootElement, business.businessSlug, true);
      var weekGoalTitle = document.getElementById("owner-week-goal-title");
      if (weekGoalTitle) { weekGoalTitle.setAttribute("tabindex", "-1"); weekGoalTitle.focus(); } /* keyboard users stay on the card they just saved */
      showToastMessage("Meta da semana salva: " + pluralOrders(weekParse.goalOrders) + ".");
    });
  }
  var csvButton = document.getElementById("owner-csv-button");
  if (csvButton) { csvButton.addEventListener("click", function () { downloadOrdersCsv(business, history); }); }
  document.getElementById("owner-clear-tests").addEventListener("click", function () {
    clearMerchantActivityForBusiness(business.businessSlug);
    clearAppOrdersForBusiness(business.businessSlug);
    renderOwnerDashboardScreen(screenRootElement, business.businessSlug, true);
    showToastMessage("Pronto: seus testes desta loja foram apagados.");
  });
}
