"use strict";
/* Screen wiring for the 2026-12-04 phone fixes. No DOM runner in this stack, so these text checks fail
   if a screen stops calling its helper; the behaviour itself was checked in a simulated iPhone. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

function readProjectFile(relativePath) { return fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8").replace(/\?v=[0-9a-f]+"/g, '"'); }

test("bug cart erased the form on quantity change: checkout fields are refilled from the draft and saved on input", () => {
  const checkoutSource = readProjectFile("src/screen_cart_checkout.js");
  for (const draftKey of ["customerName", "deliveryAddressLine", "deliveryReferenceText"]) {
    assert.match(checkoutSource, new RegExp("escapeHtmlText\\(CHECKOUT_DRAFT\\." + draftKey + "\\)"), draftKey);
  }
  /* 2026-12-10: "Para quando?" and the note moved into each store card and are refilled from that store's choices. */
  assert.match(checkoutSource, /escapeHtmlText\(storeChoice\.orderWhenText\)/);
  assert.match(checkoutSource, /escapeHtmlText\(storeChoice\.orderNoteText\)/);
  assert.match(checkoutSource, /pickDraftPaymentMethod\(\{ paymentMethodName: savedChoice\.paymentMethodName \|\| "" \}, business\.paymentMethods\)/);
  assert.match(checkoutSource, /CHECKOUT_DRAFT = updateCheckoutDraft\(/);
  const indexSource = readProjectFile("index.html");
  const draftLogicAt = indexSource.indexOf('src="src/checkout_draft_logic.js"');
  assert.ok(draftLogicAt > 0 && draftLogicAt < indexSource.indexOf('src="src/screen_'));
});

test("bug duty pharmacy showed closed at night: chips, open-now rail and store page use the duty-aware status", () => {
  assert.match(readProjectFile("src/app_router.js"), /applyDutyToOpenStatus\(openStatus, business\.businessSlug, DEMO_PHARMACY_DUTY_ROSTER/);
  assert.match(readProjectFile("src/screen_home.js"), /getBusinessOpenStatusNow\(business\)\.isOpenNow/);
  assert.match(readProjectFile("src/screen_business_page.js"), /var openStatus = getBusinessOpenStatusNow\(business\)/);
  assert.match(readProjectFile("src/app_router.js"), /function buildOpenStatusChipHtml\(business\) \{\n  var openStatus = getBusinessOpenStatusNow\(business\)/);
});

test("bug product sheet stayed open on back: the sheet has its own history entry and closes on popstate", () => {
  const businessSource = readProjectFile("src/screen_business_page.js");
  assert.match(businessSource, /history\.pushState\(\{ productSheetOpen: true \}/);
  assert.match(businessSource, /addEventListener\("popstate", handleSheetHistoryBack\)/);
  assert.match(businessSource, /removeEventListener\("popstate", handleSheetHistoryBack\)/);
});

test("bug iPhone zoomed into fields: text fields use at least 16px", () => {
  const baseSource = readProjectFile("styles/styles_base.css");
  const fieldRule = baseSource.slice(baseSource.indexOf(".field-input, .field-select, .field-textarea {"));
  const fontSize = Number(/font-size:\s*(\d+)px/.exec(fieldRule.slice(0, fieldRule.indexOf("}")))[1]);
  assert.ok(fontSize >= 16, "font-size " + fontSize);
  for (const cssFile of ["styles/styles_base.css", "styles/styles_screens.css"]) {
    for (const match of readProjectFile(cssFile).matchAll(/\.(?:field-input|field-select|field-textarea)[^{]*\{[^}]*font-size:\s*(\d+(?:\.\d+)?)px/g)) {
      assert.ok(Number(match[1]) >= 16, cssFile + ": " + match[0]);
    }
  }
});

test("bug R$ broke onto its own line in the price comparison: the price column never wraps", () => {
  assert.match(readProjectFile("styles/styles_screens.css"), /\.pharmacy-price-row > span:last-child \{[^}]*white-space: nowrap/);
});

test("cart: each store shows its closed notice at the top of its card, total and button live in the fixed footer", () => {
  const checkoutSource = readProjectFile("src/screen_cart_checkout.js");
  assert.ok(checkoutSource.indexOf('data-closed-notice="') < checkoutSource.indexOf('<div class="cart-store-items">'));
  const footerAt = checkoutSource.indexOf('class="checkout-footer"');
  assert.ok(footerAt > 0 && checkoutSource.indexOf('id="generate-order-button"', footerAt) > footerAt);
  assert.match(readProjectFile("styles/styles_screens.css"), /\.checkout-footer \{\s*position: sticky;/);
});
