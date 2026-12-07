"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  createEmptyCartState, formatPriceCentsAsBRL, calculateCartTotalCents,
  addItemToCartState, changeItemQuantityInCartState, countCartItems
} = require("../src/cart_logic.js");

const SAMPLE_PRODUCT = { productSlug: "x-salada", productName: "X-salada", priceCents: 1800 };
const SOLD_OUT_PRODUCT = { productSlug: "suco", productName: "Suco", priceCents: 900, soldOut: true };

test("happy path: add item with addon, totals include addon, quantity and delivery fee", () => {
  const addResult = addItemToCartState(createEmptyCartState(), "lanchonete-demo", SAMPLE_PRODUCT, 2, [{ addonName: "Bacon", priceCents: 300 }], "");
  assert.equal(addResult.code, "SUCCESS_ITEM_ADDED");
  assert.equal(calculateCartTotalCents(addResult.cartState, "pickup", 500), 4200);
  assert.equal(calculateCartTotalCents(addResult.cartState, "delivery", 500), 4700);
  assert.equal(countCartItems(addResult.cartState), 2);
});

test("sold out product is rejected and cart stays unchanged", () => {
  const emptyCart = createEmptyCartState();
  const addResult = addItemToCartState(emptyCart, "lanchonete-demo", SOLD_OUT_PRODUCT, 1, [], "");
  assert.equal(addResult.code, "ERROR_PRODUCT_SOLD_OUT");
  assert.equal(addResult.cartState.items.length, 0);
});

// 2026-12-07, pedido do Rafael: o cliente tinha de esvaziar o carrinho para pedir em outra loja.
test("bug one store per cart: items from two stores live in the same bag, grouped by store", () => {
  const { groupCartItemsByBusiness } = require("../src/cart_logic.js");
  const firstAdd = addItemToCartState(createEmptyCartState(), "lanchonete-demo", SAMPLE_PRODUCT, 1, [], "");
  const secondAdd = addItemToCartState(firstAdd.cartState, "sorveteria-demo", { productSlug: "casquinha", productName: "Casquinha", priceCents: 700 }, 2, [], "");
  const thirdAdd = addItemToCartState(secondAdd.cartState, "lanchonete-demo", { productSlug: "refri", productName: "Refri", priceCents: 600 }, 1, [], "");
  assert.equal(secondAdd.code, "SUCCESS_ITEM_ADDED");
  assert.equal(thirdAdd.cartState.items.length, 3);
  const cartGroups = groupCartItemsByBusiness(thirdAdd.cartState);
  assert.deepEqual(cartGroups.map((cartGroup) => cartGroup.businessSlug), ["lanchonete-demo", "sorveteria-demo"]);
  assert.deepEqual(cartGroups[0].itemIndexes, [0, 2]);
  assert.equal(cartGroups[0].subtotalCents, 2400);
  assert.equal(cartGroups[1].subtotalCents, 1400);
  assert.equal(cartGroups[1].itemsCount, 2);
});

test("a store leaves the bag after its order goes, the others stay", () => {
  const { removeBusinessFromCartState, pickBusinessCartState } = require("../src/cart_logic.js");
  const firstAdd = addItemToCartState(createEmptyCartState(), "trevo", SAMPLE_PRODUCT, 1, [], "");
  const bothStores = addItemToCartState(firstAdd.cartState, "geladinho", SAMPLE_PRODUCT, 1, [], "").cartState;
  assert.equal(pickBusinessCartState(bothStores, "geladinho").items.length, 1);
  const removeResult = removeBusinessFromCartState(bothStores, "trevo");
  assert.equal(removeResult.code, "SUCCESS_BUSINESS_REMOVED");
  assert.deepEqual(removeResult.cartState.items.map((cartItem) => cartItem.businessSlug), ["geladinho"]);
  assert.equal(removeBusinessFromCartState(removeResult.cartState, "trevo").code, "ERROR_BUSINESS_NOT_IN_CART");
});

test("adding without a store is rejected", () => {
  assert.equal(addItemToCartState(createEmptyCartState(), "", SAMPLE_PRODUCT, 1, [], "").code, "ERROR_MISSING_BUSINESS");
});

test("invalid quantity is rejected", () => {
  assert.equal(addItemToCartState(createEmptyCartState(), "x", SAMPLE_PRODUCT, 0, [], "").code, "ERROR_INVALID_QUANTITY");
  assert.equal(addItemToCartState(createEmptyCartState(), "x", SAMPLE_PRODUCT, 1.5, [], "").code, "ERROR_INVALID_QUANTITY");
});

test("quantity change to zero removes the item", () => {
  const addResult = addItemToCartState(createEmptyCartState(), "lanchonete-demo", SAMPLE_PRODUCT, 1, [], "");
  const changeResult = changeItemQuantityInCartState(addResult.cartState, 0, 0);
  assert.equal(changeResult.code, "SUCCESS_QUANTITY_CHANGED");
  assert.equal(changeResult.cartState.items.length, 0);
});

test("price formatting uses Brazilian format", () => {
  assert.equal(formatPriceCentsAsBRL(1800), "R$ 18,00");
  assert.equal(formatPriceCentsAsBRL(123456), "R$ 1.234,56");
  assert.equal(formatPriceCentsAsBRL(null), "");
});

// 2026-12-02, bug: a cart read back from localStorage was trusted if it only had an items array.
// Root cause: no validation on load (string quantity broke the stepper; unknown business showed "vazio" but counted items).
test("bug stored cart trusted without checks: validateStoredCartState keeps only well-formed carts", () => {
  const { validateStoredCartState } = require("../src/cart_logic.js");
  const knownSlugs = ["trevo"];
  const goodItem = { productSlug: "x-salada", productName: "X-salada", unitPriceCents: 1800, quantity: 2, selectedAddons: [{ addonName: "Bacon", priceCents: 300 }], noteText: "" };
  const goodResult = validateStoredCartState({ businessSlug: "trevo", items: [goodItem] }, knownSlugs);
  assert.equal(goodResult.code, "SUCCESS_CART_VALID");
  assert.equal(goodResult.cartState.items.length, 1);
  const invalidCarts = [
    null, "x", { items: "no" },
    { businessSlug: "unknown", items: [goodItem] },
    { businessSlug: "trevo", items: [Object.assign({}, goodItem, { quantity: "2" })] },
    { businessSlug: "trevo", items: [Object.assign({}, goodItem, { quantity: 0 })] },
    { businessSlug: "trevo", items: [Object.assign({}, goodItem, { unitPriceCents: 18.5 })] },
    { businessSlug: "trevo", items: [Object.assign({}, goodItem, { selectedAddons: [{ addonName: "<b>", priceCents: "3" }] })] }
  ];
  invalidCarts.forEach((storedCart) => {
    const invalidResult = validateStoredCartState(storedCart, knownSlugs);
    assert.equal(invalidResult.code, "ERROR_INVALID_STORED_CART");
    assert.deepEqual(invalidResult.cartState, createEmptyCartState());
  });
  assert.equal(validateStoredCartState({ businessSlug: null, items: [] }, knownSlugs).code, "SUCCESS_CART_VALID");
  assert.equal(goodResult.cartState.items[0].businessSlug, "trevo", "old one-store carts get the store stamped on each item");
  assert.equal(validateStoredCartState({ items: [Object.assign({}, goodItem, { businessSlug: "trevo" })] }, knownSlugs).code, "SUCCESS_CART_VALID");
  assert.equal(validateStoredCartState({ items: [Object.assign({}, goodItem, { businessSlug: "nope" })] }, knownSlugs).code, "ERROR_INVALID_STORED_CART");
});

// 2026-12-02, bug: addItemToCartState accepted a non-integer price, which later broke money math.
test("bug cart accepted a non-integer price: addItemToCartState rejects it", () => {
  const addResult = addItemToCartState(createEmptyCartState(), "trevo", { productSlug: "p", productName: "P", priceCents: "18" }, 1, [], "");
  assert.equal(addResult.code, "ERROR_INVALID_PRICE");
});

test("quantity change: invalid index and negative quantity leave the cart unchanged", () => {
  const cartWithItem = addItemToCartState(createEmptyCartState(), "trevo", SAMPLE_PRODUCT, 1, [], "").cartState;
  assert.equal(changeItemQuantityInCartState(cartWithItem, 5, 2).code, "ERROR_ITEM_NOT_FOUND");
  assert.equal(changeItemQuantityInCartState(cartWithItem, -1, 2).code, "ERROR_ITEM_NOT_FOUND");
  assert.equal(changeItemQuantityInCartState(cartWithItem, 0, -1).code, "ERROR_INVALID_QUANTITY");
});

test("stored cart: items with null note and no addons stay valid", () => {
  const { validateStoredCartState } = require("../src/cart_logic.js");
  const plainItem = { productSlug: "x", productName: "X", unitPriceCents: 1000, quantity: 1, noteText: null };
  assert.equal(validateStoredCartState({ businessSlug: "trevo", items: [plainItem] }, ["trevo"]).code, "SUCCESS_CART_VALID");
});
