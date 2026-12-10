"use strict";
/* Oficinas e técnicos (Especificação Mestra v1.1, seção 4.5): especialidades, pedir orçamento pelo WhatsApp sem prometer
   valor nem prazo, fotos de trabalhos só quando autorizadas, sem cardápio nem sacola, nunca o número fictício da oficina. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const L = require("../src/service_request_logic.js");
const { DEMO_SERVICE_BUSINESSES } = require("../data/demo_service_businesses_data.js");
const { DEMO_CATEGORIES } = require("../data/demo_city_data.js");
const readProjectFile = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8").replace(/\?v=[0-9a-f]+"/g, '"');

const GARAGE = DEMO_SERVICE_BUSINESSES.find((business) => business.businessSlug === "mecanica-do-toninho-demo");
const STUDIO = DEMO_SERVICE_BUSINESSES.find((business) => business.businessSlug === "studio-da-bia-demo");

test("a oficina pede orçamento; o salão continua pedindo horário (padrão)", () => {
  assert.equal(L.readServiceRequestKind(GARAGE), "quote");
  assert.equal(L.readServiceRequestKind(STUDIO), "appointment");
  assert.equal(L.readServiceRequestKind({}), "appointment");
  assert.equal(L.readServiceRequestKind({ serviceRequestKind: "orçamento?" }), "appointment", "valor desconhecido não vira orçamento");
  assert.equal(L.describeServiceRequestKind(GARAGE).buttonLabel, "Pedir orçamento");
  assert.equal(L.describeServiceRequestKind(GARAGE).listLabel, "orçamento pelo WhatsApp");
  assert.equal(L.describeServiceRequestKind(STUDIO).buttonLabel, "Pedir horário");
});

test("pedido de orçamento: precisa de nome e do que está acontecendo; veículo e quando levar são opcionais", () => {
  const brakes = L.findServiceBySlug(GARAGE, "pastilhas-de-freio");
  assert.equal(L.buildQuoteRequestMessage(GARAGE, brakes, { problemText: "chia" }, "Ibirá").code, "ERROR_REQUEST_NAME_MISSING");
  assert.equal(L.buildQuoteRequestMessage(GARAGE, brakes, { customerName: "Ana", problemText: "   " }, "Ibirá").code, "ERROR_REQUEST_PROBLEM_MISSING");
  assert.equal(L.buildQuoteRequestMessage(GARAGE, null, { customerName: "Ana", problemText: "chia" }, "Ibirá").code, "ERROR_SERVICE_NOT_FOUND");
  const minimal = L.buildQuoteRequestMessage(GARAGE, brakes, { customerName: "Ana", problemText: "chia quando freia" }, "Ibirá");
  assert.equal(minimal.code, "SUCCESS_MESSAGE_BUILT");
  assert.doesNotMatch(minimal.messageText, /Veículo:|Quando posso levar/, "campo vazio não vira linha");
  const full = L.buildServiceShopMessage(GARAGE, brakes, { customerName: " Ana ", problemText: "chia  quando freia", itemText: "Gol 2012", preferredWhenText: "segunda cedo" }, "Ibirá");
  assert.match(full.messageText, /^\*Pedido de orçamento pela Vitrine de Ibirá\*/);
  assert.match(full.messageText, /Serviço: Pastilhas de freio \(a partir de R\$ 120,00\)/);
  assert.match(full.messageText, /Veículo: Gol 2012/);
  assert.match(full.messageText, /O que está acontecendo: chia quando freia/);
  assert.match(full.messageText, /Quando posso levar: segunda cedo/);
  assert.match(full.messageText, /Nome: Ana\n/);
  assert.match(full.messageText, /o valor e o prazo só saem depois que vocês olharem/);
});

test("a mensagem de orçamento nunca promete valor final, prazo ou pagamento", () => {
  L.listServicesOfBusiness(GARAGE).forEach((service) => {
    const text = L.buildQuoteRequestMessage(GARAGE, service, { customerName: "Ana", problemText: "barulho" }, "Ibirá").messageText;
    assert.doesNotMatch(text, /Total|Entrega|Pagamento|fica pronto|garantid|prazo de \d|em \d+ (dias|horas)/i, service.serviceSlug);
    assert.match(text, /\((a partir de R\$ \d+,\d{2}|sob orçamento)\)/, service.serviceSlug);
  });
});

test("o buildServiceShopMessage do salão continua pedindo horário (sem regressão)", () => {
  const cut = L.findServiceBySlug(STUDIO, "corte-feminino");
  const text = L.buildServiceShopMessage(STUDIO, cut, { customerName: "Ana", preferredWhenText: "sexta" }, "Ibirá").messageText;
  assert.match(text, /Pedido de horário/);
  assert.equal(L.buildServiceShopMessage(STUDIO, cut, { customerName: "Ana", problemText: "x" }, "Ibirá").code, "ERROR_REQUEST_WHEN_MISSING");
});

test("fotos de trabalhos: só as autorizadas pelo dono, com arquivo local e legenda; no máximo 8", () => {
  const photos = L.listAuthorizedWorkPhotos(GARAGE);
  assert.ok(photos.length >= 3);
  assert.ok(photos.every((photo) => photo.ownerAuthorized === true));
  assert.ok(GARAGE.workPhotos.some((photo) => photo.ownerAuthorized !== true), "a demo tem uma foto sem autorização para provar o filtro");
  assert.ok(!photos.some((photo) => photo.photoSlug === "cliente-sem-ok"));
  photos.forEach((photo) => assert.ok(fs.existsSync(path.join(__dirname, "..", photo.src)), photo.src));
  assert.deepEqual(L.listAuthorizedWorkPhotos({ workPhotos: [
    { photoSlug: "a", src: "https://exemplo.com/a.jpg", caption: "fora", ownerAuthorized: true },
    { photoSlug: "b", src: "assets/b.svg", caption: "", ownerAuthorized: true },
    { photoSlug: "c", src: "assets/c.svg", caption: "ok", ownerAuthorized: "sim" }
  ] }), [], "link externo, sem legenda ou autorização que não é true ficam de fora");
  const many = Array.from({ length: 12 }, (_, index) => ({ photoSlug: "p" + index, src: "assets/p.svg", caption: "x", ownerAuthorized: true }));
  assert.equal(L.listAuthorizedWorkPhotos({ workPhotos: many }).length, L.WORK_PHOTOS_MAX);
  assert.deepEqual(L.listAuthorizedWorkPhotos(STUDIO), [], "salão sem fotos não mostra galeria");
});

test("a oficina é uma loja de serviços: categoria própria, sem cardápio, sem entrega, com área, especialidades e instruções", () => {
  assert.ok(DEMO_CATEGORIES.some((category) => category.categorySlug === GARAGE.categorySlug && category.categoryKind === "services"));
  assert.equal(GARAGE.menuSections, undefined);
  assert.equal(GARAGE.deliveryAvailable, false);
  assert.equal(GARAGE.pickupAvailable, false);
  assert.ok(GARAGE.serviceArea.length > 0);
  assert.ok(L.listBusinessSpecialties(GARAGE).length >= 3);
  assert.ok(GARAGE.quoteInstructions.length > 20);
  assert.equal(L.readQuoteItemLabel(GARAGE), "Veículo");
  assert.equal(L.readQuoteItemLabel({}), "Aparelho ou veículo");
  const services = L.listServicesOfBusiness(GARAGE);
  assert.equal(new Set(services.map((service) => service.serviceSlug)).size, services.length, "slugs únicos");
  assert.ok(services.some((service) => L.describeServicePrice(service).priceKind === "quote"));
  assert.ok(services.some((service) => L.describeServicePrice(service).priceKind === "starting_at"));
  assert.match(GARAGE.whatsappNumber, /^55\d+$/);
  assert.match(GARAGE.addressLine, /fictício/);
  assert.match(GARAGE.phoneLine, /fictício/);
});

test("a tela da oficina: botão do tipo da loja, galeria, rodapé sem promessa e nunca o número fictício", () => {
  const screen = readProjectFile("src/screen_service_page.js");
  assert.match(screen, /describeServiceRequestKind\(business\)/);
  assert.match(screen, /buildServiceShopMessage\(business, service/);
  assert.match(screen, /listAuthorizedWorkPhotos\(business\)/);
  assert.match(screen, /Trabalhos feitos/);
  assert.match(screen, /não promete preço nem prazo/);
  assert.match(screen, /desenhos no lugar das fotos/);
  assert.doesNotMatch(screen, /business\.whatsappNumber/);
  assert.doesNotMatch(screen, /addProductToCurrentCart|openProductSheet/);
  assert.match(readProjectFile("src/app_router.js"), /describeServiceRequestKind\(business\)\.listLabel/);
  assert.match(readProjectFile("src/screen_business_page.js"), /describeServiceRequestKind\(business\)\.closedTail/);
});
