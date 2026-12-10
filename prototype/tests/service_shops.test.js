"use strict";
/* Lojas de serviços e beleza + seletor de cidade (Especificação Mestra v1.1, seções 4.1 e 4.5). */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const L = require("../src/service_request_logic.js");
const { DEMO_SERVICE_BUSINESSES } = require("../data/demo_service_businesses_data.js");
const { DEMO_CATEGORIES, DEMO_CITY, DEMO_CITY_OPTIONS } = require("../data/demo_city_data.js");
const readProjectFile = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8").replace(/\?v=[0-9a-f]+"/g, '"');

const STUDIO = DEMO_SERVICE_BUSINESSES[0];

test("preço: 'a partir de' só quando o profissional informou; senão 'sob orçamento'; duração só se informada", () => {
  assert.deepEqual(L.describeServicePrice({ startingPriceCents: 6000 }), { priceKind: "starting_at", priceText: "a partir de R$ 60,00" });
  assert.equal(L.describeServicePrice({ startingPriceCents: 3505 }).priceText, "a partir de R$ 35,05");
  ["", null, undefined, 0, -5, "60"].forEach((value) => assert.equal(L.describeServicePrice({ startingPriceCents: value }).priceText, "sob orçamento", String(value)));
  assert.equal(L.describeServicePrice(null).priceKind, "quote");
  assert.equal(L.describeServiceDuration({ durationMinutes: 40 }), "cerca de 40 min");
  assert.equal(L.describeServiceDuration({ durationMinutes: 60 }), "cerca de 1 h");
  assert.equal(L.describeServiceDuration({ durationMinutes: 150 }), "cerca de 2 h 30 min");
  assert.equal(L.describeServiceDuration({}), "", "nunca inventa duração");
});

test("pedido de horário: precisa de nome e de dia/horário; a mensagem diz que horário e valor final são combinados", () => {
  const service = L.findServiceBySlug(STUDIO, "corte-feminino");
  assert.equal(L.buildServiceRequestMessage(STUDIO, service, { preferredWhenText: "sexta" }, "Ibirá").code, "ERROR_REQUEST_NAME_MISSING");
  assert.equal(L.buildServiceRequestMessage(STUDIO, service, { customerName: "Ana" }, "Ibirá").code, "ERROR_REQUEST_WHEN_MISSING");
  assert.equal(L.buildServiceRequestMessage(STUDIO, null, { customerName: "Ana", preferredWhenText: "sexta" }, "Ibirá").code, "ERROR_SERVICE_NOT_FOUND");
  const result = L.buildServiceRequestMessage(STUDIO, service, { customerName: " Ana  Souza ", preferredWhenText: "sexta de manhã", noteText: "cabelo curto" }, "Ibirá");
  assert.equal(result.code, "SUCCESS_MESSAGE_BUILT");
  assert.match(result.messageText, /Pedido de horário pela Vitrine de Ibirá/);
  assert.match(result.messageText, /Serviço: Corte feminino \(a partir de R\$ 60,00, cerca de 1 h\)/);
  assert.match(result.messageText, /Dia e horário que prefiro: sexta de manhã/);
  assert.match(result.messageText, /Observações: cabelo curto/);
  assert.match(result.messageText, /Nome: Ana Souza/);
  assert.match(result.messageText, /Combinamos aqui o horário e o valor final/);
  assert.doesNotMatch(result.messageText, /Total|Entrega|Pagamento/, "não é um pedido de compra");
});

test("o Studio da Bia é uma loja de serviços: sem cardápio, sem entrega, sem retirada, com área de atendimento", () => {
  assert.ok(DEMO_CATEGORIES.some((category) => category.categorySlug === STUDIO.categorySlug && category.categoryKind === "services"));
  assert.equal(STUDIO.menuSections, undefined);
  assert.equal(STUDIO.pharmacyProducts, undefined);
  assert.equal(STUDIO.deliveryAvailable, false);
  assert.equal(STUDIO.pickupAvailable, false);
  assert.ok(STUDIO.serviceArea.length > 0);
  const services = L.listServicesOfBusiness(STUDIO);
  assert.ok(services.length >= 4);
  assert.equal(new Set(services.map((service) => service.serviceSlug)).size, services.length, "slugs únicos");
  assert.ok(services.some((service) => L.describeServicePrice(service).priceKind === "quote"), "há serviço sob orçamento");
  assert.ok(Object.values(STUDIO.weeklyHours).every((periods) => Array.isArray(periods)));
});

test("a página da loja de serviços não tem sacola nem botão de pedir comida, e tem 'Pedir horário'", () => {
  const page = readProjectFile("src/screen_business_page.js");
  assert.match(page, /isServiceBusiness \? buildServiceListHtml\(business\)/);
  assert.match(page, /isPharmacyBusiness \|\| isServiceBusiness (\|\| isRetailBusiness )?\? "" : buildDesktopCartPanelHtml/);
  assert.match(page, /if \(isServiceBusiness\) \{ wireServicePage\(screenRootElement, business\); \}/);
  const screen = readProjectFile("src/screen_service_page.js");
  assert.match(screen, /Pedir horário/);
  assert.doesNotMatch(screen, /addProductToCurrentCart|openProductSheet/);
  assert.match(screen, /não mostra horário livre nem cobra nada/);
  assert.match(readProjectFile("src/app_router.js"), /DEMO_FOOD_BUSINESSES\.concat\(DEMO_PHARMACIES, DEMO_SERVICE_BUSINESSES[,)]/);
  assert.match(readProjectFile("src/owner_daily_state.js"), /DEMO_SERVICE_BUSINESSES(, DEMO_RETAIL_BUSINESSES)?\]\.forEach/);
});

test("a demonstração nunca manda o pedido de horário para o número fictício do salão", () => {
  const screen = readProjectFile("src/screen_service_page.js");
  assert.doesNotMatch(screen, /business\.whatsappNumber/);
  assert.match(screen, /readStoredDemoWhatsappNumber\(\)/);
});

test("loja fechada: o aviso fala em pedir horário, não em montar pedido; farmácia não fala de cardápio", () => {
  const page = readProjectFile("src/screen_business_page.js");
  assert.match(readProjectFile("src/service_request_logic.js"), /pedir um horário; a resposta vem quando o comércio abrir/);
  assert.match(page, /describeServiceRequestKind\(business\)\.closedTail/);
  assert.match(page, /function closedNoticeTail\(business\)/);
});

test("seletor de cidade: começa em Ibirá, a cidade atual está na lista, e o início mostra o botão", () => {
  assert.equal(DEMO_CITY_OPTIONS[0].cityName, "Ibirá");
  assert.ok(DEMO_CITY_OPTIONS.some((option) => option.citySlug === DEMO_CITY.citySlug && option.isAvailable === true));
  assert.match(readProjectFile("src/screen_home.js"), /buildCitySelectorButtonHtml\(\)/);
  assert.match(readProjectFile("src/screen_home.js"), /wireCitySelector\(screenRootElement\)/);
  const index = readProjectFile("index.html");
  ["data/demo_service_businesses_data", "src/service_request_logic", "src/screen_service_page", "src/screen_city_selector"].forEach((name) => assert.ok(index.includes(name + ".js"), name));
  assert.ok(index.indexOf("src/service_request_logic.js") < index.indexOf("src/screen_service_page.js"));
  assert.ok(index.indexOf("src/screen_city_selector.js") < index.indexOf("src/screen_home.js"));
});
