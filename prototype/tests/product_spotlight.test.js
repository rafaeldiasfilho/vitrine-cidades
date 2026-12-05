"use strict";
/* Product spotlight (big view of a product) and the 2026-12-04 iPhone bug where the orbit arrows drew over the bottom nav. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { describeSpotlightOrderButton, describeSpotlightDetails, buildSpotlightPresentation, SPOTLIGHT_MAX_ADDONS_SHOWN } = require("../src/product_spotlight_logic.js");

const prototypeFolder = path.join(__dirname, "..");
const readProjectFile = (relativePath) => fs.readFileSync(path.join(prototypeFolder, relativePath), "utf8");

test("the product view is clean: light veil and a card, no dark stage, beam, floor or turning (Rafael, 2026-12-05)", () => {
  const spotlightSource = readProjectFile("src/screen_product_spotlight.js");
  ["spotlight-beam", "spotlight-floor", "spotlight-hint", "Arraste para girar", "pointerdown", "--tilt-"].forEach((removedPiece) => {
    assert.ok(!spotlightSource.includes(removedPiece), "removed: " + removedPiece);
  });
  assert.match(spotlightSource, /'">' \+\s*buildSpotlightPictureHtml\(business, menuProduct\)/, "picture sits on top of the card");
  assert.match(spotlightSource, /buildSpotlightPresentation\(resolveMerchantPlan\(business\)\.planName, business, menuProduct\)/, "the look follows the shop's plan");
  const allCss = ["styles/styles_showcases.css", "styles/styles_motion.css", "styles/styles_product_ad.css"].map(readProjectFile).join("\n");
  assert.doesNotMatch(allCss, /spotlight-(beam|floor|hint|rise|flash|float)|clip-path: circle\(/);
  assert.match(readProjectFile("styles/styles_showcases.css"), /\.spotlight-backdrop \{[^}]*backdrop-filter: blur\(/, "page behind blurs under a light veil");
});

const trevo = {
  businessName: "Lanchonete do Trevo", avgPrepMinutes: 40, deliveryAvailable: true, pickupAvailable: true,
  menuSections: [{ sectionName: "Lanches", products: [{ productSlug: "x-salada" }, { productSlug: "x-tudo" }] }, { sectionName: "Bebidas", products: [{ productSlug: "suco" }] }]
};
const xSalada = { productSlug: "x-salada", addons: [{ addonName: "Bacon", priceCents: 300 }, { addonName: "Ovo", priceCents: 200 }] };

test("the details that make the product tempting come only from the shop's own data", () => {
  assert.deepEqual(describeSpotlightDetails(trevo, xSalada), {
    eyebrow: "Lanchonete do Trevo · Lanches", facts: ["Pronto em ~40 min", "Entrega ou retirada"],
    addons: [{ addonName: "Bacon", priceCents: 300 }, { addonName: "Ovo", priceCents: 200 }], moreAddonCount: 0
  });
  const doceria = { businessName: "Doces da Dona Cida", avgPrepMinutes: 0, deliveryAvailable: false, pickupAvailable: true, menuSections: [] };
  assert.deepEqual(describeSpotlightDetails(doceria, { productSlug: "bolo" }), { eyebrow: "Doces da Dona Cida", facts: ["Retirada no balcão"], addons: [], moreAddonCount: 0 });
  const manyAddons = { productSlug: "x-tudo", addons: [1, 2, 3, 4, 5, 6].map((n) => ({ addonName: "Extra " + n, priceCents: n * 100 })).concat([{ addonName: " ", priceCents: 100 }, null]) };
  const many = describeSpotlightDetails(trevo, manyAddons);
  assert.equal(many.addons.length, SPOTLIGHT_MAX_ADDONS_SHOWN);
  assert.equal(many.moreAddonCount, 6 - SPOTLIGHT_MAX_ADDONS_SHOWN, "blank and broken extras are not counted");
  assert.deepEqual(describeSpotlightDetails(null, null), { eyebrow: "", facts: [], addons: [], moreAddonCount: 0 });
});

test("one presentation per plan: free is simple, plus adds shop and facts, pro adds the extras", () => {
  const free = buildSpotlightPresentation("free", trevo, xSalada);
  assert.deepEqual([free.tier, free.eyebrow, free.facts.length, free.addons.length], ["free", "", 0, 0]);
  const plus = buildSpotlightPresentation("plus", trevo, xSalada);
  assert.deepEqual([plus.tier, plus.eyebrow, plus.facts.length, plus.addons.length], ["plus", "Lanchonete do Trevo · Lanches", 2, 0]);
  const pro = buildSpotlightPresentation("pro", trevo, xSalada);
  assert.deepEqual([pro.tier, pro.facts.length, pro.addons.length], ["pro", 2, 2]);
  assert.equal(buildSpotlightPresentation("gold", trevo, xSalada).tier, "free", "unknown plan falls back to the simple look");
  const desktopCss = readProjectFile("styles/styles_desktop.css");
  assert.match(desktopCss, /\.spotlight-card\.spotlight-tier-pro \{ display: grid;/, "pro puts photo beside the text on a computer");
});

test("sold-out products can be seen big but not ordered", () => {
  assert.deepEqual(describeSpotlightOrderButton({ productName: "X" }), { buttonLabel: "Pedir este", isDisabled: false });
  assert.deepEqual(describeSpotlightOrderButton({ soldOut: true }), { buttonLabel: "Esgotado hoje", isDisabled: true });
  assert.equal(describeSpotlightOrderButton(null).isDisabled, true);
});

test("bug orbit arrows over the bottom nav on iPhone: the nav stacks above page content and below dialogs", () => {
  const screensCss = readProjectFile("styles/styles_screens.css");
  const navMatch = screensCss.match(/\.bottom-navigation \{ position: sticky; z-index: (\d+); \}/);
  assert.ok(navMatch, "bottom navigation has its own z-index");
  const navLayer = Number(navMatch[1]);
  const allCss = ["styles/styles_base.css", "styles/styles_screens.css", "styles/styles_showcases.css"].map(readProjectFile).join("\n");
  const overlayLayers = [/\.sheet-overlay \{[^}]*z-index: (\d+)/, /\.dish-dialog \{[^}]*z-index: (\d+)/, /\.product-spotlight \{[^}]*z-index: (\d+)/]
    .map((pattern) => Number(allCss.match(pattern)[1]));
  overlayLayers.forEach((overlayLayer) => assert.ok(overlayLayer > navLayer, "dialogs cover the nav"));
  const pageLayers = Array.from(allCss.matchAll(/z-index: (\d+)/g), (match) => Number(match[1])).filter((layer) => layer < 50 && layer !== navLayer);
  pageLayers.forEach((layer) => assert.ok(layer < navLayer, "page layer " + layer + " stays under the nav"));
  assert.match(readProjectFile("styles/styles_showcases.css"), /\.orbit-stage \{ position: relative; isolation: isolate;/, "orbit keeps its arrows in its own layer");
});

test("tapping a product picture, the lanche do dia or a shelf item opens the spotlight, once", () => {
  const businessSource = readProjectFile("src/screen_business_page.js");
  assert.match(businessSource, /class="menu-product-emoji menu-product-zoom[^"]*" data-zoom-product-slug=/);
  assert.match(businessSource, /\[data-zoom-product-slug\]"\)\.forEach[\s\S]{0,200}openProductSpotlight\(business,/);
  const showcaseSource = readProjectFile("src/screen_plan_showcases.js");
  assert.match(showcaseSource, /dishButton\.addEventListener\("click", function \(\) \{ openProductSpotlight\(business, menuProduct, dishButton\); \}\);/);
  assert.match(showcaseSource, /if \(menuProduct\) \{ openProductSpotlight\(business, menuProduct,/);
  const spotlightSource = readProjectFile("src/screen_product_spotlight.js");
  assert.match(spotlightSource, /if \(!menuProduct \|\| document\.querySelector\(SPOTLIGHT_OPEN_GUARD_SELECTOR\)\) \{ return; \}/, "double tap opens one view");
  assert.match(spotlightSource, /attachModalHistoryEntry\(/, "phone back button closes it and stays on the store");
  assert.match(spotlightSource, /isBackdropTapTooSoon\(openedAtMs, Date\.now\(\)\)/, "the second tap of a double tap does not close it");
  assert.match(spotlightSource, /window\.addEventListener\("hashchange", closeAtOnce\)/);
  const indexHtml = readProjectFile("index.html");
  assert.ok(indexHtml.indexOf("src/product_spotlight_logic.js") < indexHtml.indexOf("src/screen_product_spotlight.js"));
  assert.ok(indexHtml.indexOf("src/screen_product_spotlight.js") < indexHtml.indexOf("src/screen_business_page.js"));
});

test("product view motion only runs when the person allows motion", () => {
  const motionCss = readProjectFile("styles/styles_motion.css");
  const motionBlockStart = motionCss.indexOf("@media (prefers-reduced-motion: no-preference)");
  assert.ok(motionCss.indexOf(".product-spotlight .spotlight-card { opacity: 0;") > motionBlockStart);
  assert.doesNotMatch(readProjectFile("styles/styles_showcases.css"), /\.spotlight-card \{[^}]*(opacity: 0|scale\()/, "without motion the card simply appears");
});
