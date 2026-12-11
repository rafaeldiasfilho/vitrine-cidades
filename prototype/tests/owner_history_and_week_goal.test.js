"use strict";
/* 10/12, pedido do Rafael ("1, 3, 4" na conversa do projeto): o painel do dono ganha gráficos de histórico diferentes
   por plano e uma meta simples da semana. Regras: nunca chamar clique de venda; todo número novo tem definição e limite. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const dashboard = require("../src/merchant_dashboard_logic.js");

const OPEN_EVERY_EVENING = { sun: [["18:00", "23:00"]], mon: [["18:00", "23:00"]], tue: [["18:00", "23:00"]], wed: [["18:00", "23:00"]],
  thu: [["18:00", "23:00"]], fri: [["18:00", "00:30"]], sat: [["18:00", "00:30"]] };
function buildStore(overrides) {
  return Object.assign({
    businessSlug: "lanche-teste", merchantPlan: "pro", paymentMethods: ["Pix"], deliveryAvailable: true, pickupAvailable: true,
    deliveryFeeCents: 500, weeklyHours: OPEN_EVERY_EVENING,
    menuSections: [{ sectionName: "Lanches", products: [{ productSlug: "x-salada", productName: "X-salada", priceCents: 1800 }] }]
  }, overrides || {});
}
const FRIDAY_EVENING = new Date(2026, 11, 4, 21, 30);
const readProjectFile = (relativePath) => fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8");
const ordersOn = (history, dateKey) => (history.days.find((day) => day.dateKey === dateKey) || { orders: [] }).orders.length;

test("cada plano tem o seu gráfico de histórico: Grátis 7 dias, Plus 7/30/90, Pro com período anterior e 12 meses", () => {
  const free = dashboard.resolveDashboardAccess(buildStore({ merchantPlan: "free" }));
  const plus = dashboard.resolveDashboardAccess(buildStore({ merchantPlan: "plus" }));
  const pro = dashboard.resolveDashboardAccess(buildStore({ merchantPlan: "pro" }));
  assert.deepEqual([free.historyChart, plus.historyChart, pro.historyChart], ["week_columns", "period_chart", "period_chart"]);
  assert.deepEqual([free.comparePreviousPeriod, plus.comparePreviousPeriod, pro.comparePreviousPeriod], [false, false, true]);
  assert.deepEqual([free.monthlyHistoryMonths, plus.monthlyHistoryMonths, pro.monthlyHistoryMonths], [0, 0, 12]);
  assert.deepEqual([free.canSetWeekGoal, plus.canSetWeekGoal, pro.canSetWeekGoal], [true, true, true]);
});

test("meta da semana: segunda a domingo, conta até agora, dias que faltam não têm número", () => {
  const history = dashboard.generateDemoSalesHistory(buildStore(), FRIDAY_EVENING, 60);
  const week = dashboard.buildWeekGoalProgress(history, FRIDAY_EVENING, 40);
  assert.equal(week.code, "SUCCESS_WEEK_GOAL_BUILT");
  assert.deepEqual(week.days.map((day) => day.weekdayLabel), ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"]);
  assert.deepEqual(week.days.map((day) => day.dateKey), ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
  assert.deepEqual(week.days.map((day) => day.dayState), ["past", "past", "past", "past", "today", "future", "future"]);
  assert.deepEqual(week.days.slice(5).map((day) => day.orderCount), [null, null]);
  const expected = ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"].reduce((sum, key) => sum + ordersOn(history, key), 0);
  assert.equal(week.weekOrderCount, expected);
  assert.equal(week.goalOrders, 40);
  assert.equal(week.isGoalSet, true);
  assert.equal(week.daysLeftIncludingToday, 3);
  assert.equal(week.ordersMissing, Math.max(0, 40 - expected));
  assert.equal(week.ordersPerDayNeeded, week.ordersMissing ? Math.ceil(week.ordersMissing / 3) : 0);
});

test("meta da semana: sem meta, sugere a média das 4 semanas fechadas + 10%, arredondada para 5", () => {
  const history = dashboard.generateDemoSalesHistory(buildStore(), FRIDAY_EVENING, 60);
  const week = dashboard.buildWeekGoalProgress(history, FRIDAY_EVENING, null);
  assert.equal(week.isGoalSet, false);
  const fullWeeks = [0, 1, 2, 3].map((weekIndex) => {
    let total = 0;
    for (let dayIndex = 0; dayIndex < 7; dayIndex += 1) {
      const day = new Date(2026, 10, 30 - 7 * (weekIndex + 1) + dayIndex);
      total += ordersOn(history, dashboard.buildDateKey(day));
    }
    return total;
  });
  const average = fullWeeks.reduce((sum, total) => sum + total, 0) / 4;
  assert.equal(week.suggestedGoalOrders, Math.max(5, Math.ceil((average * 1.1) / 5) * 5));
  assert.equal(week.goalOrders, week.suggestedGoalOrders);
  assert.equal(week.goalOrders % 5, 0);
});

test("meta da semana: batida quando os pedidos chegam na meta; domingo é o último dia", () => {
  const sunday = new Date(2026, 11, 6, 23, 50);
  const history = dashboard.generateDemoSalesHistory(buildStore(), sunday, 30);
  const week = dashboard.buildWeekGoalProgress(history, sunday, 1);
  assert.equal(week.days[6].dayState, "today");
  assert.equal(week.daysLeftIncludingToday, 1);
  assert.equal(week.isGoalReached, true);
  assert.equal(week.ordersMissing, 0);
  assert.equal(week.progressPercent >= 100, true);
});

test("meta da semana digitada pelo dono: número inteiro de pedidos, nada mais", () => {
  assert.equal(dashboard.parseWeekGoalInput("40").goalOrders, 40);
  assert.equal(dashboard.parseWeekGoalInput(" 35 pedidos ").goalOrders, 35);
  for (const badText of ["", "abc", "0", "-3", "2,5", "10000", "1e3"]) {
    assert.equal(dashboard.parseWeekGoalInput(badText).code, "ERROR_INVALID_WEEK_GOAL", badText);
  }
});

test("histórico de 12 meses: meses do calendário, o atual marcado como incompleto, variação contra o mês anterior", () => {
  const history = dashboard.generateDemoSalesHistory(buildStore(), FRIDAY_EVENING);
  const months = dashboard.buildMonthlyHistorySeries(history, FRIDAY_EVENING, 12);
  assert.equal(months.length, 12);
  assert.equal(months[11].monthKey, "2026-12");
  assert.equal(months[0].monthKey, "2026-01");
  assert.equal(months[11].isPartial, true);
  assert.equal(months.slice(0, 11).every((month) => month.isPartial === false), true);
  const novemberOrders = history.days.filter((day) => day.dateKey.startsWith("2026-11")).reduce((sum, day) => sum + day.orders.length, 0);
  assert.equal(months[10].orderCount, novemberOrders);
  assert.equal(months[10].monthLabel, "nov");
  assert.equal(months[0].changePercent, null, "o primeiro mês não tem com quem comparar");
  assert.equal(months[11].changePercent, null, "mês pela metade não é comparado");
  assert.equal(typeof months[10].changePercent, "number");
});

test("comparação com o período anterior: mesmo tamanho, logo antes, ponto a ponto", () => {
  const history = dashboard.generateDemoSalesHistory(buildStore(), FRIDAY_EVENING, 60);
  const compared = dashboard.buildDailySalesSeries(history, 7, 8);
  const current = dashboard.buildDailySalesSeries(history, 7, 1);
  assert.equal(compared.length, current.length);
  assert.equal(compared[6].dateKey, "2026-11-26");
  assert.equal(current[0].dateKey, "2026-11-27");
});

test("todo número novo tem nome, definição, origem e limite, e nenhum chama pedido de venda", () => {
  const keys = dashboard.OWNER_METRIC_DEFINITIONS.map((metric) => metric.metricKey);
  for (const key of ["weekChart", "weekGoal", "previousPeriod", "monthlyHistory"]) { assert.ok(keys.includes(key), key); }
  const free = dashboard.listOwnerMetricDefinitions({ canSeeTrends: false, canSeeReports: false }).map((metric) => metric.metricKey);
  assert.ok(free.includes("weekChart") && free.includes("weekGoal"));
  assert.ok(!free.includes("monthlyHistory") && !free.includes("previousPeriod"));
  const plus = dashboard.listOwnerMetricDefinitions({ canSeeTrends: true, canSeeReports: false }).map((metric) => metric.metricKey);
  assert.ok(plus.includes("weekGoal") && !plus.includes("weekChart"), "Plus vê o gráfico do período, não as colunas de 7 dias");
  assert.doesNotMatch(JSON.stringify(dashboard.OWNER_METRIC_DEFINITIONS), /\bvend(a|as|eu|ido|idos)\b/i);
});

test("tela: meta da semana para todos os planos, gráfico de 7 dias no Grátis, 12 meses e período anterior só no Pro", () => {
  const screen = readProjectFile("src/screen_owner_dashboard.js");
  assert.match(screen, /function buildWeekGoalHtml\(/);
  assert.match(screen, /function buildWeekColumnsHtml\(/);
  assert.match(screen, /function buildMonthlyHistoryHtml\(/);
  assert.match(screen, /access\.canSetWeekGoal \? buildWeekGoalHtml\(/);
  assert.match(screen, /access\.historyChart === "week_columns"/);
  assert.match(screen, /access\.monthlyHistoryMonths > 0/);
  assert.match(screen, /access\.comparePreviousPeriod/);
  assert.match(screen, /vitrine-demo-week-goal-v1/);
  assert.doesNotMatch(screen.replace("não são venda", ""), /\bvend(a|as|eu)\b/i);
});

/* Revisão da Dona Lurdes (10/12): bugs achados antes do merge. */
test("regressão: no Pro, o período anterior volta semanas inteiras (quarta contra quarta, não contra segunda fechada)", () => {
  const screen = readProjectFile("src/screen_owner_dashboard.js");
  assert.match(screen, /function computePreviousPeriodOffsetDays\(periodDays\) \{ return Math\.ceil\(periodDays \/ 7\) \* 7; \}/);
  assert.match(screen, /buildChartSeries\(history, computePreviousPeriodOffsetDays\(OWNER_DASHBOARD_PERIOD_DAYS\)\)/);
  const history = dashboard.generateDemoSalesHistory(buildStore(), FRIDAY_EVENING, 120);
  const current = dashboard.buildDailySalesSeries(history, 30, 1);
  const previous = dashboard.buildDailySalesSeries(history, 30, 1 + Math.ceil(30 / 7) * 7);
  current.forEach((dayPoint, index) => assert.equal(previous[index].weekdayLabel, dayPoint.weekdayLabel));
});

test("regressão: rótulo do eixo perto de 'ontem' some, a meta batida não passa de 100% e salvar devolve o foco", () => {
  const screen = readProjectFile("src/screen_owner_dashboard.js");
  assert.match(screen, /points\.length - 1 - pointIndex < labelEvery\)\)/);
  assert.match(screen, /'<p class="goal-pace">' \+ Math\.min\(100, week\.progressPercent\)/);
  assert.match(screen, /weekGoalTitle\.focus\(\)/);
  assert.match(readProjectFile("styles/styles_dashboard.css"), /:root\[data-theme="dark"\] \.chart-bar-previous/);
});
