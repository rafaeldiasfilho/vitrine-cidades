"use strict";
/* Reference pack (2026-12-04): the items marked "próximo pacote" in the design reference panel.
   Logic is tested directly; screen wiring is guarded by reading the source. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { describeDeliveryFee, compareRollingValues, calculateCartTotalCents } = require("../src/cart_logic.js");
const { buildOrderWhatsappMessage } = require("../src/order_whatsapp_message_logic.js");
const { buildEarliestOrderDateText } = require("../src/checkout_form_logic.js");
const { getBusinessOpenStatus, buildDoorSignContent } = require("../src/business_hours_logic.js");

function readProjectFile(relativePath) { return fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8"); }

test("delivery fee: unknown is 'a combinar', zero is 'grátis', a value is shown in reais", () => {
  assert.equal(describeDeliveryFee(null).feeKind, "to-agree");
  assert.equal(describeDeliveryFee(undefined).feeLongText, "a combinar no WhatsApp");
  assert.equal(describeDeliveryFee(0).feeText, "grátis");
  assert.equal(describeDeliveryFee(450).feeText, "R$ 4,50");
});

test("an unknown delivery fee never turns into R$ 0,00 or NaN in the total", () => {
  const cartState = { businessSlug: "x", items: [{ unitPriceCents: 1000, quantity: 2 }] };
  assert.equal(calculateCartTotalCents(cartState, "delivery", null), 2000);
});

test("order message with an unknown fee says the delivery is to agree, only for delivery", () => {
  const baseOrder = { businessName: "Sorveteria", paymentMethodName: "Pix", customerName: "Ana", deliveryFeeCents: null,
    items: [{ productName: "Picolé", unitPriceCents: 600, quantity: 2 }] };
  const deliveryText = buildOrderWhatsappMessage(Object.assign({ deliveryMode: "delivery", deliveryAddressLine: "Rua A, 10" }, baseOrder)).messageText;
  assert.match(deliveryText, /Taxa de entrega: a combinar/);
  assert.match(deliveryText, /\*Total: R\$ 12,00 \+ entrega a combinar\*/);
  const pickupText = buildOrderWhatsappMessage(Object.assign({ deliveryMode: "pickup" }, baseOrder)).messageText;
  assert.doesNotMatch(pickupText, /a combinar/);
});

test("a demo shop shows the 'a combinar' fee, and no screen prints the fee with a bare > 0 check any more", () => {
  assert.match(readProjectFile("data/demo_food_businesses_data.js"), /deliveryFeeCents: null/);
  for (const screenFile of ["src/app_router.js", "src/screen_business_page.js", "src/screen_cart_checkout.js"]) {
    assert.doesNotMatch(readProjectFile(screenFile), /deliveryFeeCents > 0/, screenFile);
  }
});

test("rolling total direction: up when it grows, down when it shrinks, nothing when equal", () => {
  assert.equal(compareRollingValues("R$ 9,50", "R$ 12,00"), "up");
  assert.equal(compareRollingValues("R$ 1.200,00", "R$ 980,00"), "down");
  assert.equal(compareRollingValues("R$ 5,00", "R$ 5,00"), "");
  assert.equal(compareRollingValues("", "R$ 5,00"), "");
});

test("encomenda: earliest ready day comes from the longest notice in the cart", () => {
  const friday = new Date(2026, 11, 4, 10, 0);
  const result = buildEarliestOrderDateText([{ orderOnlyMinDays: 2 }, { orderOnlyMinDays: 3 }, {}], friday);
  assert.deepEqual(result, { code: "SUCCESS_EARLIEST_DATE_BUILT", noticeDays: 3, earliestDateText: "seg. 07/12" });
  assert.equal(buildEarliestOrderDateText([{ quantity: 1 }], friday).earliestDateText, "");
  assert.equal(buildEarliestOrderDateText(null, friday).code, "SUCCESS_NO_ORDER_ONLY_ITEM");
});

test("encomenda: earliest day crosses the month correctly", () => {
  assert.equal(buildEarliestOrderDateText([{ orderOnlyMinDays: 2 }], new Date(2026, 11, 30)).earliestDateText, "sex. 01/01");
});

test("bug encomenda hint promised a Sunday when the shop is closed on Sundays: closed days move to the next open day", () => {
  const weeklyHours = { sun: [], mon: [["08:00", "17:00"]], sat: [["08:00", "12:00"]] };
  const friday = new Date(2026, 11, 4, 10, 0);
  assert.equal(buildEarliestOrderDateText([{ orderOnlyMinDays: 2 }], friday, weeklyHours).earliestDateText, "seg. 07/12");
  assert.equal(buildEarliestOrderDateText([{ orderOnlyMinDays: 1 }], friday, weeklyHours).earliestDateText, "sáb. 05/12");
});

test("door sign: last half hour says 'fecha em N min' and marks closing soon", () => {
  const weeklyHours = { fri: [["18:00", "23:00"]] };
  const status = getBusinessOpenStatus(weeklyHours, new Date(2026, 11, 4, 22, 40));
  assert.equal(status.closesInMinutes, 20);
  assert.deepEqual(buildDoorSignContent(status), { signVariant: "open", signTitle: "Aberto", signDetail: "fecha em 20 min", isClosingSoon: true });
  const earlier = getBusinessOpenStatus(weeklyHours, new Date(2026, 11, 4, 21, 0));
  assert.equal(buildDoorSignContent(earlier).signDetail, "fecha às 23:00");
});

test("door sign: closing-soon minutes are right for a turn that crosses midnight", () => {
  const weeklyHours = { fri: [["18:00", "00:30"]] };
  assert.equal(getBusinessOpenStatus(weeklyHours, new Date(2026, 11, 4, 23, 50)).closesInMinutes, 40);
  assert.equal(getBusinessOpenStatus(weeklyHours, new Date(2026, 11, 5, 0, 10)).closesInMinutes, 20);
});

test("door sign: duty pharmacy never shows a closing countdown", () => {
  assert.equal(buildDoorSignContent({ isOnDuty: true, isOpenNow: true, closesInMinutes: 10 }).signVariant, "duty");
});

test("screens wire the reference pack: menu leader, open light, comanda slot, encomenda hint, fee note", () => {
  const pageSource = readProjectFile("src/screen_business_page.js");
  assert.match(pageSource, /menu-leader/);
  assert.match(pageSource, /door-sign-light/);
  assert.match(readProjectFile("src/screen_order_message.js"), /print-slot/);
  const cartSource = readProjectFile("src/screen_cart_checkout.js");
  assert.match(cartSource, /buildEarliestOrderDateText\(cartEntry\.cartGroup\.items/);
  assert.match(cartSource, /checkout-footer-fee-note/);
  assert.match(readProjectFile("src/app_router.js"), /data-roll/);
});

test("new motion (light pulse, comanda print, roll lean) lives only inside the reduced-motion guard", () => {
  const motionCss = readProjectFile("styles/styles_motion.css");
  const guardedBlock = motionCss.slice(motionCss.indexOf("@media (prefers-reduced-motion: no-preference) {"));
  for (const name of ["door-sign-light-pulse", "comanda-print", 'data-roll="up"']) { assert.ok(guardedBlock.includes(name), name); }
  assert.doesNotMatch(readProjectFile("styles/styles_screens.css"), /comanda-print|door-sign-light-pulse/);
});
