"use strict";
/* Merchant-side demo: "your shop here" preview and the sold-out toggle. Pure, no DOM. */

var PREVIEW_COVER_BY_CATEGORY = {
  "lanchonetes": { coverEmoji: "🍔", coverGradient: ["#FFE29A", "#FFC527"] },
  "comida-caseira": { coverEmoji: "🍲", coverGradient: ["#FBD3DC", "#F2A7B8"] },
  "sorveterias": { coverEmoji: "🍦", coverGradient: ["#CDEBDB", "#9AD3B5"] }
};
var PREVIEW_WEEKDAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

function parseBrlPriceToCents(priceText) {
  if (typeof priceText !== "string") { return null; }
  var cleanText = priceText.replace(/R\$/i, "").replace(/\s/g, "");
  var reaisText;
  var centsText = "";
  if (/^\d{1,3}(\.\d{3})*(,\d{1,2})?$/.test(cleanText) || /^\d+(,\d{1,2})?$/.test(cleanText)) {
    var commaParts = cleanText.split(",");
    reaisText = commaParts[0].replace(/\./g, "");
    centsText = commaParts[1] || "";
  } else if (/^\d+(\.\d{1,2})?$/.test(cleanText)) {
    var dotParts = cleanText.split(".");
    reaisText = dotParts[0];
    centsText = dotParts[1] || "";
  } else {
    return null;
  }
  if (reaisText.length > 5) { return null; }
  return Number(reaisText) * 100 + Number((centsText + "00").slice(0, 2));
}

function pickSampleOrderProducts(business, productsCount) {
  if (!business || !Array.isArray(business.menuSections)) { return []; }
  var availableProducts = [];
  business.menuSections.forEach(function (menuSection) {
    (menuSection.products || []).forEach(function (menuProduct) {
      if (!menuProduct.soldOut) { availableProducts.push(menuProduct); }
    });
  });
  return availableProducts.slice(0, productsCount);
}

function isValidPreviewClock(clockText) {
  return typeof clockText === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(clockText);
}

function buildPreviewBusinessFromForm(formFields, allowedCategorySlugs) {
  if (!formFields) { return { code: "ERROR_MISSING_FORM" }; }
  var businessName = typeof formFields.businessName === "string" ? formFields.businessName.trim() : "";
  if (businessName === "") { return { code: "ERROR_MISSING_BUSINESS_NAME" }; }
  if (!Array.isArray(allowedCategorySlugs) || allowedCategorySlugs.indexOf(formFields.categorySlug) === -1) { return { code: "ERROR_INVALID_CATEGORY" }; }
  if (!isValidPreviewClock(formFields.opensAt) || !isValidPreviewClock(formFields.closesAt) || formFields.opensAt === formFields.closesAt) {
    return { code: "ERROR_INVALID_HOURS" };
  }
  var priceWithoutName = (formFields.products || []).some(function (formProduct) {
    return formProduct && (typeof formProduct.productName !== "string" || formProduct.productName.trim() === "") &&
      typeof formProduct.priceText === "string" && formProduct.priceText.trim() !== "";
  });
  if (priceWithoutName) { return { code: "ERROR_PRICE_WITHOUT_PRODUCT_NAME" }; }
  /* Keep each product's form row number, so an error names the row the merchant sees. */
  var filledRows = (formFields.products || []).map(function (formProduct, formRowIndex) {
    return { formProduct: formProduct, formRowIndex: formRowIndex };
  }).filter(function (filledRow) {
    return filledRow.formProduct && typeof filledRow.formProduct.productName === "string" && filledRow.formProduct.productName.trim() !== "";
  });
  if (filledRows.length === 0) { return { code: "ERROR_NO_PRODUCTS" }; }
  var previewProducts = [];
  for (var filledIndex = 0; filledIndex < filledRows.length; filledIndex += 1) {
    var filledRow = filledRows[filledIndex];
    var priceCents = parseBrlPriceToCents(filledRow.formProduct.priceText);
    if (priceCents === null) { return { code: "ERROR_INVALID_PRODUCT_PRICE", productIndex: filledRow.formRowIndex }; }
    previewProducts.push({
      productSlug: "preview-product-" + filledRow.formRowIndex, productName: filledRow.formProduct.productName.trim(),
      productDescription: "", priceCents: priceCents
    });
  }
  var weeklyHours = {};
  PREVIEW_WEEKDAY_KEYS.forEach(function (dayKey) { weeklyHours[dayKey] = [[formFields.opensAt, formFields.closesAt]]; });
  var coverInfo = PREVIEW_COVER_BY_CATEGORY[formFields.categorySlug] || { coverEmoji: "🏪", coverGradient: ["#EDE7DA", "#D8D0BE"] };
  return {
    code: "SUCCESS_PREVIEW_BUILT",
    business: {
      businessSlug: "seu-comercio-preview", businessName: businessName, categorySlug: formFields.categorySlug,
      shortDescription: "Prévia da sua loja", coverEmoji: coverInfo.coverEmoji, coverGradient: coverInfo.coverGradient,
      whatsappNumber: "", addressLine: "Endereço da sua loja", paymentMethods: ["Pix", "Dinheiro"],
      deliveryAvailable: false, pickupAvailable: true, deliveryFeeCents: 0, avgPrepMinutes: 20, isHighlighted: false,
      weeklyHours: weeklyHours, menuSections: [{ sectionName: "Cardápio", products: previewProducts }]
    }
  };
}

function setProductSoldOutInBusiness(business, productSlug, isSoldOut) {
  if (!business || !Array.isArray(business.menuSections)) { return { code: "ERROR_MISSING_BUSINESS" }; }
  var productFound = false;
  var updatedSections = business.menuSections.map(function (menuSection) {
    return Object.assign({}, menuSection, {
      products: menuSection.products.map(function (menuProduct) {
        if (menuProduct.productSlug !== productSlug) { return menuProduct; }
        productFound = true;
        return Object.assign({}, menuProduct, { soldOut: Boolean(isSoldOut) });
      })
    });
  });
  if (!productFound) { return { code: "ERROR_PRODUCT_NOT_FOUND" }; }
  return { code: "SUCCESS_SOLD_OUT_UPDATED", business: Object.assign({}, business, { menuSections: updatedSections }) };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    parseBrlPriceToCents: parseBrlPriceToCents,
    buildPreviewBusinessFromForm: buildPreviewBusinessFromForm,
    pickSampleOrderProducts: pickSampleOrderProducts,
    setProductSoldOutInBusiness: setProductSoldOutInBusiness
  };
}
