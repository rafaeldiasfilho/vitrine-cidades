"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createEmptyCheckoutDraft, updateCheckoutDraft, pickDraftPaymentMethod } = require("../src/checkout_draft_logic.js");
const { applyDutyToOpenStatus } = require("../src/pharmacy_duty_logic.js");
const { getBusinessOpenStatus } = require("../src/business_hours_logic.js");

// 2026-12-04, bug: tapping + or − in the cart erased name, address and payment already typed.
// Root cause: the cart redraws the whole screen and the form had nowhere to keep what was typed.
test("bug cart erased the form on quantity change: the draft keeps every typed field across redraws", () => {
  let checkoutDraft = createEmptyCheckoutDraft();
  checkoutDraft = updateCheckoutDraft(checkoutDraft, "customerName", "Ana").checkoutDraft;
  checkoutDraft = updateCheckoutDraft(checkoutDraft, "deliveryAddressLine", "Rua A, 10").checkoutDraft;
  checkoutDraft = updateCheckoutDraft(checkoutDraft, "deliveryReferenceText", "perto da praça").checkoutDraft; /* 09/12: ponto de referência */
  checkoutDraft = updateCheckoutDraft(checkoutDraft, "paymentMethodName", "Pix").checkoutDraft;
  checkoutDraft = updateCheckoutDraft(checkoutDraft, "orderWhenText", "sábado").checkoutDraft;
  checkoutDraft = updateCheckoutDraft(checkoutDraft, "orderNoteText", "sem troco").checkoutDraft;
  assert.deepEqual(checkoutDraft, { customerName: "Ana", deliveryAddressLine: "Rua A, 10", deliveryReferenceText: "perto da praça", paymentMethodName: "Pix", orderWhenText: "sábado", orderNoteText: "sem troco" });
  assert.equal(pickDraftPaymentMethod(checkoutDraft, ["Dinheiro", "Pix"]), "Pix");
});

test("checkout draft: updates return a new object, ignore unknown fields and non-text values", () => {
  const firstDraft = createEmptyCheckoutDraft();
  const updateResult = updateCheckoutDraft(firstDraft, "customerName", "Ana");
  assert.notEqual(updateResult.checkoutDraft, firstDraft);
  assert.equal(firstDraft.customerName, "");
  assert.equal(updateCheckoutDraft(firstDraft, "cardNumber", "123").code, "ERROR_UNKNOWN_DRAFT_FIELD");
  assert.equal(updateCheckoutDraft(firstDraft, "customerName", null).checkoutDraft.customerName, "");
  assert.equal(updateCheckoutDraft(null, "customerName", "Ana").checkoutDraft.deliveryAddressLine, "");
});

test("checkout draft: a payment the business does not take falls back to the placeholder", () => {
  const checkoutDraft = updateCheckoutDraft(createEmptyCheckoutDraft(), "paymentMethodName", "Cartão na entrega").checkoutDraft;
  assert.equal(pickDraftPaymentMethod(checkoutDraft, ["Pix", "Dinheiro"]), "");
  assert.equal(pickDraftPaymentMethod(checkoutDraft, null), "");
  assert.equal(pickDraftPaymentMethod(createEmptyCheckoutDraft(), ["Pix"]), "");
});

const SAMPLE_ROTATION = { sourceLabel: "associação", responsibleName: "Maria", updatedAtIso: "2026-11-08", isConfirmed: true,
  entries: [{ pharmacySlug: "pharmacy-a", startDate: "2026-11-09", endDate: "2026-11-15" }, { pharmacySlug: "pharmacy-b", startDate: "2026-11-16", endDate: "2026-11-22" }] };
const DAYTIME_HOURS = { sun: [], mon: [["08:00", "18:00"]], tue: [["08:00", "18:00"]], wed: [["08:00", "18:00"]],
  thu: [["08:00", "18:00"]], fri: [["08:00", "18:00"]], sat: [] };

// 2026-12-04, bug: at night the on-duty pharmacy showed "fechado", the one moment people look for it.
// Root cause: the open/closed chip only read the weekly hours and ignored the duty rotation.
test("bug duty pharmacy showed closed at night: the week's duty pharmacy reads as open on duty", () => {
  const thursdayNight = new Date(2026, 10, 12, 23, 30);
  const hoursStatus = getBusinessOpenStatus(DAYTIME_HOURS, thursdayNight);
  assert.equal(hoursStatus.isOpenNow, false);
  const dutyStatus = applyDutyToOpenStatus(hoursStatus, "pharmacy-a", SAMPLE_ROTATION, thursdayNight);
  assert.equal(dutyStatus.isOpenNow, true);
  assert.equal(dutyStatus.isOnDuty, true);
});

test("duty status: other pharmacies stay closed at night, open ones are untouched, bad rotation changes nothing", () => {
  const thursdayNight = new Date(2026, 10, 12, 23, 30);
  const hoursStatus = getBusinessOpenStatus(DAYTIME_HOURS, thursdayNight);
  assert.equal(applyDutyToOpenStatus(hoursStatus, "pharmacy-b", SAMPLE_ROTATION, thursdayNight).isOpenNow, false);
  const thursdayNoon = new Date(2026, 10, 12, 12, 0);
  const openStatus = getBusinessOpenStatus(DAYTIME_HOURS, thursdayNoon);
  assert.equal(applyDutyToOpenStatus(openStatus, "pharmacy-a", SAMPLE_ROTATION, thursdayNoon), openStatus);
  assert.equal(applyDutyToOpenStatus(hoursStatus, "pharmacy-a", null, thursdayNight), hoursStatus);
});
