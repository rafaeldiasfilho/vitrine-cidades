"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const planLogic = require("../src/merchant_plan_logic.js");
Object.assign(global, planLogic);
const { resolveStoreBrand, STORE_BRAND_WORDMARK_MAX_CHARS } = require("../src/store_brand_logic.js");
const { DEMO_FOOD_BUSINESSES } = require("../data/demo_food_businesses_data.js");
const { DEMO_PHARMACIES } = require("../data/demo_pharmacy_data.js");

function makeShop(overrides) {
  return Object.assign({ businessName: "Lanchonete do Trevo", shortDescription: "Lanches", merchantPlan: "pro", menuSections: [],
    storeBrand: { theme: "chapa", tagline: "Na chapa" } }, overrides);
}

test("resolveStoreBrand: Pro shop with the chapa theme gets its cover, letters in caps and motion", () => {
  const brandView = resolveStoreBrand(makeShop({}));
  assert.equal(brandView.code, "SUCCESS_BRAND_RESOLVED");
  assert.equal(brandView.wordmark, "LANCHONETE DO TREVO");
  assert.equal(brandView.hasMotion, true);
});

test("resolveStoreBrand: every plan has a brand; Grátis light, Plus full without motion, Pro full with motion", () => {
  const freeView = resolveStoreBrand(makeShop({ merchantPlan: "free" }));
  assert.equal(freeView.code, "SUCCESS_BRAND_RESOLVED");
  assert.equal(freeView.coverLevel, "light");
  assert.equal(freeView.hasMotion, false);
  const plusView = resolveStoreBrand(makeShop({ merchantPlan: "plus" }));
  assert.deepEqual([plusView.coverLevel, plusView.hasMotion], ["full", false]);
  const proView = resolveStoreBrand(makeShop({}));
  assert.deepEqual([proView.coverLevel, proView.hasMotion], ["full", true]);
});

test("resolveStoreBrand: no brand or an unknown theme gets the simples theme with the shop's emoji; no shop is an error", () => {
  assert.equal(resolveStoreBrand(makeShop({ storeBrand: { theme: "neon" } })).theme, "simples");
  const plainView = resolveStoreBrand(makeShop({ storeBrand: undefined, coverEmoji: "🍕" }));
  assert.deepEqual([plainView.theme, plainView.mark], ["simples", "🍕"]);
  assert.equal(resolveStoreBrand(null).code, "ERROR_NO_BUSINESS");
});

test("resolveStoreBrand: long words are cut so they fit the cover", () => {
  const brandView = resolveStoreBrand(makeShop({ storeBrand: { theme: "noren", wordmark: "x".repeat(60), tagline: "y".repeat(90) } }));
  assert.ok(brandView.wordmark.length <= STORE_BRAND_WORDMARK_MAX_CHARS);
  assert.ok(brandView.tagline.endsWith("…"));
});

test("demo data: each of the 7 demo shops has its own theme, none falls back to simples", () => {
  const themes = DEMO_FOOD_BUSINESSES.concat(DEMO_PHARMACIES).map((shop) => resolveStoreBrand(shop).theme);
  assert.equal(themes.length, 7);
  assert.equal(new Set(themes).size, 7);
  assert.ok(themes.indexOf("simples") === -1);
});

/* Regression (06/12): a stray quote in app_router.js broke every screen and no unit test loaded that file.
   Every local script that index.html loads must at least parse. */
test("every local script in index.html parses", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const vm = require("node:vm");
  const indexHtml = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const scriptPaths = Array.from(indexHtml.matchAll(/<script src="((?:src|data)\/[^"?]+)/g), (match) => match[1]);
  assert.ok(scriptPaths.length > 20);
  scriptPaths.forEach((scriptPath) => {
    assert.doesNotThrow(() => new vm.Script(fs.readFileSync(path.join(__dirname, "..", scriptPath), "utf8"), { filename: scriptPath }), scriptPath);
  });
});
