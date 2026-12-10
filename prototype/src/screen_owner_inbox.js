"use strict";
/* The store's inbox of orders placed by the app, at the top of the owner dashboard (#/dono). Each tap marks one state
   by hand (spec v1.1, 7.6): recebi, comecei a preparar, saiu / pronto, entregue / retirado, or cancelar with an optional
   reason. No time promise is asked or shown. Only "entregue" makes the order count on the dashboard. Prototype only:
   the orders come from this browser (app_order_inbox_state.js). A real product needs a server and push notifications. */

function formatInboxClock(timeMs) {
  var timeDate = new Date(timeMs);
  return String(timeDate.getHours()).padStart(2, "0") + ":" + String(timeDate.getMinutes()).padStart(2, "0");
}

var INBOX_STATUS_LABELS = {
  sent: "Novo", received: "Recebido", preparing: "Em preparação", on_the_way: "Saiu para entrega", ready_for_pickup: "Pronto para retirar",
  completed: "Entregue", cancelled: "Cancelado"
};

/* The order whose "Cancelar pedido" is open (asks for an optional reason before cancelling). */
var INBOX_CANCEL_OPEN_CODE = "";

/* A pickup order that was finished was picked up, not delivered. */
function describeInboxStatus(appOrder) {
  return appOrder.status === "completed" && appOrder.deliveryMode !== "delivery" ? "Retirado" : INBOX_STATUS_LABELS[appOrder.status];
}

/* The dashboard counts the order only now, with products and amounts and no customer data (bug 10/12: it counted
   the order as soon as the customer sent it). */
function recordCompletedAppOrderActivity(business, appOrder) {
  var itemsResult = buildActivityItemsFromAppOrder(appOrder);
  if (itemsResult.code !== "SUCCESS_ACTIVITY_ITEMS") { return; }
  var eventResult = buildOrderActivityEvent(business, itemsResult.activityItems, appOrder.deliveryMode, appOrder.paymentMethodName, appOrder.totalCents, new Date());
  if (eventResult.code === "SUCCESS_EVENT_BUILT") { recordMerchantActivityEvent(eventResult.activityEvent); }
}

function buildInboxActionsHtml(appOrder) {
  var orderCode = escapeHtmlText(appOrder.orderCode);
  if (INBOX_CANCEL_OPEN_CODE === appOrder.orderCode && listAppOrderActions(appOrder).some(function (orderAction) { return orderAction.actionName === "cancel"; })) {
    return '<div class="inbox-cancel" role="group" aria-label="Motivo do cancelamento (opcional)"><p class="inbox-order-meta">Por que cancelar? O cliente vê o motivo. É opcional.</p>' +
      APP_ORDER_CANCEL_REASONS.map(function (reasonText) {
        return '<button type="button" class="ghost-button inbox-action" data-inbox-action="cancel" data-order-code="' + orderCode + '" data-cancel-reason="' + escapeHtmlText(reasonText) + '">' + escapeHtmlText(reasonText) + "</button>";
      }).join("") +
      '<button type="button" class="ghost-button inbox-action" data-inbox-action="cancel" data-order-code="' + orderCode + '" data-cancel-reason="">Cancelar sem dizer o motivo</button>' +
      '<button type="button" class="link-button inbox-action" data-inbox-cancel-close="' + orderCode + '">Voltar, não cancelar</button></div>';
  }
  return listAppOrderActions(appOrder).map(function (orderAction) {
    var isCancel = orderAction.actionName === "cancel";
    return '<button type="button" class="' + (isCancel ? "ghost-button" : "primary-button") + ' inbox-action" ' +
      (isCancel ? 'data-inbox-cancel-open="' + orderCode + '"' : 'data-inbox-action="' + orderAction.actionName + '"') + ' data-order-code="' + orderCode + '">' +
      escapeHtmlText(orderAction.actionLabel) + "</button>";
  }).join("");
}

function buildInboxOrderCardHtml(appOrder) {
  var orderCode = escapeHtmlText(appOrder.orderCode);
  var itemRows = appOrder.items.map(function (orderItem) {
    return '<li class="inbox-item"><span><strong>' + orderItem.quantity + "× " + escapeHtmlText(orderItem.productName) + "</strong>" +
      (orderItem.detailText ? '<span class="muted-text block-text">' + escapeHtmlText(orderItem.detailText) + "</span>" : "") + "</span>" +
      "<span>" + formatPriceCentsAsBRL(orderItem.totalCents) + "</span></li>";
  }).join("");
  var actionButtons = buildInboxActionsHtml(appOrder);
  var deliveryText = appOrder.deliveryMode === "delivery" ? "Entrega em " + appOrder.deliveryAddressLine : "Retira no balcão";
  return '<li class="inbox-order" data-status="' + appOrder.status + '"><div class="inbox-order-head">' +
    '<span class="inbox-order-who"><strong>' + escapeHtmlText(appOrder.customerName) + "</strong> · pedido " + orderCode + " · " + formatInboxClock(appOrder.placedAtMs) + "</span>" +
    '<span class="inbox-status-chip">' + escapeHtmlText(describeInboxStatus(appOrder)) + (appOrder.status !== "sent" ? " · " + formatInboxClock(appOrder.updatedAtMs) : "") + "</span></div>" +
    '<ul class="inbox-items">' + itemRows + "</ul>" +
    '<p class="inbox-order-meta">' + escapeHtmlText(deliveryText) + " · " + escapeHtmlText(appOrder.paymentMethodName) +
    (appOrder.orderWhenText ? " · para " + escapeHtmlText(appOrder.orderWhenText) : "") + "</p>" +
    (appOrder.deliveryReferenceText ? '<p class="inbox-order-meta">Ponto de referência: ' + escapeHtmlText(appOrder.deliveryReferenceText) + "</p>" : "") +
    (Number.isInteger(appOrder.changeForCents) ? '<p class="inbox-order-meta">Troco para ' + formatPriceCentsAsBRL(appOrder.changeForCents) + " (devolver " + formatPriceCentsAsBRL(appOrder.changeForCents - appOrder.totalCents) + ")</p>" : "") +
    (appOrder.orderNoteText ? '<p class="inbox-order-meta">Obs.: ' + escapeHtmlText(appOrder.orderNoteText) + "</p>" : "") +
    (appOrder.status === "cancelled" && appOrder.cancelReasonText ? '<p class="inbox-order-meta">Motivo: ' + escapeHtmlText(appOrder.cancelReasonText) + "</p>" : "") +
    '<p class="inbox-order-total">Total <strong>' + formatPriceCentsAsBRL(appOrder.totalCents) + (appOrder.isFeeToAgree ? " + entrega a combinar" : "") + "</strong></p>" +
    (actionButtons ? '<div class="inbox-actions">' + actionButtons + "</div>" : "") + "</li>";
}

function buildOwnerInboxHtml(business) {
  var inboxOrders = listInboxOrdersForBusiness(loadAppOrders(), business.businessSlug);
  var openHtml = inboxOrders.openOrders.length
    ? '<ul class="inbox-list">' + inboxOrders.openOrders.map(buildInboxOrderCardHtml).join("") + "</ul>"
    : '<p class="owner-lead">Nenhum pedido aberto. Faça um pedido em <a href="#/loja/' + escapeHtmlText(business.businessSlug) + '">' + escapeHtmlText(business.businessName) +
      "</a> e escolha “Pedir pelo app”: ele chega aqui.</p>";
  var howItWorksHtml = '<p class="owner-metric-note">Cada toque avisa o cliente na hora. Você não promete prazo: o cliente vê só o que você marcou e a que horas. ' +
    "O pedido entra nos números do painel quando você marca “Entregue”.</p>";
  var closedHtml = inboxOrders.closedOrders.length
    ? '<details class="inbox-closed"><summary>Finalizados (' + inboxOrders.closedOrders.length + ")</summary>" +
      '<ul class="inbox-list">' + inboxOrders.closedOrders.map(buildInboxOrderCardHtml).join("") + "</ul></details>"
    : "";
  return '<section class="owner-card owner-inbox" id="owner-inbox" aria-labelledby="owner-inbox-title"><div class="owner-card-head">' +
    '<h2 class="owner-card-title" id="owner-inbox-title">Pedidos pelo app' +
    (inboxOrders.newCount ? ' <span class="inbox-new-badge">' + inboxOrders.newCount + (inboxOrders.newCount === 1 ? " novo" : " novos") + "</span>" : "") + "</h2></div>" +
    howItWorksHtml + '<div aria-live="polite">' + openHtml + "</div>" + closedHtml + "</section>";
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
    var cancelToggle = clickEvent.target.closest("[data-inbox-cancel-open], [data-inbox-cancel-close]");
    if (cancelToggle) {
      INBOX_CANCEL_OPEN_CODE = cancelToggle.getAttribute("data-inbox-cancel-open") || "";
      refreshOwnerInbox(business, cancelToggle.getAttribute("data-order-code") || cancelToggle.getAttribute("data-inbox-cancel-close"));
      return;
    }
    var actionButton = clickEvent.target.closest("[data-inbox-action]");
    if (!actionButton) { return; }
    var orderCode = actionButton.getAttribute("data-order-code");
    var appOrder = findAppOrderByCode(orderCode);
    var actionResult = applyAppOrderAction(appOrder, actionButton.getAttribute("data-inbox-action"), Date.now(), actionButton.getAttribute("data-cancel-reason") || "");
    INBOX_CANCEL_OPEN_CODE = "";
    if (actionResult.code !== "SUCCESS_ACTION_APPLIED") { showToastMessage("Esse pedido já mudou. Veja como está agora."); refreshOwnerInbox(business, orderCode); return; }
    saveAppOrder(actionResult.appOrder);
    if (actionResult.appOrder.status === "completed") { recordCompletedAppOrderActivity(business, actionResult.appOrder); }
    refreshOwnerInbox(business, orderCode);
    showToastMessage("Pedido " + orderCode + ": " + describeInboxStatus(actionResult.appOrder).toLowerCase() + ". O cliente já vê no app.");
  });
}
