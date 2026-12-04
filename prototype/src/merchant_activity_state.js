"use strict";
/* What this device did in the demo (product clicks and generated orders), so the owner dashboard shows the
   tester's own actions next to the made-up history. localStorage only, never sent anywhere, and with no customer
   name, phone or address. Validation lives in merchant_dashboard_logic.js. */

var MERCHANT_ACTIVITY_STORAGE_KEY = "vitrine-demo-activity-v1";

function loadMerchantActivityEvents() {
  try {
    var storedText = window.localStorage.getItem(MERCHANT_ACTIVITY_STORAGE_KEY);
    if (!storedText) { return []; }
    return validateStoredActivityEvents(JSON.parse(storedText)).events;
  } catch (storageError) {
    return [];
  }
}

function recordMerchantActivityEvent(activityEvent) {
  var appendResult = appendActivityEvent(loadMerchantActivityEvents(), activityEvent);
  if (appendResult.code !== "SUCCESS_EVENT_ADDED") { return appendResult.code; }
  try { window.localStorage.setItem(MERCHANT_ACTIVITY_STORAGE_KEY, JSON.stringify(appendResult.events)); } catch (storageError) { /* private mode: demo goes on */ }
  return appendResult.code;
}

function recordProductClickActivity(business, menuProduct) {
  if (!business || !menuProduct) { return; }
  recordMerchantActivityEvent({ eventType: "product_click", businessSlug: business.businessSlug, productSlug: menuProduct.productSlug, atMs: Date.now() });
}

function clearMerchantActivityForBusiness(businessSlug) {
  var keptEvents = loadMerchantActivityEvents().filter(function (activityEvent) { return activityEvent.businessSlug !== businessSlug; });
  try { window.localStorage.setItem(MERCHANT_ACTIVITY_STORAGE_KEY, JSON.stringify(keptEvents)); } catch (storageError) { /* ignore */ }
}
