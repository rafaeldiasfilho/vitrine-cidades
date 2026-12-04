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
  assert.match(readProjectFile("src/screen_order_message.js"), /copyTextWithClipboardApi\(navigator\.clipboard/);
  for (const screenFile of ["src/screen_order_message.js", "src/screen_cart_checkout.js"]) {
    assert.doesNotMatch(readProjectFile(screenFile), /navigator\.clipboard\.writeText\(/, screenFile);
  }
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
  assert.match(readProjectFile("src/screen_cart_checkout.js"), /resolveDeliveryModeForBusiness\(SELECTED_DELIVERY_MODE, cartBusiness\)/);
});

test("bug business page crashed on a malformed turn: business page uses buildTodayHoursLabel", () => {
  const businessSource = readProjectFile("src/screen_business_page.js");
  assert.match(businessSource, /buildTodayHoursLabel\(business\.weeklyHours, new Date\(\)\)/);
  assert.doesNotMatch(businessSource, /turn\[0\] \+ " às "/);
});

test("cart screen re-checks open/closed every 30 s without redrawing", () => {
  assert.match(readProjectFile("src/screen_cart_checkout.js"), /setInterval\(function \(\) \{ applyOrderAvailability\(cartBusiness\); \}, 30000\)/);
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
  assert.match(orderMessageSource, /clearCurrentCartState\(\); storeDemoWhatsappNumber\(""\);/);
  assert.match(orderMessageSource, /maskDemoWhatsappNumber\(demoWhatsappNumber\)/);
});

test("duty share always marks the text as a demo", () => {
  assert.match(readProjectFile("src/screen_pharmacy_duty.js"), /isDemo: true/);
});

test("merchant panel builds sample orders from all available products", () => {
  assert.match(readProjectFile("src/screen_merchant_panel.js"), /pickSampleOrderProducts\(business, 2\)/);
});

// 2026-12-04, regra de receita (RDC 44/2009 e RDC 96/2008): a tela de busca não mostra remédio de receita
// nem a tag "exige receita"; quando algum foi ocultado, mostra um aviso neutro para falar com a farmácia.
test("prescription rule: search screen drops the prescription tag and explains hidden prescription products", () => {
  const searchSource = readProjectFile("src/screen_category_and_search.js");
  assert.doesNotMatch(searchSource, /tag-prescription/);
  assert.doesNotMatch(searchSource, /offer\.requiresPrescription/);
  assert.match(searchSource, /hiddenPrescriptionCount > 0/);
  assert.match(searchSource, /exigem receita não aparecem na busca/);
});

// 2026-12-04, regra de receita na página da farmácia: o preço de remédio de receita não aparece,
// senão dava para comparar abrindo duas farmácias. O item continua listado, sem preço.
test("prescription rule: pharmacy page lists prescription products without a price", () => {
  const pageSource = readProjectFile("src/screen_business_page.js");
  assert.match(pageSource, /if \(pharmacyProduct\.requiresPrescription\) \{/);
  assert.match(pageSource, /fale com a farmácia/);
});
