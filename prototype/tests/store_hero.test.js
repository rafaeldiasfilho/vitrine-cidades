"use strict";
/* Store hero on a computer (2026-12-05): a shop with 2+ photos it may show opens with them instead of the facade.
   Pure rules plus text checks that the phone layout is untouched. Screens checked in Chromium at 1280 px and 390 px. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
globalThis.isMerchantFeatureEnabled = require("../src/merchant_plan_logic.js").isMerchantFeatureEnabled;
globalThis.resolveProductAd = require("../src/product_ad_logic.js").resolveProductAd;
const {
  STORE_HERO_MIN_PHOTOS, STORE_HERO_MAX_SLIDES, listStoreHeroSlides, shouldShowStoreHero, pickStoreHeroSlideIndex, shouldStoreHeroAutoplay
} = require("../src/store_hero_logic.js");
const { DEMO_FOOD_BUSINESSES } = require("../data/demo_food_businesses_data.js");

const prototypeFolder = path.join(__dirname, "..");
const readFile = (relativePath) => fs.readFileSync(path.join(prototypeFolder, relativePath), "utf8");
const findBusiness = (slug) => DEMO_FOOD_BUSINESSES.find((business) => business.businessSlug === slug);
const photo = (name) => ({ src: "assets/products/" + name + ".jpg", credit: "Autora (CC BY 2.0)" });

function buildShop(plan, products) {
  return { businessSlug: "loja-teste", merchantPlan: plan, menuSections: [{ sectionName: "Lanches", products: products }] };
}

test("Trevo (Pro, 5 photos) gets the hero with its best seller first", () => {
  const slides = listStoreHeroSlides(findBusiness("lanchonete-do-trevo-demo"));
  assert.equal(shouldShowStoreHero(slides), true);
  assert.equal(slides[0].productSlug, "x-salada"); /* badge "mais pedido" */
  assert.equal(slides[0].badgeLabel, "Mais pedido");
  assert.ok(slides.every((slide) => slide.photoSrc.startsWith("assets/products/")));
});

test("one photo is not a carousel: Dona Cida keeps the facade", () => {
  assert.equal(STORE_HERO_MIN_PHOTOS, 2);
  assert.equal(shouldShowStoreHero(listStoreHeroSlides(findBusiness("doces-da-dona-cida-demo"))), false);
});

test("a free shop never shows photos, so no hero even with photos in the data (Geladinho)", () => {
  assert.equal(listStoreHeroSlides(findBusiness("sorveteria-geladinho-demo")).length, 0);
  const freeShop = buildShop("free", [{ productSlug: "a", productPhoto: photo("a") }, { productSlug: "b", productPhoto: photo("b") }]);
  assert.equal(shouldShowStoreHero(listStoreHeroSlides(freeShop)), false);
});

test("sold-out products go last and the list is capped", () => {
  const products = [{ productSlug: "esgotado", soldOut: true, productPhoto: photo("e") }];
  for (let index = 0; index < 8; index += 1) { products.push({ productSlug: "p" + index, productPhoto: photo("p" + index) }); }
  const slides = listStoreHeroSlides(buildShop("plus", products));
  assert.equal(slides.length, STORE_HERO_MAX_SLIDES);
  assert.equal(slides.some((slide) => slide.productSlug === "esgotado"), false);
  const fewSlides = listStoreHeroSlides(buildShop("plus", products.slice(0, 3)));
  assert.equal(fewSlides[fewSlides.length - 1].productSlug, "esgotado");
});

test("pharmacies and broken input give no slides", () => {
  assert.deepEqual(listStoreHeroSlides({ pharmacyProducts: [] }), []);
  assert.deepEqual(listStoreHeroSlides(null), []);
  assert.equal(shouldShowStoreHero(undefined), false);
});

test("slide index wraps both ways and survives bad input", () => {
  assert.equal(pickStoreHeroSlideIndex(4, 5, 1), 0);
  assert.equal(pickStoreHeroSlideIndex(0, 5, -1), 4);
  assert.equal(pickStoreHeroSlideIndex(2, 5, 0), 2);
  assert.equal(pickStoreHeroSlideIndex(NaN, 5, 1), 1);
  assert.equal(pickStoreHeroSlideIndex(3, 0, 1), 0);
});

test("autoplay holds still under the mouse, with focus inside, in a hidden tab and with reduced motion", () => {
  const moving = { slideCount: 5, prefersReducedMotion: false, isPointerOver: false, hasFocusInside: false, isPageHidden: false };
  assert.equal(shouldStoreHeroAutoplay(moving), true);
  ["prefersReducedMotion", "isPointerOver", "hasFocusInside", "isPageHidden"].forEach((flagName) => {
    assert.equal(shouldStoreHeroAutoplay(Object.assign({}, moving, { [flagName]: true })), false, flagName);
  });
  assert.equal(shouldStoreHeroAutoplay(Object.assign({}, moving, { slideCount: 1 })), false);
  assert.equal(shouldStoreHeroAutoplay(null), false);
});

test("phone stays identical: the wrapper adds no box and the photos are hidden outside the computer media query", () => {
  const css = readFile("styles/styles_store_hero.css");
  const beforeMedia = css.slice(0, css.indexOf("@media"));
  assert.match(beforeMedia, /\.store-hero \{ display: contents; \}/);
  assert.match(beforeMedia, /\.store-hero-media \{ display: none; \}/);
  assert.match(css, /@media \(min-width: 960px\) \{/);
  assert.equal(beforeMedia.replace(/\/\*[\s\S]*?\*\//g, "").match(/\{/g).length, 2, "only the two phone rules sit outside the media query");
});

test("store page wires the hero, the timer is cleaned up and the order button reuses the menu sheet", () => {
  const businessPage = readFile("src/screen_business_page.js");
  const heroScreen = readFile("src/screen_store_hero.js");
  assert.match(businessPage, /buildStoreHeroHtml\(business, openStatus,/);
  assert.match(businessPage, /wireStoreHero\(screenRootElement\);/);
  assert.match(heroScreen, /registerRouteCleanup\(/);
  assert.match(heroScreen, /class="store-hero-order" data-product-slug=/);
  assert.doesNotMatch(heroScreen, /<h1/); /* the store name stays the one h1 the router focuses */
  const indexHtml = readFile("index.html");
  ["src/store_hero_logic.js", "src/screen_store_hero.js", "styles/styles_store_hero.css"].forEach((file) => assert.ok(indexHtml.includes(file), file));
  assert.ok(indexHtml.indexOf("src/screen_store_hero.js") < indexHtml.indexOf("src/screen_business_page.js"));
});
