"use strict";
/* Pedido pelo app, acabamento (2026-12-10, pedido do Rafael): states marked by hand by the store (spec v1.1, 7.6),
   tracking screen #/pedido/<código>, "Pedir de novo" (7.5) and per-store "Para quando?" and note. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createEmptyCartState, addItemToCartState } = require("../src/cart_logic.js");
const { buildOrderSendBatch } = require("../src/order_send_batch_logic.js");
const { buildAppOrderFromStep, applyAppOrderAction, listAppOrderActions, isValidAppOrder, validateStoredAppOrders, APP_ORDER_CANCEL_REASONS } = require("../src/app_order_inbox_logic.js");
const {
  describeAppOrderForCustomer, buildAppOrderTimeline, buildActivityItemsFromAppOrder, planReorderFromAppOrder, formatAppOrderClock, APP_ORDER_HANDMADE_NOTE
} = require("../src/app_order_track_logic.js");

const XSALADA = { productSlug: "x-salada", productName: "X-salada", priceCents: 1800, addons: [{ addonName: "Bacon", priceCents: 300 }] };
const REFRI = { productSlug: "refri", productName: "Refrigerante lata", priceCents: 600 };
const TREVO = { businessSlug: "trevo", businessName: "Lanchonete do Trevo", deliveryAvailable: true, pickupAvailable: true, deliveryFeeCents: 500, paymentMethods: ["Pix", "Dinheiro"],
  menuSections: [{ products: [XSALADA, REFRI] }] };
const GELADINHO = { businessSlug: "geladinho", businessName: "Sorveteria Geladinho", deliveryAvailable: true, pickupAvailable: true, deliveryFeeCents: null, paymentMethods: ["Pix"],
  menuSections: [{ products: [{ productSlug: "casquinha", productName: "Casquinha mista", priceCents: 700 }] }] };
const NOW_MS = new Date(2026, 11, 10, 19, 40).getTime(); // quinta-feira, 10/12/2026, 19:40 local
const MINUTE_MS = 60000;

function bag() {
  let cartState = addItemToCartState(createEmptyCartState(), "trevo", XSALADA, 1, [{ addonName: "Bacon", priceCents: 300 }], "sem cebola").cartState;
  cartState = addItemToCartState(cartState, "geladinho", GELADINHO.menuSections[0].products[0], 2, [], "").cartState;
  return addItemToCartState(cartState, "trevo", REFRI, 1, [], "").cartState;
}

function batch(storeChoices) {
  return buildOrderSendBatch({
    cartState: bag(), businesses: [TREVO, GELADINHO], cityName: "Teste",
    acceptsNowBySlug: { trevo: { accepts: true }, geladinho: { accepts: true } },
    customer: { customerName: "Maria", deliveryAddressLine: "Rua XV, 210", deliveryReferenceText: "perto da praça" },
    storeChoices: storeChoices || { trevo: { deliveryMode: "delivery", paymentMethodName: "Pix" }, geladinho: { deliveryMode: "pickup", paymentMethodName: "Pix" } }
  }).batch;
}

function trevoOrder(storeChoices) {
  return buildAppOrderFromStep(batch(storeChoices).steps[0], { customerName: "Maria", deliveryAddressLine: "Rua XV, 210" }, NOW_MS, "K7Q2").appOrder;
}

function walk(appOrder, actionNames) {
  return actionNames.reduce((order, actionName, stepIndex) => applyAppOrderAction(order, actionName, NOW_MS + (stepIndex + 1) * MINUTE_MS).appOrder, appOrder);
}

// 2026-12-10, bug (pendente desde 07/12): "Para quando?" and "Observações" were typed once for the whole bag, so the
// sorveteria also got "sem cebola, sábado às 15h" meant for the lanchonete. Each store now has its own fields.
test("bug note went to every store: 'Para quando?' and the note reach only the store they were written for", () => {
  const sendBatch = batch({
    trevo: { deliveryMode: "delivery", paymentMethodName: "Pix", orderWhenText: "sábado às 15h", orderNoteText: "capricha no molho" },
    geladinho: { deliveryMode: "pickup", paymentMethodName: "Pix" }
  });
  const [trevoStep, geladinhoStep] = sendBatch.steps;
  assert.match(trevoStep.messageText, /Para quando: sábado às 15h/);
  assert.match(trevoStep.messageText, /Observações: capricha no molho/);
  assert.doesNotMatch(geladinhoStep.messageText, /sábado|capricha|Para quando|Observações/);
  const appOrder = buildAppOrderFromStep(trevoStep, { customerName: "Maria", deliveryAddressLine: "Rua XV, 210" }, NOW_MS, "K7Q2").appOrder;
  assert.equal(appOrder.orderWhenText, "sábado às 15h");
  assert.equal(appOrder.orderNoteText, "capricha no molho");
  assert.equal(buildAppOrderFromStep(geladinhoStep, { customerName: "Maria" }, NOW_MS, "K7Q3").appOrder.orderNoteText, "");
});

test("bug note went to every store: a whole-bag note on the customer is ignored (no field for it anymore)", () => {
  const sendBatch = buildOrderSendBatch({
    cartState: bag(), businesses: [TREVO, GELADINHO], cityName: "Teste", acceptsNowBySlug: { trevo: { accepts: true }, geladinho: { accepts: true } },
    customer: { customerName: "Maria", deliveryAddressLine: "Rua XV, 210", orderWhenText: "agora", orderNoteText: "sem cebola" },
    storeChoices: { trevo: { deliveryMode: "pickup", paymentMethodName: "Pix" }, geladinho: { deliveryMode: "pickup", paymentMethodName: "Pix" } }
  }).batch;
  sendBatch.steps.forEach((sendStep) => assert.doesNotMatch(sendStep.messageText, /Para quando|Observações/));
});

test("the bag screen asks 'Para quando?' and the note inside each store card", () => {
  const cartScreen = fs.readFileSync(path.join(__dirname, "..", "src", "screen_cart_checkout.js"), "utf8");
  assert.match(cartScreen, /data-store-when="/);
  assert.match(cartScreen, /data-store-note="/);
  assert.doesNotMatch(cartScreen, /id="checkout-when-input"|id="checkout-note-input"/);
});

test("store marks each state by hand: enviado → recebido → em preparação → saiu → entregue", () => {
  let appOrder = trevoOrder();
  assert.equal(appOrder.status, "sent");
  assert.deepEqual(appOrder.statusHistory, [{ status: "sent", atMs: NOW_MS }]);
  assert.deepEqual(listAppOrderActions(appOrder).map((orderAction) => orderAction.actionLabel), ["Recebi o pedido", "Cancelar pedido"]);
  assert.equal(applyAppOrderAction(appOrder, "dispatch", NOW_MS).code, "ERROR_ACTION_NOT_ALLOWED", "no skipping ahead");
  appOrder = walk(appOrder, ["receive", "prepare"]);
  assert.equal(appOrder.status, "preparing");
  assert.deepEqual(listAppOrderActions(appOrder).map((orderAction) => orderAction.actionLabel), ["Saiu para entrega", "Cancelar pedido"]);
  appOrder = walk(appOrder, ["dispatch", "finish"]);
  assert.equal(appOrder.status, "completed");
  assert.deepEqual(appOrder.statusHistory.map((entry) => entry.status), ["sent", "received", "preparing", "on_the_way", "completed"]);
  assert.deepEqual(listAppOrderActions(appOrder), []);
  assert.equal(isValidAppOrder(appOrder), true);
});

test("pickup: 'Pronto para retirar' and 'Retirado'; no cancel once it is ready", () => {
  let appOrder = trevoOrder({ trevo: { deliveryMode: "pickup", paymentMethodName: "Pix" }, geladinho: { deliveryMode: "pickup", paymentMethodName: "Pix" } });
  appOrder = walk(appOrder, ["receive", "prepare", "dispatch"]);
  assert.equal(appOrder.status, "ready_for_pickup");
  assert.deepEqual(listAppOrderActions(appOrder).map((orderAction) => orderAction.actionName), ["finish"]);
  assert.equal(describeAppOrderForCustomer(walk(appOrder, ["finish"])).statusText, "Retirado");
});

test("cancel keeps an optional reason only from the list; anything typed elsewhere is dropped", () => {
  const appOrder = walk(trevoOrder(), ["receive"]);
  const withReason = applyAppOrderAction(appOrder, "cancel", NOW_MS + 5 * MINUTE_MS, APP_ORDER_CANCEL_REASONS[0]).appOrder;
  assert.equal(withReason.status, "cancelled");
  assert.match(describeAppOrderForCustomer(withReason).detailText, new RegExp("Motivo: " + APP_ORDER_CANCEL_REASONS[0]));
  const strangeReason = applyAppOrderAction(appOrder, "cancel", NOW_MS, "<script>x</script>").appOrder;
  assert.equal(strangeReason.cancelReasonText, "");
  assert.match(describeAppOrderForCustomer(strangeReason).detailText, /não disse o motivo/);
});

test("customer text never promises a time or stock: it says when the store marked, not when it will be ready", () => {
  let appOrder = trevoOrder();
  const allTexts = [];
  for (const actionName of [null, "receive", "prepare", "dispatch", "finish"]) {
    if (actionName) { appOrder = applyAppOrderAction(appOrder, actionName, NOW_MS + 7 * MINUTE_MS).appOrder; }
    const customerStatus = describeAppOrderForCustomer(appOrder);
    allTexts.push(customerStatus.statusText + " " + customerStatus.detailText);
  }
  allTexts.push(APP_ORDER_HANDMADE_NOTE);
  for (const statusText of allTexts) {
    assert.doesNotMatch(statusText, /\d+\s*min|fica pronto em|chega em|previs|em estoque|disponível agora/i, statusText);
  }
  assert.match(allTexts[2], new RegExp("às " + formatAppOrderClock(NOW_MS + 7 * MINUTE_MS)));
  assert.match(APP_ORDER_HANDMADE_NOTE, /à mão/);
});

test("timeline shows each step with the time the store marked it, and a cancelled order ends in 'Cancelado'", () => {
  const appOrder = walk(trevoOrder(), ["receive"]);
  const timeline = buildAppOrderTimeline(appOrder);
  assert.deepEqual(timeline.map((timelineStep) => timelineStep.stepLabel), ["Enviado por você", "Recebido pela loja", "Em preparação", "Saiu para entrega", "Entregue"]);
  assert.deepEqual(timeline.map((timelineStep) => timelineStep.isReached), [true, true, false, false, false]);
  assert.equal(timeline[1].isCurrent, true);
  assert.equal(timeline[1].clockText, formatAppOrderClock(NOW_MS + MINUTE_MS));
  assert.equal(timeline[2].clockText, "");
  const cancelled = buildAppOrderTimeline(applyAppOrderAction(appOrder, "cancel", NOW_MS + 3 * MINUTE_MS).appOrder);
  assert.deepEqual(cancelled.map((timelineStep) => timelineStep.stepKey), ["sent", "received", "cancelled"]);
  assert.equal(cancelled[2].isCurrent, true);
});

test("stored orders: a history that does not end in the current state, or a v1 order with 'accepted', is dropped", () => {
  const appOrder = walk(trevoOrder(), ["receive"]);
  const brokenHistory = Object.assign({}, appOrder, { orderCode: "BAD1", status: "completed" });
  const oldVersion = Object.assign({}, appOrder, { orderCode: "OLD1", status: "accepted", readyInMinutes: 30 });
  assert.deepEqual(validateStoredAppOrders([appOrder, brokenHistory, oldVersion], NOW_MS + MINUTE_MS).appOrders.map((order) => order.orderCode), ["K7Q2"]);
});

// 2026-12-10, bug: the owner dashboard says it counts "só o pedido que você marcou como entregue", but an app order
// entered "Pedidos entregues hoje" as soon as the customer sent it (spec 7.6: order_sent is not a sale).
test("bug sent order counted as delivered: only a completed order gives items to the dashboard", () => {
  let appOrder = trevoOrder();
  for (const actionName of ["receive", "prepare", "dispatch"]) {
    assert.equal(buildActivityItemsFromAppOrder(appOrder).code, "ERROR_ORDER_NOT_COMPLETED");
    appOrder = applyAppOrderAction(appOrder, actionName, NOW_MS).appOrder;
  }
  appOrder = applyAppOrderAction(appOrder, "finish", NOW_MS).appOrder;
  const activityResult = buildActivityItemsFromAppOrder(appOrder);
  assert.equal(activityResult.code, "SUCCESS_ACTIVITY_ITEMS");
  assert.deepEqual(activityResult.activityItems[0], { productSlug: "x-salada", productName: "X-salada", quantity: 1, unitPriceCents: 2100 });
  assert.equal(JSON.stringify(activityResult).includes("Maria"), false, "no customer data");
  assert.equal(buildActivityItemsFromAppOrder(applyAppOrderAction(trevoOrder(), "cancel", NOW_MS).appOrder).code, "ERROR_ORDER_NOT_COMPLETED");
});

test("bug sent order counted as delivered: sending no longer records the order; the store's 'Entregue' does", () => {
  const sendSource = fs.readFileSync(path.join(__dirname, "..", "src", "screen_order_send.js"), "utf8");
  const completeSource = sendSource.slice(sendSource.indexOf("function completeSendStep"), sendSource.indexOf("\n}\n", sendSource.indexOf("function completeSendStep")));
  assert.doesNotMatch(completeSource, /recordGeneratedOrderActivity|recordMerchantActivityEvent/);
  const inboxSource = fs.readFileSync(path.join(__dirname, "..", "src", "screen_owner_inbox.js"), "utf8");
  assert.match(inboxSource, /if \(actionResult\.appOrder\.status === "completed"\) \{ recordCompletedAppOrderActivity\(business, actionResult\.appOrder\); \}/);
  const recorderSource = inboxSource.slice(inboxSource.indexOf("function recordCompletedAppOrderActivity"), inboxSource.indexOf("\n}\n", inboxSource.indexOf("function recordCompletedAppOrderActivity")));
  assert.match(recorderSource, /buildActivityItemsFromAppOrder\(appOrder\)/);
  assert.doesNotMatch(recorderSource, /customerName|deliveryAddressLine/);
});

test("'Pedir de novo' puts the items back with today's price, skips what is gone or sold out, and never sends", () => {
  const appOrder = walk(trevoOrder(), ["receive", "prepare", "dispatch", "finish"]);
  const samePlan = planReorderFromAppOrder(appOrder, TREVO);
  assert.equal(samePlan.code, "SUCCESS_REORDER_PLANNED");
  assert.deepEqual(samePlan.reorderItems.map((reorderItem) => [reorderItem.product.productSlug, reorderItem.quantity, reorderItem.selectedAddons.length, reorderItem.noteText]),
    [["x-salada", 1, 1, "sem cebola"], ["refri", 1, 0, ""]]);
  assert.equal(samePlan.priceChanged, false);
  const changedMenu = Object.assign({}, TREVO, { menuSections: [{ products: [Object.assign({}, XSALADA, { priceCents: 2000 }), Object.assign({}, REFRI, { soldOut: true })] }] });
  const changedPlan = planReorderFromAppOrder(appOrder, changedMenu);
  assert.deepEqual(changedPlan.skippedNames, ["Refrigerante lata"]);
  assert.equal(changedPlan.priceChanged, true);
  const noBacon = Object.assign({}, TREVO, { menuSections: [{ products: [Object.assign({}, XSALADA, { addons: [] })] }] });
  assert.equal(planReorderFromAppOrder(appOrder, noBacon).code, "ERROR_NOTHING_TO_REORDER");
  assert.equal(planReorderFromAppOrder(appOrder, GELADINHO).code, "ERROR_STORE_NOT_FOUND");
  const screenSource = fs.readFileSync(path.join(__dirname, "..", "src", "screen_order_track.js"), "utf8");
  const reorderHandler = screenSource.slice(screenSource.indexOf("function handleReorderClick"));
  assert.match(reorderHandler, /window\.location\.hash = "#\/carrinho"/);
  assert.doesNotMatch(reorderHandler, /saveAppOrder|beginSendStepByApp|startOrderSendBatch/);
});

test("tracking route #/pedido/<código> is wired and the screen states that the store marks by hand", () => {
  const projectRoot = path.join(__dirname, "..");
  const routerSource = fs.readFileSync(path.join(projectRoot, "src", "app_router.js"), "utf8");
  assert.match(routerSource, /routeName === "pedido"\) \{ renderAppOrderTrackScreen\(screenRootElement, routeParam\)/);
  const indexSource = fs.readFileSync(path.join(projectRoot, "index.html"), "utf8");
  const positionOf = (fileName) => indexSource.indexOf('src="src/' + fileName);
  assert.ok(positionOf("app_order_track_logic.js") > 0 && positionOf("app_order_track_logic.js") < positionOf("screen_home.js"));
  assert.ok(positionOf("screen_order_track.js") > positionOf("screen_order_send.js"));
  const trackSource = fs.readFileSync(path.join(projectRoot, "src", "screen_order_track.js"), "utf8");
  assert.match(trackSource, /APP_ORDER_HANDMADE_NOTE/);
  assert.match(trackSource, /buildAppOrderTimeline\(appOrder\)/);
  assert.match(trackSource, /watchAppOrdersFromOtherTabs/);
  const sendSource = fs.readFileSync(path.join(projectRoot, "src", "screen_order_send.js"), "utf8");
  assert.match(sendSource, /href="#\/pedido\/' \+ escapeHtmlText\(appOrder\.orderCode\)/);
});
