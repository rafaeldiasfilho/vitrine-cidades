"use strict";
/* Checkout of a bag with items from several stores (pure). Each store still gets an order of its own: own delivery
   fee, own payment, own message. The customer types name and address once; the app then sends one store at a time
   ("1 de 2"), by the app inbox or by WhatsApp, and marks what went. There is no central checkout or payment.
   A store that is closed now is held in the bag and does not block the others. */

var sendBatchApi = (typeof module !== "undefined" && module.exports)
  ? Object.assign({}, require("./cart_logic.js"), require("./order_whatsapp_message_logic.js"), require("./checkout_form_logic.js"), require("./checkout_extras_logic.js"))
  : {
    groupCartItemsByBusiness: groupCartItemsByBusiness, buildOrderWhatsappMessage: buildOrderWhatsappMessage,
    resolveDeliveryModeForBusiness: resolveDeliveryModeForBusiness, resolveChangeRequest: resolveChangeRequest
  };

/* Pharmacies keep WhatsApp only: an order of medicines kept in an app inbox is health data (LGPD), and pharmacies
   stay a showcase until there is a legal opinion. Every other store can take orders by the app. */
function canBusinessReceiveAppOrders(business) {
  return Boolean(business) && !Array.isArray(business.pharmacyProducts);
}

/* batchInput: { cartState, businesses (array), acceptsNowBySlug ({ slug: { accepts, nextOpeningLabel } }),
   customer ({ customerName, deliveryAddressLine, deliveryReferenceText }), storeChoices ({ slug: { deliveryMode,
   paymentMethodName, changeForText, orderWhenText, orderNoteText } }), cityName }. "Para quando?" and the note are per
   store (bug 10/12: one note for the whole bag reached every store). A form error comes back with the store it belongs to (businessSlug). */
function buildOrderSendBatch(batchInput) {
  var safeInput = batchInput || {};
  var cartGroups = sendBatchApi.groupCartItemsByBusiness(safeInput.cartState);
  if (cartGroups.length === 0) { return { code: "ERROR_EMPTY_CART" }; }
  var businesses = Array.isArray(safeInput.businesses) ? safeInput.businesses : [];
  var acceptsNowBySlug = safeInput.acceptsNowBySlug || {};
  var customer = safeInput.customer || {};
  var storeChoices = safeInput.storeChoices || {};
  var sendSteps = [];
  var heldStores = [];
  for (var groupIndex = 0; groupIndex < cartGroups.length; groupIndex += 1) {
    var cartGroup = cartGroups[groupIndex];
    var business = businesses.find(function (candidate) { return candidate && candidate.businessSlug === cartGroup.businessSlug; });
    if (!business) { return { code: "ERROR_UNKNOWN_BUSINESS", businessSlug: cartGroup.businessSlug }; }
    var acceptance = acceptsNowBySlug[business.businessSlug] || { accepts: false };
    if (!acceptance.accepts) {
      heldStores.push({ businessSlug: business.businessSlug, businessName: business.businessName, nextOpeningLabel: acceptance.nextOpeningLabel || "" });
      continue;
    }
    var storeChoice = storeChoices[business.businessSlug] || {};
    var deliveryMode = sendBatchApi.resolveDeliveryModeForBusiness(storeChoice.deliveryMode, business).deliveryMode || "pickup";
    var messageDetails = {
      cityName: safeInput.cityName, businessName: business.businessName, deliveryMode: deliveryMode,
      deliveryAddressLine: customer.deliveryAddressLine, deliveryReferenceText: customer.deliveryReferenceText,
      paymentMethodName: storeChoice.paymentMethodName || "",
      customerName: customer.customerName, deliveryFeeCents: business.deliveryFeeCents,
      orderWhenText: storeChoice.orderWhenText || "", orderNoteText: storeChoice.orderNoteText || "", items: cartGroup.items
    };
    var messageResult = sendBatchApi.buildOrderWhatsappMessage(messageDetails);
    if (messageResult.code !== "SUCCESS_MESSAGE_BUILT") { return { code: messageResult.code, businessSlug: business.businessSlug }; }
    /* Troco (spec v1.1, seção 7): cash only; checked against the total known now, then written in the message. */
    var changeResult = sendBatchApi.resolveChangeRequest(messageDetails.paymentMethodName, storeChoice.changeForText, messageResult.totalCents);
    if (changeResult.code.indexOf("ERROR") === 0) { return { code: changeResult.code, businessSlug: business.businessSlug }; }
    if (changeResult.changeForCents) {
      messageDetails.changeForCents = changeResult.changeForCents;
      messageResult = sendBatchApi.buildOrderWhatsappMessage(messageDetails);
    }
    var isDelivery = deliveryMode === "delivery";
    sendSteps.push({
      businessSlug: business.businessSlug, businessName: business.businessName, deliveryMode: deliveryMode,
      paymentMethodName: storeChoice.paymentMethodName, orderWhenText: messageDetails.orderWhenText, orderNoteText: messageDetails.orderNoteText, changeForCents: changeResult.changeForCents, itemsTotalCents: cartGroup.subtotalCents, totalCents: messageResult.totalCents,
      isFeeToAgree: isDelivery && !Number.isInteger(business.deliveryFeeCents),
      deliveryFeeCents: isDelivery && Number.isInteger(business.deliveryFeeCents) ? business.deliveryFeeCents : (isDelivery ? null : 0),
      messageText: messageResult.messageText, items: cartGroup.items.slice(), canUseApp: canBusinessReceiveAppOrders(business),
      status: "pending", sentChannel: null, sentAtMs: null, appOrderId: null
    });
  }
  if (sendSteps.length === 0) { return { code: "ERROR_ALL_STORES_CLOSED", heldStores: heldStores }; }
  return { code: "SUCCESS_BATCH_BUILT", batch: { steps: sendSteps, heldStores: heldStores } };
}

/* Lock against sending the same order twice (two quick taps, or a tap while "Enviando…" is on screen): the step goes to
   "sending" first, and a step that is sending or already went by the app cannot start again. */
function beginBatchStepSending(batch, businessSlug) {
  if (!batch || !Array.isArray(batch.steps)) { return { code: "ERROR_INVALID_BATCH", batch: batch }; }
  var stepIndex = batch.steps.findIndex(function (sendStep) { return sendStep.businessSlug === businessSlug; });
  if (stepIndex === -1) { return { code: "ERROR_STEP_NOT_FOUND", batch: batch }; }
  var currentStep = batch.steps[stepIndex];
  if (currentStep.status === "sending") { return { code: "ERROR_STEP_ALREADY_SENDING", batch: batch }; }
  if (currentStep.sentChannel === "app") { return { code: "ERROR_ALREADY_SENT_BY_APP", batch: batch }; }
  var updatedSteps = batch.steps.slice();
  updatedSteps[stepIndex] = Object.assign({}, currentStep, { status: "sending", statusBeforeSending: currentStep.status });
  return { code: "SUCCESS_STEP_SENDING", batch: Object.assign({}, batch, { steps: updatedSteps }) };
}

/* If sending fails, the step goes back to what it was, so the person can try again. */
function cancelBatchStepSending(batch, businessSlug) {
  if (!batch || !Array.isArray(batch.steps)) { return { code: "ERROR_INVALID_BATCH", batch: batch }; }
  var stepIndex = batch.steps.findIndex(function (sendStep) { return sendStep.businessSlug === businessSlug && sendStep.status === "sending"; });
  if (stepIndex === -1) { return { code: "ERROR_STEP_NOT_SENDING", batch: batch }; }
  var updatedSteps = batch.steps.slice();
  updatedSteps[stepIndex] = Object.assign({}, batch.steps[stepIndex], { status: batch.steps[stepIndex].statusBeforeSending || "pending" });
  return { code: "SUCCESS_SENDING_CANCELLED", batch: Object.assign({}, batch, { steps: updatedSteps }) };
}

/* channel: "app" or "whatsapp". A WhatsApp step can be sent again (the person may have closed WhatsApp by mistake);
   an app order is never placed twice. */
function markBatchStepSent(batch, businessSlug, channel, nowMs, appOrderId) {
  if (!batch || !Array.isArray(batch.steps)) { return { code: "ERROR_INVALID_BATCH", batch: batch }; }
  if (channel !== "app" && channel !== "whatsapp") { return { code: "ERROR_INVALID_CHANNEL", batch: batch }; }
  var stepIndex = batch.steps.findIndex(function (sendStep) { return sendStep.businessSlug === businessSlug; });
  if (stepIndex === -1) { return { code: "ERROR_STEP_NOT_FOUND", batch: batch }; }
  var currentStep = batch.steps[stepIndex];
  if (currentStep.sentChannel === "app") { return { code: "ERROR_ALREADY_SENT_BY_APP", batch: batch }; }
  if (channel === "app" && !currentStep.canUseApp) { return { code: "ERROR_APP_NOT_AVAILABLE", batch: batch }; }
  var wasSent = currentStep.status === "sent" || currentStep.statusBeforeSending === "sent";
  var updatedStep = Object.assign({}, currentStep, { status: "sent", statusBeforeSending: null, sentChannel: channel, sentAtMs: nowMs, appOrderId: channel === "app" ? appOrderId || null : null });
  var updatedSteps = batch.steps.slice();
  updatedSteps[stepIndex] = updatedStep;
  return { code: wasSent ? "SUCCESS_STEP_RESENT" : "SUCCESS_STEP_SENT", batch: Object.assign({}, batch, { steps: updatedSteps }) };
}

/* The bag can change after the batch was built (back to the bag, more of an item, a new store). A batch whose unsent
   stores no longer match the bag is stale: it would send the old order and then empty the store from the bag. Stores
   held because they were closed are left out, and a sent store has already left the bag. */
function isBatchInSyncWithCart(batch, cartState) {
  if (!batch || !Array.isArray(batch.steps)) { return false; }
  var heldSlugs = (batch.heldStores || []).map(function (heldStore) { return heldStore.businessSlug; });
  var cartGroups = sendBatchApi.groupCartItemsByBusiness(cartState).filter(function (cartGroup) { return heldSlugs.indexOf(cartGroup.businessSlug) === -1; });
  var unsentSteps = batch.steps.filter(function (sendStep) { return sendStep.status !== "sent"; });
  if (cartGroups.length !== unsentSteps.length) { return false; }
  return unsentSteps.every(function (sendStep) {
    var cartGroup = cartGroups.find(function (candidate) { return candidate.businessSlug === sendStep.businessSlug; });
    return Boolean(cartGroup) && JSON.stringify(cartGroup.items) === JSON.stringify(sendStep.items);
  });
}

function summarizeBatchProgress(batch) {
  var sendSteps = batch && Array.isArray(batch.steps) ? batch.steps : [];
  var sentCount = sendSteps.filter(function (sendStep) { return sendStep.status === "sent"; }).length;
  var nextStep = sendSteps.find(function (sendStep) { return sendStep.status !== "sent" && sendStep.status !== "sending"; }) || null;
  return { sentCount: sentCount, totalCount: sendSteps.length, nextStep: nextStep,
    nextStepNumber: nextStep ? sendSteps.indexOf(nextStep) + 1 : 0, isComplete: sendSteps.length > 0 && sentCount === sendSteps.length };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    canBusinessReceiveAppOrders: canBusinessReceiveAppOrders,
    buildOrderSendBatch: buildOrderSendBatch,
    markBatchStepSent: markBatchStepSent,
    beginBatchStepSending: beginBatchStepSending,
    cancelBatchStepSending: cancelBatchStepSending,
    summarizeBatchProgress: summarizeBatchProgress,
    isBatchInSyncWithCart: isBatchInSyncWithCart
  };
}
