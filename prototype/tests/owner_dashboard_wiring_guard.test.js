"use strict";
/* Text checks for the owner dashboard wiring (the stack has no DOM test runner; tools/smoke_flow.js opens it in a browser). */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

function readProjectFile(relativePath) { return fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8").replace(/\?v=[0-9a-f]+"/g, '"'); }

test("#/dono, #/administrador and #/admin open the owner dashboard and mark no customer tab", () => {
  const routerSource = readProjectFile("src/app_router.js");
  const routeLine = routerSource.split("\n").find((line) => line.includes("OWNER_DASHBOARD_ROUTE_NAMES.indexOf(routeName) !== -1) { renderOwnerDashboardScreen"));
  assert.ok(routeLine);
  assert.match(routeLine, /markActiveNavigationTab\(""\)/);
  assert.match(readProjectFile("src/screen_owner_dashboard.js"), /OWNER_DASHBOARD_ROUTE_NAMES = \["dono", "administrador", "admin"\]/);
});

test("index.html loads the dashboard logic and activity store before the screens, and the dashboard styles", () => {
  const indexSource = readProjectFile("index.html");
  const firstScreenAt = indexSource.indexOf('src="src/screen_');
  for (const scriptPath of ["src/merchant_dashboard_logic.js", "src/merchant_activity_state.js"]) {
    const scriptAt = indexSource.indexOf('src="' + scriptPath + '"');
    assert.ok(scriptAt > 0 && scriptAt < firstScreenAt, scriptPath);
  }
  assert.ok(indexSource.indexOf('src="src/screen_owner_dashboard.js"') < indexSource.indexOf('src="src/app_router.js"'));
  assert.match(indexSource, /href="styles\/styles_dashboard\.css"/);
});

test("the menu panel and the dashboard share the owner tabs, and home links to the dashboard", () => {
  assert.match(readProjectFile("src/screen_merchant_panel.js"), /buildOwnerAreaTabsHtml\("menu"/);
  assert.match(readProjectFile("src/screen_owner_dashboard.js"), /buildOwnerAreaTabsHtml\("sales"/);
  assert.match(readProjectFile("src/screen_home.js"), /href="#\/dono"/);
});

test("product clicks and delivered orders are recorded for the dashboard, without customer data", () => {
  const businessPageSource = readProjectFile("src/screen_business_page.js");
  const sheetStart = businessPageSource.indexOf("function openProductSheet(");
  assert.match(businessPageSource.slice(sheetStart, sheetStart + 200), /recordProductClickActivity\(business, menuProduct\)/);
  /* 2026-12-10: an app order is recorded when the store marks it delivered, not when the customer sends it. */
  const inboxSource = readProjectFile("src/screen_owner_inbox.js");
  assert.match(inboxSource, /recordCompletedAppOrderActivity\(business, actionResult\.appOrder\)/);
  const recorderStart = inboxSource.indexOf("function recordCompletedAppOrderActivity");
  const recorderSource = inboxSource.slice(recorderStart, inboxSource.indexOf("\n}\n", recorderStart));
  assert.doesNotMatch(recorderSource, /checkout-name-input|checkout-address-input|customerName|deliveryAddressLine/);
});

test("the period numbers stop at yesterday, so a half-finished today never reads as a drop", () => {
  const screenSource = readProjectFile("src/screen_owner_dashboard.js");
  assert.match(screenSource, /var OWNER_PERIOD_OFFSET_DAYS = 1;/);
  assert.match(screenSource, /summarizeHistoryPeriod\(history, periodDays, OWNER_PERIOD_OFFSET_DAYS\)/);
  assert.match(screenSource, /summarizeHistoryPeriod\(history, periodDays, OWNER_PERIOD_OFFSET_DAYS \+ periodDays\)/);
});

test("the sales chart has a table view and keyboard steps", () => {
  const screenSource = readProjectFile("src/screen_owner_dashboard.js");
  assert.match(screenSource, /Ver em tabela/);
  assert.match(screenSource, /ArrowRight: 1, ArrowLeft: -1/);
});

test("regressão: a tela do painel trata farmácia com aviso próprio antes de escolher a loja", () => {
  const screenSource = readProjectFile("src/screen_owner_dashboard.js");
  const renderStart = screenSource.indexOf("function renderOwnerDashboardScreen(");
  const guardAt = screenSource.indexOf('routeResult.code === "ERROR_SHOP_WITHOUT_DASHBOARD"', renderStart);
  const pickAt = screenSource.indexOf("var routeBusiness", renderStart);
  assert.ok(guardAt > renderStart && guardAt < pickAt, "o aviso vem antes do fallback para a primeira loja");
  assert.match(screenSource, /ainda não tem painel de pedidos/);
});
