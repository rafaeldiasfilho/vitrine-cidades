"use strict";
/* Product view (the old "holofote", a clean card since 2026-12-05). Its job, in Rafael's words: make the shop's product
   look its best. So besides the button, it gathers the true details that make someone want it: which shop and menu
   section it comes from, how soon it is ready, delivery or pickup, and the extras it can take. Nothing invented. Pure, no DOM. */

var SPOTLIGHT_MAX_ADDONS_SHOWN = 4;

/* The button under the product: sold-out products can be looked at but not ordered. */
function describeSpotlightOrderButton(menuProduct) {
  if (!menuProduct) { return { buttonLabel: "Indisponível", isDisabled: true }; }
  if (menuProduct.soldOut === true) { return { buttonLabel: "Esgotado hoje", isDisabled: true }; }
  return { buttonLabel: "Pedir este", isDisabled: false };
}

/* The menu section a product sits in ("" when it is not found). */
function findSpotlightSectionName(business, menuProduct) {
  if (!business || !menuProduct || !Array.isArray(business.menuSections)) { return ""; }
  for (var sectionIndex = 0; sectionIndex < business.menuSections.length; sectionIndex += 1) {
    var menuSection = business.menuSections[sectionIndex];
    if (menuSection && Array.isArray(menuSection.products) && menuSection.products.some(function (sectionProduct) { return sectionProduct && sectionProduct.productSlug === menuProduct.productSlug; })) {
      return typeof menuSection.sectionName === "string" ? menuSection.sectionName : "";
    }
  }
  return "";
}

/* Everything under the photo besides name, description and price:
   eyebrow  "Lanchonete do Trevo · Lanches"
   facts    short true lines from the shop's own data (ready time, delivery/pickup)
   addons   up to SPOTLIGHT_MAX_ADDONS_SHOWN extras with their price in cents, and how many more there are. */
function describeSpotlightDetails(business, menuProduct) {
  var shop = business || {};
  var eyebrowParts = [];
  if (typeof shop.businessName === "string" && shop.businessName.trim()) { eyebrowParts.push(shop.businessName.trim()); }
  var sectionName = findSpotlightSectionName(shop, menuProduct);
  if (sectionName.trim()) { eyebrowParts.push(sectionName.trim()); }
  var facts = [];
  if (shop.avgPrepMinutes > 0) { facts.push("Pronto em ~" + Math.round(shop.avgPrepMinutes) + " min"); }
  if (shop.deliveryAvailable === true && shop.pickupAvailable === true) { facts.push("Entrega ou retirada"); }
  else if (shop.deliveryAvailable === true) { facts.push("Entrega"); }
  else if (shop.pickupAvailable === true) { facts.push("Retirada no balcão"); }
  var allAddons = menuProduct && Array.isArray(menuProduct.addons) ? menuProduct.addons.filter(function (addon) {
    return addon && typeof addon.addonName === "string" && addon.addonName.trim() && addon.priceCents >= 0;
  }) : [];
  var addons = allAddons.slice(0, SPOTLIGHT_MAX_ADDONS_SHOWN).map(function (addon) { return { addonName: addon.addonName.trim(), priceCents: addon.priceCents }; });
  return { eyebrow: eyebrowParts.join(" · "), facts: facts, addons: addons, moreAddonCount: allAddons.length - addons.length };
}

/* One presentation per plan, each one making the product look good, richer as the plan grows (Rafael, 2026-12-05):
   free  name, description, price and button on the shop's backdrop. Simple and tidy.
   plus  + the big photo that settles from a slight zoom, the shop and section above the name, ready time and delivery.
   pro   + the extras it can take, a taller photo and, on a computer, photo beside the text like a magazine page.
   An unknown plan gets the free one. */
var SPOTLIGHT_TIERS = ["free", "plus", "pro"];
function buildSpotlightPresentation(planName, business, menuProduct) {
  var tier = SPOTLIGHT_TIERS.indexOf(planName) === -1 ? "free" : planName;
  var details = describeSpotlightDetails(business, menuProduct);
  var isFree = tier === "free";
  return {
    tier: tier,
    eyebrow: isFree ? "" : details.eyebrow,
    facts: isFree ? [] : details.facts,
    addons: tier === "pro" ? details.addons : [],
    moreAddonCount: tier === "pro" ? details.moreAddonCount : 0
  };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    SPOTLIGHT_MAX_ADDONS_SHOWN: SPOTLIGHT_MAX_ADDONS_SHOWN, describeSpotlightOrderButton: describeSpotlightOrderButton,
    findSpotlightSectionName: findSpotlightSectionName, describeSpotlightDetails: describeSpotlightDetails,
    SPOTLIGHT_TIERS: SPOTLIGHT_TIERS, buildSpotlightPresentation: buildSpotlightPresentation
  };
}
