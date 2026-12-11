"use strict";
/* Merchant plans (Grátis / Plus / Pro): which features a business gets. Pure, no DOM.
   Demo only: in the prototype the plan is a field in the fictitious data, so the lock is visual, not a real paywall. */

/* 2026-12-07, owner's call: plan screens were archived while the app concept was reworked (docs/CONTEXT.md); 2026-12-10 they came
   back with the effects gallery (ROADMAP-TELAS item 5), so the flag is false.
   true hides the #/planos screen, links to it, the plan band on store pages and the "ver como plano" switches.
   The code stays; set false to bring them back. The state before archiving is main commit 5c0bd6a. */
var PLAN_SCREENS_ARCHIVED = false;

function arePlanScreensArchived() { return PLAN_SCREENS_ARCHIVED === true; }

var MERCHANT_PLAN_ORDER = ["free", "plus", "pro"];
var MERCHANT_PLAN_LABELS = { free: "Grátis", plus: "Plus", pro: "Pro" };
/* Each plan lists only what it adds; a plan also gets everything from the plans before it. */
var MERCHANT_PLAN_ADDED_FEATURES = {
  free: ["menu_basic_motion", "sales_summary", "store_qr_code"], /* QR grátis: spec v1.1, 10.5 (09/12) */
  plus: ["custom_accent_theme", "product_photos", "featured_highlights", "weekly_stats"],
  pro: ["featured_product_showcase", "rich_motion", "product_video", "story_image_generator", "sales_reports"]
};
/* Monthly prices in reais, set by Rafael on 2026-12-10 (Plus 140, Pro 200). */
var MERCHANT_PLAN_MONTHLY_PRICES = { free: 0, plus: 140, pro: 200 };
var MERCHANT_PLAN_PRODUCT_LIMITS = { free: 30, plus: 150, pro: null };
/* RDC 44/2009 art. 54 (not legal advice): pharmacies get no promotion or product showcase, whatever the plan. */
var PHARMACY_BLOCKED_FEATURES = ["featured_highlights", "featured_product_showcase", "story_image_generator", "product_video"];

function resolveMerchantPlan(business) {
  var planName = business ? business.merchantPlan : undefined;
  if (planName === undefined || planName === null) { return { code: "SUCCESS_PLAN_RESOLVED", planName: "free" }; }
  if (MERCHANT_PLAN_ORDER.indexOf(planName) === -1) { return { code: "ERROR_UNKNOWN_PLAN", planName: "free" }; }
  return { code: "SUCCESS_PLAN_RESOLVED", planName: planName };
}

function listMerchantPlanFeatures(planName) {
  var planIndex = MERCHANT_PLAN_ORDER.indexOf(planName);
  if (planIndex === -1) { return []; }
  var planFeatures = [];
  MERCHANT_PLAN_ORDER.slice(0, planIndex + 1).forEach(function (includedPlan) {
    planFeatures = planFeatures.concat(MERCHANT_PLAN_ADDED_FEATURES[includedPlan]);
  });
  return planFeatures;
}

function isPharmacyBusiness(business) {
  return Boolean(business) && Array.isArray(business.pharmacyProducts);
}

function isMerchantFeatureEnabled(business, featureName) {
  if (isPharmacyBusiness(business) && PHARMACY_BLOCKED_FEATURES.indexOf(featureName) !== -1) { return false; }
  return listMerchantPlanFeatures(resolveMerchantPlan(business).planName).indexOf(featureName) !== -1;
}

function countMerchantProducts(business) {
  if (!business) { return 0; }
  if (Array.isArray(business.pharmacyProducts)) { return business.pharmacyProducts.length; }
  return (business.menuSections || []).reduce(function (productCount, menuSection) {
    return productCount + (menuSection.products || []).length;
  }, 0);
}

function checkMerchantProductLimit(business) {
  var planName = resolveMerchantPlan(business).planName;
  var productLimit = MERCHANT_PLAN_PRODUCT_LIMITS[planName];
  var productCount = countMerchantProducts(business);
  if (productLimit !== null && productCount > productLimit) {
    return { code: "ERROR_PRODUCT_LIMIT_REACHED", productCount: productCount, productLimit: productLimit };
  }
  return { code: "SUCCESS_WITHIN_PRODUCT_LIMIT", productCount: productCount, productLimit: productLimit };
}

function buildMerchantPlanClassNames(business, prefersReducedMotion) {
  var planName = resolveMerchantPlan(business).planName;
  var classNames = ["plan-" + planName];
  if (prefersReducedMotion === true) { return classNames.concat("motion-off").join(" "); }
  classNames.push(isMerchantFeatureEnabled(business, "rich_motion") ? "motion-rich" : "motion-basic");
  return classNames.join(" ");
}

/* Immutable, like setProductSoldOutInBusiness: returns a copy for the panel's "view as plan" switch. */
function setMerchantPlanInBusiness(business, planName) {
  if (!business) { return { code: "ERROR_MISSING_BUSINESS" }; }
  if (MERCHANT_PLAN_ORDER.indexOf(planName) === -1) { return { code: "ERROR_UNKNOWN_PLAN" }; }
  return { code: "SUCCESS_PLAN_UPDATED", business: Object.assign({}, business, { merchantPlan: planName }) };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    MERCHANT_PLAN_ORDER: MERCHANT_PLAN_ORDER, MERCHANT_PLAN_LABELS: MERCHANT_PLAN_LABELS,
    MERCHANT_PLAN_MONTHLY_PRICES: MERCHANT_PLAN_MONTHLY_PRICES, resolveMerchantPlan: resolveMerchantPlan, listMerchantPlanFeatures: listMerchantPlanFeatures,
    isMerchantFeatureEnabled: isMerchantFeatureEnabled, countMerchantProducts: countMerchantProducts,
    checkMerchantProductLimit: checkMerchantProductLimit, buildMerchantPlanClassNames: buildMerchantPlanClassNames,
    setMerchantPlanInBusiness: setMerchantPlanInBusiness, arePlanScreensArchived: arePlanScreensArchived,
    isPharmacyBusiness: isPharmacyBusiness
  };
}
