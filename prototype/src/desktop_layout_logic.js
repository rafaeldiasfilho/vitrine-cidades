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

/* What the order slip beside the menu shows while a person looks at one store. The bag can hold several stores:
   the slip lists this store's items and names the other stores in the bag (never mixes their items in).
   EMPTY: nothing yet. SAME_BUSINESS: this store has items. OTHER_BUSINESS: only other stores have items. */
function buildSideCartSummary(cartState, viewedBusinessSlug) {
  var cartItems = cartState && Array.isArray(cartState.items) ? cartState.items : [];
  if (cartItems.length === 0) { return { code: "SUCCESS_SIDE_CART_EMPTY", itemsCount: 0, subtotalCents: 0, lines: [], otherStores: [] }; }
  var summaryLines = [];
  var otherStores = [];
  cartItems.forEach(function (cartItem, itemIndex) {
    if (cartItem.businessSlug !== viewedBusinessSlug) {
      var otherStore = otherStores.find(function (storeEntry) { return storeEntry.businessSlug === cartItem.businessSlug; });
      if (!otherStore) { otherStore = { businessSlug: cartItem.businessSlug, itemsCount: 0 }; otherStores.push(otherStore); }
      otherStore.itemsCount += cartItem.quantity || 0;
      return;
    }
    var addonNames = (cartItem.selectedAddons || []).map(function (addon) { return addon.addonName; });
    summaryLines.push({
      itemIndex: itemIndex, productName: cartItem.productName, quantity: cartItem.quantity,
      detailText: addonNames.length ? "com " + addonNames.join(", ") : "", totalCents: desktopCartApi.calculateItemTotalCents(cartItem)
    });
  });
  if (summaryLines.length === 0) {
    return { code: "SUCCESS_SIDE_CART_OTHER_BUSINESS", cartBusinessSlug: otherStores[0].businessSlug, itemsCount: desktopCartApi.countCartItems(cartState),
      subtotalCents: 0, lines: [], otherStores: otherStores };
  }
  var thisStoreCart = { items: cartItems.filter(function (cartItem) { return cartItem.businessSlug === viewedBusinessSlug; }) };
  return {
    code: "SUCCESS_SIDE_CART_SAME_BUSINESS", cartBusinessSlug: viewedBusinessSlug, itemsCount: desktopCartApi.countCartItems(thisStoreCart),
    subtotalCents: desktopCartApi.calculateCartSubtotalCents(thisStoreCart), lines: summaryLines, otherStores: otherStores
  };
}

/* After "Adicionar": on a computer the toast points to the slip beside the menu; on a phone the "Ver sacola" bar shows
   up instead (12/12), so no toast covers the menu. */
function buildItemAddedToastText(isDesktopLayout) {
  return isDesktopLayout ? "Adicionado. Seu pedido está ao lado do cardápio." : "";
}

/* "Ver sacola" bar (Rafael 12/12, "sem se perder"): on a phone, while the bag has something and the person is still
   browsing (início, categoria, loja, busca), a bar above the tabs says how much is in it and opens it. Never on the bag
   or sending screens, never on the shop owner's screens, never on a computer (the slip is beside the menu there). */
var CART_BAR_ROUTE_NAMES = ["inicio", "categoria", "loja", "buscar"];
function buildCartBarView(routeName, itemsCount, subtotalCents, isDesktopLayout) {
  var count = Number(itemsCount) || 0;
  if (isDesktopLayout || count <= 0 || CART_BAR_ROUTE_NAMES.indexOf(routeName || "inicio") === -1) {
    return { code: "SUCCESS_CART_BAR_HIDDEN", isVisible: false, labelText: "", totalCents: 0 };
  }
  return { code: "SUCCESS_CART_BAR_SHOWN", isVisible: true, labelText: "Ver sacola · " + count + (count === 1 ? " item" : " itens"), totalCents: Math.max(0, Number(subtotalCents) || 0) };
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
    isDesktopLayoutWidth: isDesktopLayoutWidth, buildSideCartSummary: buildSideCartSummary, buildItemAddedToastText: buildItemAddedToastText, buildCartBarView: buildCartBarView, CART_BAR_ROUTE_NAMES: CART_BAR_ROUTE_NAMES,
    MERCHANT_ROUTE_NAMES: MERCHANT_ROUTE_NAMES, isMerchantRouteName: isMerchantRouteName,
    shouldUseScreenTransition: shouldUseScreenTransition
  };
}
