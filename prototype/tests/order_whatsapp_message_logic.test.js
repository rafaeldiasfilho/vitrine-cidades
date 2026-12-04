"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { buildOrderWhatsappMessage, buildWhatsappShareLink } = require("../src/order_whatsapp_message_logic.js");

const SAMPLE_ORDER = {
  cityName: "Ibirá",
  businessName: "Lanchonete do Trevo",
  deliveryMode: "delivery",
  deliveryAddressLine: "Rua das Flores, 123",
  paymentMethodName: "Pix",
  customerName: "Rafael",
  deliveryFeeCents: 500,
  orderNoteText: "",
  items: [
    { productName: "X-salada", unitPriceCents: 1800, quantity: 1, selectedAddons: [{ addonName: "Bacon", priceCents: 300 }], noteText: "sem cebola" },
    { productName: "Refrigerante lata", unitPriceCents: 600, quantity: 2, selectedAddons: [], noteText: "" }
  ]
};

test("happy path: message carries business, items, addon, note, address, fee and total", () => {
  const messageResult = buildOrderWhatsappMessage(SAMPLE_ORDER);
  assert.equal(messageResult.code, "SUCCESS_MESSAGE_BUILT");
  assert.equal(messageResult.totalCents, 1800 + 300 + 1200 + 500);
  assert.match(messageResult.messageText, /\*Lanchonete do Trevo\*/);
  assert.match(messageResult.messageText, /1x X-salada - R\$ 21,00/);
  assert.match(messageResult.messageText, /com Bacon/);
  assert.match(messageResult.messageText, /obs: sem cebola/);
  assert.match(messageResult.messageText, /Entrega em: Rua das Flores, 123/);
  assert.match(messageResult.messageText, /\*Total: R\$ 38,00\*/);
  assert.match(messageResult.messageText, /Nome: Rafael/);
});

test("pickup message says balcony pickup and skips the delivery fee", () => {
  const pickupOrder = Object.assign({}, SAMPLE_ORDER, { deliveryMode: "pickup", deliveryAddressLine: "" });
  const messageResult = buildOrderWhatsappMessage(pickupOrder);
  assert.equal(messageResult.code, "SUCCESS_MESSAGE_BUILT");
  assert.match(messageResult.messageText, /Retirada no balcão/);
  assert.equal(messageResult.totalCents, 3300);
});

test("empty cart, missing name, missing address and missing payment are each rejected", () => {
  assert.equal(buildOrderWhatsappMessage(Object.assign({}, SAMPLE_ORDER, { items: [] })).code, "ERROR_EMPTY_CART");
  assert.equal(buildOrderWhatsappMessage(Object.assign({}, SAMPLE_ORDER, { customerName: "  " })).code, "ERROR_MISSING_CUSTOMER_NAME");
  assert.equal(buildOrderWhatsappMessage(Object.assign({}, SAMPLE_ORDER, { deliveryAddressLine: "" })).code, "ERROR_MISSING_DELIVERY_ADDRESS");
  assert.equal(buildOrderWhatsappMessage(Object.assign({}, SAMPLE_ORDER, { paymentMethodName: "" })).code, "ERROR_MISSING_PAYMENT_METHOD");
});

test("share link encodes the message and validates the number", () => {
  const linkResult = buildWhatsappShareLink("5517990000001", "Pedido *teste*");
  assert.equal(linkResult.code, "SUCCESS_LINK_BUILT");
  assert.match(linkResult.linkUrl, /^https:\/\/wa\.me\/5517990000001\?text=Pedido%20\*teste\*/);
  assert.equal(buildWhatsappShareLink("abc", "oi").code, "ERROR_INVALID_WHATSAPP_NUMBER");
  assert.equal(buildWhatsappShareLink("5517990000001", "").code, "ERROR_EMPTY_MESSAGE");
});

// 2026-12-02, bug: newlines and * _ ~ typed by the customer broke the WhatsApp bold and indentation.
// Root cause: free text went into the message unchanged.
test("bug free text broke WhatsApp formatting: newlines and markers are removed from customer text", () => {
  const messyOrder = Object.assign({}, SAMPLE_ORDER, {
    customerName: "Ana *VIP*\nSilva", deliveryAddressLine: "Rua _A_, 1\r\nfundos", orderNoteText: "~sem~ pressa",
    items: [{ productName: "X-salada", unitPriceCents: 1800, quantity: 1, selectedAddons: [], noteText: "sem\ncebola*" }]
  });
  const messageResult = buildOrderWhatsappMessage(messyOrder);
  assert.equal(messageResult.code, "SUCCESS_MESSAGE_BUILT");
  assert.match(messageResult.messageText, /Nome: Ana VIP Silva/);
  assert.match(messageResult.messageText, /Entrega em: Rua A, 1 fundos/);
  assert.match(messageResult.messageText, /obs: sem cebola\n/);
  assert.match(messageResult.messageText, /Observações: sem pressa/);
});

// 2026-12-02, bug: an item with an invalid price produced "Total: R$" with nothing after it.
// Root cause: no integer guard; NaN reached the formatter, which returns "".
test("bug invalid item price gave an empty total: ERROR_INVALID_ORDER_ITEM", () => {
  const brokenOrder = Object.assign({}, SAMPLE_ORDER, { items: [{ productName: "X", unitPriceCents: "18", quantity: 1, selectedAddons: [] }] });
  assert.equal(buildOrderWhatsappMessage(brokenOrder).code, "ERROR_INVALID_ORDER_ITEM");
  const zeroQuantityOrder = Object.assign({}, SAMPLE_ORDER, { items: [{ productName: "X", unitPriceCents: 1800, quantity: 1.5, selectedAddons: [] }] });
  assert.equal(buildOrderWhatsappMessage(zeroQuantityOrder).code, "ERROR_INVALID_ORDER_ITEM");
});

test("share link encodes line breaks and accents; a broken character does not throw", () => {
  const linkResult = buildWhatsappShareLink("5517999990000", "Olá\nPão");
  assert.equal(linkResult.linkUrl, "https://wa.me/5517999990000?text=Ol%C3%A1%0AP%C3%A3o");
  assert.equal(buildWhatsappShareLink("5517999990000", "a\uD800b").code, "ERROR_INVALID_MESSAGE_TEXT");
});

// 2026-12-04: the message lacked what a merchant needs to check and plan the order.
test("items with quantity 2 or more show the price of one", () => {
  const messageResult = buildOrderWhatsappMessage({ cityName: "Ibirá", businessName: "Loja", deliveryMode: "pickup", paymentMethodName: "Pix", customerName: "Ana",
    items: [{ productName: "Coxinha", unitPriceCents: 700, quantity: 3 }, { productName: "Suco", unitPriceCents: 600, quantity: 1 }] });
  assert.match(messageResult.messageText, /3x Coxinha \(R\$ 7,00 cada\) - R\$ 21,00/);
  assert.match(messageResult.messageText, /1x Suco - R\$ 6,00/);
});

test("the optional 'para quando' line goes in the message only when filled", () => {
  const baseOrder = { cityName: "Ibirá", businessName: "Loja", deliveryMode: "pickup", paymentMethodName: "Pix", customerName: "Ana",
    items: [{ productName: "Bolo", unitPriceCents: 5000, quantity: 1, orderOnlyMinDays: 2 }] };
  assert.match(buildOrderWhatsappMessage(Object.assign({ orderWhenText: "sábado às 15h" }, baseOrder)).messageText, /Para quando: sábado às 15h/);
  assert.doesNotMatch(buildOrderWhatsappMessage(baseOrder).messageText, /Para quando/);
});

test("bug empty city printed 'Vitrine de ' with nothing after it", () => {
  const messageResult = buildOrderWhatsappMessage({ businessName: "Loja", deliveryMode: "pickup", paymentMethodName: "Pix", customerName: "Ana",
    items: [{ productName: "Suco", unitPriceCents: 600, quantity: 1 }] });
  assert.match(messageResult.messageText, /^\*Pedido pela Vitrine\*\n/);
});
