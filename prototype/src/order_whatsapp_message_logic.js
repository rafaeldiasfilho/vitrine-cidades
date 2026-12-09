"use strict";
/* Builds the WhatsApp order message. Self-contained on purpose (no cross-file deps). */

function formatOrderCentsAsBrlText(priceCents) {
  if (!Number.isInteger(priceCents)) { return ""; }
  var wholePart = Math.floor(priceCents / 100);
  var centsPart = String(priceCents % 100).padStart(2, "0");
  return "R$ " + String(wholePart).replace(/\B(?=(\d{3})+(?!\d))/g, ".") + "," + centsPart;
}

function sanitizeOrderFreeText(anyText) {
  if (typeof anyText !== "string") { return ""; }
  return anyText.replace(/[\r\n]+/g, " ").replace(/[*_~]/g, "").replace(/\s+/g, " ").trim();
}

function isValidOrderItem(orderItem) {
  if (!orderItem || !Number.isInteger(orderItem.unitPriceCents) || orderItem.unitPriceCents < 0) { return false; }
  if (!Number.isInteger(orderItem.quantity) || orderItem.quantity < 1) { return false; }
  return (orderItem.selectedAddons || []).every(function (addon) { return addon && Number.isInteger(addon.priceCents); });
}

function computeOrderItemTotalCents(orderItem) {
  var addonsTotalCents = (orderItem.selectedAddons || []).reduce(function (sum, addon) {
    return sum + (Number.isInteger(addon.priceCents) ? addon.priceCents : 0);
  }, 0);
  return (orderItem.unitPriceCents + addonsTotalCents) * orderItem.quantity;
}

function buildOrderItemLines(orderItems) {
  var itemLines = [];
  orderItems.forEach(function (orderItem) {
    var itemTotalCents = computeOrderItemTotalCents(orderItem);
    /* With 2 or more, the price of one helps the merchant check the sum at a glance. */
    var eachText = orderItem.quantity > 1 ? " (" + formatOrderCentsAsBrlText(itemTotalCents / orderItem.quantity) + " cada)" : "";
    itemLines.push(orderItem.quantity + "x " + sanitizeOrderFreeText(orderItem.productName) + eachText + " - " + formatOrderCentsAsBrlText(itemTotalCents));
    (orderItem.selectedAddons || []).forEach(function (addon) {
      itemLines.push("   com " + sanitizeOrderFreeText(addon.addonName) + " (" + formatOrderCentsAsBrlText(addon.priceCents) + ")");
    });
    if (sanitizeOrderFreeText(orderItem.noteText)) { itemLines.push("   obs: " + sanitizeOrderFreeText(orderItem.noteText)); }
    if (orderItem.orderOnlyMinDays) { itemLines.push("   sob encomenda: pedir com " + orderItem.orderOnlyMinDays + " dias de antecedência"); }
  });
  return itemLines;
}

function buildOrderWhatsappMessage(orderDetails) {
  if (!orderDetails) { return { code: "ERROR_MISSING_ORDER_DETAILS" }; }
  var orderItems = orderDetails.items;
  if (!Array.isArray(orderItems) || orderItems.length === 0) { return { code: "ERROR_EMPTY_CART" }; }
  if (!orderItems.every(isValidOrderItem)) { return { code: "ERROR_INVALID_ORDER_ITEM" }; }
  var customerNameText = sanitizeOrderFreeText(orderDetails.customerName);
  var deliveryAddressText = sanitizeOrderFreeText(orderDetails.deliveryAddressLine);
  var orderNoteText = sanitizeOrderFreeText(orderDetails.orderNoteText);
  var orderWhenText = sanitizeOrderFreeText(orderDetails.orderWhenText);
  var referenceText = sanitizeOrderFreeText(orderDetails.deliveryReferenceText);
  if (customerNameText === "") {
    return { code: "ERROR_MISSING_CUSTOMER_NAME" };
  }
  var isDelivery = orderDetails.deliveryMode === "delivery";
  if (isDelivery && deliveryAddressText === "") {
    return { code: "ERROR_MISSING_DELIVERY_ADDRESS" };
  }
  if (typeof orderDetails.paymentMethodName !== "string" || orderDetails.paymentMethodName === "") {
    return { code: "ERROR_MISSING_PAYMENT_METHOD" };
  }

  var itemsTotalCents = orderItems.reduce(function (sum, orderItem) { return sum + computeOrderItemTotalCents(orderItem); }, 0);
  var deliveryFeeCents = isDelivery && Number.isInteger(orderDetails.deliveryFeeCents) ? orderDetails.deliveryFeeCents : 0;
  var isFeeToAgree = isDelivery && !Number.isInteger(orderDetails.deliveryFeeCents);

  var cityNameText = sanitizeOrderFreeText(orderDetails.cityName);
  var messageLines = ["*Pedido pela Vitrine" + (cityNameText ? " de " + cityNameText : "") + "*", "", "*" + orderDetails.businessName + "*", ""];
  messageLines = messageLines.concat(buildOrderItemLines(orderItems));
  messageLines.push("");
  if (isDelivery) {
    messageLines.push("Entrega em: " + deliveryAddressText);
    if (referenceText) { messageLines.push("Ponto de referência: " + referenceText); }
    if (deliveryFeeCents > 0) { messageLines.push("Taxa de entrega: " + formatOrderCentsAsBrlText(deliveryFeeCents)); }
    if (isFeeToAgree) { messageLines.push("Taxa de entrega: a combinar"); }
  }
  if (!isDelivery) { messageLines.push("Retirada no balcão"); }
  if (orderWhenText) { messageLines.push("Para quando: " + orderWhenText); }
  messageLines.push("Pagamento: " + orderDetails.paymentMethodName);
  if (Number.isInteger(orderDetails.changeForCents) && orderDetails.changeForCents > 0) { messageLines.push("Troco para: " + formatOrderCentsAsBrlText(orderDetails.changeForCents)); }
  messageLines.push("*Total: " + formatOrderCentsAsBrlText(itemsTotalCents + deliveryFeeCents) + (isFeeToAgree ? " + entrega a combinar" : "") + "*");
  messageLines.push("");
  messageLines.push("Nome: " + customerNameText);
  if (orderNoteText) { messageLines.push("Observações: " + orderNoteText); }

  return { code: "SUCCESS_MESSAGE_BUILT", messageText: messageLines.join("\n"), totalCents: itemsTotalCents + deliveryFeeCents };
}

function buildWhatsappShareLink(whatsappNumber, messageText) {
  if (typeof whatsappNumber !== "string" || !/^\d{10,15}$/.test(whatsappNumber)) { return { code: "ERROR_INVALID_WHATSAPP_NUMBER" }; }
  if (typeof messageText !== "string" || messageText === "") { return { code: "ERROR_EMPTY_MESSAGE" }; }
  try {
    return { code: "SUCCESS_LINK_BUILT", linkUrl: "https://wa.me/" + whatsappNumber + "?text=" + encodeURIComponent(messageText) };
  } catch (encodingError) { return { code: "ERROR_INVALID_MESSAGE_TEXT" }; }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    buildOrderWhatsappMessage: buildOrderWhatsappMessage,
    buildWhatsappShareLink: buildWhatsappShareLink
  };
}
