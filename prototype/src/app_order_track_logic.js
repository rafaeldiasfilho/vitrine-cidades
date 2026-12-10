"use strict";
/* Following an app order (pure): the customer's status line, the step-by-step timeline of #/pedido/<code>, and
   "Pedir de novo". Every step after "Enviado" is a tap of the store, shown with the time the store marked it.
   Nothing here promises a time or stock: the app does not know how long the store takes, nor what is on the shelf
   (Especificação Mestra v1.1, 7.5 e 7.6). Self-contained on purpose (no cross-file deps). */

var APP_ORDER_HANDMADE_NOTE = "Quem marca cada passo é a loja, à mão. O app não calcula prazo nem vê o estoque: se faltar algo, a loja avisa.";

function formatAppOrderClock(timeMs) {
  var timeDate = new Date(timeMs);
  return String(timeDate.getHours()).padStart(2, "0") + ":" + String(timeDate.getMinutes()).padStart(2, "0");
}

function findStatusTimeMs(appOrder, statusName) {
  var historyEntry = (appOrder.statusHistory || []).find(function (entry) { return entry.status === statusName; });
  return historyEntry ? historyEntry.atMs : null;
}

/* The status line of "Meus pedidos" and of the tracking screen. statusKind drives the color only. */
function describeAppOrderForCustomer(appOrder) {
  if (!appOrder) { return { statusKind: "unknown", statusText: "", detailText: "" }; }
  var isDelivery = appOrder.deliveryMode === "delivery";
  var markedAt = " às " + formatAppOrderClock(appOrder.updatedAtMs);
  if (appOrder.status === "sent") {
    return { statusKind: "waiting", statusText: "Enviado", detailText: "A loja ainda não marcou que recebeu. Se demorar, fale com a loja." };
  }
  if (appOrder.status === "received") { return { statusKind: "accepted", statusText: "Recebido pela loja", detailText: "A loja marcou que recebeu" + markedAt + "." }; }
  if (appOrder.status === "preparing") { return { statusKind: "accepted", statusText: "Em preparação", detailText: "A loja marcou que começou a preparar" + markedAt + "." }; }
  if (appOrder.status === "on_the_way") {
    return { statusKind: "moving", statusText: "Saiu para entrega", detailText: "A loja marcou" + markedAt + " que saiu para " + appOrder.deliveryAddressLine + "." };
  }
  if (appOrder.status === "ready_for_pickup") { return { statusKind: "moving", statusText: "Pronto para retirar", detailText: "A loja marcou" + markedAt + " que está pronto no balcão." }; }
  if (appOrder.status === "completed") {
    return { statusKind: "done", statusText: isDelivery ? "Entregue" : "Retirado", detailText: "A loja marcou como " + (isDelivery ? "entregue" : "retirado") + markedAt + "." };
  }
  return { statusKind: "refused", statusText: "Cancelado pela loja",
    detailText: (appOrder.cancelReasonText ? "Motivo: " + appOrder.cancelReasonText + ". " : "A loja não disse o motivo. ") + "Fale com a loja ou peça em outra." };
}

/* The steps of the tracking screen, in order. A cancelled order shows the steps it reached and then "Cancelado". */
function buildAppOrderTimeline(appOrder) {
  if (!appOrder) { return []; }
  var isDelivery = appOrder.deliveryMode === "delivery";
  var stepDefinitions = [
    { stepKey: "sent", stepLabel: "Enviado por você", shortLabel: "Enviado", statusNames: ["sent"] },
    { stepKey: "received", stepLabel: "Recebido pela loja", shortLabel: "Recebido", statusNames: ["received"] },
    { stepKey: "preparing", stepLabel: "Em preparação", shortLabel: "Preparo", statusNames: ["preparing"] },
    { stepKey: "moving", stepLabel: isDelivery ? "Saiu para entrega" : "Pronto para retirar", shortLabel: isDelivery ? "Saiu" : "Pronto", statusNames: ["on_the_way", "ready_for_pickup"] },
    { stepKey: "completed", stepLabel: isDelivery ? "Entregue" : "Retirado", shortLabel: isDelivery ? "Entregue" : "Retirado", statusNames: ["completed"] }
  ];
  var timelineSteps = stepDefinitions.map(function (stepDefinition) {
    var reachedAtMs = stepDefinition.statusNames.map(function (statusName) { return findStatusTimeMs(appOrder, statusName); })
      .find(function (atMs) { return atMs !== null; });
    return { stepKey: stepDefinition.stepKey, stepLabel: stepDefinition.stepLabel, shortLabel: stepDefinition.shortLabel, isReached: reachedAtMs != null,
      clockText: reachedAtMs != null ? formatAppOrderClock(reachedAtMs) : "", isCurrent: stepDefinition.statusNames.indexOf(appOrder.status) !== -1 };
  });
  if (appOrder.status !== "cancelled") { return timelineSteps; }
  return timelineSteps.filter(function (timelineStep) { return timelineStep.isReached; }).concat([{
    stepKey: "cancelled", stepLabel: "Cancelado pela loja", shortLabel: "Cancelado", isReached: true, isCurrent: true, clockText: formatAppOrderClock(findStatusTimeMs(appOrder, "cancelled"))
  }]);
}

/* For the owner dashboard, once the store marks the order as delivered or picked up: products and amounts only
   (no name, address or phone). Before that tap the order is not counted (spec 7.6: sent is not a sale). */
function buildActivityItemsFromAppOrder(appOrder) {
  if (!appOrder || appOrder.status !== "completed") { return { code: "ERROR_ORDER_NOT_COMPLETED", activityItems: [] }; }
  return { code: "SUCCESS_ACTIVITY_ITEMS", activityItems: appOrder.items.map(function (orderItem) {
    return { productSlug: orderItem.productSlug, productName: orderItem.productName, quantity: orderItem.quantity, unitPriceCents: orderItem.unitPriceCents };
  }) };
}

function findMenuProduct(business, productSlug) {
  var productLists = (business.menuSections || []).map(function (menuSection) { return menuSection.products || []; });
  return [].concat.apply([], productLists).find(function (menuProduct) { return menuProduct.productSlug === productSlug; }) || null;
}

/* "Pedir de novo" (spec 7.5): puts the items back in the bag with today's menu and price, never sends by itself.
   Items gone from the menu, sold out, or with an add-on the store no longer offers are left out and listed. */
function planReorderFromAppOrder(appOrder, business) {
  if (!appOrder || !business || business.businessSlug !== appOrder.businessSlug) { return { code: "ERROR_STORE_NOT_FOUND", reorderItems: [], skippedNames: [] }; }
  var reorderItems = [];
  var skippedNames = [];
  var priceChanged = false;
  appOrder.items.forEach(function (orderItem) {
    var menuProduct = orderItem.productSlug ? findMenuProduct(business, orderItem.productSlug) : null;
    var addonNames = Array.isArray(orderItem.addonNames) ? orderItem.addonNames : [];
    var selectedAddons = menuProduct ? addonNames.map(function (addonName) {
      return (menuProduct.addons || []).find(function (addon) { return addon.addonName === addonName; }) || null;
    }) : [];
    if (!menuProduct || menuProduct.soldOut || selectedAddons.indexOf(null) !== -1) { skippedNames.push(orderItem.productName); return; }
    var todayUnitCents = menuProduct.priceCents + selectedAddons.reduce(function (sum, addon) { return sum + addon.priceCents; }, 0);
    if (todayUnitCents !== orderItem.unitPriceCents) { priceChanged = true; }
    reorderItems.push({ product: menuProduct, quantity: orderItem.quantity, selectedAddons: selectedAddons, noteText: orderItem.noteText || "" });
  });
  if (reorderItems.length === 0) { return { code: "ERROR_NOTHING_TO_REORDER", reorderItems: [], skippedNames: skippedNames }; }
  return { code: "SUCCESS_REORDER_PLANNED", reorderItems: reorderItems, skippedNames: skippedNames, priceChanged: priceChanged };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    APP_ORDER_HANDMADE_NOTE: APP_ORDER_HANDMADE_NOTE,
    formatAppOrderClock: formatAppOrderClock,
    describeAppOrderForCustomer: describeAppOrderForCustomer,
    buildAppOrderTimeline: buildAppOrderTimeline,
    buildActivityItemsFromAppOrder: buildActivityItemsFromAppOrder,
    planReorderFromAppOrder: planReorderFromAppOrder
  };
}
