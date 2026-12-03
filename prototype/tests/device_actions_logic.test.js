"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { copyTextWithClipboardApi, buildTelephoneCallLink } = require("../src/device_actions_logic.js");

test("happy path: clipboard resolves, result is SUCCESS_TEXT_COPIED", async () => {
  const copiedTexts = [];
  const fakeClipboard = { writeText: (text) => { copiedTexts.push(text); return Promise.resolve(); } };
  const copyResult = await copyTextWithClipboardApi(fakeClipboard, "Pedido");
  assert.equal(copyResult.code, "SUCCESS_TEXT_COPIED");
  assert.deepEqual(copiedTexts, ["Pedido"]);
});

// 2026-12-02, bug: "Mensagem copiada." showed even when copying failed. Root cause: writeText returns a
// promise and its rejection escaped the synchronous try/catch.
test("bug copy toast lied: a rejected clipboard promise returns ERROR_CLIPBOARD_REJECTED", async () => {
  const rejectingClipboard = { writeText: () => Promise.reject(new Error("NotAllowedError")) };
  const copyResult = await copyTextWithClipboardApi(rejectingClipboard, "Pedido");
  assert.equal(copyResult.code, "ERROR_CLIPBOARD_REJECTED");
});

test("missing clipboard API or empty text never reports success", async () => {
  assert.equal((await copyTextWithClipboardApi(undefined, "Pedido")).code, "ERROR_CLIPBOARD_UNAVAILABLE");
  assert.equal((await copyTextWithClipboardApi({}, "Pedido")).code, "ERROR_CLIPBOARD_UNAVAILABLE");
  const throwingClipboard = { writeText: () => { throw new TypeError("sync failure"); } };
  assert.equal((await copyTextWithClipboardApi(throwingClipboard, "Pedido")).code, "ERROR_CLIPBOARD_REJECTED");
  assert.equal((await copyTextWithClipboardApi({ writeText: () => Promise.resolve() }, "")).code, "ERROR_EMPTY_TEXT");
});

test("telephone link: Brazilian landline with notes becomes tel:+55 digits", () => {
  const linkResult = buildTelephoneCallLink("(17) 3500-0001 (fictício)");
  assert.equal(linkResult.code, "SUCCESS_LINK_BUILT");
  assert.equal(linkResult.linkUrl, "tel:+551735000001");
  assert.equal(buildTelephoneCallLink("17 99123-4567").linkUrl, "tel:+5517991234567");
});

test("telephone link: missing or too short numbers are rejected", () => {
  assert.equal(buildTelephoneCallLink(null).code, "ERROR_INVALID_PHONE_NUMBER");
  assert.equal(buildTelephoneCallLink("ligue já").code, "ERROR_INVALID_PHONE_NUMBER");
  assert.equal(buildTelephoneCallLink("3500-0001").code, "ERROR_INVALID_PHONE_NUMBER");
});

// 2026-12-02, bug (found by the blind gate before commit): Shift+Tab from the sheet title let focus leave
// the product sheet. Root cause: the trap only checked "active is first item", and the focused title is not in the list.
test("bug focus left the sheet on Shift+Tab: pickFocusTrapTargetIndex wraps from outside-the-list too", () => {
  const { pickFocusTrapTargetIndex } = require("../src/device_actions_logic.js");
  assert.equal(pickFocusTrapTargetIndex(4, -1, true), 3);  // title focused (not in list), Shift+Tab -> last
  assert.equal(pickFocusTrapTargetIndex(4, 0, true), 3);   // first item, Shift+Tab -> last
  assert.equal(pickFocusTrapTargetIndex(4, 3, false), 0);  // last item, Tab -> first
  assert.equal(pickFocusTrapTargetIndex(4, -1, false), 0); // outside the list, Tab -> first
  assert.equal(pickFocusTrapTargetIndex(4, 1, false), -1); // middle: let the browser move focus
  assert.equal(pickFocusTrapTargetIndex(4, 2, true), -1);
  assert.equal(pickFocusTrapTargetIndex(0, -1, true), -1); // nothing focusable
});

// 2026-12-02, bug (found by the blind gate before commit): "Ligar" dialled the fictitious demo numbers,
// which may belong to real people. Root cause: demo numbers were turned into real tel: links.
test("bug demo call dialled a fictitious number: buildPharmacyCallAction returns a demo action for fictitious numbers", () => {
  const { buildPharmacyCallAction } = require("../src/device_actions_logic.js");
  assert.equal(buildPharmacyCallAction("(17) 3500-0001 (fictício)").code, "SUCCESS_DEMO_CALL");
  assert.equal(buildPharmacyCallAction("(17) 3500-0001 (ficticio)").code, "SUCCESS_DEMO_CALL");
  const realResult = buildPharmacyCallAction("(17) 3500-0001");
  assert.equal(realResult.code, "SUCCESS_LINK_BUILT");
  assert.equal(realResult.linkUrl, "tel:+551735000001");
  assert.equal(buildPharmacyCallAction("abc").code, "ERROR_INVALID_PHONE_NUMBER");
});
