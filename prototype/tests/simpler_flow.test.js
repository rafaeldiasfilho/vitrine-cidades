"use strict";
/* 12/12, Rafael: "deixar mais simples e direto, sem se perder" + "não gostei do efeito destaques da vitrine".
   Guards for the simpler flow: store page goes straight to the menu, "Ver sacola" bar, "Destaques da casa" in place of the
   wooden shelf, a home without the same shops three times, a short privacy line in the bag. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { buildCartBarView, CART_BAR_ROUTE_NAMES } = require("../src/desktop_layout_logic.js");

const read = (relativePath) => fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8");

test("'Ver sacola' bar: only on a phone, with something in the bag, while browsing", () => {
  assert.deepEqual(buildCartBarView("loja", 1, 1200, false), { code: "SUCCESS_CART_BAR_SHOWN", isVisible: true, labelText: "Ver sacola · 1 item", totalCents: 1200 });
  assert.equal(buildCartBarView("inicio", 3, 4500, false).labelText, "Ver sacola · 3 itens");
  assert.equal(buildCartBarView("", 2, 100, false).isVisible, true, "the home has no route name");
  assert.equal(buildCartBarView("loja", 0, 0, false).isVisible, false, "empty bag");
  assert.equal(buildCartBarView("loja", 2, 900, true).isVisible, false, "computer: the slip beside the menu does it");
  ["carrinho", "enviar", "pedido-gerado", "pedido", "dono", "painel", "aparencia"].forEach((routeName) => {
    assert.equal(buildCartBarView(routeName, 2, 900, false).isVisible, false, routeName);
  });
  assert.equal(buildCartBarView("loja", "abc", null, false).isVisible, false, "bad count shows nothing");
  assert.equal(buildCartBarView("loja", 1, -50, false).totalCents, 0);
  assert.deepEqual(CART_BAR_ROUTE_NAMES, ["inicio", "categoria", "loja", "buscar"]);
});

test("the bar is in the page, refreshed with the cart badge, under the nav and above the page", () => {
  assert.match(read("index.html"), /<a class="cart-bar" id="cart-bar" href="#\/carrinho" hidden>/);
  assert.match(read("src/app_router.js"), /refreshDesktopCartPanel\(\); \}\n  refreshCartBar\(\);/);
  const css = read("styles/styles_screens.css");
  assert.match(css, /\.cart-bar \{ position: fixed;[^}]*z-index: 29;/);
  assert.match(css, /\.bottom-navigation \{ position: sticky; z-index: 30; \}/);
  assert.match(css, /body\.has-cart-bar #screen-root \{ padding-bottom: 72px; \}/, "the bar never hides the last product");
  assert.match(read("src/screen_business_page.js"), /if \(addedToastText\) \{ showToastMessage\(addedToastText\); \} else \{ popCartBar\(\); \}/);
});

test("store page: the menu comes right after the shop's basics; the rest waits in 'Sobre a loja' after the menu", () => {
  const page = read("src/screen_business_page.js");
  const headStart = page.indexOf("function buildBusinessHeadHtml");
  const head = page.slice(headStart, page.indexOf("\n}\n", headStart));
  ["buildStorePromiseSealHtml(", "buildStoreShareButtonHtml(", "buildProfileBadgeHtml("].forEach((call) => assert.ok(!head.includes(call), call + " left the top"));
  const about = page.slice(page.indexOf("function buildStoreAboutHtml"), page.indexOf("function closedNoticeTail"));
  ["buildStorePromiseSealHtml(business)", "buildProfileBadgeHtml(business)", "buildStoreTrustHtml(business)", "buildStoreShareButtonHtml(business)",
    "buildPlanDemoBandHtml(business)", "buildPlanToolsHtml(business)"].forEach((call) => assert.ok(about.includes(call), call));
  assert.match(about, /<details class="store-about"><summary class="store-about-summary">' \+ aboutTitle \+ '<\/summary>/);
  assert.match(about, /Array\.isArray\(business\.pharmacyProducts\) \? "Mais dados da farmácia" : "Sobre a loja"/, "no two 'Sobre' in a row on a pharmacy");
  assert.match(page, /buildMenuSectionsHtml\(business\) \+ buildStoreAboutHtml\(business\)/, "after the menu");
  assert.ok(page.indexOf("buildPlanShowcasesHtml(business)") < page.indexOf("buildMenuSectionsHtml(business) + buildStoreAboutHtml"));
  const showcases = read("src/screen_plan_showcases.js");
  const plan = showcases.slice(showcases.indexOf("function buildPlanShowcasesHtml"), showcases.indexOf("function wireShelfShowcase"));
  assert.doesNotMatch(plan, /buildPlanDemoBandHtml|buildPlanToolsHtml/, "plan note and tools are not above the menu any more");
});

test("'Destaques da casa' replaces the wooden shelf: at most 3 plain cards, no planks, no glass, no motion", () => {
  global.escapeHtmlText = (text) => String(text);
  global.formatPriceCentsAsBRL = (cents) => "R$ " + (cents / 100).toFixed(2).replace(".", ",");
  global.resolveProductAd = () => ({});
  const { listShowcaseProducts } = require("../src/plan_showcase_logic.js");
  global.listShowcaseProducts = listShowcaseProducts;
  const source = read("src/screen_plan_showcases.js");
  const shelfStart = source.indexOf("var MOST_ORDERED_LIMIT");
  // eslint-disable-next-line no-new-func
  const build = new Function("buildProductAdPictureHtml", source.slice(source.indexOf("function buildShelfPictureHtml"), source.indexOf("/* Date decoration")) +
    "; return buildShelfShowcaseHtml;")(() => "");
  assert.ok(shelfStart > 0);
  const product = (slug, extra) => Object.assign({ productSlug: slug, productName: slug, priceCents: 1000, productEmoji: "🍣", inShowcase: true }, extra);
  const business = { menuSections: [{ products: [product("a"), product("b"), product("c"), product("d"), product("e", { soldOut: true })] }] };
  const html = build(business);
  assert.equal((html.match(/class="most-ordered-card"/g) || []).length, 3, "eight in Sushi Hana before, three now");
  assert.match(html, /<h2 class="section-heading" id="most-ordered-title">Destaques da casa<\/h2>/);
  assert.doesNotMatch(html, /shelf-plank|shelf-glass-shine|Destaques da vitrine|rotate/);
  assert.equal(build({ menuSections: [{ products: [product("a")] }] }), "", "one product is not a list");
  const css = read("styles/styles_showcases.css") + read("styles/styles_motion.css");
  assert.doesNotMatch(css, /shelf-plank|shelf-glass-shine|shelf-settle|shelf-shine/);
});

test("home: search on top, one list of shops open now, plantão in one line, one way in for shop owners", () => {
  const home = read("src/screen_home.js");
  assert.match(home, /<a class="home-search-link" href="#\/buscar">/);
  assert.doesNotMatch(home, /Destaques da cidade|open-now-rail|attachClotheslineSway|buildCityMomentsHtml\(|buildCityPicksHtml\(/);
  assert.match(home, /'<h2 class="section-heading">Abertos agora<\/h2>' \+ buildStorefrontStreetHtml\(openBusinesses\)/);
  assert.match(home, /getBusinessOpenStatusNow\(business\)\.isOpenNow/, "duty pharmacies still count as open at night");
  assert.equal((home.match(/class="ghost-button/g) || []).length, 1, "five merchant buttons became one");
  assert.doesNotMatch(home.slice(home.indexOf("function buildDutyBannerHtml"), home.indexOf("function buildCategoryGridHtml")), /escala atualizada|toque para ver a semana/);
});

test("bag: the LGPD notice is one line with 'Saiba mais', and the full notice is still there", () => {
  const cart = read("src/screen_cart_checkout.js");
  assert.match(cart, /<details class="privacy-notice-text"><summary>Seus dados vão só para a loja, para este pedido\. <span class="privacy-more">Saiba mais<\/span><\/summary>/);
  assert.match(cart, /buildOrderPrivacyNoticeText\(joinNamesInPortuguese\(receiverNames\), appStoresCount > 0\)/);
});

test("bug 12/12 (Dona Lurdes): bar and bag agree on the total, and both 'Total das N lojas' count the open shops", () => {
  const router = read("src/app_router.js");
  assert.match(router, /calculateBagGrandTotalCents\(readCartBusinesses\(\)\)/, "the bar uses the bag's own total");
  const cart = read("src/screen_cart_checkout.js");
  assert.equal((cart.match(/<span>' \+ buildBagTotalLabel\(cartEntries\) \+ "<\/span>/g) || []).length, 2, "footer and summary share one label");
  assert.doesNotMatch(cart, /"Total das " \+ cartEntries\.length/);
  const labelSource = cart.slice(cart.indexOf("function buildBagTotalLabel"), cart.indexOf("function calculateBagGrandTotalCents"));
  const buildLabel = new Function("countOpenCartStores", labelSource + "; return buildBagTotalLabel;");
  assert.equal(buildLabel(() => 2)([1, 2, 3]), "Total das 2 lojas", "3 shops in the bag, 1 closed");
  assert.equal(buildLabel(() => 1)([1, 2]), "Total");
});

test("bug 12/12 (Dona Lurdes): 'Planos' no longer promises the wooden shelf", () => {
  const { describeStoreEffectPlanLines } = require("../src/store_effect_plan_logic.js");
  const source = read("src/store_effect_plan_logic.js");
  assert.doesNotMatch(source, /prateleira de destaques|Sem extras: prateleira/);
  assert.match(source, /destaques da casa, vídeo do prato/);
  assert.ok(describeStoreEffectPlanLines === undefined || typeof describeStoreEffectPlanLines === "function");
});

test("bug 12/12 (Dona Lurdes): on a computer the city button does not stretch like a search box", () => {
  assert.match(read("styles/styles_desktop.css"), /\.city-selector-button \{ justify-self: start; \}/);
});

test("12/12 (Rafael): the owner's picks are called 'Destaques da casa', never 'Mais pedidos' (the app counts no orders)", () => {
  const files = ["src/screen_plan_showcases.js", "src/plan_showcase_logic.js", "src/store_effect_logic.js", "src/store_effect_plan_logic.js"].map(read).join("\n");
  assert.doesNotMatch(files, /Mais pedidos|mais pedidos, vídeo/);
  assert.match(read("src/store_effect_logic.js"), /effectLabel: "Destaques da casa"/);
});
