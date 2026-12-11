"use strict";
/* Plans clearly apart (Rafael, 2026-12-05: "nem parece que é Grátis, Plus e Pro"):
   Grátis plain and tidy, Plus the painted facade and the big photo, Pro the full showcase. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { buildSpotlightPresentation, listSpotlightMoreFromShop, calculateSpotlightTotalCents, SPOTLIGHT_MORE_FROM_SHOP_MAX } = require("../src/product_spotlight_logic.js");
const { isStoreHeroPlan } = require("../src/store_hero_logic.js");

const readProjectFile = (relativePath) => fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8");

const shop = {
  businessName: "Lanchonete Teste", avgPrepMinutes: 30, deliveryAvailable: true, pickupAvailable: false,
  menuSections: [
    { sectionName: "Lanches", products: [{ productSlug: "a" }, { productSlug: "b", soldOut: true }, { productSlug: "c" }] },
    { sectionName: "Bebidas", products: [{ productSlug: "d" }, { productSlug: "e" }, { productSlug: "f" }, { productSlug: "g" }, { productSlug: "h" }, { productSlug: "i" }] }
  ]
};
const lanche = { productSlug: "a", priceCents: 1800, addons: [{ addonName: "Bacon", priceCents: 300 }, { addonName: "Ovo", priceCents: 200 }] };

test("Grátis has no big picture and nothing extra; Plus has the photo; Pro adds extras to tick and more from the shop", () => {
  const free = buildSpotlightPresentation("free", shop, lanche);
  assert.deepEqual([free.showStagePicture, free.canPickAddons, free.moreFromShop.length], [false, false, 0]);
  const plus = buildSpotlightPresentation("plus", shop, lanche);
  assert.deepEqual([plus.showStagePicture, plus.canPickAddons, plus.moreFromShop.length], [true, false, 0]);
  const pro = buildSpotlightPresentation("pro", shop, lanche);
  assert.deepEqual([pro.showStagePicture, pro.canPickAddons], [true, true]);
  assert.equal(pro.moreFromShop.length, SPOTLIGHT_MORE_FROM_SHOP_MAX);
  assert.equal(buildSpotlightPresentation("pro", shop, { productSlug: "c" }).canPickAddons, false, "no extras, no chips");
});

test("'Mais da loja' leaves out the product itself and sold-out ones, in menu order", () => {
  assert.deepEqual(listSpotlightMoreFromShop(shop, lanche), ["c", "d", "e", "f", "g", "h"]);
  assert.deepEqual(listSpotlightMoreFromShop(null, lanche), []);
  assert.deepEqual(listSpotlightMoreFromShop({ menuSections: [{ products: [null, { productSlug: "x" }] }] }, null), ["x"]);
});

test("the Pro price follows the ticked extras, each counted once, bad input ignored", () => {
  assert.equal(calculateSpotlightTotalCents(1800, lanche.addons, []), 1800);
  assert.equal(calculateSpotlightTotalCents(1800, lanche.addons, [0, 1]), 2300);
  assert.equal(calculateSpotlightTotalCents(1800, lanche.addons, [1, 1, 7, -1]), 2000);
  assert.equal(calculateSpotlightTotalCents(undefined, null, [0]), 0);
});

test("the photo cover of the store is Pro only; Plus keeps the painted facade", () => {
  assert.deepEqual(["free", "plus", "pro", undefined].map(isStoreHeroPlan), [false, false, true, false]);
  assert.match(readProjectFile("src/screen_store_hero.js"), /isStoreHeroPlan\(resolveMerchantPlan\(business\)\.planName\)/);
  assert.match(readProjectFile("styles/styles_plan_tiers.css"), /\.store-hero-has-photos > \.store-hero-media \{ display: block; order: -1; \}/, "on a phone too");
});

test("Pro's ticked extras arrive ticked in the order sheet", () => {
  const spotlightSource = readProjectFile("src/screen_product_spotlight.js");
  assert.match(spotlightSource, /openProductSheet\(business, menuProduct, \{ preselectedAddonIndexes: preselectedAddonIndexes \}\)/);
  assert.match(readProjectFile("src/screen_business_page.js"), /preselectedAddonIndexes\.indexOf\(addonIndex\) !== -1 \? " checked"/);
});

test("the plan styles are loaded by the page", () => {
  assert.match(readProjectFile("index.html"), /href="styles\/styles_plan_tiers\.css\?v=/);
});

test("plan prices are Grátis 0, Plus 140 and Pro 200 per month, and the screen shows them", () => {
  const { MERCHANT_PLAN_MONTHLY_PRICES } = require("../src/merchant_plan_logic.js");
  assert.deepEqual(MERCHANT_PLAN_MONTHLY_PRICES, { free: 0, plus: 140, pro: 200 });
  const screen = readProjectFile("src/screen_plans.js");
  assert.match(screen, /MERCHANT_PLAN_MONTHLY_PRICES\[planRow\.planName\]/);
  assert.doesNotMatch(screen, /preço a definir/);
});
