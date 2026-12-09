"use strict";
/* What the customer typed in checkout, kept while the cart redraws. Pure: the screen owns the single draft. */

var CHECKOUT_DRAFT_FIELD_KEYS = ["customerName", "deliveryAddressLine", "deliveryReferenceText", "paymentMethodName", "orderWhenText", "orderNoteText"];

function createEmptyCheckoutDraft() {
  return { customerName: "", deliveryAddressLine: "", deliveryReferenceText: "", paymentMethodName: "", orderWhenText: "", orderNoteText: "" };
}

function updateCheckoutDraft(checkoutDraft, fieldKey, fieldValue) {
  if (CHECKOUT_DRAFT_FIELD_KEYS.indexOf(fieldKey) < 0) { return { code: "ERROR_UNKNOWN_DRAFT_FIELD", checkoutDraft: checkoutDraft }; }
  var nextDraft = createEmptyCheckoutDraft();
  CHECKOUT_DRAFT_FIELD_KEYS.forEach(function (draftKey) {
    nextDraft[draftKey] = checkoutDraft && typeof checkoutDraft[draftKey] === "string" ? checkoutDraft[draftKey] : "";
  });
  nextDraft[fieldKey] = typeof fieldValue === "string" ? fieldValue : "";
  return { code: "SUCCESS_DRAFT_UPDATED", checkoutDraft: nextDraft };
}

/* The saved payment only comes back if this business still accepts it; otherwise the placeholder stays. */
function pickDraftPaymentMethod(checkoutDraft, paymentMethods) {
  var savedMethod = checkoutDraft && typeof checkoutDraft.paymentMethodName === "string" ? checkoutDraft.paymentMethodName : "";
  if (savedMethod === "" || !Array.isArray(paymentMethods)) { return ""; }
  return paymentMethods.indexOf(savedMethod) >= 0 ? savedMethod : "";
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    createEmptyCheckoutDraft: createEmptyCheckoutDraft,
    updateCheckoutDraft: updateCheckoutDraft,
    pickDraftPaymentMethod: pickDraftPaymentMethod
  };
}
