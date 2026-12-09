"use strict";
/* The customer's saved data on this device only (name, address, reference point), by choice (spec v1.1, seção 7.4 e 14.2).
   localStorage, never sent anywhere until the customer sends an order. Expires after 90 days; "Apagar dados salvos" clears it.
   Rules live in checkout_extras_logic.js. */

var SAVED_CHECKOUT_STORAGE_KEY = "vitrine-demo-saved-checkout-v1";

function readSavedCheckoutCustomer() {
  try {
    var readResult = readSavedCheckoutRecord(JSON.parse(window.localStorage.getItem(SAVED_CHECKOUT_STORAGE_KEY) || "null"), Date.now());
    if (readResult.code === "SAVED_DATA_EXPIRED") { window.localStorage.removeItem(SAVED_CHECKOUT_STORAGE_KEY); }
    return readResult.code === "SUCCESS_SAVED_DATA_READ" ? readResult.customer : null;
  } catch (storageError) {
    return null;
  }
}

function saveCheckoutCustomerOnDevice(customer) {
  var buildResult = buildSavedCheckoutRecord(customer, Date.now());
  if (buildResult.code !== "SUCCESS_RECORD_BUILT") { return buildResult.code; }
  try { window.localStorage.setItem(SAVED_CHECKOUT_STORAGE_KEY, JSON.stringify(buildResult.record)); } catch (storageError) { return "ERROR_STORAGE_UNAVAILABLE"; }
  return buildResult.code;
}

function clearSavedCheckoutCustomer() {
  try { window.localStorage.removeItem(SAVED_CHECKOUT_STORAGE_KEY); } catch (storageError) { /* private mode: nothing was kept */ }
}

/* A fresh draft, filled with the saved data when there is some. */
function createCheckoutDraftFromDevice() {
  var draft = createEmptyCheckoutDraft();
  var savedCustomer = readSavedCheckoutCustomer();
  if (savedCustomer) {
    Object.keys(savedCustomer).forEach(function (fieldKey) { draft = updateCheckoutDraft(draft, fieldKey, savedCustomer[fieldKey]).checkoutDraft; });
  }
  return draft;
}
