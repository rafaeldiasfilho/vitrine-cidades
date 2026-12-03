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

if (typeof module !== "undefined" && module.exports) {
  module.exports = { buildPaymentOptionList: buildPaymentOptionList, resolveDeliveryModeForBusiness: resolveDeliveryModeForBusiness };
}
