"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { searchPharmacyProductOffers, searchFoodProductMatches, searchBusinessesByName, normalizeSearchText } = require("../src/price_comparison_logic.js");

const SAMPLE_PHARMACIES = [
  { businessSlug: "pharmacy-a", businessName: "Farmácia A", pharmacyProducts: [
    { productName: "Dipirona 500 mg", priceCents: 850, isOtc: true, priceUpdatedOn: "2026-11-08" },
    { productName: "Fórmula manipulada", priceCents: null, quoteOnly: true, isOtc: true, priceUpdatedOn: "2026-11-08" }
  ] },
  { businessSlug: "pharmacy-b", businessName: "Farmácia B", pharmacyProducts: [
    { productName: "Dipirona 500 mg", priceCents: 790, isOtc: true, priceUpdatedOn: "2026-11-09" }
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

test("food search matches dish names; store names are found by searchBusinessesByName", () => {
  assert.equal(searchFoodProductMatches(SAMPLE_FOOD, "salada").code, "SUCCESS_MATCHES_FOUND");
  assert.equal(searchBusinessesByName(SAMPLE_FOOD, "trevo").businesses.length, 1);
  assert.equal(searchBusinessesByName(SAMPLE_FOOD, "x").code, "ERROR_QUERY_TOO_SHORT");
  assert.equal(searchBusinessesByName(null, "trevo").code, "ERROR_MISSING_BUSINESS_LIST");
});

// 2026-12-04, bug: searching a store name listed every product of that store as its own row.
test("bug store name flooded the results: a store name match returns one store and no dishes", () => {
  const bigStore = [{ businessSlug: "trevo", businessName: "Lanchonete do Trevo", menuSections: [
    { sectionName: "Lanches", products: [
      { productSlug: "a", productName: "X-salada", priceCents: 1800 },
      { productSlug: "b", productName: "X-tudo", priceCents: 2400 },
      { productSlug: "c", productName: "Coxinha", priceCents: 700 }
    ] }
  ] }];
  assert.equal(searchFoodProductMatches(bigStore, "trevo").matches.length, 0);
  assert.deepEqual(searchBusinessesByName(bigStore, "trevo").businesses.map((business) => business.businessSlug), ["trevo"]);
});

// 2026-12-04: sold-out dishes appeared mixed with the rest, with no mark.
test("sold-out dishes come after the available ones in food search", () => {
  const stores = [{ businessSlug: "s", businessName: "S", menuSections: [{ sectionName: "L", products: [
    { productSlug: "a", productName: "Bolo de pote", priceCents: 900, soldOut: true },
    { productSlug: "b", productName: "Bolo de cenoura", priceCents: 1200 }
  ] }] }];
  assert.deepEqual(searchFoodProductMatches(stores, "bolo").matches.map((match) => match.product.productSlug), ["b", "a"]);
});

// 2026-12-02, bug: an offer with priceCents null (not quote-only) sorted as the cheapest. Root cause: `priceCents || 0`.
test("bug offer without price sorted as cheapest: priced offers come first, then unpriced, then quote-only", () => {
  const pharmacies = [
    { businessSlug: "a", businessName: "A", pharmacyProducts: [{ productName: "Dipirona 500 mg", priceCents: null, isOtc: true, priceUpdatedOn: "2026-11-08" }] },
    { businessSlug: "b", businessName: "B", pharmacyProducts: [{ productName: "Dipirona 500 mg", priceCents: 900, isOtc: true, priceUpdatedOn: "2026-11-08" }] },
    { businessSlug: "c", businessName: "C", pharmacyProducts: [{ productName: "Dipirona 500 mg gotas", priceCents: null, quoteOnly: true, isOtc: true, priceUpdatedOn: "2026-11-08" }] },
    { businessSlug: "d", businessName: "D", pharmacyProducts: [{ productName: "Dipirona 500 mg", priceCents: 700, isOtc: true, priceUpdatedOn: "2026-11-08" }] }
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

// 2026-12-03, owner decision after the ANVISA research (RDC 44/2009 art. 54, RDC 96/2008; not legal advice):
// prescription-only medicines are not advertised, listed or price-compared in the app.
test("prescription-only medicines are left out of search, price comparison and the pharmacy list", () => {
  const { listPublicPharmacyProducts } = require("../src/price_comparison_logic.js");
  const pharmacies = [
    { businessSlug: "a", businessName: "A", pharmacyProducts: [
      { productName: "Amoxicilina 500 mg", priceCents: 2590, requiresPrescription: true, priceUpdatedOn: "2026-11-08" },
      { productName: "Dipirona 500 mg", priceCents: 850, isOtc: true, priceUpdatedOn: "2026-11-08" }
    ] },
    { businessSlug: "b", businessName: "B", pharmacyProducts: [
      { productName: "Amoxicilina 500 mg", priceCents: 2440, requiresPrescription: true, priceUpdatedOn: "2026-11-09" }
    ] }
  ];
  assert.equal(searchPharmacyProductOffers(pharmacies, "amoxicilina").code, "SUCCESS_NO_OFFERS");
  assert.equal(searchPharmacyProductOffers(pharmacies, "500 mg").offers.length, 1);
  assert.deepEqual(listPublicPharmacyProducts(pharmacies[0]).map((product) => product.productName), ["Dipirona 500 mg"]);
  assert.deepEqual(listPublicPharmacyProducts(null), []);
});

// 2026-12-04, bug (review): the filter was a blacklist, so a prescription medicine missing its flag would be listed.
// Fixed by switching to a whitelist: only products explicitly marked isOtc (venda livre) are public.
test("bug prescription filter fail-open: only products marked isOtc are listed, searched or compared", () => {
  const { listPublicPharmacyProducts } = require("../src/price_comparison_logic.js");
  const pharmacy = { businessSlug: "a", businessName: "A", pharmacyProducts: [
    { productName: "Dipirona 500 mg", priceCents: 850, isOtc: true, priceUpdatedOn: "2026-11-08" },
    { productName: "Azitromicina 500 mg", priceCents: 3100, priceUpdatedOn: "2026-11-08" },
    { productName: "Losartana 50 mg", priceCents: 1500, isOtc: "true", priceUpdatedOn: "2026-11-08" },
    { productName: "Clonazepam 2 mg", priceCents: 1200, isOtc: true, requiresPrescription: true, priceUpdatedOn: "2026-11-08" }
  ] };
  assert.deepEqual(listPublicPharmacyProducts(pharmacy).map((product) => product.productName), ["Dipirona 500 mg"]);
  assert.equal(searchPharmacyProductOffers([pharmacy], "azitromicina").code, "SUCCESS_NO_OFFERS");
  assert.equal(searchPharmacyProductOffers([pharmacy], "losartana").code, "SUCCESS_NO_OFFERS");
  assert.equal(searchPharmacyProductOffers([pharmacy], "clonazepam").code, "SUCCESS_NO_OFFERS");
});

// 2026-12-04, bug (review): Amoxicilina was hidden on screen but still shipped in the public data file.
// 2026-12-09, Especificação Mestra v1.1 (owner accepted): the public data lists no medicine at all, OTC included.
test("bug prescription medicine in public data: demo pharmacy data holds only products marked isOtc", () => {
  const { DEMO_PHARMACIES } = require("../data/demo_pharmacy_data.js");
  const allProducts = DEMO_PHARMACIES.flatMap((pharmacy) => pharmacy.pharmacyProducts);
  assert.equal(allProducts.length, 0, "pharmacies are a directory only until a legal opinion");
  for (const product of allProducts) {
    assert.equal(product.isOtc, true, product.productName + " must be marked isOtc");
    assert.equal(product.requiresPrescription, undefined, product.productName + " must not carry a prescription flag");
  }
  const publicDataText = require("node:fs").readFileSync(require("node:path").join(__dirname, "../data/demo_pharmacy_data.js"), "utf8");
  assert.doesNotMatch(publicDataText, /amoxicilina|manipulad/i);
});
