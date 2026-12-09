"use strict";
/* Sacola completa (Especificação Mestra v1.1, seção 7, aceita em 09/12): troco para quem paga em dinheiro, "copiar chave Pix"
   só quando a própria loja cadastrou a chave, e os dados do cliente guardados só neste aparelho (nome, endereço e
   ponto de referência, com prazo e botão de apagar). Pure, no DOM. O Vitrine não processa pagamento. */

var SAVED_CHECKOUT_RETENTION_DAYS = 90;
var SAVED_CHECKOUT_LIMITS = { customerName: 80, deliveryAddressLine: 160, deliveryReferenceText: 120 };

function isCashPaymentMethod(paymentMethodName) {
  return typeof paymentMethodName === "string" && /dinheiro/i.test(paymentMethodName);
}

/* "50", "50,00", "R$ 50,00", "1.050,50" -> cents; anything else -> null. */
function parseChangeForCents(changeText) {
  if (typeof changeText !== "string") { return null; }
  var cleanText = changeText.replace(/R\$/gi, "").replace(/\s/g, "");
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(cleanText)) { return null; }
  var normalized = cleanText.replace(/\./g, "").replace(",", ".");
  var cents = Math.round(Number(normalized) * 100);
  return Number.isInteger(cents) && cents > 0 && cents <= 100000 * 100 ? cents : null;
}

/* Only for cash. Empty or exactly the total = no change needed. Less than the total = error. totalCents is what is known
   now (a delivery fee still "a combinar" is not in it). */
function resolveChangeRequest(paymentMethodName, changeText, totalCents) {
  if (!isCashPaymentMethod(paymentMethodName)) { return { code: "SUCCESS_NO_CHANGE", changeForCents: null }; }
  if (typeof changeText !== "string" || changeText.trim() === "") { return { code: "SUCCESS_NO_CHANGE", changeForCents: null }; }
  var changeForCents = parseChangeForCents(changeText);
  if (changeForCents === null) { return { code: "ERROR_INVALID_CHANGE_AMOUNT" }; }
  if (changeForCents < totalCents) { return { code: "ERROR_CHANGE_BELOW_TOTAL" }; }
  if (changeForCents === totalCents) { return { code: "SUCCESS_NO_CHANGE", changeForCents: null }; }
  return { code: "SUCCESS_CHANGE_REQUESTED", changeForCents: changeForCents, changeBackCents: changeForCents - totalCents };
}

/* The Pix key only shows when the store itself registered it and confirmed it (pixKeyConfirmedByStore), and only after
   the customer chose Pix. The payment and its confirmation happen outside the Vitrine. */
function buildPixCopyOffer(business, paymentMethodName) {
  if (!business || typeof paymentMethodName !== "string" || !/pix/i.test(paymentMethodName)) { return { code: "NO_PIX_OFFER" }; }
  var pixKey = typeof business.pixKey === "string" ? business.pixKey.trim() : "";
  if (pixKey === "" || business.pixKeyConfirmedByStore !== true) { return { code: "NO_PIX_OFFER" }; }
  return { code: "SUCCESS_PIX_OFFER", pixKey: pixKey, noteText: "O Pix é pago por fora e a loja confirma com você. O Vitrine não recebe o dinheiro." };
}

function cleanSavedText(anyValue, maxChars) {
  return typeof anyValue === "string" ? anyValue.replace(/[\r\n]+/g, " ").trim().slice(0, maxChars) : "";
}

/* What goes to the device: only the three fields, only when there is something, stamped with the day it was saved. */
function buildSavedCheckoutRecord(customer, nowMs) {
  var record = { savedAtMs: nowMs };
  var hasAnyField = false;
  Object.keys(SAVED_CHECKOUT_LIMITS).forEach(function (fieldKey) {
    record[fieldKey] = cleanSavedText(customer && customer[fieldKey], SAVED_CHECKOUT_LIMITS[fieldKey]);
    if (record[fieldKey] !== "") { hasAnyField = true; }
  });
  return hasAnyField && Number.isFinite(nowMs) ? { code: "SUCCESS_RECORD_BUILT", record: record } : { code: "ERROR_NOTHING_TO_SAVE" };
}

/* Reads a stored value back: bad shape, empty or older than the retention period counts as nothing saved. */
function readSavedCheckoutRecord(storedValue, nowMs) {
  if (!storedValue || typeof storedValue !== "object" || !Number.isFinite(storedValue.savedAtMs)) { return { code: "NO_SAVED_DATA" }; }
  if (nowMs - storedValue.savedAtMs > SAVED_CHECKOUT_RETENTION_DAYS * 86400000) { return { code: "SAVED_DATA_EXPIRED" }; }
  var customer = {};
  var hasAnyField = false;
  Object.keys(SAVED_CHECKOUT_LIMITS).forEach(function (fieldKey) {
    customer[fieldKey] = cleanSavedText(storedValue[fieldKey], SAVED_CHECKOUT_LIMITS[fieldKey]);
    if (customer[fieldKey] !== "") { hasAnyField = true; }
  });
  return hasAnyField ? { code: "SUCCESS_SAVED_DATA_READ", customer: customer } : { code: "NO_SAVED_DATA" };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { SAVED_CHECKOUT_RETENTION_DAYS: SAVED_CHECKOUT_RETENTION_DAYS, isCashPaymentMethod: isCashPaymentMethod,
    parseChangeForCents: parseChangeForCents, resolveChangeRequest: resolveChangeRequest, buildPixCopyOffer: buildPixCopyOffer,
    buildSavedCheckoutRecord: buildSavedCheckoutRecord, readSavedCheckoutRecord: readSavedCheckoutRecord };
}
