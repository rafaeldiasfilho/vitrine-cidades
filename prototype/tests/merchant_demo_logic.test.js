"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { parseBrlPriceToCents, buildPreviewBusinessFromForm, setProductSoldOutInBusiness } = require("../src/merchant_demo_logic.js");

test("price text in Brazilian format becomes integer cents", () => {
  assert.equal(parseBrlPriceToCents("12,50"), 1250);
  assert.equal(parseBrlPriceToCents("R$ 1.234,50"), 123450);
  assert.equal(parseBrlPriceToCents("12"), 1200);
  assert.equal(parseBrlPriceToCents("12.5"), 1250);
  assert.equal(parseBrlPriceToCents(" 8,9 "), 890);
  ["", "abc", "-3", "12,345", null, "1.2.3"].forEach((badText) => assert.equal(parseBrlPriceToCents(badText), null));
});

const GOOD_FORM = {
  businessName: "Pastelaria da Ana", categorySlug: "lanchonetes", opensAt: "18:00", closesAt: "23:00",
  products: [{ productName: "Pastel de carne", priceText: "9,00" }, { productName: "", priceText: "" }, { productName: "Caldo de cana", priceText: "6" }]
};

test("preview business: a filled form becomes a business the screens can render", () => {
  const previewResult = buildPreviewBusinessFromForm(GOOD_FORM, ["lanchonetes", "comida-caseira"]);
  assert.equal(previewResult.code, "SUCCESS_PREVIEW_BUILT");
  const business = previewResult.business;
  assert.equal(business.businessName, "Pastelaria da Ana");
  assert.deepEqual(business.weeklyHours.wed, [["18:00", "23:00"]]);
  assert.equal(business.menuSections[0].products.length, 2);
  assert.equal(business.menuSections[0].products[1].priceCents, 600);
  assert.equal(business.pickupAvailable, true);
  assert.ok(Array.isArray(business.coverGradient) && business.coverGradient.length === 2);
});

test("preview business: each missing or invalid field returns its own code", () => {
  const categories = ["lanchonetes"];
  assert.equal(buildPreviewBusinessFromForm(Object.assign({}, GOOD_FORM, { businessName: "  " }), categories).code, "ERROR_MISSING_BUSINESS_NAME");
  assert.equal(buildPreviewBusinessFromForm(Object.assign({}, GOOD_FORM, { categorySlug: "farmacias" }), categories).code, "ERROR_INVALID_CATEGORY");
  assert.equal(buildPreviewBusinessFromForm(Object.assign({}, GOOD_FORM, { opensAt: "25:00" }), categories).code, "ERROR_INVALID_HOURS");
  assert.equal(buildPreviewBusinessFromForm(Object.assign({}, GOOD_FORM, { products: [{ productName: "", priceText: "" }] }), categories).code, "ERROR_NO_PRODUCTS");
  assert.equal(buildPreviewBusinessFromForm(Object.assign({}, GOOD_FORM, { products: [{ productName: "Pastel", priceText: "abc" }] }), categories).code, "ERROR_INVALID_PRODUCT_PRICE");
  assert.equal(buildPreviewBusinessFromForm(null, categories).code, "ERROR_MISSING_FORM");
});

test("sold-out toggle returns a new business and leaves the original untouched", () => {
  const original = { businessSlug: "b", menuSections: [{ sectionName: "S", products: [{ productSlug: "p1", soldOut: false }, { productSlug: "p2" }] }] };
  const toggleResult = setProductSoldOutInBusiness(original, "p2", true);
  assert.equal(toggleResult.code, "SUCCESS_SOLD_OUT_UPDATED");
  assert.equal(toggleResult.business.menuSections[0].products[1].soldOut, true);
  assert.equal(original.menuSections[0].products[1].soldOut, undefined);
  assert.equal(setProductSoldOutInBusiness(original, "nope", true).code, "ERROR_PRODUCT_NOT_FOUND");
  assert.equal(setProductSoldOutInBusiness(null, "p1", true).code, "ERROR_MISSING_BUSINESS");
});

// 2026-12-02, bug (blind gate, package 3): a very long digit string produced cents beyond the safe integer range.
test("bug huge price text overflowed: prices above R$ 99.999,99 are rejected", () => {
  assert.equal(parseBrlPriceToCents("99999,99"), 9999999);
  assert.equal(parseBrlPriceToCents("100000"), null);
  assert.equal(parseBrlPriceToCents("123456789012345678901"), null);
});

// 2026-12-02, bug (blind gate, package 3): the merchant panel showed no sample orders when the first menu
// section was all sold out. Root cause: samples came only from the first section.
test("bug panel had no sample orders when the first section was sold out: products come from all sections", () => {
  const { pickSampleOrderProducts } = require("../src/merchant_demo_logic.js");
  const business = { menuSections: [
    { sectionName: "A", products: [{ productSlug: "a1", soldOut: true }] },
    { sectionName: "B", products: [{ productSlug: "b1" }, { productSlug: "b2" }, { productSlug: "b3" }] }
  ] };
  assert.deepEqual(pickSampleOrderProducts(business, 2).map((product) => product.productSlug), ["b1", "b2"]);
  assert.deepEqual(pickSampleOrderProducts({ menuSections: [{ products: [{ productSlug: "x", soldOut: true }] }] }, 2), []);
  assert.deepEqual(pickSampleOrderProducts(null, 2), []);
});

test("preview reports which product has the bad price", () => {
  const badPriceForm = Object.assign({}, GOOD_FORM, { products: [{ productName: "Pastel", priceText: "9" }, { productName: "Caldo", priceText: "x" }] });
  const previewResult = buildPreviewBusinessFromForm(badPriceForm, ["lanchonetes"]);
  assert.equal(previewResult.code, "ERROR_INVALID_PRODUCT_PRICE");
  assert.equal(previewResult.productIndex, 1);
  const priceWithoutName = Object.assign({}, GOOD_FORM, { products: [{ productName: "Pastel", priceText: "9" }, { productName: "", priceText: "5" }] });
  assert.equal(buildPreviewBusinessFromForm(priceWithoutName, ["lanchonetes"]).code, "ERROR_PRICE_WITHOUT_PRODUCT_NAME");
});

// 2026-12-02, bug (blind gate round 2, package 3): with an empty first row, a bad price in row 2 was reported as
// "produto 1". Root cause: productIndex counted only the filled rows, not the form rows.
test("bug bad price reported on the wrong row: productIndex is the form row", () => {
  const formWithGap = Object.assign({}, GOOD_FORM, { products: [{ productName: "", priceText: "" }, { productName: "Pastel", priceText: "x" }] });
  const previewResult = buildPreviewBusinessFromForm(formWithGap, ["lanchonetes"]);
  assert.equal(previewResult.code, "ERROR_INVALID_PRODUCT_PRICE");
  assert.equal(previewResult.productIndex, 1);
});
