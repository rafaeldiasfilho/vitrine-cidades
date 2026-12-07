"use strict";
/* Checkout form choices. Pure: returns option data; the screen turns it into HTML. */

var PAYMENT_PLACEHOLDER_LABEL = "Escolha como vai pagar";

function buildPaymentOptionList(paymentMethods) {
  if (!Array.isArray(paymentMethods)) { return { code: "ERROR_NO_PAYMENT_METHODS", options: [] }; }
  var validMethods = paymentMethods.filter(function (paymentMethod) {
    return typeof paymentMethod === "string" && paymentMethod.trim() !== "";
  });
  if (validMethods.length === 0) { return { code: "ERROR_NO_PAYMENT_METHODS", options: [] }; }
  var placeholderOption = { optionValue: "", optionLabel: PAYMENT_PLACEHOLDER_LABEL, isPlaceholder: true };
  var methodOptions = validMethods.map(function (paymentMethod) {
    return { optionValue: paymentMethod, optionLabel: paymentMethod, isPlaceholder: false };
  });
  return { code: "SUCCESS_OPTIONS_BUILT", options: [placeholderOption].concat(methodOptions) };
}

function resolveDeliveryModeForBusiness(selectedDeliveryMode, business) {
  var offersDelivery = Boolean(business && business.deliveryAvailable);
  var offersPickup = Boolean(business && business.pickupAvailable);
  if (!offersDelivery && !offersPickup) { return { code: "ERROR_NO_DELIVERY_MODE", deliveryMode: null }; }
  if (selectedDeliveryMode === "pickup" && offersPickup) { return { code: "SUCCESS_MODE_RESOLVED", deliveryMode: "pickup" }; }
  if (selectedDeliveryMode === "delivery" && offersDelivery) { return { code: "SUCCESS_MODE_RESOLVED", deliveryMode: "delivery" }; }
  return { code: "SUCCESS_MODE_RESOLVED", deliveryMode: offersDelivery ? "delivery" : "pickup" };
}

/* Minimal LGPD notice for the order form (not legal advice). The app has no backend: name and address
   only go inside the WhatsApp message the customer chooses to send. */
function buildOrderPrivacyNoticeText(businessName, includesAppOrders) {
  var trimmedName = typeof businessName === "string" ? businessName.trim() : "";
  var receiverName = trimmedName || "o comércio";
  /* With app orders (prototype: kept in this browser only, gone in 2 days), "o app não guarda" would be false. */
  if (includesAppOrders === true) {
    return "Seu nome e endereço servem só para este pedido: vão para " + receiverName + ", pelo app ou na mensagem de WhatsApp, " +
      "para preparar e entregar. Pelo app, nesta demonstração, ficam só neste aparelho e somem sozinhos em 2 dias. Ninguém mais recebe (LGPD).";
  }
  return "Seu nome e endereço servem só para este pedido: vão na mensagem de WhatsApp para " + receiverName +
    ", que os usa para preparar e entregar. O app não guarda esses dados nem repassa a mais ninguém (LGPD).";
}

/* Made-to-order items (bolos, cento de brigadeiro): the earliest day the order can be ready, from the longest notice in
   the cart (idea from the owner's own Canva "encomendas" menus). Shown as the hint of the "Para quando?" field. */
var SHORT_WEEKDAY_NAMES_PT = ["dom.", "seg.", "ter.", "qua.", "qui.", "sex.", "sáb."];

var WEEKDAY_KEYS_FOR_ORDER_DATE = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

function buildEarliestOrderDateText(cartItems, referenceDate, weeklyHours) {
  var longestNoticeDays = (Array.isArray(cartItems) ? cartItems : []).reduce(function (longest, cartItem) {
    var noticeDays = cartItem && Number.isInteger(cartItem.orderOnlyMinDays) ? cartItem.orderOnlyMinDays : 0;
    return Math.max(longest, noticeDays);
  }, 0);
  if (longestNoticeDays <= 0) { return { code: "SUCCESS_NO_ORDER_ONLY_ITEM", noticeDays: 0, earliestDateText: "" }; }
  var readyDate = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate() + longestNoticeDays);
  /* With the shop's hours, a closed day (e.g. Sunday) moves to the next day that has a turn. */
  if (weeklyHours && typeof weeklyHours === "object") {
    for (var skippedDays = 0; skippedDays < 7; skippedDays += 1) {
      var dayTurns = weeklyHours[WEEKDAY_KEYS_FOR_ORDER_DATE[readyDate.getDay()]];
      if (Array.isArray(dayTurns) && dayTurns.length > 0) { break; }
      readyDate = new Date(readyDate.getFullYear(), readyDate.getMonth(), readyDate.getDate() + 1);
    }
  }
  var dayText = String(readyDate.getDate()).padStart(2, "0") + "/" + String(readyDate.getMonth() + 1).padStart(2, "0");
  return { code: "SUCCESS_EARLIEST_DATE_BUILT", noticeDays: longestNoticeDays,
    earliestDateText: SHORT_WEEKDAY_NAMES_PT[readyDate.getDay()] + " " + dayText };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { buildPaymentOptionList: buildPaymentOptionList, resolveDeliveryModeForBusiness: resolveDeliveryModeForBusiness,
    buildOrderPrivacyNoticeText: buildOrderPrivacyNoticeText, buildEarliestOrderDateText: buildEarliestOrderDateText };
}
