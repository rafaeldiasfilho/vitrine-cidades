"use strict";
/* Orders placed inside the app (pure). The customer sends, the store sees it in its inbox on the owner dashboard and
   answers with one tap (aceitar, saiu para entrega, pronto, entregue), and the customer follows the status.
   In the prototype both sides live in this browser (localStorage, see app_order_inbox_state.js); a real product needs
   a server, store login and push notifications. Self-contained on purpose (no cross-file deps). */

var APP_ORDER_KEEP_MS = 2 * 24 * 60 * 60 * 1000; /* the demo forgets orders (with name and address) after 2 days */
var APP_ORDER_LIMIT = 40;
var APP_ORDER_STATUSES = ["received", "accepted", "on_the_way", "ready_for_pickup", "delivered", "refused"];
var APP_ORDER_READY_MINUTES_OPTIONS = [15, 30, 45, 60];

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

/* From one store's step of the send batch (order_send_batch_logic.js) plus the customer's name and address. */
function buildAppOrderFromStep(sendStep, customer, nowMs, orderCode) {
  if (!sendStep || !Array.isArray(sendStep.items) || sendStep.items.length === 0) { return { code: "ERROR_EMPTY_ORDER" }; }
  if (typeof orderCode !== "string" || !/^[A-Z0-9]{4}$/.test(orderCode)) { return { code: "ERROR_INVALID_ORDER_CODE" }; }
  var customerName = cleanAppOrderText(customer && customer.customerName, 80);
  if (customerName === "") { return { code: "ERROR_MISSING_CUSTOMER_NAME" }; }
  var isDelivery = sendStep.deliveryMode === "delivery";
  var deliveryAddressLine = isDelivery ? cleanAppOrderText(customer && customer.deliveryAddressLine, 160) : "";
  if (isDelivery && deliveryAddressLine === "") { return { code: "ERROR_MISSING_DELIVERY_ADDRESS" }; }
  var orderItems = sendStep.items.map(function (cartItem) {
    var addonNames = (cartItem.selectedAddons || []).map(function (addon) { return addon.addonName; });
    var addonsCents = (cartItem.selectedAddons || []).reduce(function (sum, addon) { return sum + addon.priceCents; }, 0);
    return {
      productName: cleanAppOrderText(cartItem.productName, 80), quantity: cartItem.quantity,
      detailText: cleanAppOrderText([addonNames.length ? "com " + addonNames.join(", ") : "", cartItem.noteText ? "obs: " + cartItem.noteText : ""].filter(Boolean).join(" · "), 160),
      totalCents: (cartItem.unitPriceCents + addonsCents) * cartItem.quantity
    };
  });
  var appOrder = {
    orderCode: orderCode, businessSlug: sendStep.businessSlug, businessName: sendStep.businessName,
    customerName: customerName, deliveryMode: isDelivery ? "delivery" : "pickup", deliveryAddressLine: deliveryAddressLine,
    paymentMethodName: cleanAppOrderText(sendStep.paymentMethodName, 40), orderWhenText: cleanAppOrderText(customer && customer.orderWhenText, 80),
    orderNoteText: cleanAppOrderText(customer && customer.orderNoteText, 160), items: orderItems,
    deliveryReferenceText: isDelivery ? cleanAppOrderText(customer && customer.deliveryReferenceText, 120) : "",
    changeForCents: Number.isInteger(sendStep.changeForCents) && sendStep.changeForCents > 0 ? sendStep.changeForCents : null,
    itemsTotalCents: sendStep.itemsTotalCents, totalCents: sendStep.totalCents, isFeeToAgree: Boolean(sendStep.isFeeToAgree),
    status: "received", readyInMinutes: null, placedAtMs: nowMs, updatedAtMs: nowMs
  };
  return isValidAppOrder(appOrder) ? { code: "SUCCESS_APP_ORDER_BUILT", appOrder: appOrder } : { code: "ERROR_INVALID_ORDER" };
}

function isValidAppOrder(appOrder) {
  if (!appOrder || typeof appOrder !== "object") { return false; }
  if (typeof appOrder.orderCode !== "string" || !/^[A-Z0-9]{4}$/.test(appOrder.orderCode)) { return false; }
  if (typeof appOrder.businessSlug !== "string" || typeof appOrder.businessName !== "string" || typeof appOrder.customerName !== "string") { return false; }
  if (APP_ORDER_STATUSES.indexOf(appOrder.status) === -1) { return false; }
  if (appOrder.deliveryMode !== "delivery" && appOrder.deliveryMode !== "pickup") { return false; }
  if (!Number.isInteger(appOrder.totalCents) || !Number.isInteger(appOrder.placedAtMs) || !Number.isInteger(appOrder.updatedAtMs)) { return false; }
  if (appOrder.readyInMinutes != null && APP_ORDER_READY_MINUTES_OPTIONS.indexOf(appOrder.readyInMinutes) === -1) { return false; }
  if (!Array.isArray(appOrder.items) || appOrder.items.length === 0) { return false; }
  return appOrder.items.every(function (orderItem) {
    return orderItem && typeof orderItem.productName === "string" && Number.isInteger(orderItem.quantity) && orderItem.quantity > 0 && Number.isInteger(orderItem.totalCents);
  });
}

/* What the store can do next, in the order the buttons appear. */
function listAppOrderActions(appOrder) {
  if (!appOrder) { return []; }
  if (appOrder.status === "received") {
    return APP_ORDER_READY_MINUTES_OPTIONS.slice(0, 3).map(function (readyMinutes) {
      return { actionName: "accept", readyInMinutes: readyMinutes, actionLabel: "Aceitar · " + readyMinutes + " min" };
    }).concat([{ actionName: "refuse", actionLabel: "Recusar" }]);
  }
  if (appOrder.status === "accepted") {
    return [{ actionName: "dispatch", actionLabel: appOrder.deliveryMode === "delivery" ? "Saiu para entrega" : "Pronto para retirar" }];
  }
  if (appOrder.status === "on_the_way" || appOrder.status === "ready_for_pickup") {
    return [{ actionName: "finish", actionLabel: appOrder.deliveryMode === "delivery" ? "Entregue" : "Retirado" }];
  }
  return [];
}

function applyAppOrderAction(appOrder, actionName, nowMs, readyInMinutes) {
  var allowedAction = listAppOrderActions(appOrder).find(function (orderAction) {
    return orderAction.actionName === actionName && (actionName !== "accept" || orderAction.readyInMinutes === readyInMinutes);
  });
  if (!allowedAction) { return { code: "ERROR_ACTION_NOT_ALLOWED", appOrder: appOrder }; }
  var nextStatusByAction = { accept: "accepted", refuse: "refused", finish: "delivered",
    dispatch: appOrder.deliveryMode === "delivery" ? "on_the_way" : "ready_for_pickup" };
  var changes = { status: nextStatusByAction[actionName], updatedAtMs: nowMs };
  if (actionName === "accept") { changes.readyInMinutes = readyInMinutes; }
  return { code: "SUCCESS_ACTION_APPLIED", appOrder: Object.assign({}, appOrder, changes) };
}

function formatAppOrderClock(timeMs) {
  var timeDate = new Date(timeMs);
  return String(timeDate.getHours()).padStart(2, "0") + ":" + String(timeDate.getMinutes()).padStart(2, "0");
}

/* The status line the customer reads in "Meus pedidos". */
function describeAppOrderForCustomer(appOrder) {
  if (!appOrder) { return { statusKind: "unknown", statusText: "", detailText: "" }; }
  var isDelivery = appOrder.deliveryMode === "delivery";
  if (appOrder.status === "received") { return { statusKind: "waiting", statusText: "Enviado, esperando a loja", detailText: "Assim que a loja aceitar, aparece aqui." }; }
  if (appOrder.status === "accepted") {
    return { statusKind: "accepted", statusText: "Aceito", detailText: "Fica pronto em uns " + appOrder.readyInMinutes + " min (a loja aceitou às " + formatAppOrderClock(appOrder.updatedAtMs) + ")." };
  }
  if (appOrder.status === "on_the_way") { return { statusKind: "moving", statusText: "Saiu para entrega", detailText: "Está a caminho de " + appOrder.deliveryAddressLine + "." }; }
  if (appOrder.status === "ready_for_pickup") { return { statusKind: "moving", statusText: "Pronto para retirar", detailText: "Pode buscar no balcão." }; }
  if (appOrder.status === "delivered") { return { statusKind: "done", statusText: isDelivery ? "Entregue" : "Retirado", detailText: "Bom apetite!" }; }
  return { statusKind: "refused", statusText: "A loja não pôde aceitar", detailText: "Fale com a loja no WhatsApp ou peça em outra." };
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
  var isOpenOrder = function (appOrder) { return appOrder.status !== "delivered" && appOrder.status !== "refused"; };
  var newestFirst = function (firstOrder, secondOrder) { return secondOrder.placedAtMs - firstOrder.placedAtMs; };
  return {
    openOrders: storeOrders.filter(isOpenOrder).sort(newestFirst),
    closedOrders: storeOrders.filter(function (appOrder) { return !isOpenOrder(appOrder); }).sort(newestFirst),
    newCount: storeOrders.filter(function (appOrder) { return appOrder.status === "received"; }).length
  };
}

function buildAppOrderPrivacyNoticeText() {
  return "Pelo app, seu nome e endereço vão só para a loja do pedido, para preparar e entregar. " +
    "Nesta demonstração eles ficam só neste aparelho e somem sozinhos em 2 dias. Ninguém mais recebe (LGPD).";
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    APP_ORDER_KEEP_MS: APP_ORDER_KEEP_MS,
    formatAppOrderCentsText: formatAppOrderCentsText,
    makeAppOrderCode: makeAppOrderCode,
    buildAppOrderFromStep: buildAppOrderFromStep,
    isValidAppOrder: isValidAppOrder,
    listAppOrderActions: listAppOrderActions,
    applyAppOrderAction: applyAppOrderAction,
    describeAppOrderForCustomer: describeAppOrderForCustomer,
    upsertAppOrder: upsertAppOrder,
    validateStoredAppOrders: validateStoredAppOrders,
    listInboxOrdersForBusiness: listInboxOrdersForBusiness,
    buildAppOrderPrivacyNoticeText: buildAppOrderPrivacyNoticeText
  };
}
