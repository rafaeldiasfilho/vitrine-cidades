"use strict";
/* Product spotlight (big view of a product) and the 2026-12-04 iPhone bug where the orbit arrows drew over the bottom nav. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { buildSpotlightRevealOrigin, computeSpotlightTilt, describeSpotlightOrderButton, SPOTLIGHT_MAX_TILT_DEGREES } = require("../src/product_spotlight_logic.js");

const prototypeFolder = path.join(__dirname, "..");
const readProjectFile = (relativePath) => fs.readFileSync(path.join(prototypeFolder, relativePath), "utf8");

test("reveal starts at the centre of the tapped picture, clamped to the screen", () => {
  assert.deepEqual(buildSpotlightRevealOrigin({ left: 40, top: 300, width: 52, height: 52 }, 390, 844), { xPercent: 17, yPercent: 39 });
  assert.deepEqual(buildSpotlightRevealOrigin({ left: 500, top: -80, width: 20, height: 20 }, 390, 844), { xPercent: 100, yPercent: 0 });
  assert.deepEqual(buildSpotlightRevealOrigin(null, 390, 844), { xPercent: 50, yPercent: 50 });
  assert.deepEqual(buildSpotlightRevealOrigin({ left: 1, top: 1, width: 1, height: 1 }, 0, 844), { xPercent: 50, yPercent: 50 });
});

test("dragging turns the product and never past the limit", () => {
  assert.deepEqual(computeSpotlightTilt(0, 0, 300), { rotateX: 0, rotateY: 0 });
  assert.deepEqual(computeSpotlightTilt(75, 0, 300), { rotateX: 0, rotateY: SPOTLIGHT_MAX_TILT_DEGREES / 2 });
  assert.deepEqual(computeSpotlightTilt(-900, 900, 300), { rotateX: -SPOTLIGHT_MAX_TILT_DEGREES, rotateY: -SPOTLIGHT_MAX_TILT_DEGREES });
  assert.deepEqual(computeSpotlightTilt(50, -50, 0), { rotateX: 0, rotateY: 0 });
  assert.deepEqual(computeSpotlightTilt(1000, 0, 200, 10), { rotateX: 0, rotateY: 10 });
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

test("spotlight motion only runs when the person allows motion", () => {
  const motionCss = readProjectFile("styles/styles_motion.css");
  const motionBlockStart = motionCss.indexOf("@media (prefers-reduced-motion: no-preference)");
  assert.ok(motionCss.indexOf("@keyframes spotlight-rise") > motionBlockStart);
  assert.doesNotMatch(readProjectFile("styles/styles_showcases.css"), /spotlight-rise|clip-path: circle\(0/);
  assert.match(readProjectFile("src/screen_product_spotlight.js"), /if \(!prefersReducedMotion\) \{\s*stageElement\.addEventListener\("pointerdown"/);
});
