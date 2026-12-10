"use strict";
/* Comércio varejista (Especificação Mestra v1.1, seção 4.5): catálogo sem estoque em tempo real, preço de referência,
   pergunta pelo WhatsApp, sem sacola e sem entrega prometida. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const L = require("../src/retail_catalog_logic.js");
const { DEMO_RETAIL_BUSINESSES } = require("../data/demo_retail_businesses_data.js");
const { DEMO_CATEGORIES } = require("../data/demo_city_data.js");
const readProjectFile = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8").replace(/\?v=[0-9a-f]+"/g, '"');

const BAZAR = DEMO_RETAIL_BUSINESSES[0];
const SHIRT = L.findCatalogProductBySlug(BAZAR, "camiseta-basica");
const FORBIDDEN_STOCK_WORDS = /dispon[ií]vel agora|\bem estoque|tem agora|pronta entrega/i;

test("preço: de referência só quando a loja informou; senão 'consultar preço'", () => {
  assert.deepEqual(L.describeRetailPrice({ referencePriceCents: 2990 }), { priceKind: "reference", priceText: "R$ 29,90", priceLabel: "preço de referência" });
  assert.equal(L.describeRetailPrice({ referencePriceCents: 1205 }).priceText, "R$ 12,05");
  ["", null, undefined, 0, -10, "29.90", 29.9].forEach((value) => assert.equal(L.describeRetailPrice({ referencePriceCents: value }).priceText, "consultar preço", String(value)));
  assert.equal(L.describeRetailPrice(null).priceKind, "ask");
});

test("disponibilidade: só o que o dono disse; nunca 'disponível agora' nem 'em estoque'", () => {
  assert.equal(L.describeRetailAvailability({ availabilityKind: "usually_has" }).availabilityKind, "usually_has");
  assert.equal(L.describeRetailAvailability({ availabilityKind: "on_order" }).availabilityKind, "on_order");
  assert.equal(L.describeRetailAvailability({ availabilityKind: "sold_out" }).availabilityKind, "sold_out");
  ["in_stock", "available_now", "", undefined, "unknown"].forEach((kind) => {
    assert.equal(L.describeRetailAvailability({ availabilityKind: kind }).availabilityText, "Confirme a disponibilidade com a loja antes de ir.", String(kind));
  });
  ["usually_has", "on_order", "sold_out", undefined].forEach((kind) => {
    assert.doesNotMatch(L.describeRetailAvailability({ availabilityKind: kind }).availabilityText, FORBIDDEN_STOCK_WORDS);
  });
  assert.match(L.describeRetailAvailability({ availabilityKind: "usually_has" }).availabilityText, /Confirme/, "mesmo quando costuma ter, pede para confirmar");
});

test("variações e data da lista: texto da linha e data conferida pela loja", () => {
  assert.equal(L.describeRetailVariations(SHIRT), "Tamanho: P, M, G, GG · Cor: Branca, Preta, Azul-marinho");
  assert.equal(L.describeRetailVariations({ variations: [] }), "");
  assert.equal(L.describeCatalogCheckedOn(BAZAR), "08/12/2026");
  assert.equal(L.describeCatalogCheckedOn({ catalogCheckedOn: "ontem" }), "");
});

test("pergunta: escolha em cada variação (só opções da lista), quantidade de 1 a 20 e nome", () => {
  const good = { chosenOptions: { Tamanho: "M", Cor: "Preta" }, quantity: "2", customerName: "Ana" };
  assert.equal(L.validateRetailQuestionInput(SHIRT, good).code, "SUCCESS_QUESTION_VALID");
  const noColor = L.validateRetailQuestionInput(SHIRT, Object.assign({}, good, { chosenOptions: { Tamanho: "M" } }));
  assert.deepEqual(noColor, { code: "ERROR_QUESTION_OPTION_MISSING", variationName: "Cor" });
  assert.equal(L.validateRetailQuestionInput(SHIRT, Object.assign({}, good, { chosenOptions: { Tamanho: "XXL", Cor: "Preta" } })).code, "ERROR_QUESTION_OPTION_MISSING", "opção fora da lista");
  ["0", "21", "1.5", "", "abc"].forEach((quantity) => {
    assert.equal(L.validateRetailQuestionInput(SHIRT, Object.assign({}, good, { quantity })).code, "ERROR_QUESTION_QUANTITY_INVALID", quantity);
  });
  assert.equal(L.validateRetailQuestionInput(SHIRT, Object.assign({}, good, { customerName: "   " })).code, "ERROR_QUESTION_NAME_MISSING");
  const pots = L.findCatalogProductBySlug(BAZAR, "kit-potes");
  assert.equal(L.validateRetailQuestionInput(pots, { quantity: 1, customerName: "Zé" }).code, "SUCCESS_QUESTION_VALID", "produto sem variação não pede escolha");
});

test("mensagem: é uma pergunta, não um pedido; sem total, entrega nem 'disponível'", () => {
  const result = L.buildRetailQuestionMessage(BAZAR, SHIRT, { chosenOptions: { Tamanho: "M", Cor: "Preta" }, quantity: 2, customerName: " Ana  Souza ", noteText: "manda foto" }, "Ibirá");
  assert.equal(result.code, "SUCCESS_MESSAGE_BUILT");
  assert.match(result.messageText, /^\*Pergunta pela Vitrine de Ibirá\*/);
  assert.match(result.messageText, /Produto: Camiseta básica de algodão \(vi R\$ 29,90 como preço de referência\)/);
  assert.match(result.messageText, /Tamanho: M\nCor: Preta\nQuantidade: 2/);
  assert.match(result.messageText, /Observações: manda foto/);
  assert.match(result.messageText, /Nome: Ana Souza/);
  assert.match(result.messageText, /Vocês têm\? Qual o valor hoje\?/);
  assert.doesNotMatch(result.messageText, /Total|Entrega|entregar|Pagamento/);
  assert.doesNotMatch(result.messageText, FORBIDDEN_STOCK_WORDS);
  const askPrice = L.buildRetailQuestionMessage(BAZAR, L.findCatalogProductBySlug(BAZAR, "vestido-de-malha"), { chosenOptions: { Tamanho: "G" }, quantity: 1, customerName: "Bia" }, "Ibirá");
  assert.match(askPrice.messageText, /preço a consultar/);
  assert.match(askPrice.messageText, /Dá para encomendar\?/);
  const soldOut = L.buildRetailQuestionMessage(BAZAR, L.findCatalogProductBySlug(BAZAR, "varal-de-chao"), { quantity: 1, customerName: "Bia" }, "Ibirá");
  assert.match(soldOut.messageText, /Vai chegar mais\?/);
  assert.equal(L.buildRetailQuestionMessage(BAZAR, null, { quantity: 1, customerName: "Bia" }, "Ibirá").code, "ERROR_PRODUCT_NOT_FOUND");
});

test("o Bazar da Neide é varejo: catálogo, sem cardápio, sem entrega nem retirada prometidas", () => {
  assert.ok(DEMO_CATEGORIES.some((category) => category.categorySlug === BAZAR.categorySlug && category.categoryKind === "retail"));
  assert.equal(BAZAR.menuSections, undefined);
  assert.equal(BAZAR.serviceSections, undefined);
  assert.equal(BAZAR.pharmacyProducts, undefined);
  assert.equal(BAZAR.deliveryAvailable, false);
  assert.equal(BAZAR.pickupAvailable, false);
  assert.ok(BAZAR.shoppingNote.length > 0);
  assert.doesNotMatch(BAZAR.shoppingNote, /entreg/i);
  const products = L.listCatalogProducts(BAZAR);
  assert.ok(products.length >= 6);
  assert.equal(new Set(products.map((product) => product.productSlug)).size, products.length, "slugs únicos");
  assert.ok(products.some((product) => L.describeRetailPrice(product).priceKind === "ask"), "a demo mostra pelo menos um 'consultar preço'");
  products.forEach((product) => (product.variations || []).forEach((variation) => assert.ok(variation.options.length > 0, product.productSlug)));
  assert.match(BAZAR.whatsappNumber, /^55\d{10,11}$/);
});

test("a página da loja de varejo não tem sacola, tem 'Perguntar' e avisa que não há estoque em tempo real", () => {
  const page = readProjectFile("src/screen_business_page.js");
  assert.match(page, /isRetailBusiness \? buildRetailCatalogHtml\(business\)/);
  assert.match(page, /isRetailBusiness \? "" : buildDesktopCartPanelHtml/);
  assert.match(page, /wireRetailPage\(screenRootElement, business\)/);
  const screen = readProjectFile("src/screen_retail_page.js");
  assert.match(screen, /Catálogo sem estoque em tempo real/);
  assert.match(screen, />Perguntar</);
  assert.doesNotMatch(screen, /addProductToCurrentCart|CURRENT_CART_STATE/, "não mexe na sacola");
  assert.doesNotMatch(screen, FORBIDDEN_STOCK_WORDS);
  assert.match(readProjectFile("src/app_router.js"), /DEMO_RETAIL_BUSINESSES/);
  assert.match(readProjectFile("src/owner_daily_state.js"), /DEMO_RETAIL_BUSINESSES/);
  const index = readProjectFile("index.html");
  ["data/demo_retail_businesses_data.js", "src/retail_catalog_logic.js", "src/screen_retail_page.js"].forEach((file) => assert.ok(index.includes(file), file));
});

test("a demonstração nunca manda a pergunta para o número fictício da loja", () => {
  const screen = readProjectFile("src/screen_retail_page.js");
  assert.doesNotMatch(screen, /business\.whatsappNumber/);
  assert.match(screen, /readStoredDemoWhatsappNumber/);
});
