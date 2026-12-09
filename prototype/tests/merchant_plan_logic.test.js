"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  resolveMerchantPlan, listMerchantPlanFeatures, isMerchantFeatureEnabled, countMerchantProducts,
  checkMerchantProductLimit, buildMerchantPlanClassNames, setMerchantPlanInBusiness
} = require("../src/merchant_plan_logic.js");

function buildFoodBusiness(merchantPlan, productsCount) {
  const products = Array.from({ length: productsCount }, (_, productIndex) => ({ productSlug: "p" + productIndex }));
  return { businessSlug: "demo", merchantPlan: merchantPlan, menuSections: [{ sectionName: "A", products: products }] };
}
const PHARMACY_PRO = { businessSlug: "farma", merchantPlan: "pro", pharmacyProducts: [{ productName: "Vitamina C" }] };

test("each plan includes every feature of the plans before it", () => {
  const freeFeatures = listMerchantPlanFeatures("free");
  const plusFeatures = listMerchantPlanFeatures("plus");
  const proFeatures = listMerchantPlanFeatures("pro");
  freeFeatures.forEach((featureName) => assert.ok(plusFeatures.includes(featureName), featureName));
  plusFeatures.forEach((featureName) => assert.ok(proFeatures.includes(featureName), featureName));
  assert.ok(proFeatures.length > plusFeatures.length && plusFeatures.length > freeFeatures.length);
});

test("plan matrix: photos from Plus, showcase from Pro", () => {
  assert.equal(isMerchantFeatureEnabled(buildFoodBusiness("free", 1), "menu_basic_motion"), true);
  assert.equal(isMerchantFeatureEnabled(buildFoodBusiness("free", 1), "product_photos"), false);
  assert.equal(isMerchantFeatureEnabled(buildFoodBusiness("plus", 1), "product_photos"), true);
  assert.equal(isMerchantFeatureEnabled(buildFoodBusiness("plus", 1), "featured_product_showcase"), false);
  assert.equal(isMerchantFeatureEnabled(buildFoodBusiness("pro", 1), "featured_product_showcase"), true);
});

test("missing plan falls back to free; unknown plan reports an error and falls back to free", () => {
  assert.deepEqual(resolveMerchantPlan({ businessSlug: "x" }), { code: "SUCCESS_PLAN_RESOLVED", planName: "free" });
  assert.deepEqual(resolveMerchantPlan(null), { code: "SUCCESS_PLAN_RESOLVED", planName: "free" });
  assert.deepEqual(resolveMerchantPlan({ merchantPlan: "gold" }), { code: "ERROR_UNKNOWN_PLAN", planName: "free" });
  assert.equal(isMerchantFeatureEnabled({ merchantPlan: "gold" }, "product_photos"), false);
});

test("unknown feature is never enabled, even on Pro", () => {
  assert.equal(isMerchantFeatureEnabled(buildFoodBusiness("pro", 1), "teleport_order"), false);
  assert.deepEqual(listMerchantPlanFeatures("gold"), []);
});

test("pharmacy gets no promotion or showcase, whatever the plan", () => {
  for (const featureName of ["featured_highlights", "featured_product_showcase", "story_image_generator", "product_video"]) {
    assert.equal(isMerchantFeatureEnabled(PHARMACY_PRO, featureName), false, featureName);
  }
  assert.equal(isMerchantFeatureEnabled(PHARMACY_PRO, "store_qr_code"), true);
});

test("product limit: 30 on free, 150 on plus, none on pro", () => {
  assert.equal(checkMerchantProductLimit(buildFoodBusiness("free", 30)).code, "SUCCESS_WITHIN_PRODUCT_LIMIT");
  assert.deepEqual(checkMerchantProductLimit(buildFoodBusiness("free", 31)), { code: "ERROR_PRODUCT_LIMIT_REACHED", productCount: 31, productLimit: 30 });
  assert.equal(checkMerchantProductLimit(buildFoodBusiness("plus", 150)).code, "SUCCESS_WITHIN_PRODUCT_LIMIT");
  assert.equal(checkMerchantProductLimit(buildFoodBusiness("pro", 400)).productLimit, null);
  assert.equal(countMerchantProducts(PHARMACY_PRO), 1);
  assert.equal(countMerchantProducts(null), 0);
});

test("class names follow plan and drop motion when the person asked for less", () => {
  assert.equal(buildMerchantPlanClassNames(buildFoodBusiness("free", 1), false), "plan-free motion-basic");
  assert.equal(buildMerchantPlanClassNames(buildFoodBusiness("pro", 1), false), "plan-pro motion-rich");
  assert.equal(buildMerchantPlanClassNames(buildFoodBusiness("pro", 1), true), "plan-pro motion-off");
});

test("switching plan returns a copy and rejects unknown plans", () => {
  const original = buildFoodBusiness("free", 1);
  const switchResult = setMerchantPlanInBusiness(original, "pro");
  assert.equal(switchResult.code, "SUCCESS_PLAN_UPDATED");
  assert.equal(switchResult.business.merchantPlan, "pro");
  assert.equal(original.merchantPlan, "free");
  assert.equal(setMerchantPlanInBusiness(original, "gold").code, "ERROR_UNKNOWN_PLAN");
  assert.equal(setMerchantPlanInBusiness(null, "pro").code, "ERROR_MISSING_BUSINESS");
});

test("demo data: every business has a known plan and stays within its product limit", () => {
  const dataSource = ["demo_food_businesses_data.js", "demo_pharmacy_data.js"]
    .map((fileName) => fs.readFileSync(path.join(__dirname, "..", "data", fileName), "utf8")).join("\n");
  const sandbox = {};
  new Function("sandbox", dataSource + "\nsandbox.food = DEMO_FOOD_BUSINESSES; sandbox.pharmacies = DEMO_PHARMACIES;")(sandbox);
  sandbox.food.concat(sandbox.pharmacies).forEach((business) => {
    assert.equal(resolveMerchantPlan(business).code, "SUCCESS_PLAN_RESOLVED", business.businessSlug);
    assert.equal(checkMerchantProductLimit(business).code, "SUCCESS_WITHIN_PRODUCT_LIMIT", business.businessSlug);
  });
  assert.deepEqual([...new Set(sandbox.food.map((business) => business.merchantPlan))].sort(), ["free", "plus", "pro"]);
});

test("wiring: screens ask the plan helpers and index.html loads the logic before the screens", () => {
  const readProjectFile = (relativePath) => fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8").replace(/\?v=[0-9a-f]+"/g, '"');
  assert.match(readProjectFile("src/screen_business_page.js"), /buildMerchantPlanClassNames\(/);
  assert.match(readProjectFile("src/screen_merchant_panel.js"), /setMerchantPlanInBusiness\(/);
  const indexSource = readProjectFile("index.html");
  const logicAt = indexSource.indexOf('src="src/merchant_plan_logic.js"');
  assert.ok(logicAt > 0 && logicAt < indexSource.indexOf('src="src/screen_'));
  assert.ok(indexSource.includes('href="styles/styles_motion.css"'));
});

test("guard: every animation rule in styles_motion.css sits under prefers-reduced-motion: no-preference", () => {
  const motionSource = fs.readFileSync(path.join(__dirname, "..", "styles", "styles_motion.css"), "utf8");
  const outsideMedia = motionSource.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}/g, "");
  assert.doesNotMatch(outsideMedia, /animation|transition|@keyframes/);
  assert.match(motionSource, /prefers-reduced-motion: no-preference/);
});

/* Bug 09/12 (Especificação Mestra v1.1, 10.5, aceita pelo dono): o QR da loja era só do Plus; o básico é grátis
   para todas as lojas, porque também divulga o app. */
test("regressão: QR da loja liberado no plano Grátis", () => {
  assert.equal(isMerchantFeatureEnabled({ businessSlug: "x", merchantPlan: "free", menuSections: [] }, "store_qr_code"), true);
});
