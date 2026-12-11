"use strict";
/* Orders placed inside the app (pure). The customer sends, the store sees it in its inbox on the owner dashboard and
   marks each state by hand (recebi, preparando, saiu/pronto, entregue, ou cancelar), and the customer follows it
   (app_order_track_logic.js).
   In the prototype both sides live in this browser (localStorage, see app_order_inbox_state.js); a real product needs
   a server, store login and push notifications. Self-contained on purpose (no cross-file deps). */

var APP_ORDER_KEEP_MS = 2 * 24 * 60 * 60 * 1000; /* the demo forgets orders (with name and address) after 2 days */
var APP_ORDER_LIMIT = 40;
/* Spec v1.1, 7.6: "sent" is the customer's act; every later state is a tap of the store (estado marcado pelo comerciante).
   No state carries a time promise: the app does not know how long the store takes, nor its stock. */
var APP_ORDER_STATUSES = ["sent", "received", "preparing", "on_the_way", "ready_for_pickup", "completed", "cancelled"];
var APP_ORDER_CLOSED_STATUSES = ["completed", "cancelled"];
var APP_ORDER_CANCEL_REASONS = ["Acabou um item do pedido", "Não entregamos nesse endereço", "A loja vai fechar", "Não consegui falar com o cliente"];

function formatAppOrderCentsText(priceCents) {
  if (!Number.isInteger(priceCents)) { return ""; }
  var wholePart = Math.floor(priceCents / 100);
  return "R$ " + String(wholePart).replace(/\B(?=(\d{3})+(?!\d))/g, ".") + "," + String(priceCents % 100).padStart(2, "0");
}

function cleanAppOrderText(anyText, maxLength) {
  if (typeof anyText !== "string") { return ""; }
  return anyText.replace(/[\u0000-\u001F]+/g, " ").replace(/\s+/g, " ").trim().slice(0, maxLength || 200);
}

/* Short code both sides can say out loud ("pedido K7Q2"); no letters that look like digits. */
function makeAppOrderCode(randomNumbers) {
  var codeAlphabet = "ACDEFGHJKMNPQRTUVWXY34679";
  return (randomNumbers || []).slice(0, 4).map(function (randomNumber) {
    return codeAlphabet.charAt(Math.floor(Math.max(0, Math.min(0.999999, randomNumber)) * codeAlphabet.length));
  }).join("");
}

/* One bag line as the store reads it. productSlug, unit price and add-on names stay so "Pedir de novo" can find the
   product again in today's menu (with today's price) and the dashboard can count it once the store finishes it. */
function buildAppOrderItem(cartItem) {
  var addonNames = (cartItem.selectedAddons || []).map(function (addon) { return cleanAppOrderText(addon.addonName, 60); });
  var addonsCents = (cartItem.selectedAddons || []).reduce(function (sum, addon) { return sum + addon.priceCents; }, 0);
  return {
    productSlug: typeof cartItem.productSlug === "string" ? cartItem.productSlug : "", productName: cleanAppOrderText(cartItem.productName, 80),
    quantity: cartItem.quantity, unitPriceCents: cartItem.unitPriceCents + addonsCents, addonNames: addonNames, noteText: cleanAppOrderText(cartItem.noteText, 120),
    detailText: cleanAppOrderText([addonNames.length ? "com " + addonNames.join(", ") : "", cartItem.noteText ? "obs: " + cartItem.noteText : ""].filter(Boolean).join(" · "), 160),
    totalCents: (cartItem.unitPriceCents + addonsCents) * cartItem.quantity
  };
}

/* From one store's step of the send batch (order_send_batch_logic.js) plus the customer's name and address.
   "Para quando?" and the note come from the step: each store gets only what was written for it. */
function buildAppOrderFromStep(sendStep, customer, nowMs, orderCode) {
  if (!sendStep || !Array.isArray(sendStep.items) || sendStep.items.length === 0) { return { code: "ERROR_EMPTY_ORDER" }; }
  if (typeof orderCode !== "string" || !/^[A-Z0-9]{4}$/.test(orderCode)) { return { code: "ERROR_INVALID_ORDER_CODE" }; }
  var customerName = cleanAppOrderText(customer && customer.customerName, 80);
  if (customerName === "") { return { code: "ERROR_MISSING_CUSTOMER_NAME" }; }
  var isDelivery = sendStep.deliveryMode === "delivery";
  var deliveryAddressLine = isDelivery ? cleanAppOrderText(customer && customer.deliveryAddressLine, 160) : "";
  if (isDelivery && deliveryAddressLine === "") { return { code: "ERROR_MISSING_DELIVERY_ADDRESS" }; }
  var appOrder = {
    orderCode: orderCode, businessSlug: sendStep.businessSlug, businessName: sendStep.businessName,
    customerName: customerName, deliveryMode: isDelivery ? "delivery" : "pickup", deliveryAddressLine: deliveryAddressLine,
    paymentMethodName: cleanAppOrderText(sendStep.paymentMethodName, 40), orderWhenText: cleanAppOrderText(sendStep.orderWhenText, 80),
    orderNoteText: cleanAppOrderText(sendStep.orderNoteText, 160), items: sendStep.items.map(buildAppOrderItem),
    deliveryReferenceText: isDelivery ? cleanAppOrderText(customer && customer.deliveryReferenceText, 120) : "",
    changeForCents: Number.isInteger(sendStep.changeForCents) && sendStep.changeForCents > 0 ? sendStep.changeForCents : null,
    itemsTotalCents: sendStep.itemsTotalCents, totalCents: sendStep.totalCents, isFeeToAgree: Boolean(sendStep.isFeeToAgree),
    status: "sent", statusHistory: [{ status: "sent", atMs: nowMs }], cancelReasonText: "", placedAtMs: nowMs, updatedAtMs: nowMs
  };
  return isValidAppOrder(appOrder) ? { code: "SUCCESS_APP_ORDER_BUILT", appOrder: appOrder } : { code: "ERROR_INVALID_ORDER" };
}

function isValidStatusHistory(statusHistory, currentStatus) {
  if (!Array.isArray(statusHistory) || statusHistory.length === 0) { return false; }
  var isWellFormed = statusHistory.every(function (historyEntry) {
    return historyEntry && APP_ORDER_STATUSES.indexOf(historyEntry.status) !== -1 && Number.isInteger(historyEntry.atMs);
  });
  return isWellFormed && statusHistory[0].status === "sent" && statusHistory[statusHistory.length - 1].status === currentStatus;
}

function isValidAppOrder(appOrder) {
  if (!appOrder || typeof appOrder !== "object") { return false; }
  if (typeof appOrder.orderCode !== "string" || !/^[A-Z0-9]{4}$/.test(appOrder.orderCode)) { return false; }
  if (typeof appOrder.businessSlug !== "string" || typeof appOrder.businessName !== "string" || typeof appOrder.customerName !== "string") { return false; }
  if (APP_ORDER_STATUSES.indexOf(appOrder.status) === -1 || !isValidStatusHistory(appOrder.statusHistory, appOrder.status)) { return false; }
  if (appOrder.deliveryMode !== "delivery" && appOrder.deliveryMode !== "pickup") { return false; }
  if (!Number.isInteger(appOrder.totalCents) || !Number.isInteger(appOrder.placedAtMs) || !Number.isInteger(appOrder.updatedAtMs)) { return false; }
  if (!Array.isArray(appOrder.items) || appOrder.items.length === 0) { return false; }
  return appOrder.items.every(function (orderItem) {
    return orderItem && typeof orderItem.productName === "string" && Number.isInteger(orderItem.quantity) && orderItem.quantity > 0 &&
      Number.isInteger(orderItem.totalCents) && Number.isInteger(orderItem.unitPriceCents);
  });
}

function isAppOrderClosed(appOrder) {
  return Boolean(appOrder) && APP_ORDER_CLOSED_STATUSES.indexOf(appOrder.status) !== -1;
}

/* What the store can do next, main action first. Each tap is one state of the spec; the store may cancel (with an
   optional reason) until the order left or is ready. */
function listAppOrderActions(appOrder) {
  if (!appOrder) { return []; }
  var isDelivery = appOrder.deliveryMode === "delivery";
  var cancelAction = { actionName: "cancel", actionLabel: "Cancelar pedido" };
  if (appOrder.status === "sent") { return [{ actionName: "receive", actionLabel: "Recebi o pedido" }, cancelAction]; }
  if (appOrder.status === "received") { return [{ actionName: "prepare", actionLabel: "Comecei a preparar" }, cancelAction]; }
  if (appOrder.status === "preparing") { return [{ actionName: "dispatch", actionLabel: isDelivery ? "Saiu para entrega" : "Pronto para retirar" }, cancelAction]; }
  if (appOrder.status === "on_the_way" || appOrder.status === "ready_for_pickup") {
    return [{ actionName: "finish", actionLabel: isDelivery ? "Entregue" : "Retirado" }];
  }
  return [];
}

/* cancelReasonText: optional, one of APP_ORDER_CANCEL_REASONS (anything else is dropped, never shown to the customer). */
function applyAppOrderAction(appOrder, actionName, nowMs, cancelReasonText) {
  var allowedAction = listAppOrderActions(appOrder).find(function (orderAction) { return orderAction.actionName === actionName; });
  if (!allowedAction || !Number.isInteger(nowMs)) { return { code: "ERROR_ACTION_NOT_ALLOWED", appOrder: appOrder }; }
  var nextStatusByAction = { receive: "received", prepare: "preparing", cancel: "cancelled", finish: "completed",
    dispatch: appOrder.deliveryMode === "delivery" ? "on_the_way" : "ready_for_pickup" };
  var nextStatus = nextStatusByAction[actionName];
  var changes = { status: nextStatus, updatedAtMs: nowMs, statusHistory: appOrder.statusHistory.concat([{ status: nextStatus, atMs: nowMs }]) };
  if (actionName === "cancel") { changes.cancelReasonText = APP_ORDER_CANCEL_REASONS.indexOf(cancelReasonText) !== -1 ? cancelReasonText : ""; }
  return { code: "SUCCESS_ACTION_APPLIED", appOrder: Object.assign({}, appOrder, changes) };
}

function upsertAppOrder(appOrders, appOrder) {
  if (!isValidAppOrder(appOrder)) { return { code: "ERROR_INVALID_ORDER", appOrders: appOrders }; }
  var keptOrders = (Array.isArray(appOrders) ? appOrders : []).filter(function (storedOrder) { return storedOrder.orderCode !== appOrder.orderCode; });
  return { code: "SUCCESS_ORDER_SAVED", appOrders: keptOrders.concat([appOrder]).slice(-APP_ORDER_LIMIT) };
}

/* Drops broken entries and anything older than 2 days (the demo keeps name and address no longer than that). */
function validateStoredAppOrders(storedOrders, nowMs) {
  if (!Array.isArray(storedOrders)) { return { code: "ERROR_INVALID_STORED_ORDERS", appOrders: [] }; }
  var keptOrders = storedOrders.filter(function (storedOrder) {
    return isValidAppOrder(storedOrder) && nowMs - storedOrder.placedAtMs <= APP_ORDER_KEEP_MS && storedOrder.placedAtMs <= nowMs + 60000;
  }).slice(-APP_ORDER_LIMIT);
  return { code: keptOrders.length === storedOrders.length ? "SUCCESS_ORDERS_VALID" : "SUCCESS_ORDERS_CLEANED", appOrders: keptOrders };
}

/* The store's inbox: open orders first (newest on top), then the finished ones of today. */
function listInboxOrdersForBusiness(appOrders, businessSlug) {
  var storeOrders = (Array.isArray(appOrders) ? appOrders : []).filter(function (appOrder) { return appOrder.businessSlug === businessSlug; });
  var isOpenOrder = function (appOrder) { return !isAppOrderClosed(appOrder); };
  var newestFirst = function (firstOrder, secondOrder) { return secondOrder.placedAtMs - firstOrder.placedAtMs; };
  return {
    openOrders: storeOrders.filter(isOpenOrder).sort(newestFirst),
    closedOrders: storeOrders.filter(function (appOrder) { return !isOpenOrder(appOrder); }).sort(newestFirst),
    newCount: storeOrders.filter(function (appOrder) { return appOrder.status === "sent"; }).length
  };
}

function buildAppOrderPrivacyNoticeText() {
  return "Pelo app, seu nome e endereço vão só para a loja do pedido, para preparar e entregar. " +
    "Nesta demonstração eles ficam só neste aparelho e somem sozinhos em 2 dias. Ninguém mais recebe (LGPD).";
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    APP_ORDER_KEEP_MS: APP_ORDER_KEEP_MS,
    APP_ORDER_CANCEL_REASONS: APP_ORDER_CANCEL_REASONS,
    formatAppOrderCentsText: formatAppOrderCentsText,
    isAppOrderClosed: isAppOrderClosed,
    makeAppOrderCode: makeAppOrderCode,
    buildAppOrderFromStep: buildAppOrderFromStep,
    isValidAppOrder: isValidAppOrder,
    listAppOrderActions: listAppOrderActions,
    applyAppOrderAction: applyAppOrderAction,
    upsertAppOrder: upsertAppOrder,
    validateStoredAppOrders: validateStoredAppOrders,
    listInboxOrdersForBusiness: listInboxOrdersForBusiness,
    buildAppOrderPrivacyNoticeText: buildAppOrderPrivacyNoticeText
  };
}
