"use strict";
/* Closest automated check for the screen wiring of the 2026-12-02 package-1 bug fixes (V-027):
   the stack has no DOM test runner, so these text checks fail if a screen stops calling its helper. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

function readProjectFile(relativePath) { return fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8"); }

test("bug closed business accepted orders: checkout screen asks the hours helper on render and on click", () => {
  const checkoutSource = readProjectFile("src/screen_cart_checkout.js");
  assert.ok((checkoutSource.match(/checkBusinessAcceptsOrderNow\(/g) || []).length >= 2);
  assert.match(checkoutSource, /isOrderBlocked \? " disabled" : ""/);
});

test("bug copy toast lied: copy button uses the promise-aware helper, not a bare writeText", () => {
  const checkoutSource = readProjectFile("src/screen_cart_checkout.js");
  assert.match(checkoutSource, /copyTextWithClipboardApi\(navigator\.clipboard/);
  assert.doesNotMatch(checkoutSource, /navigator\.clipboard\.writeText\(/);
});

test("bug payment preselected: checkout builds payment options from the placeholder helper", () => {
  assert.match(readProjectFile("src/screen_cart_checkout.js"), /buildPaymentOptionList\(cartBusiness\.paymentMethods\)/);
});

test("bug focus left the sheet on Shift+Tab: product sheet uses the focus-trap helper", () => {
  assert.match(readProjectFile("src/screen_business_page.js"), /pickFocusTrapTargetIndex\(/);
});

test("bug demo call dialled a fictitious number: call buttons go through buildPharmacyCallAction", () => {
  for (const screenFile of ["src/screen_home.js", "src/screen_pharmacy_duty.js"]) {
    const screenSource = readProjectFile(screenFile);
    assert.match(screenSource, /buildPharmacyCallAction\(/, screenFile);
    assert.doesNotMatch(screenSource, /buildTelephoneCallLink\(/, screenFile);
  }
});

test("index.html loads every logic file before the screens that use it", () => {
  const indexSource = readProjectFile("index.html");
  const firstScreenAt = indexSource.indexOf('src="src/screen_');
  for (const logicFile of ["business_hours_logic", "pharmacy_duty_logic", "checkout_form_logic", "device_actions_logic"]) {
    const logicAt = indexSource.indexOf('src="src/' + logicFile + '.js"');
    assert.ok(logicAt > 0 && logicAt < firstScreenAt, logicFile);
  }
});
