"use strict";
/* The app-order inbox of the demo: localStorage of this browser stands in for the server. The customer screen
   ("Meus pedidos") and the store inbox (#/dono) read the same list, so a presenter can open both in two tabs and
   see the status change live (the "storage" event). Never sent anywhere; forgotten after 2 days. */

/* v2 (10/12): states marked by the store, with their times. v1 orders (with "aceitar · 30 min") are simply dropped. */
var APP_ORDER_STORAGE_KEY = "vitrine-demo-app-orders-v2";
var APP_ORDER_OLD_STORAGE_KEYS = ["vitrine-demo-app-orders-v1"];

function loadAppOrders() {
  try {
    APP_ORDER_OLD_STORAGE_KEYS.forEach(function (oldKey) { window.localStorage.removeItem(oldKey); });
    var storedText = window.localStorage.getItem(APP_ORDER_STORAGE_KEY);
    if (!storedText) { return []; }
    var validationResult = validateStoredAppOrders(JSON.parse(storedText), Date.now());
    if (validationResult.code !== "SUCCESS_ORDERS_VALID") { saveAppOrders(validationResult.appOrders); }
    return validationResult.appOrders;
  } catch (storageError) { return []; }
}

function saveAppOrders(appOrders) {
  try { window.localStorage.setItem(APP_ORDER_STORAGE_KEY, JSON.stringify(appOrders)); } catch (storageError) { /* private mode: demo goes on */ }
}

function saveAppOrder(appOrder) {
  var saveResult = upsertAppOrder(loadAppOrders(), appOrder);
  if (saveResult.code === "SUCCESS_ORDER_SAVED") { saveAppOrders(saveResult.appOrders); }
  return saveResult.code;
}

function findAppOrderByCode(orderCode) {
  return loadAppOrders().find(function (appOrder) { return appOrder.orderCode === orderCode; }) || null;
}

function createUniqueAppOrderCode() {
  var takenCodes = loadAppOrders().map(function (appOrder) { return appOrder.orderCode; });
  for (var attempt = 0; attempt < 20; attempt += 1) {
    var orderCode = makeAppOrderCode([Math.random(), Math.random(), Math.random(), Math.random()]);
    if (takenCodes.indexOf(orderCode) === -1) { return orderCode; }
  }
  return makeAppOrderCode([Math.random(), Math.random(), Math.random(), Math.random()]);
}

function clearAppOrdersForBusiness(businessSlug) {
  saveAppOrders(loadAppOrders().filter(function (appOrder) { return appOrder.businessSlug !== businessSlug; }));
}

/* Redraw a screen when the other tab changes the inbox; stopped when the screen changes. */
function watchAppOrdersFromOtherTabs(onChange) {
  var storageHandler = function (storageEvent) { if (storageEvent.key === APP_ORDER_STORAGE_KEY) { onChange(); } };
  window.addEventListener("storage", storageHandler);
  registerRouteCleanup(function () { window.removeEventListener("storage", storageHandler); });
}
