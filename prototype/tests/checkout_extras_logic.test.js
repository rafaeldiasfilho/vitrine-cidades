"use strict";
/* Sacola completa (Especificação Mestra v1.1, seção 7): troco, chave Pix da loja, dados guardados no aparelho. */
const test = require("node:test");
const assert = require("node:assert/strict");
const extras = require("../src/checkout_extras_logic.js");

test("troco: aceita 50, 50,00, R$ 50,00 e 1.050,50; recusa texto solto e zero", () => {
  assert.equal(extras.parseChangeForCents("50"), 5000);
  assert.equal(extras.parseChangeForCents("50,00"), 5000);
  assert.equal(extras.parseChangeForCents("R$ 50,5"), 5050);
  assert.equal(extras.parseChangeForCents("1.050,50"), 105050);
  ["", "cinquenta", "0", "-5", "50,555", "1.05", null, 7].forEach((badValue) => assert.equal(extras.parseChangeForCents(badValue), null, String(badValue)));
});

test("troco: só vale em dinheiro; vazio ou valor igual ao total é sem troco; menor que o total é erro", () => {
  assert.equal(extras.resolveChangeRequest("Pix", "100", 4800).code, "SUCCESS_NO_CHANGE");
  assert.equal(extras.resolveChangeRequest("Dinheiro", "", 4800).changeForCents, null);
  assert.equal(extras.resolveChangeRequest("Dinheiro", "48,00", 4800).code, "SUCCESS_NO_CHANGE");
  const requested = extras.resolveChangeRequest("Dinheiro", "50", 4800);
  assert.deepEqual([requested.code, requested.changeForCents, requested.changeBackCents], ["SUCCESS_CHANGE_REQUESTED", 5000, 200]);
  assert.equal(extras.resolveChangeRequest("Dinheiro", "20", 4800).code, "ERROR_CHANGE_BELOW_TOTAL");
  assert.equal(extras.resolveChangeRequest("Dinheiro", "abc", 4800).code, "ERROR_INVALID_CHANGE_AMOUNT");
});

test("Pix: a chave só aparece se a loja cadastrou e confirmou, e se o cliente escolheu Pix", () => {
  const store = { pixKey: " pix@loja.example ", pixKeyConfirmedByStore: true };
  const offer = extras.buildPixCopyOffer(store, "Pix");
  assert.equal(offer.code, "SUCCESS_PIX_OFFER");
  assert.equal(offer.pixKey, "pix@loja.example");
  assert.match(offer.noteText, /por fora/);
  assert.equal(extras.buildPixCopyOffer(store, "Dinheiro").code, "NO_PIX_OFFER");
  assert.equal(extras.buildPixCopyOffer({ pixKey: "x@y.z" }, "Pix").code, "NO_PIX_OFFER");
  assert.equal(extras.buildPixCopyOffer({ pixKey: "x@y.z", pixKeyConfirmedByStore: false }, "Pix").code, "NO_PIX_OFFER");
  assert.equal(extras.buildPixCopyOffer({ pixKey: "  ", pixKeyConfirmedByStore: true }, "Pix").code, "NO_PIX_OFFER");
  assert.equal(extras.buildPixCopyOffer(null, "Pix").code, "NO_PIX_OFFER");
});

test("dados no aparelho: guarda só nome, endereço e ponto de referência, limpos e com limite", () => {
  const built = extras.buildSavedCheckoutRecord({ customerName: " Ana \n", deliveryAddressLine: "Rua A, 10", deliveryReferenceText: "perto da praça", orderNoteText: "sem cebola", paymentMethodName: "Pix" }, 1000);
  assert.equal(built.code, "SUCCESS_RECORD_BUILT");
  assert.deepEqual(Object.keys(built.record).sort(), ["customerName", "deliveryAddressLine", "deliveryReferenceText", "savedAtMs"]);
  assert.equal(built.record.customerName, "Ana");
  assert.equal(extras.buildSavedCheckoutRecord({ customerName: "x".repeat(500) }, 1).record.customerName.length, 80);
  assert.equal(extras.buildSavedCheckoutRecord({}, 1).code, "ERROR_NOTHING_TO_SAVE");
  assert.equal(extras.buildSavedCheckoutRecord({ customerName: "Ana" }, NaN).code, "ERROR_NOTHING_TO_SAVE");
});

test("dados no aparelho: leitura volta o que foi salvo, e some depois de 90 dias ou se estiver estragado", () => {
  const record = extras.buildSavedCheckoutRecord({ customerName: "Ana", deliveryAddressLine: "Rua A, 10" }, 0).record;
  const read = extras.readSavedCheckoutRecord(record, 86400000);
  assert.equal(read.code, "SUCCESS_SAVED_DATA_READ");
  assert.deepEqual(read.customer, { customerName: "Ana", deliveryAddressLine: "Rua A, 10", deliveryReferenceText: "" });
  assert.equal(extras.readSavedCheckoutRecord(record, 90 * 86400000).code, "SUCCESS_SAVED_DATA_READ");
  assert.equal(extras.readSavedCheckoutRecord(record, 91 * 86400000).code, "SAVED_DATA_EXPIRED");
  ["x", null, {}, { savedAtMs: "ontem", customerName: "Ana" }, { savedAtMs: 1 }].forEach((bad) => assert.equal(extras.readSavedCheckoutRecord(bad, 2).code === "SUCCESS_SAVED_DATA_READ", false));
});
