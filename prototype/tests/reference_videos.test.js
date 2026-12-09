"use strict";
/* Ideas from the reference reels (07/12): shop colour only on the main button, "cortina" effect in the effects
   gallery, and per-screen title/description with the shop's schema.org card kept off while the shops are made up. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { FACADE_PAINT_COLORS, pickFacadePaintColor } = require("../src/storefront_logic.js");
globalThis.pickFacadePaintColor = pickFacadePaintColor;
const { calculateContrastRatio, resolveStoreAccentButton, buildStoreAccentStyle, STORE_ACCENT_MIN_CONTRAST } = require("../src/store_accent_logic.js");
const { resolveStoreEffect, listStoreEffectsForCategory, STORE_EFFECT_CATALOG } = require("../src/store_effect_logic.js");
const { buildPageMeta, buildStoreStructuredData, PAGE_META_PUBLISH_STRUCTURED_DATA, PAGE_META_DESCRIPTION_MAX_CHARS } = require("../src/page_meta_logic.js");
const { DEMO_FOOD_BUSINESSES } = require("../data/demo_food_businesses_data.js");
const { DEMO_PHARMACIES } = require("../data/demo_pharmacy_data.js");
const { DEMO_CITY, DEMO_CATEGORIES } = require("../data/demo_city_data.js");

const readFile = (relativePath) => fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8");
const allShops = DEMO_FOOD_BUSINESSES.concat(DEMO_PHARMACIES);

test("contrast ratio matches WCAG reference values", () => {
  assert.equal(calculateContrastRatio("#000000", "#FFFFFF"), 21);
  assert.equal(calculateContrastRatio("#FFFFFF", "#FFFFFF"), 1);
  assert.equal(calculateContrastRatio("blue", "#FFFFFF"), null);
});

test("every demo shop gets its paint on the main button with readable text", () => {
  allShops.forEach((shop) => {
    const accent = resolveStoreAccentButton(shop);
    assert.equal(accent.code, "SUCCESS_ACCENT_RESOLVED", shop.businessSlug);
    assert.ok(accent.contrastRatio >= STORE_ACCENT_MIN_CONTRAST, shop.businessSlug);
    assert.equal(accent.accentColor, pickFacadePaintColor(shop));
  });
  Object.values(FACADE_PAINT_COLORS).forEach((paint) => assert.equal(resolveStoreAccentButton({ storeAccent: paint }).inkColor, "#FFFFFF"));
});

test("a colour the merchant picks gets the ink that reads best, and an unreadable one is refused", () => {
  assert.equal(resolveStoreAccentButton({ storeAccent: "#FFC800" }).inkColor, "#1B1838"); /* yellow from the reel: dark text */
  assert.equal(resolveStoreAccentButton({ storeAccent: "#808080" }).code, "ERROR_ACCENT_UNREADABLE");
  assert.equal(buildStoreAccentStyle({ storeAccent: "#808080" }), "");
  assert.equal(resolveStoreAccentButton({ storeAccent: "vermelho" }).code, "ERROR_INVALID_ACCENT_COLOR");
  assert.equal(resolveStoreAccentButton(null).code, "ERROR_NO_BUSINESS");
});

test("only the add-to-bag buttons carry the shop colour, and the plan is never read", () => {
  assert.match(readFile("src/screen_business_page.js"), /store-accent-button" id="sheet-add-button"[^\n]*buildStoreAccentStyle\(business\)/);
  assert.match(readFile("src/screen_product_spotlight.js"), /spotlight-order store-accent-button" style="' \+ buildStoreAccentStyle\(business\)/);
  ["src/store_accent_logic.js", "src/store_effect_logic.js"].forEach((file) => assert.doesNotMatch(readFile(file).replace(/\/\*[\s\S]*?\*\//g, ""), /merchantPlan|resolveMerchantPlan|isMerchantFeatureEnabled/));
});

test("effects gallery: the merchant's pick shows, unknown picks fall back, suited effects come first", () => {
  assert.equal(resolveStoreEffect(DEMO_FOOD_BUSINESSES.find((shop) => shop.businessSlug === "lanchonete-do-trevo-demo")).effectName, "cortina");
  assert.equal(resolveStoreEffect({ storeEffect: "fogos" }).effectName, "suave");
  assert.equal(resolveStoreEffect({}).code, "SUCCESS_DEFAULT_EFFECT");
  assert.equal(listStoreEffectsForCategory("lanchonetes")[0].effectName, "cortina");
  assert.equal(listStoreEffectsForCategory("farmacias")[0].effectName, "suave");
  assert.ok(Object.values(STORE_EFFECT_CATALOG).filter((effect) => effect.effectKind === "cover").every((effect) => effect.isPromotional === false));
  assert.ok(listStoreEffectsForCategory("farmacias").every((effect) => effect.effectKind === "cover"), "pharmacies are offered no promotional effect");
  assert.ok(["prateleira", "video", "story"].every((effectName) => STORE_EFFECT_CATALOG[effectName].isPromotional === true));
  assert.equal(STORE_EFFECT_CATALOG.esteira, undefined, "no sushi belt in the gallery (spec v1.1)");
  assert.equal(STORE_EFFECT_CATALOG.orbita, undefined, "no orbit carousel in the gallery (spec v1.1)");
});

test("extras: the shop shows what its merchant turned on, any shop can use any extra, pharmacies get none", () => {
  const { resolveStoreExtraEffects, isStoreExtraEffectOn } = require("../src/store_effect_logic.js");
  const shop = (slug) => DEMO_FOOD_BUSINESSES.find((candidate) => candidate.businessSlug === slug);
  assert.deepEqual(resolveStoreExtraEffects(shop("lanchonete-do-trevo-demo")), ["prateleira", "story"]);
  assert.deepEqual(resolveStoreExtraEffects(shop("sushi-hana-demo")), ["prateleira", "video", "story"]);
  assert.deepEqual(resolveStoreExtraEffects(shop("sorveteria-geladinho-demo")), []);
  assert.deepEqual(resolveStoreExtraEffects({ storeEffects: ["video", "video", "fogos", "cortina", "story"] }), ["video", "story"], "unknown, repeated and cover names are dropped");
  assert.deepEqual(resolveStoreExtraEffects({ categorySlug: "farmacias", storeEffects: ["prateleira", "video", "story"] }), []);
  assert.deepEqual(resolveStoreExtraEffects(null), []);
  assert.equal(isStoreExtraEffectOn({ storeEffects: ["story"] }, "story"), true);
  assert.equal(isStoreExtraEffectOn({ storeEffects: ["story"] }, "video"), false);
});

test("the store page draws the shelf, video and story from the merchant's effects, not from the plan", () => {
  const showcaseSource = readFile("src/screen_plan_showcases.js");
  assert.match(showcaseSource, /isStoreExtraEffectOn\(business, "prateleira"\)/);
  assert.match(showcaseSource, /isStoreExtraEffectOn\(business, "video"\)/);
  assert.match(showcaseSource, /isStoreExtraEffectOn\(business, "story"\)/);
  assert.doesNotMatch(showcaseSource, /featured_highlights|featured_product_showcase|"product_video"|"story_image_generator"/);
  assert.doesNotMatch(readFile("data/demo_food_businesses_data.js"), /showcaseStyle/);
  assert.doesNotMatch(readFile("styles/styles_showcases.css") + readFile("styles/styles_motion.css"), /kaiten|orbit|dish-dialog/);
});

test("pharmacies never get a promotional effect, even when one is picked", () => {
  STORE_EFFECT_CATALOG.teste_promo = { effectLabel: "Promo", effectHint: "", isPromotional: true, suitsCategories: [] };
  try {
    assert.equal(resolveStoreEffect({ categorySlug: "farmacias", storeEffect: "teste_promo" }).code, "ERROR_EFFECT_NOT_ALLOWED");
    assert.equal(resolveStoreEffect({ categorySlug: "lanchonetes", storeEffect: "teste_promo" }).effectName, "teste_promo");
    assert.ok(listStoreEffectsForCategory("farmacias").every((effect) => effect.effectName !== "teste_promo"));
  } finally { delete STORE_EFFECT_CATALOG.teste_promo; }
});

test("cortina wipes only on the computer and stops with reduced motion", () => {
  const css = readFile("styles/styles_reference_videos.css");
  assert.match(css, /@media \(min-width: 960px\) \{\s*\.store-hero\[data-store-effect="cortina"\]/);
  assert.match(css, /prefers-reduced-motion: reduce\)[\s\S]*animation: none; transition: none;/);
  assert.match(readFile("src/screen_store_hero.js"), /data-store-effect="' \+ escapeHtmlText\(effectName\)/);
});

test("each shop screen gets its own title and description; pharmacies are not offered orders", () => {
  allShops.forEach((shop) => {
    const meta = buildPageMeta("loja", { cityName: DEMO_CITY.cityName, business: shop });
    assert.equal(meta.title, shop.businessName + " em Ibirá · Vitrine");
    assert.ok(meta.description.length <= PAGE_META_DESCRIPTION_MAX_CHARS);
    if (shop.categorySlug === "farmacias") { assert.doesNotMatch(meta.description, /pedido/i); }
  });
  assert.equal(buildPageMeta("", { cityName: "Ibirá" }).title, "Vitrine de Ibirá: os comércios da cidade no celular");
  assert.equal(buildPageMeta("categoria", { cityName: "Ibirá", category: DEMO_CATEGORIES[0] }).title, "Lanchonetes em Ibirá · Vitrine");
  assert.equal(buildPageMeta("loja", { cityName: "Ibirá", business: null }).title, buildPageMeta("", { cityName: "Ibirá" }).title);
  assert.equal(buildPageMeta("carrinho", { cityName: "Ibirá" }).title, "Sacola · Vitrine de Ibirá");
});

test("the home title matches the one in index.html, so the first paint and the script agree", () => {
  assert.match(readFile("index.html"), new RegExp("<title>" + buildPageMeta("", { cityName: DEMO_CITY.cityName }).title.replace("Vitrine de ", "Vitrine ") + "</title>"));
});

test("shop card (schema.org) has type, address, phone and hours, and stays off while the shops are made up", () => {
  const trevo = DEMO_FOOD_BUSINESSES.find((shop) => shop.businessSlug === "lanchonete-do-trevo-demo");
  const card = buildStoreStructuredData(trevo, DEMO_CITY, "https://exemplo.com/loja/trevo").structuredData;
  assert.equal(card["@type"], "FastFoodRestaurant");
  assert.equal(card.address.addressLocality, "Ibirá");
  assert.equal(card.telephone, "+" + trevo.whatsappNumber);
  assert.ok(card.openingHoursSpecification.length >= 6);
  assert.ok(card.openingHoursSpecification.every((turn) => /^\d\d:\d\d$/.test(turn.opens) && /^\d\d:\d\d$/.test(turn.closes)));
  assert.equal(buildStoreStructuredData({ businessName: "X", weeklyHours: { mon: [["9h", "18:00"]] } }, DEMO_CITY).structuredData.openingHoursSpecification, undefined);
  assert.equal(buildStoreStructuredData(null).code, "ERROR_NO_BUSINESS");
  assert.equal(PAGE_META_PUBLISH_STRUCTURED_DATA, false);
});

test("the router applies the page meta after every screen", () => {
  assert.match(readFile("src/app_router.js"), /applyPageMetaForRoute\(routeName, routeParam\)/);
  assert.match(readFile("index.html"), /screen_page_meta\.js[^\n]*\n<script src="src\/app_router\.js/);
});

test("the demo stays out of Google while its shops are made up (Rafael, 07/12)", () => {
  [readFile("index.html"), fs.readFileSync(path.join(__dirname, "..", "..", "index.html"), "utf8")].forEach((html) => {
    assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
  });
});

test("bug 07/12 (Dona Lurdes): 'O que a loja paga' has its own tab title", () => {
  assert.equal(buildPageMeta("o-que-voce-paga", { cityName: "Ibirá" }).title, "O que a loja paga · Vitrine de Ibirá");
});

test("bug 07/12 (Dona Lurdes): quick clicks on the cortina keep only the photo that just left under the wipe", () => {
  const css = readFile("styles/styles_reference_videos.css");
  assert.match(css, /\.store-hero\[data-store-effect="cortina"\] \.store-hero-slide \{[^}]*visibility: hidden; transition: none;/);
  assert.match(css, /\.store-hero-slide\.is-leaving \{ visibility: visible; animation: store-cortina-leave/);
  assert.match(readFile("src/screen_store_hero.js"), /classList\.toggle\("is-leaving", slideIndex === leavingIndex && leavingIndex !== heroState\.currentIndex\)/);
});

test("bug 07/12 (Dona Lurdes): the close button of the free product view is readable in the dark", () => {
  assert.match(readFile("styles/styles_plan_tiers.css"), /\.spotlight-tier-free \.spotlight-close \{[^}]*background: var\(--paper\); color: var\(--ink\);/);
});

test("every route in the router has its own tab title (home falls back only for the home)", () => {
  const routeNames = [...readFile("src/app_router.js").matchAll(/routeName === "([a-z-]+)"/g)].map((match) => match[1]);
  const homeTitle = buildPageMeta("", { cityName: "Ibirá" }).title;
  routeNames.filter((name) => name !== "loja" && name !== "categoria").forEach((name) => {
    assert.notEqual(buildPageMeta(name, { cityName: "Ibirá" }).title, homeTitle, name);
  });
});
