"use strict";
/* Search across pharmacies (price comparison) and food menus. Pure functions. */

var MINIMUM_SEARCH_QUERY_LENGTH = 2;

function normalizeSearchText(anyText) {
  if (typeof anyText !== "string") { return ""; }
  return anyText.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
}

/* Owner decision 2026-12-03 (ANVISA research, not legal advice): prescription-only medicines are never
   advertised, listed or price-compared. Every pharmacy list in the app goes through this filter.
   Whitelist since 2026-12-04: a product is public only when explicitly marked isOtc === true (venda livre);
   a missing or wrong flag hides it, and a prescription flag always wins. */
function listPublicPharmacyProducts(pharmacyBusiness) {
  if (!pharmacyBusiness || !Array.isArray(pharmacyBusiness.pharmacyProducts)) { return []; }
  return pharmacyBusiness.pharmacyProducts.filter(function (pharmacyProduct) {
    return Boolean(pharmacyProduct) && pharmacyProduct.isOtc === true && !pharmacyProduct.requiresPrescription;
  });
}

function searchPharmacyProductOffers(pharmacyBusinessList, queryText) {
  if (!Array.isArray(pharmacyBusinessList)) { return { code: "ERROR_MISSING_PHARMACY_LIST", offers: [] }; }
  var normalizedQuery = normalizeSearchText(queryText);
  if (normalizedQuery.length < MINIMUM_SEARCH_QUERY_LENGTH) { return { code: "ERROR_QUERY_TOO_SHORT", offers: [] }; }

  var matchedOffers = [];
  pharmacyBusinessList.forEach(function (pharmacyBusiness) {
    listPublicPharmacyProducts(pharmacyBusiness).forEach(function (pharmacyProduct) {
      if (normalizeSearchText(pharmacyProduct.productName).indexOf(normalizedQuery) === -1) { return; }
      matchedOffers.push({
        pharmacySlug: pharmacyBusiness.businessSlug,
        pharmacyName: pharmacyBusiness.businessName,
        productName: pharmacyProduct.productName,
        priceCents: pharmacyProduct.priceCents,
        quoteOnly: Boolean(pharmacyProduct.quoteOnly),
        priceUpdatedOn: pharmacyProduct.priceUpdatedOn
      });
    });
  });

  function rankOfferGroup(offer) {
    if (offer.quoteOnly) { return 2; }
    return Number.isInteger(offer.priceCents) ? 0 : 1;
  }
  matchedOffers.sort(function (offerA, offerB) {
    var groupDifference = rankOfferGroup(offerA) - rankOfferGroup(offerB);
    if (groupDifference !== 0) { return groupDifference; }
    if (rankOfferGroup(offerA) !== 0) { return 0; }
    return offerA.priceCents - offerB.priceCents;
  });

  if (matchedOffers.length === 0) { return { code: "SUCCESS_NO_OFFERS", offers: [] }; }
  return { code: "SUCCESS_OFFERS_FOUND", offers: matchedOffers };
}

function searchFoodProductMatches(foodBusinessList, queryText) {
  if (!Array.isArray(foodBusinessList)) { return { code: "ERROR_MISSING_BUSINESS_LIST", matches: [] }; }
  var normalizedQuery = normalizeSearchText(queryText);
  if (normalizedQuery.length < MINIMUM_SEARCH_QUERY_LENGTH) { return { code: "ERROR_QUERY_TOO_SHORT", matches: [] }; }

  /* Only dish names match here: a store name match used to list every product of that store (see searchBusinessesByName). */
  var productMatches = [];
  foodBusinessList.forEach(function (foodBusiness) {
    (foodBusiness.menuSections || []).forEach(function (menuSection) {
      menuSection.products.forEach(function (menuProduct) {
        if (normalizeSearchText(menuProduct.productName).indexOf(normalizedQuery) === -1) { return; }
        productMatches.push({
          businessSlug: foodBusiness.businessSlug,
          businessName: foodBusiness.businessName,
          product: menuProduct
        });
      });
    });
  });

  if (productMatches.length === 0) { return { code: "SUCCESS_NO_MATCHES", matches: [] }; }
  /* Sold-out dishes stay visible (people look for them) but go to the end. */
  var availableMatches = productMatches.filter(function (productMatch) { return !productMatch.product.soldOut; });
  var soldOutMatches = productMatches.filter(function (productMatch) { return productMatch.product.soldOut; });
  return { code: "SUCCESS_MATCHES_FOUND", matches: availableMatches.concat(soldOutMatches) };
}

/* Stores whose name contains the query: one row per store, shown above the dishes. */
function searchBusinessesByName(businessList, queryText) {
  if (!Array.isArray(businessList)) { return { code: "ERROR_MISSING_BUSINESS_LIST", businesses: [] }; }
  var normalizedQuery = normalizeSearchText(queryText);
  if (normalizedQuery.length < MINIMUM_SEARCH_QUERY_LENGTH) { return { code: "ERROR_QUERY_TOO_SHORT", businesses: [] }; }
  var matchedBusinesses = businessList.filter(function (business) {
    return Boolean(business && business.businessName) && normalizeSearchText(business.businessName).indexOf(normalizedQuery) !== -1;
  });
  if (matchedBusinesses.length === 0) { return { code: "SUCCESS_NO_MATCHES", businesses: [] }; }
  return { code: "SUCCESS_MATCHES_FOUND", businesses: matchedBusinesses };
}

/* Marks the cheapest place for a dish sold by two or more businesses; ties mark nothing. */
function annotateCheapestFoodMatches(foodMatches) {
  if (!Array.isArray(foodMatches)) { return []; }
  var matchesByDish = {};
  foodMatches.forEach(function (foodMatch, matchIndex) {
    if (!foodMatch || !foodMatch.product || !Number.isInteger(foodMatch.product.priceCents) || foodMatch.product.soldOut) { return; }
    var dishKey = normalizeSearchText(foodMatch.product.productName);
    (matchesByDish[dishKey] = matchesByDish[dishKey] || []).push(matchIndex);
  });
  var annotatedMatches = foodMatches.map(function (foodMatch) { return Object.assign({}, foodMatch); });
  Object.keys(matchesByDish).forEach(function (dishKey) {
    var dishIndexes = matchesByDish[dishKey];
    var businessSlugs = dishIndexes.map(function (matchIndex) { return foodMatches[matchIndex].businessSlug; });
    if (new Set(businessSlugs).size < 2) { return; }
    var dishPrices = dishIndexes.map(function (matchIndex) { return foodMatches[matchIndex].product.priceCents; });
    var lowestPrice = Math.min.apply(null, dishPrices);
    var highestPrice = Math.max.apply(null, dishPrices);
    var lowestIndexes = dishIndexes.filter(function (matchIndex) { return foodMatches[matchIndex].product.priceCents === lowestPrice; });
    if (lowestIndexes.length !== 1 || lowestPrice === highestPrice) { return; }
    annotatedMatches[lowestIndexes[0]].isCheapest = true;
    annotatedMatches[lowestIndexes[0]].placesCount = new Set(businessSlugs).size;
    annotatedMatches[lowestIndexes[0]].savingCents = highestPrice - lowestPrice;
  });
  return annotatedMatches;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    normalizeSearchText: normalizeSearchText,
    searchPharmacyProductOffers: searchPharmacyProductOffers,
    searchFoodProductMatches: searchFoodProductMatches,
    searchBusinessesByName: searchBusinessesByName,
    annotateCheapestFoodMatches: annotateCheapestFoodMatches,
    listPublicPharmacyProducts: listPublicPharmacyProducts
  };
}
