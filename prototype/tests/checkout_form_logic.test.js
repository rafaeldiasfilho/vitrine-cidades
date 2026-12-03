"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { buildPaymentOptionList } = require("../src/checkout_form_logic.js");

// 2026-12-02, bug: the payment select preselected the first method, so ERROR_MISSING_PAYMENT_METHOD could
// never fire and people could send the wrong method. Root cause: no empty placeholder option.
test("bug payment preselected: first option is an empty placeholder, methods follow in order", () => {
  const listResult = buildPaymentOptionList(["Pix", "Dinheiro"]);
  assert.equal(listResult.code, "SUCCESS_OPTIONS_BUILT");
  assert.equal(listResult.options.length, 3);
  assert.equal(listResult.options[0].optionValue, "");
  assert.equal(listResult.options[0].isPlaceholder, true);
  assert.deepEqual(listResult.options.slice(1).map((option) => option.optionValue), ["Pix", "Dinheiro"]);
});

test("payment options: missing or empty list, and blank entries, are handled", () => {
  assert.equal(buildPaymentOptionList(null).code, "ERROR_NO_PAYMENT_METHODS");
  assert.equal(buildPaymentOptionList([]).code, "ERROR_NO_PAYMENT_METHODS");
  assert.equal(buildPaymentOptionList(["", "  "]).code, "ERROR_NO_PAYMENT_METHODS");
  assert.deepEqual(buildPaymentOptionList(["Pix", ""]).options.map((option) => option.optionValue), ["", "Pix"]);
});
