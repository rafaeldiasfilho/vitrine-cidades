"use strict";
/* Computer layout: the order slip (comanda) beside a store's menu. Hidden on phones by CSS, where the cart is the
   bottom tab. The rules for what it shows are in desktop_layout_logic.js. */

function readIsDesktopLayout() {
  return typeof window.matchMedia === "function" && window.matchMedia(DESKTOP_LAYOUT_MEDIA_QUERY).matches;
}

function buildSideCartLinesHtml(sideCartSummary) {
  return '<ul class="side-cart-lines">' + sideCartSummary.lines.map(function (summaryLine) {
    return '<li class="side-cart-line"><span class="side-cart-line-name">' + escapeHtmlText(summaryLine.productName) +
      (summaryLine.detailText ? '<span class="muted-text block-text">' + escapeHtmlText(summaryLine.detailText) + "</span>" : "") + "</span>" +
      '<strong class="side-cart-line-total">' + formatPriceCentsAsBRL(summaryLine.totalCents) + "</strong>" +
      '<span class="quantity-stepper side-cart-stepper">' +
      '<button type="button" data-side-cart-step="-1" data-item-index="' + summaryLine.itemIndex + '" aria-label="Menos um ' + escapeHtmlText(summaryLine.productName) + '">−</button>' +
      "<strong>" + escapeHtmlText(String(summaryLine.quantity)) + "</strong>" +
      '<button type="button" data-side-cart-step="1" data-item-index="' + summaryLine.itemIndex + '" aria-label="Mais um ' + escapeHtmlText(summaryLine.productName) + '">+</button></span></li>';
  }).join("") + "</ul>";
}

function buildOtherStoresInBagHtml(otherStores) {
  if (!otherStores || otherStores.length === 0) { return ""; }
  return '<p class="side-cart-others">Também na sacola: ' + otherStores.map(function (storeEntry) {
    var otherBusiness = findDemoBusinessBySlug(storeEntry.businessSlug);
    return escapeHtmlText(otherBusiness ? otherBusiness.businessName : "outra loja") + " (" + storeEntry.itemsCount + (storeEntry.itemsCount === 1 ? " item" : " itens") + ")";
  }).join(", ") + ". Cada loja recebe o pedido dela.</p>";
}

function buildDesktopCartPanelInnerHtml(business) {
  var sideCartSummary = buildSideCartSummary(CURRENT_CART_STATE, business.businessSlug);
  var titleHtml = '<h2 class="side-cart-title">Seu pedido aqui</h2>';
  if (sideCartSummary.code === "SUCCESS_SIDE_CART_EMPTY") {
    return titleHtml + '<p class="side-cart-empty">Clique num produto para escolher. O que você pedir fica anotado aqui.</p>';
  }
  if (sideCartSummary.code === "SUCCESS_SIDE_CART_OTHER_BUSINESS") {
    return titleHtml + '<p class="side-cart-empty">Nada desta loja ainda. Pode escolher à vontade: vai para a mesma sacola.</p>' +
      buildOtherStoresInBagHtml(sideCartSummary.otherStores) +
      '<a class="ghost-button side-cart-wide" href="#/carrinho">Ver sacola</a>';
  }
  var isOpenNow = getBusinessOpenStatusNow(business).isOpenNow;
  return titleHtml + buildSideCartLinesHtml(sideCartSummary) +
    '<div class="side-cart-subtotal"><span>Itens</span><strong>' + formatPriceCentsAsBRL(sideCartSummary.subtotalCents) + "</strong></div>" +
    buildOtherStoresInBagHtml(sideCartSummary.otherStores) +
    '<p class="side-cart-note">' + (isOpenNow ? "Entrega, pagamento e seu nome no próximo passo." : "Fechado agora: dá para montar, e o pedido vai quando abrir.") + "</p>" +
    '<a class="primary-button side-cart-wide" href="#/carrinho">' + (sideCartSummary.otherStores.length ? "Ver sacola e enviar" : "Continuar para entrega e pagamento") + "</a>";
}

function buildDesktopCartPanelHtml(business) {
  return '<aside class="desktop-cart-panel" id="desktop-cart-panel" aria-label="Seu pedido" data-business-slug="' + escapeHtmlText(business.businessSlug) + '">' +
    '<div class="side-cart-slip">' + buildDesktopCartPanelInnerHtml(business) + "</div></aside>";
}

/* Redraws the slip after any cart change (called from updateCartBadgeCount); keeps focus on the same stepper button. */
function refreshDesktopCartPanel() {
  var panelElement = document.getElementById("desktop-cart-panel");
  if (!panelElement) { return; }
  var business = findDemoBusinessBySlug(panelElement.getAttribute("data-business-slug"));
  var slipElement = panelElement.querySelector(".side-cart-slip");
  if (!business || !slipElement) { return; }
  var focusedButton = slipElement.contains(document.activeElement) ? document.activeElement : null;
  var focusedStep = focusedButton && focusedButton.getAttribute("data-side-cart-step");
  var focusedIndex = focusedButton && focusedButton.getAttribute("data-item-index");
  slipElement.innerHTML = buildDesktopCartPanelInnerHtml(business);
  if (!focusedStep) { return; }
  var sameButton = slipElement.querySelector('[data-side-cart-step="' + focusedStep + '"][data-item-index="' + focusedIndex + '"]');
  (sameButton || panelElement.querySelector(".side-cart-title")).focus();
}

function wireDesktopCartPanel(screenRootElement) {
  var panelElement = screenRootElement.querySelector("#desktop-cart-panel");
  if (!panelElement) { return; }
  panelElement.querySelector(".side-cart-title").setAttribute("tabindex", "-1");
  panelElement.addEventListener("click", function (clickEvent) {
    var stepButton = clickEvent.target.closest("[data-side-cart-step]");
    if (!stepButton) { return; }
    var itemIndex = Number(stepButton.getAttribute("data-item-index"));
    var currentItem = CURRENT_CART_STATE.items[itemIndex];
    if (!currentItem) { return; }
    changeCurrentCartItemQuantity(itemIndex, currentItem.quantity + Number(stepButton.getAttribute("data-side-cart-step")));
  });
}
