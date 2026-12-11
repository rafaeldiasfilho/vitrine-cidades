"use strict";
/* "Meus pedidos" (#/meus-pedidos) and one order's tracking screen (#/pedido/<código>). The customer sees each step
   the store marked by hand, with the time it was marked, and nothing the app cannot know (no time promise, no stock).
   A finished order can be put back in the bag ("Pedir de novo"), always reviewed before it goes again. */

function buildTrackBarHtml(appOrder) {
  return '<ol class="order-track" aria-label="Andamento">' + buildAppOrderTimeline(appOrder).map(function (timelineStep) {
    return '<li class="order-track-step' + (timelineStep.isReached ? " is-reached" : "") + (timelineStep.stepKey === "cancelled" ? " is-cancelled" : "") + '"' +
      (timelineStep.isCurrent ? ' aria-current="step"' : "") + ' title="' + escapeHtmlText(timelineStep.stepLabel) + '">' + escapeHtmlText(timelineStep.shortLabel) + "</li>";
  }).join("") + "</ol>";
}

function buildOrderTotalText(appOrder) {
  return formatPriceCentsAsBRL(appOrder.totalCents) + (appOrder.isFeeToAgree ? " + entrega" : "");
}

function buildCustomerOrderCardHtml(appOrder) {
  var customerStatus = describeAppOrderForCustomer(appOrder);
  var itemsText = appOrder.items.map(function (orderItem) { return orderItem.quantity + "× " + orderItem.productName; }).join(", ");
  return '<li class="my-order" data-status-kind="' + customerStatus.statusKind + '"><div class="send-step-head"><h2 class="send-step-title">' + escapeHtmlText(appOrder.businessName) + "</h2>" +
    '<span class="send-chip my-order-chip">' + escapeHtmlText(customerStatus.statusText) + "</span></div>" +
    '<p class="send-step-meta">Pedido ' + escapeHtmlText(appOrder.orderCode) + " · " + formatAppOrderClock(appOrder.placedAtMs) + " · " + buildOrderTotalText(appOrder) + "</p>" +
    '<p class="my-order-items">' + escapeHtmlText(itemsText) + "</p>" + buildTrackBarHtml(appOrder) +
    '<p class="send-step-status" data-status-kind="' + customerStatus.statusKind + '">' + escapeHtmlText(customerStatus.detailText) + "</p>" +
    '<a class="ghost-button my-order-open" href="#/pedido/' + escapeHtmlText(appOrder.orderCode) + '">Ver o pedido e os passos</a></li>';
}

function renderMyOrdersScreen(screenRootElement) {
  var appOrders = loadAppOrders().slice().sort(function (firstOrder, secondOrder) { return secondOrder.placedAtMs - firstOrder.placedAtMs; });
  var headerHtml = '<div class="screen-header"><a class="back-button" href="#/" aria-label="Voltar">←</a><h1 class="screen-title">Meus pedidos</h1></div>';
  if (appOrders.length === 0) {
    screenRootElement.innerHTML = headerHtml + '<div class="empty-state"><div class="empty-state-emoji" aria-hidden="true">🧾</div>Nenhum pedido pelo app ainda.<br>Pedidos pelo WhatsApp seguem na conversa com a loja.</div>' +
      '<a class="primary-button empty-state-action" href="#/">Ver comércios</a>';
  } else {
    screenRootElement.innerHTML = headerHtml + '<p class="muted-text my-orders-lead">Pedidos feitos pelo app nos últimos 2 dias, neste aparelho. ' + escapeHtmlText(APP_ORDER_HANDMADE_NOTE) + "</p>" +
      '<ol class="send-steps">' + appOrders.map(buildCustomerOrderCardHtml).join("") + "</ol>" +
      '<div class="demo-footer-note">Demonstração: quem marca os passos é o Painel do dono de cada loja, neste mesmo aparelho. Com duas abas abertas, o status muda aqui sozinho.</div>';
  }
  watchAppOrdersFromOtherTabs(function () { if (document.body.contains(screenRootElement)) { renderMyOrdersScreen(screenRootElement); } });
}

/* ---------- One order: #/pedido/<código> ---------- */

function buildTrackTimelineHtml(appOrder) {
  return '<ol class="track-timeline" aria-label="Passos do pedido">' + buildAppOrderTimeline(appOrder).map(function (timelineStep) {
    return '<li class="track-step' + (timelineStep.isReached ? " is-reached" : "") + (timelineStep.isCurrent ? " is-current" : "") +
      (timelineStep.stepKey === "cancelled" ? " is-cancelled" : "") + '"' + (timelineStep.isCurrent ? ' aria-current="step"' : "") + ">" +
      '<span class="track-step-dot" aria-hidden="true"></span><span class="track-step-label">' + escapeHtmlText(timelineStep.stepLabel) + "</span>" +
      '<span class="track-step-time">' + (timelineStep.isReached ? "às " + timelineStep.clockText : "ainda não marcado") + "</span></li>";
  }).join("") + "</ol>";
}

function buildTrackSummaryHtml(appOrder) {
  var itemRows = appOrder.items.map(function (orderItem) {
    return '<li class="receipt-line"><span class="receipt-line-name">' + escapeHtmlText(orderItem.quantity + "× " + orderItem.productName) +
      (orderItem.detailText ? '<span class="receipt-line-detail">' + escapeHtmlText(orderItem.detailText) + "</span>" : "") + "</span>" +
      '<span class="receipt-leader" aria-hidden="true"></span><span class="receipt-line-price">' + formatPriceCentsAsBRL(orderItem.totalCents) + "</span></li>";
  }).join("");
  var isDelivery = appOrder.deliveryMode === "delivery";
  var rows = [
    [isDelivery ? "Entrega" : "Retirada no balcão", isDelivery ? appOrder.deliveryAddressLine : ""],
    isDelivery && appOrder.deliveryReferenceText ? ["Ponto de referência", appOrder.deliveryReferenceText] : null,
    ["Pagamento na loja", appOrder.paymentMethodName],
    Number.isInteger(appOrder.changeForCents) ? ["Troco para", formatPriceCentsAsBRL(appOrder.changeForCents)] : null,
    appOrder.orderWhenText ? ["Para quando", appOrder.orderWhenText] : null,
    appOrder.orderNoteText ? ["Observação", appOrder.orderNoteText] : null
  ].filter(Boolean);
  return '<section class="send-step receipt track-receipt" aria-label="Resumo do pedido"><p class="receipt-number">Pedido ' + escapeHtmlText(appOrder.orderCode) + "</p>" +
    '<ul class="receipt-lines">' + itemRows + "</ul>" + rows.map(function (row) {
      return '<p class="receipt-row"><span>' + escapeHtmlText(row[0]) + "</span><span>" + escapeHtmlText(row[1]) + "</span></p>";
    }).join("") +
    '<p class="receipt-row receipt-total"><span>Total</span><span>' + buildOrderTotalText(appOrder) + "</span></p></section>";
}

function renderAppOrderTrackScreen(screenRootElement, orderCode) {
  var appOrder = findAppOrderByCode(String(orderCode || "").toUpperCase());
  var headerHtml = '<div class="screen-header"><a class="back-button" href="#/meus-pedidos" aria-label="Voltar para Meus pedidos">←</a>' +
    '<h1 class="screen-title">' + (appOrder ? "Pedido " + escapeHtmlText(appOrder.orderCode) : "Pedido") + "</h1></div>";
  if (!appOrder) {
    screenRootElement.innerHTML = headerHtml + '<div class="empty-state"><div class="empty-state-emoji" aria-hidden="true">🧾</div>Não achamos esse pedido neste aparelho.<br>' +
      "Pedidos pelo app somem daqui em 2 dias.</div>" + '<a class="primary-button empty-state-action" href="#/meus-pedidos">Ver meus pedidos</a>';
    return;
  }
  var customerStatus = describeAppOrderForCustomer(appOrder);
  var business = findDemoBusinessBySlug(appOrder.businessSlug);
  var canReorder = isAppOrderClosed(appOrder) && business && planReorderFromAppOrder(appOrder, business).code === "SUCCESS_REORDER_PLANNED";
  screenRootElement.innerHTML = headerHtml +
    '<section class="track-head" data-status-kind="' + customerStatus.statusKind + '" aria-live="polite">' +
    '<p class="track-store">' + (business ? '<a href="#/loja/' + escapeHtmlText(appOrder.businessSlug) + '">' + escapeHtmlText(appOrder.businessName) + "</a>" : escapeHtmlText(appOrder.businessName)) +
    " · enviado às " + formatAppOrderClock(appOrder.placedAtMs) + "</p>" +
    '<p class="track-status">' + escapeHtmlText(customerStatus.statusText) + "</p>" +
    '<p class="track-detail">' + escapeHtmlText(customerStatus.detailText) + "</p></section>" +
    buildTrackTimelineHtml(appOrder) +
    '<p class="track-handmade-note">' + escapeHtmlText(APP_ORDER_HANDMADE_NOTE) + "</p>" +
    buildTrackSummaryHtml(appOrder) +
    '<div class="send-actions">' + (canReorder ? '<button type="button" class="primary-button" id="track-reorder-button">Pedir de novo</button>' : "") +
    '<a class="ghost-button" href="#/meus-pedidos">Todos os meus pedidos</a></div>' +
    (canReorder ? '<p class="send-hint">“Pedir de novo” põe os itens na sacola com o preço de hoje. Você confere e envia; nada sai sozinho.</p>' : "") +
    '<div class="demo-footer-note">Demonstração: <a href="#/dono/' + escapeHtmlText(appOrder.businessSlug) + '">veja como a loja recebe e marca os passos</a>, neste mesmo aparelho.</div>';
  var reorderButton = document.getElementById("track-reorder-button");
  if (reorderButton) { reorderButton.addEventListener("click", function () { handleReorderClick(appOrder); }); }
  watchAppOrdersFromOtherTabs(function () { if (document.body.contains(screenRootElement)) { renderAppOrderTrackScreen(screenRootElement, appOrder.orderCode); } });
}

/* Spec 7.5: back to the bag for review, with today's menu and price. Never sends by itself. */
function handleReorderClick(appOrder) {
  var reorderPlan = planReorderFromAppOrder(appOrder, findDemoBusinessBySlug(appOrder.businessSlug));
  if (reorderPlan.code !== "SUCCESS_REORDER_PLANNED") { showToastMessage("Os itens desse pedido não estão no cardápio hoje."); return; }
  reorderPlan.reorderItems.forEach(function (reorderItem) {
    addProductToCurrentCart(appOrder.businessSlug, reorderItem.product, reorderItem.quantity, reorderItem.selectedAddons, reorderItem.noteText);
  });
  var toastParts = ["Itens de volta na sacola" + (reorderPlan.priceChanged ? ", com o preço de hoje" : "") + ". Confira antes de enviar."];
  if (reorderPlan.skippedNames.length) { toastParts.push("Fora do cardápio hoje: " + reorderPlan.skippedNames.join(", ") + "."); }
  showToastMessage(toastParts.join(" "));
  window.location.hash = "#/carrinho";
}
