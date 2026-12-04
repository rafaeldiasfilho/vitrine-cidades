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
function buildOrderPrivacyNoticeText(businessName) {
  var trimmedName = typeof businessName === "string" ? businessName.trim() : "";
  var receiverName = trimmedName || "o comércio";
  return "Seu nome e endereço servem só para este pedido: vão na mensagem de WhatsApp para " + receiverName +
    ", que os usa para preparar e entregar. O app não guarda esses dados nem repassa a mais ninguém (LGPD).";
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { buildPaymentOptionList: buildPaymentOptionList, resolveDeliveryModeForBusiness: resolveDeliveryModeForBusiness,
    buildOrderPrivacyNoticeText: buildOrderPrivacyNoticeText };
}
