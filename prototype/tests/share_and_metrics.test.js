"use strict";
/* Compartilhar produto e categoria; números do painel com definição (Especificação Mestra v1.1, 11.1 e 17.4). */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { parseRouteFromHash } = require("../src/route_parsing_logic.js");
const S = require("../src/plan_showcase_logic.js");
const D = require("../src/demo_share_logic.js");
const MD = require("../src/merchant_dashboard_logic.js");
const { DEMO_FOOD_BUSINESSES } = require("../data/demo_food_businesses_data.js");

const BASE = "https://example.github.io/vitrine/";

test("a link with a product has a third route piece; links without it parse exactly as before", () => {
  assert.deepEqual(parseRouteFromHash("#/loja/lanchonete-do-trevo"), { code: "SUCCESS_ROUTE_PARSED", routeName: "loja", routeParam: "lanchonete-do-trevo" });
  assert.deepEqual(parseRouteFromHash("#/loja/lanchonete-do-trevo/x-salada"), { code: "SUCCESS_ROUTE_PARSED", routeName: "loja", routeParam: "lanchonete-do-trevo", routeExtra: "x-salada" });
  assert.equal(parseRouteFromHash("#/loja/a/").routeExtra, undefined);
});

test("product and category links need https and clean slugs", () => {
  assert.equal(S.buildProductLinkUrl(BASE, "lanchonete-do-trevo-demo", "x-salada").linkUrl, BASE + "#/loja/lanchonete-do-trevo-demo/x-salada");
  assert.equal(S.buildProductLinkUrl(BASE, "lanchonete-do-trevo-demo", "../x").code, "ERROR_INVALID_SLUG");
  assert.equal(S.buildProductLinkUrl("file:///c/index.html", "a", "b").code, "ERROR_INVALID_BASE_URL");
  assert.equal(S.buildCategoryLinkUrl(BASE + "#/x", "lanchonetes").linkUrl, BASE + "#/categoria/lanchonetes");
  assert.equal(S.buildCategoryLinkUrl(BASE, "Lanchonetes!").code, "ERROR_INVALID_SLUG");
  assert.equal(S.buildCategoryLinkUrl("http://x.test/", "a").code, "ERROR_INVALID_BASE_URL");
});

test("share messages carry the link, no price, and are empty without a safe link", () => {
  const productMessage = D.buildProductShareMessage("X-salada", "Lanchonete do Trevo", BASE + "#/loja/a/b");
  assert.equal(productMessage, "X-salada no Lanchonete do Trevo: veja o produto e peça\n" + BASE + "#/loja/a/b");
  assert.doesNotMatch(productMessage, /R\$/);
  assert.equal(D.buildProductShareMessage("X", "Loja", "http://x.test"), "");
  assert.equal(D.buildProductShareMessage("", "Loja", BASE), "");
  assert.equal(D.buildCategoryShareMessage("Lanchonetes", "Ibirá", BASE + "#/categoria/lanchonetes"), "Lanchonetes em Ibirá: quem está aberto agora\n" + BASE + "#/categoria/lanchonetes");
  assert.equal(D.buildCategoryShareMessage("Lanchonetes", "Ibirá", "javascript:alert(1)"), "");
});

test("every demo product has a slug that makes a valid share link", () => {
  DEMO_FOOD_BUSINESSES.forEach((business) => business.menuSections.forEach((section) => section.products.forEach((product) => {
    assert.equal(S.buildProductLinkUrl(BASE, business.businessSlug, product.productSlug).code, "SUCCESS_LINK_BUILT", business.businessSlug + "/" + product.productSlug);
  })));
});

test("every owner number has name, definition, origin event and limitation, and access limits what is listed", () => {
  assert.ok(MD.OWNER_METRIC_DEFINITIONS.length >= 8);
  MD.OWNER_METRIC_DEFINITIONS.forEach((metric) => ["metricName", "definition", "originEvent", "limitation"].forEach((field) => assert.ok(metric[field].length > (field === "metricName" ? 3 : 10), metric.metricKey + " " + field)));
  /* 10/12: + meta da semana (todos), colunas de 7 dias (só Grátis), período anterior e 12 meses (Pro). */
  assert.equal(MD.listOwnerMetricDefinitions({ canSeeTrends: false, canSeeReports: false }).length, 5);
  assert.equal(MD.listOwnerMetricDefinitions({ canSeeTrends: true, canSeeReports: false }).length, 8);
  assert.equal(MD.listOwnerMetricDefinitions({ canSeeTrends: true, canSeeReports: true }).length, MD.OWNER_METRIC_DEFINITIONS.length - 1);
});

test("the definitions never call a click or an opened chat a sale or a sent order", () => {
  const text = JSON.stringify(MD.OWNER_METRIC_DEFINITIONS);
  assert.match(text, /WhatsApp aberto não quer dizer mensagem enviada/);
  assert.match(text, /não é dinheiro recebido pelo app/i);
  assert.doesNotMatch(text, /vendas? (de|do|feita)|viraram venda/i);
});

test("wiring: product sheet and category screen offer sharing, a shared link opens the product, the owner screen lists definitions", () => {
  const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
  assert.match(read("src/screen_business_page.js"), /buildProductShareLinkHtml\(business, menuProduct\)/);
  assert.match(read("src/screen_business_page.js"), /renderBusinessScreen\(screenRootElement, businessSlug, sharedProductSlug\)/);
  assert.match(read("src/screen_business_page.js"), /openProductSheet\(business, sharedProduct\)/);
  assert.match(read("src/app_router.js"), /renderBusinessScreen\(screenRootElement, routeParam, routeExtra\)/);
  assert.match(read("src/screen_category_and_search.js"), /buildCategoryShareHtml\(category\)/);
  assert.match(read("src/screen_owner_dashboard.js"), /buildOwnerMetricDefinitionsHtml\(access\)/);
  assert.match(read("src/screen_business_page.js"), /Array\.isArray\(business\.pharmacyProducts\) \? "" : '<div class="product-share-row">/);
});
