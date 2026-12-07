"use strict";
/* 2026-12-07: the owner archived the plan screens while the app concept is reworked (docs/CONTEXT.md).
   Archived means hidden, not deleted: one flag turns them back on, and every way into them is hidden while it is on. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { arePlanScreensArchived } = require("../src/merchant_plan_logic.js");

const readProjectFile = (relativePath) => fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8");

test("plan screens are archived by the flag", () => {
  assert.equal(arePlanScreensArchived(), true);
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
