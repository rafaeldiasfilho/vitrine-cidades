"use strict";
/* Bag with several stores (2026-12-07, pedido do Rafael): one order per store, sent one at a time, by the app inbox
   or by WhatsApp; pharmacies only by WhatsApp; closed stores stay in the bag. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createEmptyCartState, addItemToCartState, removeBusinessFromCartState } = require("../src/cart_logic.js");
const {
  buildOrderSendBatch, markBatchStepSent, summarizeBatchProgress, canBusinessReceiveAppOrders, beginBatchStepSending, cancelBatchStepSending,
  isBatchInSyncWithCart
} = require("../src/order_send_batch_logic.js");
const {
  buildAppOrderFromStep, applyAppOrderAction, listAppOrderActions, describeAppOrderForCustomer, validateStoredAppOrders,
  upsertAppOrder, listInboxOrdersForBusiness, makeAppOrderCode, APP_ORDER_KEEP_MS
} = require("../src/app_order_inbox_logic.js");

const TREVO = { businessSlug: "trevo", businessName: "Lanchonete do Trevo", deliveryAvailable: true, pickupAvailable: true, deliveryFeeCents: 500, paymentMethods: ["Pix", "Dinheiro"] };
const GELADINHO = { businessSlug: "geladinho", businessName: "Sorveteria Geladinho", deliveryAvailable: true, pickupAvailable: true, deliveryFeeCents: null, paymentMethods: ["Pix", "Dinheiro"] };
const FARMACIA = { businessSlug: "farmacia", businessName: "Farmácia Central", deliveryAvailable: false, pickupAvailable: true, deliveryFeeCents: 0, paymentMethods: ["Pix"], pharmacyProducts: [] };
const NOW_MS = new Date(2026, 11, 7, 19, 40).getTime();

function bagWithTwoStores() {
  let cartState = addItemToCartState(createEmptyCartState(), "trevo", { productSlug: "x-salada", productName: "X-salada", priceCents: 1800 }, 1, [{ addonName: "Bacon", priceCents: 300 }], "").cartState;
  cartState = addItemToCartState(cartState, "geladinho", { productSlug: "casquinha", productName: "Casquinha mista", priceCents: 700 }, 2, [], "").cartState;
  return addItemToCartState(cartState, "trevo", { productSlug: "refri", productName: "Refrigerante lata", priceCents: 600 }, 1, [], "").cartState;
}

function batchInput(overrides) {
  return Object.assign({
    cartState: bagWithTwoStores(), businesses: [TREVO, GELADINHO, FARMACIA], cityName: "Teste",
    acceptsNowBySlug: { trevo: { accepts: true }, geladinho: { accepts: true }, farmacia: { accepts: true } },
    customer: { customerName: "Maria", deliveryAddressLine: "Rua XV, 210", orderWhenText: "", orderNoteText: "" },
    storeChoices: { trevo: { deliveryMode: "delivery", paymentMethodName: "Pix" }, geladinho: { deliveryMode: "delivery", paymentMethodName: "Dinheiro" } }
  }, overrides);
}

test("happy path: lanche and sorvete in one bag become two orders, each with its own fee, payment and message", () => {
  const batchResult = buildOrderSendBatch(batchInput());
  assert.equal(batchResult.code, "SUCCESS_BATCH_BUILT");
  const [trevoStep, geladinhoStep] = batchResult.batch.steps;
  assert.equal(trevoStep.businessSlug, "trevo");
  assert.equal(trevoStep.totalCents, 3200);
  assert.match(trevoStep.messageText, /Lanchonete do Trevo/);
  assert.match(trevoStep.messageText, /Pagamento: Pix/);
  assert.doesNotMatch(trevoStep.messageText, /Casquinha/);
  assert.equal(geladinhoStep.isFeeToAgree, true);
  assert.match(geladinhoStep.messageText, /Casquinha mista/);
  assert.match(geladinhoStep.messageText, /Pagamento: Dinheiro/);
  assert.equal(summarizeBatchProgress(batchResult.batch).nextStepNumber, 1);
});

test("payment is asked per store and the error names the store", () => {
  const batchResult = buildOrderSendBatch(batchInput({ storeChoices: { trevo: { deliveryMode: "pickup", paymentMethodName: "Pix" }, geladinho: { deliveryMode: "pickup" } } }));
  assert.equal(batchResult.code, "ERROR_MISSING_PAYMENT_METHOD");
  assert.equal(batchResult.businessSlug, "geladinho");
});

test("address is needed only when some store delivers; name always", () => {
  const pickupChoices = { trevo: { deliveryMode: "pickup", paymentMethodName: "Pix" }, geladinho: { deliveryMode: "pickup", paymentMethodName: "Pix" } };
  const noAddress = { customerName: "Maria", deliveryAddressLine: "" };
  assert.equal(buildOrderSendBatch(batchInput({ storeChoices: pickupChoices, customer: noAddress })).code, "SUCCESS_BATCH_BUILT");
  assert.equal(buildOrderSendBatch(batchInput({ customer: noAddress })).code, "ERROR_MISSING_DELIVERY_ADDRESS");
  assert.equal(buildOrderSendBatch(batchInput({ customer: { customerName: " " } })).code, "ERROR_MISSING_CUSTOMER_NAME");
  assert.equal(buildOrderSendBatch(batchInput({ cartState: createEmptyCartState() })).code, "ERROR_EMPTY_CART");
});

test("a closed store is held in the bag and does not block the open one; all closed is an error", () => {
  const oneClosed = buildOrderSendBatch(batchInput({ acceptsNowBySlug: { trevo: { accepts: true }, geladinho: { accepts: false, nextOpeningLabel: "abre às 13h" } } }));
  assert.equal(oneClosed.code, "SUCCESS_BATCH_BUILT");
  assert.deepEqual(oneClosed.batch.steps.map((sendStep) => sendStep.businessSlug), ["trevo"]);
  assert.deepEqual(oneClosed.batch.heldStores, [{ businessSlug: "geladinho", businessName: "Sorveteria Geladinho", nextOpeningLabel: "abre às 13h" }]);
  assert.equal(buildOrderSendBatch(batchInput({ acceptsNowBySlug: {} })).code, "ERROR_ALL_STORES_CLOSED");
});

test("sending one store at a time: progress, resend by WhatsApp, an app order never twice", () => {
  let sendBatch = buildOrderSendBatch(batchInput()).batch;
  const firstSend = markBatchStepSent(sendBatch, "trevo", "app", NOW_MS, "K7Q2");
  assert.equal(firstSend.code, "SUCCESS_STEP_SENT");
  sendBatch = firstSend.batch;
  assert.deepEqual(summarizeBatchProgress(sendBatch), { sentCount: 1, totalCount: 2, nextStep: sendBatch.steps[1], nextStepNumber: 2, isComplete: false });
  assert.equal(markBatchStepSent(sendBatch, "trevo", "app", NOW_MS, "K7Q3").code, "ERROR_ALREADY_SENT_BY_APP");
  sendBatch = markBatchStepSent(sendBatch, "geladinho", "whatsapp", NOW_MS).batch;
  assert.equal(markBatchStepSent(sendBatch, "geladinho", "whatsapp", NOW_MS + 1000).code, "SUCCESS_STEP_RESENT");
  assert.equal(summarizeBatchProgress(sendBatch).isComplete, true);
  assert.equal(markBatchStepSent(sendBatch, "nope", "whatsapp", NOW_MS).code, "ERROR_STEP_NOT_FOUND");
  assert.equal(markBatchStepSent(sendBatch, "trevo", "fax", NOW_MS).code, "ERROR_INVALID_CHANNEL");
});

test("pharmacies take orders only by WhatsApp (no medicine list kept in an app inbox)", () => {
  assert.equal(canBusinessReceiveAppOrders(FARMACIA), false);
  assert.equal(canBusinessReceiveAppOrders(TREVO), true);
  let cartState = addItemToCartState(createEmptyCartState(), "farmacia", { productSlug: "dipirona", productName: "Dipirona", priceCents: 900 }, 1, [], "").cartState;
  const pharmacyBatch = buildOrderSendBatch(batchInput({ cartState: cartState, storeChoices: { farmacia: { deliveryMode: "pickup", paymentMethodName: "Pix" } } })).batch;
  assert.equal(pharmacyBatch.steps[0].canUseApp, false);
  assert.equal(markBatchStepSent(pharmacyBatch, "farmacia", "app", NOW_MS, "ABCD").code, "ERROR_APP_NOT_AVAILABLE");
});

test("app order: built from a step, answered by the store, followed by the customer", () => {
  const trevoStep = buildOrderSendBatch(batchInput()).batch.steps[0];
  const orderResult = buildAppOrderFromStep(trevoStep, { customerName: "Maria", deliveryAddressLine: "Rua XV, 210" }, NOW_MS, "K7Q2");
  assert.equal(orderResult.code, "SUCCESS_APP_ORDER_BUILT");
  let appOrder = orderResult.appOrder;
  assert.equal(appOrder.status, "received");
  assert.equal(appOrder.items[0].detailText, "com Bacon");
  assert.equal(appOrder.items[0].totalCents, 2100);
  assert.equal(describeAppOrderForCustomer(appOrder).statusKind, "waiting");
  assert.deepEqual(listAppOrderActions(appOrder).map((orderAction) => orderAction.actionLabel), ["Aceitar · 15 min", "Aceitar · 30 min", "Aceitar · 45 min", "Recusar"]);
  assert.equal(applyAppOrderAction(appOrder, "dispatch", NOW_MS).code, "ERROR_ACTION_NOT_ALLOWED");
  assert.equal(applyAppOrderAction(appOrder, "accept", NOW_MS, 20).code, "ERROR_ACTION_NOT_ALLOWED");
  appOrder = applyAppOrderAction(appOrder, "accept", NOW_MS + 60000, 30).appOrder;
  assert.match(describeAppOrderForCustomer(appOrder).detailText, /30 min/);
  appOrder = applyAppOrderAction(appOrder, "dispatch", NOW_MS + 120000).appOrder;
  assert.equal(appOrder.status, "on_the_way");
  assert.match(describeAppOrderForCustomer(appOrder).detailText, /Rua XV, 210/);
  appOrder = applyAppOrderAction(appOrder, "finish", NOW_MS + 180000).appOrder;
  assert.equal(appOrder.status, "delivered");
  assert.deepEqual(listAppOrderActions(appOrder), []);
});

test("app order for pickup says 'pronto para retirar' and keeps no address", () => {
  const pickupStep = buildOrderSendBatch(batchInput({ storeChoices: { trevo: { deliveryMode: "pickup", paymentMethodName: "Pix" }, geladinho: { deliveryMode: "pickup", paymentMethodName: "Pix" } } })).batch.steps[0];
  let appOrder = buildAppOrderFromStep(pickupStep, { customerName: "Maria", deliveryAddressLine: "Rua XV, 210" }, NOW_MS, "K7Q2").appOrder;
  assert.equal(appOrder.deliveryAddressLine, "");
  appOrder = applyAppOrderAction(applyAppOrderAction(appOrder, "accept", NOW_MS, 15).appOrder, "dispatch", NOW_MS).appOrder;
  assert.equal(appOrder.status, "ready_for_pickup");
  assert.equal(describeAppOrderForCustomer(appOrder).statusText, "Pronto para retirar");
});

test("refused order tells the customer to talk to the store", () => {
  const trevoStep = buildOrderSendBatch(batchInput()).batch.steps[0];
  const appOrder = applyAppOrderAction(buildAppOrderFromStep(trevoStep, { customerName: "Maria", deliveryAddressLine: "Rua A" }, NOW_MS, "K7Q2").appOrder, "refuse", NOW_MS).appOrder;
  assert.equal(describeAppOrderForCustomer(appOrder).statusKind, "refused");
});

test("stored app orders: broken entries and orders older than 2 days are dropped (name and address are not kept)", () => {
  const trevoStep = buildOrderSendBatch(batchInput()).batch.steps[0];
  const freshOrder = buildAppOrderFromStep(trevoStep, { customerName: "Maria", deliveryAddressLine: "Rua A" }, NOW_MS, "K7Q2").appOrder;
  const oldOrder = Object.assign({}, freshOrder, { orderCode: "OLD1", placedAtMs: NOW_MS - APP_ORDER_KEEP_MS - 1 });
  const cleanResult = validateStoredAppOrders([freshOrder, oldOrder, { orderCode: "<b>" }, null], NOW_MS);
  assert.equal(cleanResult.code, "SUCCESS_ORDERS_CLEANED");
  assert.deepEqual(cleanResult.appOrders.map((appOrder) => appOrder.orderCode), ["K7Q2"]);
  assert.equal(validateStoredAppOrders("x", NOW_MS).code, "ERROR_INVALID_STORED_ORDERS");
  assert.equal(validateStoredAppOrders([freshOrder], NOW_MS).code, "SUCCESS_ORDERS_VALID");
});

test("inbox: new orders first, finished ones apart, upsert replaces by code", () => {
  const trevoStep = buildOrderSendBatch(batchInput()).batch.steps[0];
  const firstOrder = buildAppOrderFromStep(trevoStep, { customerName: "Ana", deliveryAddressLine: "Rua A" }, NOW_MS, "AAAA").appOrder;
  const secondOrder = buildAppOrderFromStep(trevoStep, { customerName: "Bia", deliveryAddressLine: "Rua B" }, NOW_MS + 1000, "BBBB").appOrder;
  let appOrders = upsertAppOrder(upsertAppOrder([], firstOrder).appOrders, secondOrder).appOrders;
  appOrders = upsertAppOrder(appOrders, applyAppOrderAction(firstOrder, "refuse", NOW_MS + 2000).appOrder).appOrders;
  assert.equal(appOrders.length, 2);
  const inboxOrders = listInboxOrdersForBusiness(appOrders, "trevo");
  assert.deepEqual(inboxOrders.openOrders.map((appOrder) => appOrder.orderCode), ["BBBB"]);
  assert.deepEqual(inboxOrders.closedOrders.map((appOrder) => appOrder.orderCode), ["AAAA"]);
  assert.equal(inboxOrders.newCount, 1);
  assert.equal(listInboxOrdersForBusiness(appOrders, "geladinho").openOrders.length, 0);
  assert.equal(upsertAppOrder(appOrders, { orderCode: "x" }).code, "ERROR_INVALID_ORDER");
});

test("order code: 4 characters a person can read out loud", () => {
  assert.match(makeAppOrderCode([0, 0.5, 0.99, 1]), /^[A-Z0-9]{4}$/);
  assert.doesNotMatch(makeAppOrderCode([0.1, 0.3, 0.6, 0.9]), /[0OIL1258SBZ]/);
});

test("screens: index loads the new logic before the screens, and the cart never asks to empty itself anymore", () => {
  const projectRoot = path.join(__dirname, "..");
  const indexSource = fs.readFileSync(path.join(projectRoot, "index.html"), "utf8");
  const positionOf = (fileName) => indexSource.indexOf('src="src/' + fileName);
  for (const logicFile of ["order_send_batch_logic.js", "app_order_inbox_logic.js", "app_order_inbox_state.js"]) {
    assert.ok(positionOf(logicFile) > 0 && positionOf(logicFile) < positionOf("screen_home.js"), logicFile);
  }
  assert.ok(positionOf("order_whatsapp_message_logic.js") < positionOf("order_send_batch_logic.js"));
  assert.ok(positionOf("screen_order_send.js") > 0 && positionOf("screen_owner_inbox.js") < positionOf("screen_owner_dashboard.js"));
  assert.match(indexSource, /styles\/styles_multi_store\.css/);
  for (const sourceFile of fs.readdirSync(path.join(projectRoot, "src"))) {
    const source = fs.readFileSync(path.join(projectRoot, "src", sourceFile), "utf8");
    assert.doesNotMatch(source, /ERROR_CART_HAS_OTHER_BUSINESS|Esvaziar e começar/, sourceFile);
  }
  const routerSource = fs.readFileSync(path.join(projectRoot, "src", "app_router.js"), "utf8");
  assert.match(routerSource, /routeName === "enviar"\) \{ renderOrderSendScreen/);
  assert.match(routerSource, /routeName === "meus-pedidos"\) \{ renderMyOrdersScreen/);
});

// 2026-12-07, bug guarded (pedido do Rafael, comanda saindo da impressora): with "Enviando…" on screen, a second tap on
// "Pedir pelo app" could place the same order twice in the store's inbox. The step now locks while it is sending.
test("bug same order sent twice: a step that is sending or already went by the app cannot start again", () => {
  let sendBatch = buildOrderSendBatch(batchInput()).batch;
  const firstTap = beginBatchStepSending(sendBatch, "trevo");
  assert.equal(firstTap.code, "SUCCESS_STEP_SENDING");
  sendBatch = firstTap.batch;
  assert.equal(beginBatchStepSending(sendBatch, "trevo").code, "ERROR_STEP_ALREADY_SENDING");
  assert.equal(summarizeBatchProgress(sendBatch).nextStep.businessSlug, "geladinho", "the sending one is no longer 'next'");
  sendBatch = markBatchStepSent(sendBatch, "trevo", "app", NOW_MS, "K7Q2").batch;
  assert.equal(sendBatch.steps[0].status, "sent");
  assert.equal(beginBatchStepSending(sendBatch, "trevo").code, "ERROR_ALREADY_SENT_BY_APP");
  assert.equal(beginBatchStepSending(sendBatch, "nope").code, "ERROR_STEP_NOT_FOUND");
});

test("a failed send unlocks the step so the person can try again", () => {
  const lockedBatch = beginBatchStepSending(buildOrderSendBatch(batchInput()).batch, "geladinho").batch;
  const cancelResult = cancelBatchStepSending(lockedBatch, "geladinho");
  assert.equal(cancelResult.code, "SUCCESS_SENDING_CANCELLED");
  assert.equal(cancelResult.batch.steps[1].status, "pending");
  assert.equal(beginBatchStepSending(cancelResult.batch, "geladinho").code, "SUCCESS_STEP_SENDING");
  assert.equal(cancelBatchStepSending(cancelResult.batch, "geladinho").code, "ERROR_STEP_NOT_SENDING");
});

test("send screen: the app order is placed only after the lock, and each store's comanda says 'N de M' with no PAGO stamp", () => {
  const sendSource = fs.readFileSync(path.join(__dirname, "..", "src", "screen_order_send.js"), "utf8");
  const clickSource = sendSource.slice(sendSource.indexOf("function handleSendByAppClick"));
  assert.ok(clickSource.indexOf("beginSendStepByApp(businessSlug)") < clickSource.indexOf("finishSendStepByApp(businessSlug)"));
  assert.match(clickSource, /if \(lockResult\.code !== "SUCCESS_STEP_SENDING"\) \{ return; \}/);
  assert.match(sendSource, /'<p class="receipt-number">Comanda ' \+ stepNumber \+ " de " \+ totalCount/);
  assert.match(sendSource, /"Enviando…"/);
  assert.match(sendSource, /"Enviado ✓"/);
  assert.doesNotMatch(sendSource + fs.readFileSync(path.join(__dirname, "..", "styles", "styles_multi_store.css"), "utf8"), />PAGO<|"PAGO"|content: "PAGO/);
  const motionCss = fs.readFileSync(path.join(__dirname, "..", "styles", "styles_motion.css"), "utf8");
  const guardedBlock = motionCss.slice(motionCss.indexOf("@media (prefers-reduced-motion: no-preference) {"));
  assert.match(guardedBlock, /\.receipt-stack\.is-printing \.send-step\.receipt \{ animation: comanda-print/);
});

// 2026-12-07, bug caught while building the comandas: a broken comment closer made screen_order_send.js fail to load
// (screens are not required by node tests). Every browser script must at least parse.
test("bug screen script did not parse: every file in src/ is valid JavaScript", () => {
  const vm = require("node:vm");
  const sourceDirectory = path.join(__dirname, "..", "src");
  for (const sourceFile of fs.readdirSync(sourceDirectory).filter((fileName) => fileName.endsWith(".js"))) {
    assert.doesNotThrow(() => new vm.Script(fs.readFileSync(path.join(sourceDirectory, sourceFile), "utf8"), { filename: sourceFile }), sourceFile);
  }
});

test("bug stale send batch: going back to the bag and changing it no longer sends the old order", () => {
  const cartState = bagWithTwoStores();
  const batch = buildOrderSendBatch(batchInput({ cartState })).batch;
  assert.equal(isBatchInSyncWithCart(batch, cartState), true);
  const moreXsalada = addItemToCartState(cartState, "trevo", { productSlug: "x-salada", productName: "X-salada", priceCents: 1800 }, 2, [{ addonName: "Bacon", priceCents: 300 }], "").cartState;
  assert.equal(isBatchInSyncWithCart(batch, moreXsalada), false, "more of an item makes the batch stale");
  const newStore = addItemToCartState(cartState, "outra", { productSlug: "bolo", productName: "Bolo", priceCents: 900 }, 1, [], "").cartState;
  assert.equal(isBatchInSyncWithCart(batch, newStore), false, "a new store makes the batch stale");
  const afterSend = markBatchStepSent(batch, "trevo", "app", NOW_MS, "ABCD").batch;
  const bagAfterSend = removeBusinessFromCartState(cartState, "trevo").cartState;
  assert.equal(isBatchInSyncWithCart(afterSend, bagAfterSend), true, "a sent store has left the bag and still matches");
  assert.equal(isBatchInSyncWithCart(markBatchStepSent(afterSend, "geladinho", "app", NOW_MS, "EFGH").batch, createEmptyCartState()), true);
  assert.equal(isBatchInSyncWithCart(null, cartState), false);
});

test("bug stale send batch: a closed store held in the bag can change without spoiling the batch", () => {
  const cartState = bagWithTwoStores();
  const batch = buildOrderSendBatch(batchInput({ cartState, acceptsNowBySlug: { trevo: { accepts: true }, geladinho: { accepts: false } } })).batch;
  assert.equal(batch.heldStores.length, 1);
  const moreIceCream = addItemToCartState(cartState, "geladinho", { productSlug: "casquinha", productName: "Casquinha mista", priceCents: 700 }, 1, [], "").cartState;
  assert.equal(isBatchInSyncWithCart(batch, moreIceCream), true);
});

test("bug stale send batch: the send and WhatsApp screens drop a batch that no longer matches the bag", () => {
  const sendScreen = fs.readFileSync(path.join(__dirname, "..", "src", "screen_order_send.js"), "utf8");
  const messageScreen = fs.readFileSync(path.join(__dirname, "..", "src", "screen_order_message.js"), "utf8");
  assert.match(sendScreen, /function renderOrderSendScreen\(screenRootElement\) \{\s*dropStaleOrderSendBatch\(\);/);
  assert.match(sendScreen, /isBatchInSyncWithCart\(ORDER_SEND_BATCH, CURRENT_CART_STATE\)/);
  assert.match(messageScreen, /dropStaleOrderSendBatch\(\);[\s\S]*if \(routeParam && !sendStep\)/);
});

test("bug bag total counted a closed store that is not sent now", () => {
  const cartScreen = fs.readFileSync(path.join(__dirname, "..", "src", "screen_cart_checkout.js"), "utf8");
  const totalFunction = cartScreen.slice(cartScreen.indexOf("function calculateBagGrandTotalCents"), cartScreen.indexOf("function buildCartTotalsHtml"));
  assert.match(totalFunction, /SUCCESS_BUSINESS_ACCEPTS_ORDER/);
});

test("bug comanda text faded in the dark theme: the paper fixes its own text colors", () => {
  const css = fs.readFileSync(path.join(__dirname, "..", "styles", "styles_multi_store.css"), "utf8");
  const receiptRule = css.slice(css.indexOf(".send-step.receipt {"), css.indexOf("}", css.indexOf(".send-step.receipt {")));
  ["--ink-soft", "--accent-text", "--open-green"].forEach((variableName) => assert.match(receiptRule, new RegExp(variableName + ": #")));
});
