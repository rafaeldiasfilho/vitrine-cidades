"use strict";
/* Cart math and mutations as pure functions returning explicit result codes. */

/* One bag for the whole town: every item carries the store it came from (item.businessSlug), and each store still
   gets its own order (own fee, own payment, own WhatsApp or app inbox). There is no central checkout or payment. */
function createEmptyCartState() {
  return { items: [] };
}

function formatPriceCentsAsBRL(priceCents) {
  if (!Number.isInteger(priceCents)) { return ""; }
  var wholePart = Math.floor(priceCents / 100);
  var centsPart = String(priceCents % 100).padStart(2, "0");
  return "R$ " + String(wholePart).replace(/\B(?=(\d{3})+(?!\d))/g, ".") + "," + centsPart;
}

function calculateItemTotalCents(cartItem) {
  if (!cartItem || !Number.isInteger(cartItem.unitPriceCents)) { return 0; }
  var addonsTotalCents = (cartItem.selectedAddons || []).reduce(function (sum, addon) {
    return sum + (Number.isInteger(addon.priceCents) ? addon.priceCents : 0);
  }, 0);
  return (cartItem.unitPriceCents + addonsTotalCents) * (cartItem.quantity || 0);
}

function calculateCartSubtotalCents(cartState) {
  if (!cartState || !Array.isArray(cartState.items)) { return 0; }
  return cartState.items.reduce(function (sum, cartItem) { return sum + calculateItemTotalCents(cartItem); }, 0);
}

function calculateCartTotalCents(cartState, deliveryMode, deliveryFeeCents) {
  var subtotalCents = calculateCartSubtotalCents(cartState);
  if (deliveryMode !== "delivery") { return subtotalCents; }
  return subtotalCents + (Number.isInteger(deliveryFeeCents) ? deliveryFeeCents : 0);
}

/* Delivery fee as the screens show it: a fee the shop has not fixed (null) is "a combinar no WhatsApp", never R$ 0,00
   (adapted from the 21st checkout-summary reference: unknown charges are not a false zero). */
function describeDeliveryFee(deliveryFeeCents) {
  if (!Number.isInteger(deliveryFeeCents)) { return { feeKind: "to-agree", feeText: "a combinar", feeLongText: "a combinar no WhatsApp" }; }
  if (deliveryFeeCents <= 0) { return { feeKind: "free", feeText: "grátis", feeLongText: "grátis" }; }
  return { feeKind: "known", feeText: formatPriceCentsAsBRL(deliveryFeeCents), feeLongText: formatPriceCentsAsBRL(deliveryFeeCents) };
}

/* "R$ 1.234,50" style texts compared by their digits: "up", "down" or "" when equal or unreadable. */
function compareRollingValues(previousText, nextText) {
  var previousDigits = String(previousText || "").replace(/[^0-9]/g, "");
  var nextDigits = String(nextText || "").replace(/[^0-9]/g, "");
  if (!previousDigits || !nextDigits || previousDigits === nextDigits) { return ""; }
  return Number(nextDigits) > Number(previousDigits) ? "up" : "down";
}

function countCartItems(cartState) {
  if (!cartState || !Array.isArray(cartState.items)) { return 0; }
  return cartState.items.reduce(function (sum, cartItem) { return sum + (cartItem.quantity || 0); }, 0);
}

function addItemToCartState(cartState, businessSlug, product, quantity, selectedAddons, noteText) {
  if (!product || typeof product.productSlug !== "string") { return { code: "ERROR_MISSING_PRODUCT", cartState: cartState }; }
  if (product.soldOut) { return { code: "ERROR_PRODUCT_SOLD_OUT", cartState: cartState }; }
  if (!Number.isInteger(quantity) || quantity < 1) { return { code: "ERROR_INVALID_QUANTITY", cartState: cartState }; }
  if (!Number.isInteger(product.priceCents) || product.priceCents < 0) { return { code: "ERROR_INVALID_PRICE", cartState: cartState }; }
  if (typeof businessSlug !== "string" || businessSlug === "") { return { code: "ERROR_MISSING_BUSINESS", cartState: cartState }; }
  var safeCartState = cartState || createEmptyCartState();
  var newCartItem = {
    businessSlug: businessSlug,
    productSlug: product.productSlug,
    productName: product.productName,
    unitPriceCents: product.priceCents,
    quantity: quantity,
    selectedAddons: selectedAddons || [],
    noteText: noteText || "",
    orderOnlyMinDays: product.orderOnlyMinDays || null
  };
  return {
    code: "SUCCESS_ITEM_ADDED",
    cartState: { items: safeCartState.items.concat([newCartItem]) }
  };
}

function changeItemQuantityInCartState(cartState, itemIndex, newQuantity) {
  if (!cartState || !Array.isArray(cartState.items) || itemIndex < 0 || itemIndex >= cartState.items.length) {
    return { code: "ERROR_ITEM_NOT_FOUND", cartState: cartState };
  }
  if (!Number.isInteger(newQuantity) || newQuantity < 0) { return { code: "ERROR_INVALID_QUANTITY", cartState: cartState }; }
  var updatedItems = cartState.items
    .map(function (cartItem, index) {
      if (index !== itemIndex) { return cartItem; }
      return Object.assign({}, cartItem, { quantity: newQuantity });
    })
    .filter(function (cartItem) { return cartItem.quantity > 0; });
  return { code: "SUCCESS_QUANTITY_CHANGED", cartState: { items: updatedItems } };
}

/* The bag split by store, in the order the person first added from each one. itemIndex points into cartState.items,
   so steppers keep working on the flat list. */
function groupCartItemsByBusiness(cartState) {
  var cartGroups = [];
  if (!cartState || !Array.isArray(cartState.items)) { return cartGroups; }
  cartState.items.forEach(function (cartItem, itemIndex) {
    var cartGroup = cartGroups.find(function (existingGroup) { return existingGroup.businessSlug === cartItem.businessSlug; });
    if (!cartGroup) { cartGroup = { businessSlug: cartItem.businessSlug, items: [], itemIndexes: [] }; cartGroups.push(cartGroup); }
    cartGroup.items.push(cartItem);
    cartGroup.itemIndexes.push(itemIndex);
  });
  return cartGroups.map(function (cartGroup) {
    var groupCartState = { items: cartGroup.items };
    return { businessSlug: cartGroup.businessSlug, items: cartGroup.items, itemIndexes: cartGroup.itemIndexes,
      itemsCount: countCartItems(groupCartState), subtotalCents: calculateCartSubtotalCents(groupCartState) };
  });
}

/* Only the items of one store, as a cart of its own (for its order message and totals). */
function pickBusinessCartState(cartState, businessSlug) {
  var cartItems = cartState && Array.isArray(cartState.items) ? cartState.items : [];
  return { items: cartItems.filter(function (cartItem) { return cartItem.businessSlug === businessSlug; }) };
}

/* After a store got its order, its items leave the bag; the other stores stay. */
function removeBusinessFromCartState(cartState, businessSlug) {
  if (!cartState || !Array.isArray(cartState.items)) { return { code: "ERROR_INVALID_CART", cartState: createEmptyCartState() }; }
  var keptItems = cartState.items.filter(function (cartItem) { return cartItem.businessSlug !== businessSlug; });
  if (keptItems.length === cartState.items.length) { return { code: "ERROR_BUSINESS_NOT_IN_CART", cartState: cartState }; }
  return { code: "SUCCESS_BUSINESS_REMOVED", cartState: { items: keptItems } };
}

function isValidStoredCartItem(cartItem) {
  if (!cartItem || typeof cartItem !== "object") { return false; }
  if (typeof cartItem.productSlug !== "string" || typeof cartItem.productName !== "string") { return false; }
  if (!Number.isInteger(cartItem.unitPriceCents) || cartItem.unitPriceCents < 0) { return false; }
  if (!Number.isInteger(cartItem.quantity) || cartItem.quantity < 1) { return false; }
  if (cartItem.noteText != null && typeof cartItem.noteText !== "string") { return false; }
  if (cartItem.selectedAddons != null && !Array.isArray(cartItem.selectedAddons)) { return false; }
  return (cartItem.selectedAddons || []).every(function (addon) {
    return addon && typeof addon.addonName === "string" && Number.isInteger(addon.priceCents) && addon.priceCents >= 0;
  });
}

/* Accepts the old one-store shape ({ businessSlug, items }) too: its items get that store stamped on them. */
function validateStoredCartState(storedCartState, knownBusinessSlugs) {
  var invalidResult = { code: "ERROR_INVALID_STORED_CART", cartState: createEmptyCartState() };
  if (!storedCartState || typeof storedCartState !== "object" || !Array.isArray(storedCartState.items)) { return invalidResult; }
  if (storedCartState.items.length === 0) { return { code: "SUCCESS_CART_VALID", cartState: createEmptyCartState() }; }
  if (!Array.isArray(knownBusinessSlugs)) { return invalidResult; }
  var legacyBusinessSlug = typeof storedCartState.businessSlug === "string" ? storedCartState.businessSlug : null;
  var stampedItems = storedCartState.items.map(function (cartItem) {
    if (!cartItem || typeof cartItem !== "object") { return cartItem; }
    return cartItem.businessSlug == null && legacyBusinessSlug ? Object.assign({}, cartItem, { businessSlug: legacyBusinessSlug }) : cartItem;
  });
  var everyItemValid = stampedItems.every(function (cartItem) {
    return isValidStoredCartItem(cartItem) && knownBusinessSlugs.indexOf(cartItem.businessSlug) !== -1;
  });
  if (!everyItemValid) { return invalidResult; }
  return { code: "SUCCESS_CART_VALID", cartState: { items: stampedItems } };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    createEmptyCartState: createEmptyCartState,
    formatPriceCentsAsBRL: formatPriceCentsAsBRL,
    calculateItemTotalCents: calculateItemTotalCents,
    calculateCartSubtotalCents: calculateCartSubtotalCents,
    calculateCartTotalCents: calculateCartTotalCents,
    countCartItems: countCartItems,
    describeDeliveryFee: describeDeliveryFee,
    compareRollingValues: compareRollingValues,
    addItemToCartState: addItemToCartState,
    changeItemQuantityInCartState: changeItemQuantityInCartState,
    validateStoredCartState: validateStoredCartState,
    groupCartItemsByBusiness: groupCartItemsByBusiness,
    pickBusinessCartState: pickBusinessCartState,
    removeBusinessFromCartState: removeBusinessFromCartState
  };
}
