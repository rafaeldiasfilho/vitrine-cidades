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

// 2026-12-02, bug: the delivery mode chosen for one business carried over to the next, even when that business
// did not offer it (no button active, address hidden, fee dropped). Root cause: the mode was only ever forced to pickup.
test("bug delivery mode carried over: resolveDeliveryModeForBusiness picks a mode the business offers", () => {
  const { resolveDeliveryModeForBusiness } = require("../src/checkout_form_logic.js");
  assert.equal(resolveDeliveryModeForBusiness("pickup", { deliveryAvailable: true, pickupAvailable: false }).deliveryMode, "delivery");
  assert.equal(resolveDeliveryModeForBusiness("delivery", { deliveryAvailable: false, pickupAvailable: true }).deliveryMode, "pickup");
  assert.equal(resolveDeliveryModeForBusiness("pickup", { deliveryAvailable: true, pickupAvailable: true }).deliveryMode, "pickup");
  assert.equal(resolveDeliveryModeForBusiness(undefined, { deliveryAvailable: true, pickupAvailable: true }).deliveryMode, "delivery");
  assert.equal(resolveDeliveryModeForBusiness("pickup", { deliveryAvailable: false, pickupAvailable: false }).code, "ERROR_NO_DELIVERY_MODE");
});

// 2026-12-04, gap (review, LGPD): the order form asked for name and address without saying where they go.
test("bug order form without privacy notice: notice names the business, the purpose and that the app keeps nothing", () => {
  const { buildOrderPrivacyNoticeText } = require("../src/checkout_form_logic.js");
  const noticeText = buildOrderPrivacyNoticeText("Lanchonete do Trevo");
  assert.match(noticeText, /Lanchonete do Trevo/);
  assert.match(noticeText, /WhatsApp/);
  assert.match(noticeText, /só para este pedido/);
  assert.match(noticeText, /não guarda/);
  assert.match(noticeText, /LGPD/);
  assert.doesNotMatch(buildOrderPrivacyNoticeText(""), /undefined|null/);
  assert.match(buildOrderPrivacyNoticeText(undefined), /o comércio/);
});
