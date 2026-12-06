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

/* One presentation per plan, each one making the product look good, but clearly apart (Rafael, 2026-12-05, round 2:
   "nem parece que é Grátis, Plus e Pro"):
   free  a tidy small card: the product's emoji in a small tile beside its name, description, price and button.
         No big picture, no seal, no caption. Good, but plainly the simple one.
   plus  the big photo that settles from a slight zoom, the shop and section above the name, ready time and delivery.
   pro   the full showcase: on a phone it fills the screen with the photo edge to edge; the extras are chips that can
         be ticked right there (the price follows), and a strip "Mais da loja" shows other products to jump to.
   An unknown plan gets the free one. */
var SPOTLIGHT_TIERS = ["free", "plus", "pro"];
var SPOTLIGHT_MORE_FROM_SHOP_MAX = 6;
function buildSpotlightPresentation(planName, business, menuProduct) {
  var tier = SPOTLIGHT_TIERS.indexOf(planName) === -1 ? "free" : planName;
  var details = describeSpotlightDetails(business, menuProduct);
  var isFree = tier === "free";
  var isPro = tier === "pro";
  return {
    tier: tier,
    showStagePicture: !isFree,
    eyebrow: isFree ? "" : details.eyebrow,
    facts: isFree ? [] : details.facts,
    addons: isPro ? details.addons : [],
    moreAddonCount: isPro ? details.moreAddonCount : 0,
    canPickAddons: isPro && details.addons.length > 0,
    moreFromShop: isPro ? listSpotlightMoreFromShop(business, menuProduct) : []
  };
}

/* Pro's "Mais da loja": other products of the same shop, in menu order, sold out ones left out, at most SPOTLIGHT_MORE_FROM_SHOP_MAX. */
function listSpotlightMoreFromShop(business, menuProduct) {
  if (!business || !Array.isArray(business.menuSections)) { return []; }
  var currentSlug = menuProduct ? menuProduct.productSlug : null;
  var found = [];
  business.menuSections.forEach(function (menuSection) {
    (menuSection && Array.isArray(menuSection.products) ? menuSection.products : []).forEach(function (sectionProduct) {
      if (!sectionProduct || !sectionProduct.productSlug || sectionProduct.productSlug === currentSlug || sectionProduct.soldOut === true) { return; }
      found.push(sectionProduct.productSlug);
    });
  });
  return found.slice(0, SPOTLIGHT_MORE_FROM_SHOP_MAX);
}

/* Price shown under a Pro product while extras are ticked: unit price plus the ticked extras (indexes into the shown list). */
function calculateSpotlightTotalCents(priceCents, addons, selectedIndexes) {
  var total = Number.isInteger(priceCents) && priceCents > 0 ? priceCents : 0;
  var list = Array.isArray(addons) ? addons : [];
  var seen = {};
  (Array.isArray(selectedIndexes) ? selectedIndexes : []).forEach(function (addonIndex) {
    var addon = list[addonIndex];
    if (seen[addonIndex] || !addon || !Number.isInteger(addon.priceCents) || addon.priceCents < 0) { return; }
    seen[addonIndex] = true;
    total += addon.priceCents;
  });
  return total;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    SPOTLIGHT_MAX_ADDONS_SHOWN: SPOTLIGHT_MAX_ADDONS_SHOWN, describeSpotlightOrderButton: describeSpotlightOrderButton,
    findSpotlightSectionName: findSpotlightSectionName, describeSpotlightDetails: describeSpotlightDetails,
    SPOTLIGHT_TIERS: SPOTLIGHT_TIERS, buildSpotlightPresentation: buildSpotlightPresentation,
    SPOTLIGHT_MORE_FROM_SHOP_MAX: SPOTLIGHT_MORE_FROM_SHOP_MAX, listSpotlightMoreFromShop: listSpotlightMoreFromShop, calculateSpotlightTotalCents: calculateSpotlightTotalCents
  };
}
