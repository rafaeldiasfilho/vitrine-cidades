"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeDemoWhatsappNumber, buildDutyShareMessage, buildWhatsappShareLinkWithoutNumber } = require("../src/demo_share_logic.js");

test("demo number: Brazilian mobile typed with or without country code becomes 55 + digits", () => {
  assert.deepEqual(normalizeDemoWhatsappNumber("(17) 99123-4567"), { code: "SUCCESS_NUMBER_NORMALIZED", whatsappNumber: "5517991234567" });
  assert.equal(normalizeDemoWhatsappNumber("+55 17 99123-4567").whatsappNumber, "5517991234567");
  assert.equal(normalizeDemoWhatsappNumber("17 3500-0001").whatsappNumber, "551735000001");
});

test("demo number: empty, too short, too long or foreign-looking input is rejected", () => {
  ["", "   ", null, "99123-4567", "123456789012345", "abc"].forEach((badInput) => {
    assert.equal(normalizeDemoWhatsappNumber(badInput).code, "ERROR_INVALID_DEMO_NUMBER");
  });
});

test("duty share message names the pharmacy, address and end day, and marks demo data", () => {
  const shareText = buildDutyShareMessage({ pharmacyName: "Farmácia Central", addressLine: "Rua A, 1", periodEndLabel: "domingo", isDemo: true, appUrl: "https://exemplo.test/app" });
  assert.match(shareText, /Farmácia Central/);
  assert.match(shareText, /Rua A, 1/);
  assert.match(shareText, /até domingo/);
  assert.match(shareText, /demonstração/i);
  assert.match(shareText, /https:\/\/exemplo\.test\/app/);
  assert.doesNotMatch(buildDutyShareMessage({ pharmacyName: "X", addressLine: "Y", periodEndLabel: "sábado", isDemo: false, appUrl: "" }), /demonstração/i);
  assert.equal(buildDutyShareMessage(null), "");
});

test("share link without a number opens the contact picker with encoded text", () => {
  assert.deepEqual(buildWhatsappShareLinkWithoutNumber("Plantão\nhoje"), { code: "SUCCESS_LINK_BUILT", linkUrl: "https://wa.me/?text=Plant%C3%A3o%0Ahoje" });
  assert.equal(buildWhatsappShareLinkWithoutNumber("").code, "ERROR_EMPTY_MESSAGE");
  assert.equal(buildWhatsappShareLinkWithoutNumber("a\uD800").code, "ERROR_INVALID_MESSAGE_TEXT");
});

// 2026-12-02, bug (blind gate, package 3): the demo number check accepted (00) 00000-0000, an 11-digit number
// without the leading 9 and a US number. Root cause: only the digit count was checked.
test("bug demo number accepted invalid numbers: DDD 11-99, mobiles start with 9, landlines with 2-5", () => {
  ["(00) 00000-0000", "(17) 89123-4567", "+1 555 123 4567", "(17) 1500-0001", "(10) 99123-4567"].forEach((badInput) => {
    assert.equal(normalizeDemoWhatsappNumber(badInput).code, "ERROR_INVALID_DEMO_NUMBER", badInput);
  });
  assert.equal(normalizeDemoWhatsappNumber("(11) 98765-4321").code, "SUCCESS_NUMBER_NORMALIZED");
  assert.equal(normalizeDemoWhatsappNumber("(17) 3500-0001").code, "SUCCESS_NUMBER_NORMALIZED");
});

test("masked demo number shows only DDD and the last four digits", () => {
  const { maskDemoWhatsappNumber } = require("../src/demo_share_logic.js");
  assert.equal(maskDemoWhatsappNumber("5517991234567"), "(17) •••••-4567");
  assert.equal(maskDemoWhatsappNumber("551735000001"), "(17) ••••-0001");
  assert.equal(maskDemoWhatsappNumber("x"), "");
});

// 2026-12-03, bug (blind gate, package 4): served from localhost or a LAN address, the handout QR encoded an
// address a customer's phone cannot open. Root cause: every http(s) page address was trusted.
test("bug handout QR pointed to a local address: local and private hosts fall back to the public demo", () => {
  const { chooseHandoutAppUrl } = require("../src/demo_share_logic.js");
  const publicUrl = "https://exemplo.test/app/";
  assert.equal(chooseHandoutAppUrl({ protocol: "https:", hostname: "rafaeldiasfilho.github.io", origin: "https://rafaeldiasfilho.github.io", pathname: "/vitrine-cidades/prototype/" }, publicUrl),
    "https://rafaeldiasfilho.github.io/vitrine-cidades/prototype/");
  [["http:", "127.0.0.1"], ["http:", "localhost"], ["http:", "192.168.0.10"], ["http:", "10.0.0.5"], ["http:", "172.20.1.1"], ["file:", ""]].forEach(([protocol, hostname]) => {
    assert.equal(chooseHandoutAppUrl({ protocol, hostname, origin: protocol + "//" + hostname, pathname: "/" }, publicUrl), publicUrl, hostname || protocol);
  });
});

// 2026-12-04: a merchant's first ask is a link to send their store; the message carries name and link.
test("store share message has the store name and its https link, and refuses bad input", () => {
  const { buildStoreShareMessage } = require("../src/demo_share_logic.js");
  assert.equal(buildStoreShareMessage("Lanchonete do Trevo", "https://x.github.io/v/#/loja/trevo"),
    "Lanchonete do Trevo: cardápio e pedido pelo WhatsApp\nhttps://x.github.io/v/#/loja/trevo");
  assert.equal(buildStoreShareMessage("", "https://x/#/loja/a"), "");
  assert.equal(buildStoreShareMessage("Loja", "file:///tmp/index.html#/loja/a"), "");
});
