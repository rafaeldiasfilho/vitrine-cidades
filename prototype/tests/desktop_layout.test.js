"use strict";
/* Computer layout (2026-12-04): pure rules of the order slip, plus text checks that the phone layout is untouched.
   The screens themselves were checked in Chromium at 1280/1440 px and in a simulated iPhone (tools/smoke_flow.js). */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  DESKTOP_LAYOUT_MIN_WIDTH_PX, DESKTOP_LAYOUT_MEDIA_QUERY, isDesktopLayoutWidth, buildSideCartSummary,
  buildItemAddedToastText, isMerchantRouteName
} = require("../src/desktop_layout_logic.js");

function readProjectFile(relativePath) { return fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8").replace(/\?v=[0-9a-f]+"/g, '"'); }

const CART_WITH_TWO_ITEMS = {
  items: [
    { businessSlug: "lanchonete-do-trevo-demo", productName: "X-tudo", unitPriceCents: 2500, quantity: 2, selectedAddons: [{ addonName: "bacon extra", priceCents: 400 }] },
    { businessSlug: "lanchonete-do-trevo-demo", productName: "Suco", unitPriceCents: 900, quantity: 1, selectedAddons: [] }
  ]
};

test("computer layout starts at 960 px; phones and narrow windows keep the phone layout", () => {
  assert.equal(DESKTOP_LAYOUT_MIN_WIDTH_PX, 960);
  assert.equal(DESKTOP_LAYOUT_MEDIA_QUERY, "(min-width: 960px)");
  assert.equal(isDesktopLayoutWidth(959), false);
  assert.equal(isDesktopLayoutWidth(960), true);
  assert.equal(isDesktopLayoutWidth(1440), true);
  assert.equal(isDesktopLayoutWidth(390), false);
  assert.equal(isDesktopLayoutWidth(NaN), false);
  assert.equal(isDesktopLayoutWidth("1440"), false);
});

test("order slip: empty cart asks to pick a product", () => {
  assert.equal(buildSideCartSummary({ businessSlug: null, items: [] }, "x").code, "SUCCESS_SIDE_CART_EMPTY");
  assert.equal(buildSideCartSummary(null, "x").code, "SUCCESS_SIDE_CART_EMPTY");
});

test("order slip: items of this store with add-ons, line totals and subtotal", () => {
  const summary = buildSideCartSummary(CART_WITH_TWO_ITEMS, "lanchonete-do-trevo-demo");
  assert.equal(summary.code, "SUCCESS_SIDE_CART_SAME_BUSINESS");
  assert.equal(summary.itemsCount, 3);
  assert.equal(summary.lines[0].totalCents, 5800);
  assert.equal(summary.lines[0].detailText, "com bacon extra");
  assert.equal(summary.lines[1].itemIndex, 1);
  assert.equal(summary.subtotalCents, 6700);
});

test("order slip: a cart from another store is named, never mixed into this one", () => {
  const summary = buildSideCartSummary(CART_WITH_TWO_ITEMS, "sushi-hana-demo");
  assert.equal(summary.code, "SUCCESS_SIDE_CART_OTHER_BUSINESS");
  assert.equal(summary.cartBusinessSlug, "lanchonete-do-trevo-demo");
  assert.deepEqual(summary.otherStores, [{ businessSlug: "lanchonete-do-trevo-demo", itemsCount: 3 }]);
});

// 2026-12-07: with one bag for several stores, the slip shows only this store's lines and names the others.
test("order slip: bag with two stores lists this store's lines and names the other store", () => {
  const mixedCart = { items: CART_WITH_TWO_ITEMS.items.concat([{ businessSlug: "sorveteria-geladinho-demo", productName: "Casquinha", unitPriceCents: 700, quantity: 2, selectedAddons: [] }]) };
  const summary = buildSideCartSummary(mixedCart, "sorveteria-geladinho-demo");
  assert.equal(summary.code, "SUCCESS_SIDE_CART_SAME_BUSINESS");
  assert.deepEqual(summary.lines.map((line) => [line.productName, line.itemIndex]), [["Casquinha", 2]]);
  assert.equal(summary.subtotalCents, 1400);
  assert.equal(summary.itemsCount, 2);
  assert.deepEqual(summary.otherStores, [{ businessSlug: "lanchonete-do-trevo-demo", itemsCount: 3 }]);
});

test("'Adicionado' toast points to the slip on a computer and to the bottom tab on a phone", () => {
  assert.match(buildItemAddedToastText(true), /ao lado do cardápio/);
  assert.match(buildItemAddedToastText(false), /aba de baixo/);
  for (const screenFile of ["src/screen_business_page.js", "src/screen_kaiten_showcase.js"]) {
    assert.match(readProjectFile(screenFile), /buildItemAddedToastText\(readIsDesktopLayout\(\)\)/, screenFile);
    assert.doesNotMatch(readProjectFile(screenFile), /"Adicionado\. O carrinho está na aba de baixo\."/, screenFile);
  }
});

test("merchant screens mark 'Para comerciantes' in the top bar", () => {
  ["planos", "seu-comercio", "painel", "divulgar", "dono", "administrador", "admin"].forEach((routeName) => assert.equal(isMerchantRouteName(routeName), true, routeName));
  ["", "loja", "carrinho"].forEach((routeName) => assert.equal(isMerchantRouteName(routeName), false, routeName));
});

test("desktop CSS: one media query with the same width as the logic, and nothing else that a phone would read", () => {
  const desktopCss = readProjectFile("styles/styles_desktop.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const mediaQueries = desktopCss.match(/@media[^{]+/g).map((query) => query.trim());
  mediaQueries.forEach((query) => assert.match(query, new RegExp("^@media \\(min-width: " + DESKTOP_LAYOUT_MIN_WIDTH_PX + "px\\)"), query));
  const outsideMedia = desktopCss.slice(0, desktopCss.indexOf("@media")).trim().split("}").filter(Boolean).map((rule) => rule.trim());
  assert.deepEqual(outsideMedia, [
    ".desktop-only, .desktop-cart-panel { display: none;",
    ".checkout-layout, .checkout-main, .checkout-side, .business-layout { display: contents;"
  ]);
});

test("bug guard: on a phone the checkout footer still sticks above the bottom bar (wrappers are display: contents)", () => {
  const checkoutSource = readProjectFile("src/screen_cart_checkout.js");
  const sideAt = checkoutSource.indexOf("'<div class=\"checkout-side\">'");
  assert.ok(sideAt > 0 && checkoutSource.indexOf('<div class="checkout-footer" id="checkout-footer">', sideAt) > sideAt);
  assert.match(readProjectFile("styles/styles_screens.css"), /\.checkout-footer \{\n  position: sticky; bottom: var\(--nav-height, 0px\)/);
});

test("store page and cart badge keep the slip in step with the cart", () => {
  const businessSource = readProjectFile("src/screen_business_page.js");
  assert.match(businessSource, /buildDesktopCartPanelHtml\(business\)/);
  assert.match(businessSource, /wireDesktopCartPanel\(screenRootElement\)/);
  assert.match(readProjectFile("src/app_router.js"), /if \(typeof refreshDesktopCartPanel === "function"\) \{ refreshDesktopCartPanel\(\); \}/);
  assert.match(readProjectFile("src/app_router.js"), /screenRootElement\.setAttribute\("data-route-name"/);
});

test("index.html loads the desktop pieces in order and the top bar has brand, search and merchant link", () => {
  const indexSource = readProjectFile("index.html");
  assert.ok(indexSource.indexOf('href="styles/styles_desktop.css"') > indexSource.indexOf('href="styles/styles_motion.css"'));
  const logicAt = indexSource.indexOf('src="src/desktop_layout_logic.js"');
  assert.ok(logicAt > indexSource.indexOf('src="src/cart_logic.js"') && logicAt < indexSource.indexOf('src="src/screen_'));
  assert.ok(indexSource.indexOf('src="src/screen_desktop_cart_panel.js"') > 0);
  for (const piece of ['id="nav-brand-link"', 'id="nav-search-form"', 'role="search"', 'class="nav-merchant-link desktop-only"']) {
    assert.ok(indexSource.includes(piece), piece);
  }
});

test("bug top bar and slip vanished while the product window was open: body keeps overflow visible on a computer", () => {
  const desktopCss = readProjectFile("styles/styles_desktop.css");
  assert.match(desktopCss, /body\.sheet-open \{ overflow: visible; overflow-x: clip; \}\n  body\.sheet-open \.phone-screen \{ overflow: visible; \}/);
  assert.match(readProjectFile("styles/styles_base.css"), /html:has\(body\.sheet-open\) \{ overflow: hidden; \}/);
});

test("screen change cross-fades only on a computer, with motion allowed, the API present and a real hash change", () => {
  const { shouldUseScreenTransition } = require("../src/desktop_layout_logic.js");
  const allowed = { isDesktopLayout: true, prefersReducedMotion: false, hasViewTransitionApi: true, isHashChange: true };
  assert.equal(shouldUseScreenTransition(allowed), true);
  for (const blockedKey of ["isDesktopLayout", "hasViewTransitionApi", "isHashChange"]) {
    assert.equal(shouldUseScreenTransition({ ...allowed, [blockedKey]: false }), false, blockedKey);
  }
  assert.equal(shouldUseScreenTransition({ ...allowed, prefersReducedMotion: true }), false);
  assert.equal(shouldUseScreenTransition(undefined), false);
  const routerSource = readProjectFile("src/app_router.js");
  assert.match(routerSource, /document\.startViewTransition\(function \(\) \{ renderCurrentRoute\(hashChangeEvent\); \}\)/);
  /* bug guard: a quick second click skipped the first transition and left an unhandled rejection on the page */
  assert.match(routerSource, /screenTransition\.ready, screenTransition\.finished, screenTransition\.updateCallbackDone/);
  const desktopCss = readProjectFile("styles/styles_desktop.css");
  assert.match(desktopCss, /@media \(min-width: 960px\) and \(prefers-reduced-motion: no-preference\) \{\n  #screen-root \{ view-transition-name: screen; \}/);
});

test("computer footer: town name filled from the data, both link columns, and hidden on phones", () => {
  const indexSource = readProjectFile("index.html");
  assert.match(indexSource, /<footer class="site-footer desktop-only"/);
  assert.equal((indexSource.match(/data-city-wordmark/g) || []).length, 2);
  for (const routeHref of ['href="#/buscar"', 'href="#/farmacias"', 'href="#/planos"', 'href="#/divulgar"']) {
    assert.ok(indexSource.slice(indexSource.indexOf('<footer class="site-footer')).includes(routeHref), routeHref);
  }
  assert.match(readProjectFile("src/app_router.js"), /querySelectorAll\("\[data-city-wordmark\]"\)/);
});
