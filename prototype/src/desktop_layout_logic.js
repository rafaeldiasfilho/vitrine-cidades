"use strict";
/* Computer layout (pure logic): from this width the app drops the phone frame, puts the navigation on top and
   keeps the order beside the menu. The same number is in styles/styles_desktop.css (a test checks both). */

var desktopCartApi = (typeof module !== "undefined" && module.exports) ? require("./cart_logic.js") : {
  calculateItemTotalCents: calculateItemTotalCents, calculateCartSubtotalCents: calculateCartSubtotalCents, countCartItems: countCartItems
};

var DESKTOP_LAYOUT_MIN_WIDTH_PX = 960;
var DESKTOP_LAYOUT_MEDIA_QUERY = "(min-width: " + DESKTOP_LAYOUT_MIN_WIDTH_PX + "px)";

function isDesktopLayoutWidth(viewportWidthPx) {
  return typeof viewportWidthPx === "number" && isFinite(viewportWidthPx) && viewportWidthPx >= DESKTOP_LAYOUT_MIN_WIDTH_PX;
}

/* What the order slip beside the menu shows while a person looks at one store.
   EMPTY: nothing yet. SAME_BUSINESS: the items of this store. OTHER_BUSINESS: the cart belongs to another store,
   so the slip says which one instead of mixing two orders. */
function buildSideCartSummary(cartState, viewedBusinessSlug) {
  var cartItems = cartState && Array.isArray(cartState.items) ? cartState.items : [];
  if (cartItems.length === 0 || !cartState.businessSlug) { return { code: "SUCCESS_SIDE_CART_EMPTY", itemsCount: 0, subtotalCents: 0, lines: [] }; }
  var summaryLines = cartItems.map(function (cartItem, itemIndex) {
    var addonNames = (cartItem.selectedAddons || []).map(function (addon) { return addon.addonName; });
    return {
      itemIndex: itemIndex, productName: cartItem.productName, quantity: cartItem.quantity,
      detailText: addonNames.length ? "com " + addonNames.join(", ") : "", totalCents: desktopCartApi.calculateItemTotalCents(cartItem)
    };
  });
  var summaryCode = cartState.businessSlug === viewedBusinessSlug ? "SUCCESS_SIDE_CART_SAME_BUSINESS" : "SUCCESS_SIDE_CART_OTHER_BUSINESS";
  return {
    code: summaryCode, cartBusinessSlug: cartState.businessSlug, itemsCount: desktopCartApi.countCartItems(cartState),
    subtotalCents: desktopCartApi.calculateCartSubtotalCents(cartState), lines: summaryLines
  };
}

/* After "Adicionar": on a phone the cart is the bottom tab; on a computer it is the slip beside the menu. */
function buildItemAddedToastText(isDesktopLayout) {
  return isDesktopLayout ? "Adicionado. Seu pedido está ao lado do cardápio." : "Adicionado. O carrinho está na aba de baixo.";
}

/* Screens for shop owners: the top bar marks "Para comerciantes" on them (dono/administrador/admin: owner dashboard). */
var MERCHANT_ROUTE_NAMES = ["planos", "seu-comercio", "painel", "divulgar", "dono", "administrador", "admin"];

function isMerchantRouteName(routeName) {
  return MERCHANT_ROUTE_NAMES.indexOf(routeName) !== -1;
}

/* Changing screens on a computer: the old and new screen cross-fade with a light blur (adapted from the Swup
   crossfade-and-blur prompt, with the browser's View Transitions instead of Swup). Never on a phone, never with
   reduced motion, never on the first draw, and only where the browser has the API. */
function shouldUseScreenTransition(transitionContext) {
  var context = transitionContext || {};
  return Boolean(context.isDesktopLayout && !context.prefersReducedMotion && context.hasViewTransitionApi && context.isHashChange);
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    DESKTOP_LAYOUT_MIN_WIDTH_PX: DESKTOP_LAYOUT_MIN_WIDTH_PX, DESKTOP_LAYOUT_MEDIA_QUERY: DESKTOP_LAYOUT_MEDIA_QUERY,
    isDesktopLayoutWidth: isDesktopLayoutWidth, buildSideCartSummary: buildSideCartSummary, buildItemAddedToastText: buildItemAddedToastText,
    MERCHANT_ROUTE_NAMES: MERCHANT_ROUTE_NAMES, isMerchantRouteName: isMerchantRouteName,
    shouldUseScreenTransition: shouldUseScreenTransition
  };
}
