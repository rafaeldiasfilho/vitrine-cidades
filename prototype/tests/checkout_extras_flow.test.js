"use strict";
/* Sacola completa (Especificação Mestra v1.1, seção 7): ponto de referência, troco e dados no aparelho chegam à mensagem de
   WhatsApp, ao pedido pelo app e à caixa do dono. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createEmptyCartState, addItemToCartState } = require("../src/cart_logic.js");
const { buildOrderSendBatch } = require("../src/order_send_batch_logic.js");
const { buildAppOrderFromStep } = require("../src/app_order_inbox_logic.js");
const { buildOrderWhatsappMessage } = require("../src/order_whatsapp_message_logic.js");

const TREVO = { businessSlug: "trevo", businessName: "Lanchonete do Trevo", deliveryAvailable: true, pickupAvailable: true, deliveryFeeCents: 500, paymentMethods: ["Pix", "Dinheiro"] };
const readProjectFile = (relativePath) => fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8").replace(/\?v=[0-9a-f]+"/g, '"');

function bagInput(storeChoice, customerExtra) {
  const cartState = addItemToCartState(createEmptyCartState(), "trevo", { productSlug: "x", productName: "X-salada", priceCents: 1800 }, 2, [], "").cartState;
  return {
    cartState, businesses: [TREVO], cityName: "Teste", acceptsNowBySlug: { trevo: { accepts: true } },
    customer: Object.assign({ customerName: "Maria", deliveryAddressLine: "Rua XV, 210", orderWhenText: "", orderNoteText: "" }, customerExtra),
    storeChoices: { trevo: Object.assign({ deliveryMode: "delivery", paymentMethodName: "Dinheiro" }, storeChoice) }
  };
}

test("mensagem: o ponto de referência vem logo depois do endereço, só na entrega; o troco vem junto do pagamento", () => {
  const items = [{ productSlug: "x", productName: "X", unitPriceCents: 1000, quantity: 1, selectedAddons: [] }];
  const base = { businessName: "Loja", paymentMethodName: "Dinheiro", customerName: "Ana", deliveryAddressLine: "Rua A, 10", deliveryReferenceText: "perto da praça, muro verde", deliveryFeeCents: 0, items };
  const delivery = buildOrderWhatsappMessage(Object.assign({ deliveryMode: "delivery", changeForCents: 5000 }, base)).messageText.split("\n");
  assert.equal(delivery[delivery.indexOf("Entrega em: Rua A, 10") + 1], "Ponto de referência: perto da praça, muro verde");
  assert.ok(delivery.includes("Troco para: R$ 50,00"));
  const pickup = buildOrderWhatsappMessage(Object.assign({ deliveryMode: "pickup" }, base)).messageText;
  assert.doesNotMatch(pickup, /Ponto de referência|Troco/);
});

test("pedido: troco válido entra na mensagem e no passo; troco menor que o total ou texto solto barra o envio, com a loja", () => {
  const ok = buildOrderSendBatch(bagInput({ changeForText: "R$ 50,00" }, { deliveryReferenceText: "casa verde" }));
  assert.equal(ok.code, "SUCCESS_BATCH_BUILT");
  assert.equal(ok.batch.steps[0].changeForCents, 5000);
  assert.match(ok.batch.steps[0].messageText, /Troco para: R\$ 50,00/);
  assert.match(ok.batch.steps[0].messageText, /Ponto de referência: casa verde/);
  const tooLow = buildOrderSendBatch(bagInput({ changeForText: "30" }));
  assert.deepEqual([tooLow.code, tooLow.businessSlug], ["ERROR_CHANGE_BELOW_TOTAL", "trevo"]);
  assert.equal(buildOrderSendBatch(bagInput({ changeForText: "muito" })).code, "ERROR_INVALID_CHANGE_AMOUNT");
  const noChange = buildOrderSendBatch(bagInput({ changeForText: "" }));
  assert.equal(noChange.batch.steps[0].changeForCents, null);
  assert.doesNotMatch(noChange.batch.steps[0].messageText, /Troco/);
});

test("regressão: troco digitado e depois trocado para Pix não vai no pedido", () => {
  const pix = buildOrderSendBatch(bagInput({ paymentMethodName: "Pix", changeForText: "100" }));
  assert.equal(pix.code, "SUCCESS_BATCH_BUILT");
  assert.equal(pix.batch.steps[0].changeForCents, null);
  assert.doesNotMatch(pix.batch.steps[0].messageText, /Troco/);
});

test("pedido pelo app e caixa do dono: levam o ponto de referência (só entrega) e o troco", () => {
  const step = buildOrderSendBatch(bagInput({ changeForText: "50" })).batch.steps[0];
  const order = buildAppOrderFromStep(step, { customerName: "Maria", deliveryAddressLine: "Rua XV, 210", deliveryReferenceText: "casa verde" }, 1000, "K7Q2").appOrder;
  assert.equal(order.deliveryReferenceText, "casa verde");
  assert.equal(order.changeForCents, 5000);
  const pickupStep = buildOrderSendBatch(bagInput({ deliveryMode: "pickup" })).batch.steps[0];
  const pickupOrder = buildAppOrderFromStep(pickupStep, { customerName: "Maria", deliveryReferenceText: "casa verde" }, 1000, "K7Q3").appOrder;
  assert.equal(pickupOrder.deliveryReferenceText, "");
  const inbox = readProjectFile("src/screen_owner_inbox.js");
  assert.match(inbox, /Ponto de referência: /);
  assert.match(inbox, /Troco para /);
});

test("regressão: dados no aparelho só são guardados com o consentimento marcado, e há botão para apagar", () => {
  const cart = readProjectFile("src/screen_cart_checkout.js");
  assert.match(cart, /if \(rememberBox && rememberBox\.checked\) \{ saveCheckoutCustomerOnDevice\(customer\); \} else \{ clearSavedCheckoutCustomer\(\); \}/);
  assert.match(cart, /id="checkout-remember-input"' \+ \(hasSavedData \? " checked" : ""\)/);
  assert.match(cart, /Apagar dados salvos/);
  assert.match(cart, /Não vão para servidor nenhum/);
  assert.doesNotMatch(readProjectFile("src/checkout_saved_data_state.js"), /fetch\(|XMLHttpRequest|sendBeacon/);
});

test("regressão: o Pix da loja só aparece para a loja que cadastrou e confirmou a chave (dados de exemplo)", () => {
  const { DEMO_FOOD_BUSINESSES } = require("../data/demo_food_businesses_data.js");
  const withKey = DEMO_FOOD_BUSINESSES.filter((business) => business.pixKey);
  assert.deepEqual(withKey.map((business) => business.businessSlug), ["doces-da-dona-cida-demo"]);
  withKey.forEach((business) => assert.equal(business.pixKeyConfirmedByStore, true));
});

test("os scripts novos carregam antes de quem os usa", () => {
  const scriptPaths = [...readProjectFile("index.html").matchAll(/<script src="([^"]+)"/g)].map((match) => match[1]);
  const order = (name) => scriptPaths.indexOf("src/" + name);
  assert.ok(order("checkout_extras_logic.js") !== -1 && order("checkout_saved_data_state.js") !== -1);
  assert.ok(order("checkout_extras_logic.js") < order("checkout_draft_logic.js"));
  assert.ok(order("checkout_draft_logic.js") < order("checkout_saved_data_state.js"));
  assert.ok(order("checkout_saved_data_state.js") < order("screen_cart_checkout.js"));
});
