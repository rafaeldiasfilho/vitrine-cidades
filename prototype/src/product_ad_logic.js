"use strict";
/* Product ad ("anúncio"): each shop dresses its product pictures its own way, like its facade.
   The owner picks a backdrop, a colour, a frame, a seal and a short caption for the whole shop, a menu section
   or one product; the most specific choice wins. A real photo shows only on plans with "product_photos"
   (Plus and Pro); without it the product's emoji sits on the same backdrop. Pure, no DOM. */

var PRODUCT_AD_BACKDROPS = {
  dark: "Escuro com luz",
  wood: "Mesa de madeira",
  store: "Cor da loja",
  light: "Claro",
  pattern: "Estampa",
  photo: "Minha foto inteira"
};
var PRODUCT_AD_TONES = {
  carvao: "#2A2420",
  bandeira: "#1D5B3C",
  rosa: "#F9C9D4",
  ceu: "#6CC3F0",
  areia: "#F4D9B0",
  tomate: "#C0392B"
};
/* square: list with a picture beside the name; wide: one big 4:3 card per row; tall: two 4:5 cards per row. */
var PRODUCT_AD_FRAMES = { square: "Quadrado", wide: "Retangular", tall: "Alto" };
var PRODUCT_AD_BADGES = { none: "", novo: "Novo", "mais-pedido": "Mais pedido", promocao: "Promoção", "feito-hoje": "Feito hoje", custom: "" };
var PRODUCT_AD_TEXT_LIMITS = { badgeText: 18, caption: 28 };
var PRODUCT_AD_DEFAULT_STYLE = { backdrop: "store", tone: "areia", frame: "square", badge: "none", badgeText: "", caption: "" };
/* The frame changes the whole list layout, so a product cannot have its own: only the shop or a section. */
var PRODUCT_AD_SCOPE_FIELDS = {
  store: ["backdrop", "tone", "frame", "badge", "badgeText", "caption"],
  section: ["backdrop", "tone", "frame", "badge", "badgeText", "caption"],
  product: ["backdrop", "tone", "badge", "badgeText", "caption"]
};

function cleanAdText(rawText, maxLength) {
  return String(rawText === undefined || rawText === null ? "" : rawText).replace(/\s+/g, " ").trim().slice(0, maxLength);
}

/* Keeps only known fields with valid values; anything else is dropped (falls back to the next level). */
function sanitizeProductAdStyle(rawStyle, scopeName) {
  var allowedFields = PRODUCT_AD_SCOPE_FIELDS[scopeName] || PRODUCT_AD_SCOPE_FIELDS.store;
  var cleanStyle = {};
  if (!rawStyle || typeof rawStyle !== "object") { return cleanStyle; }
  allowedFields.forEach(function (fieldName) {
    if (!Object.prototype.hasOwnProperty.call(rawStyle, fieldName)) { return; }
    var fieldValue = rawStyle[fieldName];
    if (fieldName === "backdrop" && Object.prototype.hasOwnProperty.call(PRODUCT_AD_BACKDROPS, fieldValue)) { cleanStyle.backdrop = fieldValue; }
    if (fieldName === "tone" && Object.prototype.hasOwnProperty.call(PRODUCT_AD_TONES, fieldValue)) { cleanStyle.tone = fieldValue; }
    if (fieldName === "frame" && Object.prototype.hasOwnProperty.call(PRODUCT_AD_FRAMES, fieldValue)) { cleanStyle.frame = fieldValue; }
    if (fieldName === "badge" && Object.prototype.hasOwnProperty.call(PRODUCT_AD_BADGES, fieldValue)) { cleanStyle.badge = fieldValue; }
    if (fieldName === "badgeText") { cleanStyle.badgeText = cleanAdText(fieldValue, PRODUCT_AD_TEXT_LIMITS.badgeText); }
    if (fieldName === "caption") { cleanStyle.caption = cleanAdText(fieldValue, PRODUCT_AD_TEXT_LIMITS.caption); }
  });
  return cleanStyle;
}

function findMenuSectionOfProduct(business, productSlug) {
  var sections = business && Array.isArray(business.menuSections) ? business.menuSections : [];
  for (var sectionIndex = 0; sectionIndex < sections.length; sectionIndex += 1) {
    var products = Array.isArray(sections[sectionIndex].products) ? sections[sectionIndex].products : [];
    for (var productIndex = 0; productIndex < products.length; productIndex += 1) {
      if (products[productIndex].productSlug === productSlug) { return { sectionIndex: sectionIndex, menuSection: sections[sectionIndex], menuProduct: products[productIndex] }; }
    }
  }
  return null;
}

function canShowProductPhoto(business, menuProduct) {
  var hasPhoto = Boolean(menuProduct && menuProduct.productPhoto && typeof menuProduct.productPhoto.src === "string" && menuProduct.productPhoto.src);
  var planAllows = typeof isMerchantFeatureEnabled === "function" ? isMerchantFeatureEnabled(business, "product_photos") : true;
  return hasPhoto && planAllows;
}

/* What one product's picture should look like: shop style, then its section's, then its own. */
function resolveProductAd(business, menuProduct) {
  if (!business || !menuProduct) { return { code: "ERROR_MISSING_PRODUCT" }; }
  var location = findMenuSectionOfProduct(business, menuProduct.productSlug);
  var style = Object.assign({}, PRODUCT_AD_DEFAULT_STYLE,
    sanitizeProductAdStyle(business.productAdStyle, "store"),
    sanitizeProductAdStyle(location ? location.menuSection.adStyle : null, "section"),
    sanitizeProductAdStyle(menuProduct.adStyle, "product"));
  var showPhoto = canShowProductPhoto(business, menuProduct);
  /* "Minha foto inteira" without a photo to show would be an empty box: fall back to the shop colour. */
  var backdrop = style.backdrop === "photo" && !showPhoto ? "store" : style.backdrop;
  var badgeLabel = style.badge === "custom" ? style.badgeText : PRODUCT_AD_BADGES[style.badge];
  return {
    code: "SUCCESS_AD_RESOLVED",
    backdrop: backdrop,
    tone: style.tone,
    toneHex: PRODUCT_AD_TONES[style.tone],
    isDarkTone: ["carvao", "bandeira", "tomate"].indexOf(style.tone) !== -1,
    frame: style.frame,
    badge: style.badge,
    badgeText: style.badgeText,
    badgeLabel: badgeLabel || "",
    caption: style.caption,
    photoSrc: showPhoto ? menuProduct.productPhoto.src : "",
    photoFit: showPhoto && backdrop === "photo" ? "cover" : "framed",
    photoCredit: showPhoto ? String(menuProduct.productPhoto.credit || "") : "",
    productEmoji: menuProduct.productEmoji || "🍽️",
    soldOut: Boolean(menuProduct.soldOut)
  };
}

/* The frame used by a whole section (its own choice, else the shop's). */
function resolveSectionAdFrame(business, menuSection) {
  var style = Object.assign({}, PRODUCT_AD_DEFAULT_STYLE,
    sanitizeProductAdStyle(business && business.productAdStyle, "store"),
    sanitizeProductAdStyle(menuSection && menuSection.adStyle, "section"));
  return style.frame;
}

function stripFields(rawStyle, fieldNames) {
  if (!rawStyle || typeof rawStyle !== "object") { return undefined; }
  var keptStyle = {};
  Object.keys(rawStyle).forEach(function (fieldName) { if (fieldNames.indexOf(fieldName) === -1) { keptStyle[fieldName] = rawStyle[fieldName]; } });
  return Object.keys(keptStyle).length > 0 ? keptStyle : undefined;
}

function assignOrDelete(targetObject, fieldName, value) {
  if (value === undefined) { delete targetObject[fieldName]; } else { targetObject[fieldName] = value; }
}

/* Saves the owner's choices. scopeName: "store" (whole shop), "section" (the product's section) or "product".
   A wider choice clears the same fields set lower down, so "aplicar na loja inteira" really reaches every product.
   Returns a new business; the original is not changed. */
function setProductAdStyleInBusiness(business, scopeName, productSlug, stylePatch) {
  if (!business || !Array.isArray(business.menuSections)) { return { code: "ERROR_MISSING_BUSINESS" }; }
  if (!PRODUCT_AD_SCOPE_FIELDS[scopeName]) { return { code: "ERROR_UNKNOWN_SCOPE" }; }
  var location = findMenuSectionOfProduct(business, productSlug);
  if (scopeName !== "store" && !location) { return { code: "ERROR_PRODUCT_NOT_FOUND" }; }
  var cleanPatch = sanitizeProductAdStyle(stylePatch, scopeName);
  var patchedFields = Object.keys(cleanPatch);
  if (patchedFields.length === 0) { return { code: "ERROR_NOTHING_TO_SAVE" }; }

  var updatedBusiness = Object.assign({}, business);
  if (scopeName === "store") {
    updatedBusiness.productAdStyle = Object.assign({}, sanitizeProductAdStyle(business.productAdStyle, "store"), cleanPatch);
  }
  updatedBusiness.menuSections = business.menuSections.map(function (menuSection, sectionIndex) {
    var isTargetSection = location && sectionIndex === location.sectionIndex;
    var reachesSection = scopeName === "store" || (scopeName === "section" && isTargetSection);
    var reachesProducts = reachesSection || (scopeName === "product" && isTargetSection);
    if (!reachesProducts) { return menuSection; }
    var updatedSection = Object.assign({}, menuSection);
    if (scopeName === "store") { assignOrDelete(updatedSection, "adStyle", stripFields(menuSection.adStyle, patchedFields)); }
    if (scopeName === "section") { updatedSection.adStyle = Object.assign({}, sanitizeProductAdStyle(menuSection.adStyle, "section"), cleanPatch); }
    updatedSection.products = menuSection.products.map(function (menuProduct) {
      if (scopeName === "product") {
        if (menuProduct.productSlug !== productSlug) { return menuProduct; }
        return Object.assign({}, menuProduct, { adStyle: Object.assign({}, sanitizeProductAdStyle(menuProduct.adStyle, "product"), cleanPatch) });
      }
      var updatedProduct = Object.assign({}, menuProduct);
      assignOrDelete(updatedProduct, "adStyle", stripFields(menuProduct.adStyle, patchedFields));
      return updatedProduct;
    });
    return updatedSection;
  });
  return { code: "SUCCESS_AD_SAVED", business: updatedBusiness };
}

/* Credit lines for the photos a page shows (CC BY / BY-SA ask for the author's name), without repeats. */
function listShownPhotoCredits(business) {
  var credits = [];
  (business && Array.isArray(business.menuSections) ? business.menuSections : []).forEach(function (menuSection) {
    (menuSection.products || []).forEach(function (menuProduct) {
      var adView = resolveProductAd(business, menuProduct);
      if (adView.photoCredit && credits.indexOf(adView.photoCredit) === -1) { credits.push(adView.photoCredit); }
    });
  });
  return credits;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    PRODUCT_AD_BACKDROPS: PRODUCT_AD_BACKDROPS, PRODUCT_AD_TONES: PRODUCT_AD_TONES, PRODUCT_AD_FRAMES: PRODUCT_AD_FRAMES,
    PRODUCT_AD_BADGES: PRODUCT_AD_BADGES, PRODUCT_AD_TEXT_LIMITS: PRODUCT_AD_TEXT_LIMITS,
    sanitizeProductAdStyle: sanitizeProductAdStyle, resolveProductAd: resolveProductAd, resolveSectionAdFrame: resolveSectionAdFrame,
    setProductAdStyleInBusiness: setProductAdStyleInBusiness, listShownPhotoCredits: listShownPhotoCredits, findMenuSectionOfProduct: findMenuSectionOfProduct
  };
}
