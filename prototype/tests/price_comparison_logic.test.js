"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { searchPharmacyProductOffers, searchFoodProductMatches, normalizeSearchText } = require("../src/price_comparison_logic.js");

const SAMPLE_PHARMACIES = [
  { businessSlug: "pharmacy-a", businessName: "Farmácia A", pharmacyProducts: [
    { productName: "Dipirona 500 mg", priceCents: 850, priceUpdatedOn: "2026-11-08" },
    { productName: "Fórmula manipulada", priceCents: null, quoteOnly: true, priceUpdatedOn: "2026-11-08" }
  ] },
  { businessSlug: "pharmacy-b", businessName: "Farmácia B", pharmacyProducts: [
    { productName: "Dipirona 500 mg", priceCents: 790, priceUpdatedOn: "2026-11-09" }
  ] }
];

const SAMPLE_FOOD = [
  { businessSlug: "lanchonete", businessName: "Lanchonete do Trevo", menuSections: [
    { sectionName: "Lanches", products: [{ productSlug: "x-salada", productName: "X-salada", priceCents: 1800 }] }
  ] }
];

test("happy path: offers come sorted by price, cheapest first, quote-only last", () => {
  const searchResult = searchPharmacyProductOffers(SAMPLE_PHARMACIES, "dipirona");
  assert.equal(searchResult.code, "SUCCESS_OFFERS_FOUND");
  assert.deepEqual(searchResult.offers.map((offer) => offer.pharmacySlug), ["pharmacy-b", "pharmacy-a"]);
  const quoteSearch = searchPharmacyProductOffers(SAMPLE_PHARMACIES, "formula");
  assert.equal(quoteSearch.offers[0].quoteOnly, true);
});

test("search ignores accents and case", () => {
  assert.equal(normalizeSearchText("FÓRMULA"), "formula");
  assert.equal(searchPharmacyProductOffers(SAMPLE_PHARMACIES, "DIPIRONA").code, "SUCCESS_OFFERS_FOUND");
});

test("query shorter than 2 characters is rejected", () => {
  assert.equal(searchPharmacyProductOffers(SAMPLE_PHARMACIES, "d").code, "ERROR_QUERY_TOO_SHORT");
  assert.equal(searchFoodProductMatches(SAMPLE_FOOD, " ").code, "ERROR_QUERY_TOO_SHORT");
});

test("no result returns an explicit success-empty code, never undefined", () => {
  const searchResult = searchPharmacyProductOffers(SAMPLE_PHARMACIES, "xyzxyz");
  assert.equal(searchResult.code, "SUCCESS_NO_OFFERS");
  assert.deepEqual(searchResult.offers, []);
});

test("missing lists return error codes with empty results", () => {
  assert.equal(searchPharmacyProductOffers(null, "dipirona").code, "ERROR_MISSING_PHARMACY_LIST");
  assert.equal(searchFoodProductMatches(null, "coxinha").code, "ERROR_MISSING_BUSINESS_LIST");
});

test("food search matches by product and by business name", () => {
  assert.equal(searchFoodProductMatches(SAMPLE_FOOD, "salada").code, "SUCCESS_MATCHES_FOUND");
  assert.equal(searchFoodProductMatches(SAMPLE_FOOD, "trevo").matches.length, 1);
});

// 2026-12-02, bug: an offer with priceCents null (not quote-only) sorted as the cheapest. Root cause: `priceCents || 0`.
test("bug offer without price sorted as cheapest: priced offers come first, then unpriced, then quote-only", () => {
  const pharmacies = [
    { businessSlug: "a", businessName: "A", pharmacyProducts: [{ productName: "Dipirona 500 mg", priceCents: null, priceUpdatedOn: "2026-11-08" }] },
    { businessSlug: "b", businessName: "B", pharmacyProducts: [{ productName: "Dipirona 500 mg", priceCents: 900, priceUpdatedOn: "2026-11-08" }] },
    { businessSlug: "c", businessName: "C", pharmacyProducts: [{ productName: "Dipirona 500 mg gotas", priceCents: null, quoteOnly: true, priceUpdatedOn: "2026-11-08" }] },
    { businessSlug: "d", businessName: "D", pharmacyProducts: [{ productName: "Dipirona 500 mg", priceCents: 700, priceUpdatedOn: "2026-11-08" }] }
  ];
  const offerSlugs = searchPharmacyProductOffers(pharmacies, "dipirona").offers.map((offer) => offer.pharmacySlug);
  assert.deepEqual(offerSlugs, ["d", "b", "a", "c"]);
});

test("search: inner double spaces are collapsed and offers keep their price date", () => {
  assert.equal(normalizeSearchText("  Dipirona   500  "), "dipirona 500");
  const searchResult = searchPharmacyProductOffers(SAMPLE_PHARMACIES, "dipirona  500");
  assert.equal(searchResult.code, "SUCCESS_OFFERS_FOUND");
  searchResult.offers.forEach((offer) => assert.match(offer.priceUpdatedOn, /^\d{4}-\d{2}-\d{2}$/));
});

test("cheapest tag: same dish in two or more places marks the lowest price and the saving", () => {
  const { annotateCheapestFoodMatches } = require("../src/price_comparison_logic.js");
  const matches = [
    { businessSlug: "a", businessName: "A", product: { productName: "X-salada", priceCents: 1800 } },
    { businessSlug: "b", businessName: "B", product: { productName: "x-salada ", priceCents: 1500 } },
    { businessSlug: "c", businessName: "C", product: { productName: "Coxinha", priceCents: 600 } },
    { businessSlug: "d", businessName: "D", product: { productName: "X-Salada", priceCents: 2000 } }
  ];
  const annotated = annotateCheapestFoodMatches(matches);
  assert.equal(annotated.length, 4);
  assert.deepEqual(annotated.map((match) => Boolean(match.isCheapest)), [false, true, false, false]);
  assert.equal(annotated[1].savingCents, 500);
  assert.equal(annotated[2].savingCents, undefined);
  assert.deepEqual(annotateCheapestFoodMatches([]), []);
  assert.deepEqual(annotateCheapestFoodMatches(null), []);
});

test("cheapest tag: a tie or a single business does not mark anything", () => {
  const { annotateCheapestFoodMatches } = require("../src/price_comparison_logic.js");
  const tie = [
    { businessSlug: "a", businessName: "A", product: { productName: "Suco", priceCents: 900 } },
    { businessSlug: "b", businessName: "B", product: { productName: "Suco", priceCents: 900 } }
  ];
  assert.ok(annotateCheapestFoodMatches(tie).every((match) => !match.isCheapest));
  const sameBusiness = [
    { businessSlug: "a", businessName: "A", product: { productName: "Suco", priceCents: 900 } },
    { businessSlug: "a", businessName: "A", product: { productName: "Suco", priceCents: 700 } }
  ];
  assert.ok(annotateCheapestFoodMatches(sameBusiness).every((match) => !match.isCheapest));
});

// 2026-12-02, bug (blind gate, package 3): a sold-out dish could still be marked "menor preço".
test("bug sold-out dish marked as cheapest: sold-out products are left out of the comparison", () => {
  const { annotateCheapestFoodMatches } = require("../src/price_comparison_logic.js");
  const matches = [
    { businessSlug: "a", businessName: "A", product: { productName: "Refrigerante lata", priceCents: 600 } },
    { businessSlug: "b", businessName: "B", product: { productName: "Refrigerante lata", priceCents: 500, soldOut: true } },
    { businessSlug: "c", businessName: "C", product: { productName: "Refrigerante lata", priceCents: 550 } }
  ];
  const annotated = annotateCheapestFoodMatches(matches);
  assert.deepEqual(annotated.map((match) => Boolean(match.isCheapest)), [false, false, true]);
  assert.equal(annotated[2].placesCount, 2);
});

// 2026-12-04, regra (RDC 44/2009 art. 54 e RDC 96/2008): remédio que exige receita não pode aparecer
// na busca nem na comparação de preços. Antes, a amoxicilina aparecia com preço e a tag "exige receita".
const PHARMACIES_WITH_PRESCRIPTION = [
  { businessSlug: "a", businessName: "A", pharmacyProducts: [
    { productName: "Amoxicilina 500 mg", priceCents: 2590, requiresPrescription: true, priceUpdatedOn: "2026-11-08" },
    { productName: "Dipirona 500 mg", priceCents: 850, priceUpdatedOn: "2026-11-08" },
    { productName: "Dipirona injetável", priceCents: 1200, requiresPrescription: true, priceUpdatedOn: "2026-11-08" }
  ] },
  { businessSlug: "b", businessName: "B", pharmacyProducts: [
    { productName: "Amoxicilina 500 mg", priceCents: 2440, requiresPrescription: true, priceUpdatedOn: "2026-11-09" }
  ] }
];

test("prescription rule: prescription-only products never come back as offers", () => {
  const searchResult = searchPharmacyProductOffers(PHARMACIES_WITH_PRESCRIPTION, "dipirona");
  assert.equal(searchResult.code, "SUCCESS_OFFERS_FOUND");
  assert.deepEqual(searchResult.offers.map((offer) => offer.productName), ["Dipirona 500 mg"]);
  assert.ok(searchResult.offers.every((offer) => !("requiresPrescription" in offer) || offer.requiresPrescription === false));
});

test("prescription rule: a query that only matches prescription products returns no offers and counts the hidden ones", () => {
  const searchResult = searchPharmacyProductOffers(PHARMACIES_WITH_PRESCRIPTION, "amoxicilina");
  assert.equal(searchResult.code, "SUCCESS_NO_OFFERS");
  assert.deepEqual(searchResult.offers, []);
  assert.equal(searchResult.hiddenPrescriptionCount, 2);
  assert.equal(searchPharmacyProductOffers(PHARMACIES_WITH_PRESCRIPTION, "dipirona").hiddenPrescriptionCount, 1);
  assert.equal(searchPharmacyProductOffers(SAMPLE_PHARMACIES, "dipirona").hiddenPrescriptionCount, 0);
});

test("prescription rule: the demo pharmacy data never shows amoxicilina in search", () => {
  const vm = require("node:vm");
  const fs = require("node:fs");
  const path = require("node:path");
  const dataContext = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "data", "demo_pharmacy_data.js"), "utf8"), dataContext);
  const prescriptionProducts = dataContext.DEMO_PHARMACIES.flatMap((pharmacy) => pharmacy.pharmacyProducts).filter((product) => product.requiresPrescription);
  assert.ok(prescriptionProducts.length > 0, "demo data should keep at least one prescription product to exercise the rule");
  for (const product of prescriptionProducts) {
    const searchResult = searchPharmacyProductOffers(dataContext.DEMO_PHARMACIES, product.productName);
    assert.ok(searchResult.offers.every((offer) => offer.productName !== product.productName), product.productName);
  }
});

test("prescription rule: error results also carry hiddenPrescriptionCount as zero", () => {
  assert.equal(searchPharmacyProductOffers(null, "dipirona").hiddenPrescriptionCount, 0);
  assert.equal(searchPharmacyProductOffers(PHARMACIES_WITH_PRESCRIPTION, "a").hiddenPrescriptionCount, 0);
});
