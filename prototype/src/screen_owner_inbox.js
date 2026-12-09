"use strict";
/* The store's inbox of orders placed by the app, at the top of the owner dashboard (#/dono). One tap answers the
   customer: aceitar (with the time it takes), recusar, saiu para entrega / pronto, entregue. Prototype only: the
   orders come from this browser (app_order_inbox_state.js). A real product needs a server and push notifications. */

function formatInboxClock(timeMs) {
  var timeDate = new Date(timeMs);
  return String(timeDate.getHours()).padStart(2, "0") + ":" + String(timeDate.getMinutes()).padStart(2, "0");
}

var INBOX_STATUS_LABELS = {
  received: "Novo", accepted: "Aceito", on_the_way: "Saiu para entrega", ready_for_pickup: "Pronto para retirar", delivered: "Entregue", refused: "Recusado"
};

/* A pickup order that was finished was picked up, not delivered. */
function describeInboxStatus(appOrder) {
  return appOrder.status === "delivered" && appOrder.deliveryMode !== "delivery" ? "Retirado" : INBOX_STATUS_LABELS[appOrder.status];
}

function buildInboxOrderCardHtml(appOrder) {
  var orderCode = escapeHtmlText(appOrder.orderCode);
  var itemRows = appOrder.items.map(function (orderItem) {
    return '<li class="inbox-item"><span><strong>' + orderItem.quantity + "× " + escapeHtmlText(orderItem.productName) + "</strong>" +
      (orderItem.detailText ? '<span class="muted-text block-text">' + escapeHtmlText(orderItem.detailText) + "</span>" : "") + "</span>" +
      "<span>" + formatPriceCentsAsBRL(orderItem.totalCents) + "</span></li>";
  }).join("");
  var actionButtons = listAppOrderActions(appOrder).map(function (orderAction) {
    var isMainAction = orderAction.actionName !== "refuse" && !(orderAction.actionName === "accept" && orderAction.readyInMinutes !== 30);
    return '<button type="button" class="' + (isMainAction ? "primary-button" : "ghost-button") + ' inbox-action" data-inbox-action="' + orderAction.actionName + '" data-order-code="' + orderCode + '"' +
      (orderAction.readyInMinutes ? ' data-ready-minutes="' + orderAction.readyInMinutes + '"' : "") + ">" + escapeHtmlText(orderAction.actionLabel) + "</button>";
  }).join("");
  var deliveryText = appOrder.deliveryMode === "delivery" ? "Entrega em " + appOrder.deliveryAddressLine : "Retira no balcão";
  return '<li class="inbox-order" data-status="' + appOrder.status + '"><div class="inbox-order-head">' +
    '<span class="inbox-order-who"><strong>' + escapeHtmlText(appOrder.customerName) + "</strong> · pedido " + orderCode + " · " + formatInboxClock(appOrder.placedAtMs) + "</span>" +
    '<span class="inbox-status-chip">' + escapeHtmlText(describeInboxStatus(appOrder)) + (appOrder.status === "accepted" ? " · " + appOrder.readyInMinutes + " min" : "") + "</span></div>" +
    '<ul class="inbox-items">' + itemRows + "</ul>" +
    '<p class="inbox-order-meta">' + escapeHtmlText(deliveryText) + " · " + escapeHtmlText(appOrder.paymentMethodName) +
    (appOrder.orderWhenText ? " · para " + escapeHtmlText(appOrder.orderWhenText) : "") + "</p>" +
    (appOrder.deliveryReferenceText ? '<p class="inbox-order-meta">Ponto de referência: ' + escapeHtmlText(appOrder.deliveryReferenceText) + "</p>" : "") +
    (Number.isInteger(appOrder.changeForCents) ? '<p class="inbox-order-meta">Troco para ' + formatPriceCentsAsBRL(appOrder.changeForCents) + " (devolver " + formatPriceCentsAsBRL(appOrder.changeForCents - appOrder.totalCents) + ")</p>" : "") +
    (appOrder.orderNoteText ? '<p class="inbox-order-meta">Obs.: ' + escapeHtmlText(appOrder.orderNoteText) + "</p>" : "") +
    '<p class="inbox-order-total">Total <strong>' + formatPriceCentsAsBRL(appOrder.totalCents) + (appOrder.isFeeToAgree ? " + entrega a combinar" : "") + "</strong></p>" +
    (actionButtons ? '<div class="inbox-actions">' + actionButtons + "</div>" : "") + "</li>";
}

function buildOwnerInboxHtml(business) {
  var inboxOrders = listInboxOrdersForBusiness(loadAppOrders(), business.businessSlug);
  var openHtml = inboxOrders.openOrders.length
    ? '<ul class="inbox-list">' + inboxOrders.openOrders.map(buildInboxOrderCardHtml).join("") + "</ul>"
    : '<p class="owner-lead">Nenhum pedido aberto. Faça um pedido em <a href="#/loja/' + escapeHtmlText(business.businessSlug) + '">' + escapeHtmlText(business.businessName) +
      "</a> e escolha “Pedir pelo app”: ele chega aqui.</p>";
  var closedHtml = inboxOrders.closedOrders.length
    ? '<details class="inbox-closed"><summary>Finalizados (' + inboxOrders.closedOrders.length + ")</summary>" +
      '<ul class="inbox-list">' + inboxOrders.closedOrders.map(buildInboxOrderCardHtml).join("") + "</ul></details>"
    : "";
  return '<section class="owner-card owner-inbox" id="owner-inbox" aria-labelledby="owner-inbox-title"><div class="owner-card-head">' +
    '<h2 class="owner-card-title" id="owner-inbox-title">Pedidos pelo app' +
    (inboxOrders.newCount ? ' <span class="inbox-new-badge">' + inboxOrders.newCount + (inboxOrders.newCount === 1 ? " novo" : " novos") + "</span>" : "") + "</h2></div>" +
    '<div aria-live="polite">' + openHtml + "</div>" + closedHtml + "</section>";
}

/* focusOrderCode: after a tap, focus stays on that order; a change from another tab redraws without moving focus. */
function refreshOwnerInbox(business, focusOrderCode) {
  var inboxElement = document.getElementById("owner-inbox");
  if (!inboxElement) { return; }
  var closedWasOpen = Boolean(inboxElement.querySelector(".inbox-closed[open]"));
  inboxElement.outerHTML = buildOwnerInboxHtml(business);
  var newInbox = document.getElementById("owner-inbox");
  if (closedWasOpen && newInbox.querySelector(".inbox-closed")) { newInbox.querySelector(".inbox-closed").open = true; }
  wireOwnerInbox(business);
  if (!focusOrderCode) { return; }
  var nextFocus = newInbox.querySelector('[data-order-code="' + focusOrderCode + '"]');
  (nextFocus || newInbox.querySelector(".owner-card-title")).focus();
}

function wireOwnerInbox(business) {
  var inboxElement = document.getElementById("owner-inbox");
  if (!inboxElement) { return; }
  inboxElement.querySelector(".owner-card-title").setAttribute("tabindex", "-1");
  inboxElement.addEventListener("click", function (clickEvent) {
    var actionButton = clickEvent.target.closest("[data-inbox-action]");
    if (!actionButton) { return; }
    var orderCode = actionButton.getAttribute("data-order-code");
    var appOrder = findAppOrderByCode(orderCode);
    var readyMinutes = actionButton.hasAttribute("data-ready-minutes") ? Number(actionButton.getAttribute("data-ready-minutes")) : undefined;
    var actionResult = applyAppOrderAction(appOrder, actionButton.getAttribute("data-inbox-action"), Date.now(), readyMinutes);
    if (actionResult.code !== "SUCCESS_ACTION_APPLIED") { showToastMessage("Esse pedido já mudou. Veja como está agora."); refreshOwnerInbox(business, orderCode); return; }
    saveAppOrder(actionResult.appOrder);
    refreshOwnerInbox(business, orderCode);
    showToastMessage("Pedido " + orderCode + ": " + describeInboxStatus(actionResult.appOrder).toLowerCase() + ". O cliente já vê no app.");
  });
}
