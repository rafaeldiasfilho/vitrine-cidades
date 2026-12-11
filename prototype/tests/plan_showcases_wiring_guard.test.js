"use strict";
/* Guards for the plan demo stores (package 6): data, files, script order, motion and pharmacy rules. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { DEMO_FOOD_BUSINESSES } = require("../data/demo_food_businesses_data.js");
const { DEMO_PHARMACIES } = require("../data/demo_pharmacy_data.js");
const { DEMO_CATEGORIES } = require("../data/demo_city_data.js");
const { PLAN_DEMO_STORES } = require("../src/plan_showcase_logic.js");
const { isMerchantFeatureEnabled, resolveMerchantPlan } = require("../src/merchant_plan_logic.js");
const { FACADE_PAINT_COLORS, pickFacadePaintColor } = require("../src/storefront_logic.js");

const projectRoot = path.join(__dirname, "..");
const readProjectFile = (relativePath) => fs.readFileSync(path.join(projectRoot, relativePath), "utf8").replace(/\?v=[0-9a-f]+"/g, '"');
const allBusinesses = DEMO_FOOD_BUSINESSES.concat(DEMO_PHARMACIES);

test("each demo store on the Planos screen exists and is on the plan it demonstrates", () => {
  Object.entries(PLAN_DEMO_STORES).forEach(([planName, demoStores]) => {
    demoStores.forEach((demoStore) => {
      const business = allBusinesses.find((candidate) => candidate.businessSlug === demoStore.businessSlug);
      assert.ok(business, demoStore.businessSlug + " exists");
      assert.equal(resolveMerchantPlan(business).planName, planName, demoStore.businessSlug + " plan");
    });
  });
});

test("Sushi Hana is a Pro store with a video file that exists and the effects its merchant turned on", () => {
  const sushiHana = DEMO_FOOD_BUSINESSES.find((business) => business.businessSlug === "sushi-hana-demo");
  assert.equal(sushiHana.merchantPlan, "pro");
  assert.equal(sushiHana.showcaseStyle, undefined, "the sushi belt was removed (spec v1.1)");
  assert.deepEqual(sushiHana.storeEffects, ["prateleira", "video", "story"]);
  assert.ok(DEMO_CATEGORIES.some((category) => category.categorySlug === sushiHana.categorySlug));
  assert.ok(fs.existsSync(path.join(projectRoot, sushiHana.productVideo.videoSrc)), "video file");
  assert.ok(fs.existsSync(path.join(projectRoot, sushiHana.productVideo.posterSrc)), "poster file");
  assert.ok(fs.statSync(path.join(projectRoot, sushiHana.productVideo.videoSrc)).size < 400 * 1024, "video stays light for phones");
  const productSlugs = sushiHana.menuSections.flatMap((menuSection) => menuSection.products.map((menuProduct) => menuProduct.productSlug));
  assert.ok(productSlugs.includes(sushiHana.productVideo.productSlug), "video points to a real product");
});

test("the Japanese category has its own paint and tile colours", () => {
  assert.ok(FACADE_PAINT_COLORS.laca);
  assert.equal(pickFacadePaintColor({ categorySlug: "japonesa" }), FACADE_PAINT_COLORS.laca);
  const screensCss = readProjectFile("styles/styles_screens.css");
  assert.match(screensCss, /\.category-tile\.tile-japonesa\s*\{/);
});

test("pharmacies: no showcase data, and showcase/video/story stay off even on Pro", () => {
  DEMO_PHARMACIES.forEach((pharmacy) => {
    assert.equal(pharmacy.showcaseStyle, undefined, pharmacy.businessSlug);
    assert.equal(pharmacy.productVideo, undefined, pharmacy.businessSlug);
    const proPharmacy = Object.assign({}, pharmacy, { merchantPlan: "pro" });
    ["featured_product_showcase", "product_video", "story_image_generator", "featured_highlights"].forEach((featureName) => {
      assert.equal(isMerchantFeatureEnabled(proPharmacy, featureName), false, featureName);
    });
  });
});

test("index.html loads every script that exists, logic before the screens that use it", () => {
  const indexHtml = readProjectFile("index.html");
  const scriptPaths = [...indexHtml.matchAll(/<script src="([^"]+)"/g)].map((match) => match[1]);
  scriptPaths.forEach((scriptPath) => assert.ok(fs.existsSync(path.join(projectRoot, scriptPath)), scriptPath));
  const order = (scriptName) => scriptPaths.indexOf("src/" + scriptName);
  ["plan_showcase_logic.js", "screen_plan_showcases.js", "screen_plans.js"].forEach((scriptName) => {
    assert.ok(order(scriptName) !== -1, scriptName + " loaded");
  });
  assert.ok(order("merchant_plan_logic.js") < order("plan_showcase_logic.js"));
  assert.ok(order("screen_plan_showcases.js") < order("screen_business_page.js"));
  assert.match(indexHtml, /href="styles\/styles_showcases\.css"/);
});

test("router and links reach the Planos screen", () => {
  assert.match(readProjectFile("src/app_router.js"), /routeName === "planos"(?: && !arePlanScreensArchived\(\))?\) \{ renderPlansScreen/);
  assert.match(readProjectFile("src/screen_home.js"), /href="#\/planos"/);
  /* 10/12: the store band links to its own plan, #/planos/<plano> (built in buildPlanDemoNote). */
  assert.match(readProjectFile("src/screen_plan_showcases.js"), /href="' \+ planNote\.plansLinkHash/);
});

test("every JS animation in the showcases checks the reduced-motion preference", () => {
  ["src/screen_plan_showcases.js", "src/screen_plans.js"].forEach((filePath) => {
    const source = readProjectFile(filePath);
    const usesMotion = /\.animate\(|requestAnimationFrame/.test(source);
    if (usesMotion) { assert.match(source, /readPrefersReducedMotion\(\)/, filePath); }
  });
});

