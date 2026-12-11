"use strict";
/* Regression tests for the screen review of 10/12/2026 (screen robot + Dona Lurdes): plan band on stores, "Planos" screen,
   dark-theme trust chip, duty roster wording. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { buildPlanDemoNote } = require("../src/plan_showcase_logic.js");
const { listStoreEffectPlanSummaryLines } = require("../src/store_effect_plan_logic.js");
const { joinPortuguesePor } = require("../src/pharmacy_duty_logic.js");

const readProjectFile = (relativePath) => fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8");

test("pharmacy plan band offers nothing (a directory page has no products to photograph)", () => {
  const freePharmacy = buildPlanDemoNote({ merchantPlan: "free", pharmacyProducts: [] });
  assert.deepEqual(freePharmacy.upsellLabels, []);
  assert.deepEqual(buildPlanDemoNote({ merchantPlan: "plus", pharmacyProducts: [] }).upsellLabels, []);
  assert.ok(buildPlanDemoNote({ merchantPlan: "free", menuSections: [] }).upsellLabels.length > 0, "food store still lists what Plus adds");
});

test("unclaimed profile shows no plan band (nobody picked a plan)", () => {
  assert.equal(buildPlanDemoNote({ merchantPlan: "free", verificationStatus: "not_claimed" }).showBand, false);
  assert.equal(buildPlanDemoNote({ merchantPlan: "free", verificationStatus: "claimed" }).showBand, true);
});

test("plan band opens the same plan on Planos, and Planos reads the plan from the route", () => {
  assert.equal(buildPlanDemoNote({ merchantPlan: "free" }).plansLinkHash, "#/planos/free");
  assert.equal(buildPlanDemoNote({ merchantPlan: "plus" }).plansLinkHash, "#/planos/plus");
  const plansScreen = readProjectFile("src/screen_plans.js");
  assert.match(plansScreen, /function renderPlansScreen\(screenRootElement, routeParam\)/);
  assert.match(readProjectFile("src/app_router.js"), /renderPlansScreen\(screenRootElement, routeParam\)/);
});

test("store band is one short line: no 'No Plus: ...' offer to the buyer", () => {
  const bandSource = readProjectFile("src/screen_plan_showcases.js");
  const bandFunction = bandSource.slice(bandSource.indexOf("function buildPlanDemoBandHtml"), bandSource.indexOf("function buildPlanToolsHtml"));
  assert.doesNotMatch(bandFunction, /upsell/);
  assert.match(bandFunction, /planNote\.showBand/);
});

test("Planos: try-effects button is a whole sentence and has no inline style", () => {
  const plansScreen = readProjectFile("src/screen_plans.js");
  assert.doesNotMatch(plansScreen, /ver como plano</);
  assert.doesNotMatch(plansScreen, /<div style="/);
});

test("Planos: seasonal line says which limit it is outside of, never an unexplained 'conta'", () => {
  ["free", "plus", "pro"].forEach((planName) => {
    assert.doesNotMatch(listStoreEffectPlanSummaryLines(planName).join(" | "), /na conta\)/, planName);
  });
  assert.match(listStoreEffectPlanSummaryLines("plus").join(" "), /não contam nos 3 extras/);
});

test("trust chips use theme colors, so 'Dados conferidos' reads in the dark theme", () => {
  const trustCss = readProjectFile("styles/styles_trust_daily.css");
  const chipRules = trustCss.split("\n").filter((cssLine) => /\.manager-chip-(documents_checked|not_claimed)/.test(cssLine)).join("\n");
  assert.doesNotMatch(chipRules, /#[0-9A-Fa-f]{6}/);
  assert.match(chipRules, /var\(--open-green\)/);
});

test("duty roster: 'por o apresentador' becomes 'pelo apresentador'", () => {
  assert.equal(joinPortuguesePor("o apresentador da demonstração"), "pelo apresentador da demonstração");
  assert.equal(joinPortuguesePor("a associação"), "pela associação");
  assert.equal(joinPortuguesePor("Rafael"), "por Rafael");
});
