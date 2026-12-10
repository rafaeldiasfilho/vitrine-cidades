"use strict";
/* 2026-12-07: the owner archived the plan screens while the app concept was reworked (docs/CONTEXT.md); 10/12 they came back.
   Archived means hidden, not deleted: one flag hides them again, and every way into them is hidden while it is on. These checks
   keep that switch wired, so the flag can be turned back on at any time. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { arePlanScreensArchived } = require("../src/merchant_plan_logic.js");

const readProjectFile = (relativePath) => fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8");

test("plan screens are back (flag off since 10/12, ROADMAP-TELAS item 5); the archive switch still works", () => {
  assert.equal(arePlanScreensArchived(), false);
  assert.match(readProjectFile("src/merchant_plan_logic.js"), /var PLAN_SCREENS_ARCHIVED = false;/);
  assert.match(readProjectFile("src/screen_plans.js"), /listStoreEffectPlanSummaryLines/);
});

test("archived: #/planos falls back to the home screen, and the code of the screen is kept", () => {
  const routerSource = readProjectFile("src/app_router.js");
  assert.match(routerSource, /routeName === "planos" && !arePlanScreensArchived\(\)\) \{ renderPlansScreen/);
  assert.match(routerSource, /classList\.toggle\("plans-archived", arePlanScreensArchived\(\)\)/);
  assert.match(readProjectFile("src/screen_plan_showcases.js"), /function buildPlanDemoBandHtml/);
});

test("archived: links to #/planos, the plan band and both 'ver como plano' switches are hidden", () => {
  const css = readProjectFile("styles/styles_plan_tiers.css");
  for (const selector of ['.plans-archived a[href="#/planos"]', ".plans-archived .plan-demo-band", ".plans-archived .plan-view-switch"]) {
    assert.ok(css.includes(selector), selector);
  }
  assert.match(css, /\.plans-archived \.plan-view-switch \{ display: none !important; \}/);
  assert.match(readProjectFile("src/screen_merchant_panel.js"), /<div class="plan-view-switch"><h2 class="section-heading">Plano da loja/);
  assert.match(readProjectFile("src/screen_owner_dashboard.js"), /field-group plan-view-switch"><label class="field-label" for="owner-plan-select">Ver como plano/);
});

test("archived: the computer top bar sends merchants to 'Veja sua loja', not to the hidden plans screen", () => {
  assert.match(readProjectFile("index.html"), /<a class="nav-merchant-link desktop-only" href="#\/seu-comercio">/);
});

test("bug Dona Lurdes PR 28: no half-empty picker row, no plan upsell text pointing to the hidden screen", () => {
  const css = readProjectFile("styles/styles_plan_tiers.css");
  assert.match(css, /\.plans-archived \.owner-pickers \{ grid-template-columns: 1fr; \}/);
  const dashboard = readProjectFile("src/screen_owner_dashboard.js");
  assert.match(dashboard, /function buildLockedSectionHtml\(titleText, bodyText, planLabel\) \{\n  if \(arePlanScreensArchived\(\)\) \{ return ""; \}/);
  assert.match(dashboard, /arePlanScreensArchived\(\) \? '<p class="owner-lock-note">Aqui aparecem os 5 últimos pedidos\.<\/p>'/);
  assert.match(dashboard, /if \(!access\.canSeeTrends && !arePlanScreensArchived\(\)\) \{/);
  assert.equal((dashboard.match(/: arePlanScreensArchived\(\) \? "" : '<section class="owner-card">' \+ buildLockedSectionHtml\(/g) || []).length, 2, "no empty locked cards");
  assert.match(dashboard, /label: arePlanScreensArchived\(\) \? "Cardápio" : "Cardápio e plano"/);
  assert.match(readProjectFile("src/screen_product_ad_editor.js"), /if \(arePlanScreensArchived\(\)\) \{ return '<p class="ad-photo-row muted-text">O emoji aparece/);
});

test("bug Dona Lurdes PR 28: on #/planos the computer top bar does not mark 'Para comerciantes' with 'Início'", () => {
  assert.match(readProjectFile("src/app_router.js"), /if \(currentRouteName === "planos" && arePlanScreensArchived\(\)\) \{ currentRouteName = ""; \}/);
});

test("archived: #/planos gets the home tab title, not 'Planos' (merge with PR 27 titles)", () => {
  assert.match(readProjectFile("src/screen_page_meta.js"), /if \(routeName === "planos" && arePlanScreensArchived\(\)\) \{ routeName = ""; \}/);
});
