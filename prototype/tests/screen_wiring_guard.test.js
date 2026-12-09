"use strict";
/* Closest automated check for the screen wiring of the 2026-12-02 package-1 bug fixes (V-027):
   the stack has no DOM test runner, so these text checks fail if a screen stops calling its helper. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

function readProjectFile(relativePath) { return fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8").replace(/\?v=[0-9a-f]+"/g, '"'); }

test("bug closed business accepted orders: checkout screen asks the hours helper on render and on click", () => {
  const checkoutSource = readProjectFile("src/screen_cart_checkout.js");
  assert.match(checkoutSource, /function readOrderAcceptance\(business\) \{\s*return checkBusinessAcceptsOrderNow\(/);
  const clickSource = checkoutSource.slice(checkoutSource.indexOf("function handleGenerateOrderClick"));
  assert.match(clickSource, /readOrderAcceptance\(cartEntry\.business\)/);
  assert.match(checkoutSource.slice(checkoutSource.indexOf("function buildCartStoreCardHtml")), /readOrderAcceptance\(business\)/);
  assert.match(checkoutSource, /openStoresCount === 0 \? " disabled" : ""/);
  assert.match(checkoutSource, /acceptsNowBySlug\[cartEntry\.business\.businessSlug\] = \{ accepts: orderAcceptance\.code === "SUCCESS_BUSINESS_ACCEPTS_ORDER"/);
});

test("bug copy toast lied: copy button uses the promise-aware helper, not a bare writeText", () => {
  assert.match(readProjectFile("src/screen_order_message.js"), /copyTextWithClipboardApi\(navigator\.clipboard/);
  for (const screenFile of ["src/screen_order_message.js", "src/screen_cart_checkout.js"]) {
    assert.doesNotMatch(readProjectFile(screenFile), /navigator\.clipboard\.writeText\(/, screenFile);
  }
});

test("bug payment preselected: checkout builds payment options from the placeholder helper", () => {
  assert.match(readProjectFile("src/screen_cart_checkout.js"), /buildPaymentOptionList\(business\.paymentMethods\)/);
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

test("bug stored cart trusted without checks: cart loading goes through validateStoredCartState", () => {
  assert.match(readProjectFile("src/cart_state.js"), /validateStoredCartState\(JSON\.parse\(storedText\)/);
});

test("bug malformed hash left a blank screen: router parses the hash with parseRouteFromHash", () => {
  const routerSource = readProjectFile("src/app_router.js");
  assert.match(routerSource, /parseRouteFromHash\(window\.location\.hash\)/);
  assert.doesNotMatch(routerSource, /decodeURIComponent\(/);
  const indexSource = readProjectFile("index.html");
  assert.ok(indexSource.indexOf('src="src/route_parsing_logic.js"') < indexSource.indexOf('src="src/app_router.js"'));
});

test("bug delivery mode carried over: checkout resolves the mode for the current business", () => {
  assert.match(readProjectFile("src/screen_cart_checkout.js"), /resolveDeliveryModeForBusiness\(savedChoice\.deliveryMode \|\| "delivery", business\)/);
});

test("bug business page crashed on a malformed turn: business page uses buildTodayHoursLabel", () => {
  const businessSource = readProjectFile("src/screen_business_page.js");
  assert.match(businessSource, /buildTodayHoursLabel\(business\.weeklyHours, new Date\(\)\)/);
  assert.doesNotMatch(businessSource, /turn\[0\] \+ " às "/);
});

test("cart screen re-checks open/closed every 30 s without redrawing", () => {
  assert.match(readProjectFile("src/screen_cart_checkout.js"), /setInterval\(function \(\) \{ applyOrderAvailability\(cartEntries\); \}, 30000\)/);
});

test("route change moves focus to the new heading; main has no aria-live", () => {
  assert.match(readProjectFile("src/app_router.js"), /routeChangeEvent\.type === "hashchange"\) \{ focusScreenHeading/);
  assert.doesNotMatch(readProjectFile("index.html"), /<main[^>]*aria-live/);
});

test("demo send never uses the fictitious business number; only the presenter's typed number", () => {
  const orderMessageSource = readProjectFile("src/screen_order_message.js");
  assert.doesNotMatch(orderMessageSource, /LAST_GENERATED_ORDER\.whatsappNumber/);
  assert.match(orderMessageSource, /normalizeDemoWhatsappNumber\(/);
  assert.match(orderMessageSource, /buildWhatsappShareLink\(demoWhatsappNumber, messageText\)/);
});

test("duty share adds the app link only for http(s) pages, never a local file path", () => {
  const dutySource = readProjectFile("src/screen_pharmacy_duty.js");
  assert.match(dutySource, /\/\^https\?:\$\/\.test\(window\.location\.protocol\)/);
  assert.match(dutySource, /appUrl: isWebPage \?/);
});

test("search marks the cheapest dish through annotateCheapestFoodMatches", () => {
  assert.match(readProjectFile("src/screen_category_and_search.js"), /annotateCheapestFoodMatches\(foodMatches\)/);
});

test("index.html loads the package 3 logic before the screens and the new screens before the router", () => {
  const indexSource = readProjectFile("index.html");
  const firstScreenAt = indexSource.indexOf('src="src/screen_');
  for (const logicFile of ["demo_share_logic", "merchant_demo_logic"]) {
    const logicAt = indexSource.indexOf('src="src/' + logicFile + '.js"');
    assert.ok(logicAt > 0 && logicAt < firstScreenAt, logicFile);
  }
  const routerAt = indexSource.indexOf('src="src/app_router.js"');
  for (const screenFile of ["screen_order_message", "screen_merchant_preview", "screen_merchant_panel"]) {
    const screenAt = indexSource.indexOf('src="src/' + screenFile + '.js"');
    assert.ok(screenAt > 0 && screenAt < routerAt, screenFile);
  }
});

test("demo number lives in sessionStorage only (next merchant never sees it) and is cleared on a new order", () => {
  const orderMessageSource = readProjectFile("src/screen_order_message.js");
  assert.doesNotMatch(orderMessageSource, /localStorage/);
  assert.match(orderMessageSource, /sessionStorage\.setItem\(DEMO_WHATSAPP_STORAGE_KEY/);
  /* With a bag of several stores the number is cleared when the person starts another order after sending them all. */
  assert.match(readProjectFile("src/screen_order_send.js"), /function resetCheckoutAfterSending\(\) \{[\s\S]*?storeDemoWhatsappNumber\(""\);/);
  assert.match(orderMessageSource, /maskDemoWhatsappNumber\(demoWhatsappNumber\)/);
});

test("duty share always marks the text as a demo", () => {
  assert.match(readProjectFile("src/screen_pharmacy_duty.js"), /isDemo: true/);
});

test("merchant panel builds sample orders from all available products", () => {
  assert.match(readProjectFile("src/screen_merchant_panel.js"), /pickSampleOrderProducts\(business, 2\)/);
});

/* 09/12, Especificação Mestra v1.1: the pharmacy page lists no product at all (directory only); the search logic
   keeps the prescription filter for the day a legal opinion allows a list. */
test("pharmacy screens list products through the prescription filter", () => {
  assert.doesNotMatch(readProjectFile("src/screen_business_page.js"), /listPublicPharmacyProducts\(/);
  assert.doesNotMatch(readProjectFile("src/screen_business_page.js"), /business\.pharmacyProducts\.map/);
  assert.match(readProjectFile("src/price_comparison_logic.js"), /listPublicPharmacyProducts\(pharmacyBusiness\)\.forEach/);
});

test("handout QR encodes the public app address, never a local file path or a local host", () => {
  const handoutSource = readProjectFile("src/screen_merchant_handout.js");
  assert.match(handoutSource, /chooseHandoutAppUrl\(window\.location, PUBLIC_DEMO_APP_URL\)/);
  assert.match(handoutSource, /buildQrCodeSvg\(encodeQrCodeMatrix\(appUrl\)/);
  const indexSource = readProjectFile("index.html");
  const firstScreenAt = indexSource.indexOf('src="src/screen_');
  ["qr_code_logic", "qr_code_matrix_logic"].forEach((logicFile) => {
    const logicAt = indexSource.indexOf('src="src/' + logicFile + '.js"');
    assert.ok(logicAt > 0 && logicAt < firstScreenAt, logicFile);
  });
  assert.ok(indexSource.indexOf('src="src/qr_code_logic.js"') < indexSource.indexOf('src="src/qr_code_matrix_logic.js"'));
  assert.ok(indexSource.indexOf('src="src/screen_merchant_handout.js"') < indexSource.indexOf('src="src/app_router.js"'));
});

// 2026-12-04, bug (review): the pharmacy quote button asked for a photo of the prescription by WhatsApp (health data).
test("bug prescription photo request: no screen asks the customer to send a prescription", () => {
  const sourceDirectory = path.join(__dirname, "../src");
  for (const sourceFile of fs.readdirSync(sourceDirectory)) {
    assert.doesNotMatch(fs.readFileSync(path.join(sourceDirectory, sourceFile), "utf8"), /foto da receita|enviar a receita|envie a receita/i, sourceFile);
  }
});

// 2026-12-04, gap (review, LGPD): the order form collected name and address with no notice of where they go.
test("bug order form without privacy notice: checkout shows the notice from the checkout helper", () => {
  assert.match(readProjectFile("src/screen_cart_checkout.js"), /buildOrderPrivacyNoticeText\(joinNamesInPortuguese\(receiverNames\), appStoresCount > 0\)/);
});
