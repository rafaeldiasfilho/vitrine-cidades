"use strict";
/* Lojas de serviços e beleza (Especificação Mestra v1.1, seção 4.5): em vez de cardápio e sacola, a loja mostra os serviços
   (preço inicial ou "sob orçamento", duração estimada se o profissional informou) e o morador PEDE um horário pelo WhatsApp
   do estabelecimento. O app não promete horário livre nem preço final: quem combina é o estabelecimento. Puro, sem tela. */

var SERVICE_REQUEST_NOTE_MAX_LENGTH = 200;
var SERVICE_REQUEST_WHEN_MAX_LENGTH = 80;
var SERVICE_REQUEST_NAME_MAX_LENGTH = 60;

function cleanServiceRequestText(anyText, maxLength) {
  return String(anyText == null ? "" : anyText).replace(/\s+/g, " ").trim().slice(0, maxLength);
}

/* "a partir de R$ 45,00" when the professional gave a starting price, otherwise "sob orçamento". */
function describeServicePrice(service) {
  if (service && Number.isInteger(service.startingPriceCents) && service.startingPriceCents > 0) {
    var reais = Math.floor(service.startingPriceCents / 100);
    var cents = String(service.startingPriceCents % 100).padStart(2, "0");
    return { priceKind: "starting_at", priceText: "a partir de R$ " + reais + "," + cents };
  }
  return { priceKind: "quote", priceText: "sob orçamento" };
}

/* Only when the professional informed it; never invented. */
function describeServiceDuration(service) {
  var minutes = service && service.durationMinutes;
  if (!Number.isInteger(minutes) || minutes <= 0) { return ""; }
  if (minutes < 60) { return "cerca de " + minutes + " min"; }
  var hours = Math.floor(minutes / 60);
  var rest = minutes % 60;
  return "cerca de " + hours + " h" + (rest ? " " + rest + " min" : "");
}

function listServicesOfBusiness(business) {
  var services = [];
  ((business && business.serviceSections) || []).forEach(function (serviceSection) {
    (serviceSection.services || []).forEach(function (service) { services.push(service); });
  });
  return services;
}

function findServiceBySlug(business, serviceSlug) {
  return listServicesOfBusiness(business).find(function (service) { return service.serviceSlug === serviceSlug; }) || null;
}

function validateServiceRequestInput(requestInput) {
  var input = requestInput || {};
  var customerName = cleanServiceRequestText(input.customerName, SERVICE_REQUEST_NAME_MAX_LENGTH);
  if (customerName === "") { return { code: "ERROR_REQUEST_NAME_MISSING" }; }
  var preferredWhen = cleanServiceRequestText(input.preferredWhenText, SERVICE_REQUEST_WHEN_MAX_LENGTH);
  if (preferredWhen === "") { return { code: "ERROR_REQUEST_WHEN_MISSING" }; }
  return {
    code: "SUCCESS_REQUEST_VALID",
    request: { customerName: customerName, preferredWhenText: preferredWhen, noteText: cleanServiceRequestText(input.noteText, SERVICE_REQUEST_NOTE_MAX_LENGTH) }
  };
}

/* The WhatsApp text that asks for a time. It says plainly that the time and the final price are agreed with the shop. */
function buildServiceRequestMessage(business, service, requestInput, cityName) {
  if (!business || !service) { return { code: "ERROR_SERVICE_NOT_FOUND" }; }
  var validation = validateServiceRequestInput(requestInput);
  if (validation.code !== "SUCCESS_REQUEST_VALID") { return { code: validation.code }; }
  var request = validation.request;
  var price = describeServicePrice(service);
  var duration = describeServiceDuration(service);
  var lines = [
    "*Pedido de horário pela Vitrine de " + (cityName || "sua cidade") + "*",
    "",
    "*" + business.businessName + "*",
    "Serviço: " + service.serviceName + " (" + price.priceText + (duration ? ", " + duration : "") + ")",
    "Dia e horário que prefiro: " + request.preferredWhenText
  ];
  if (request.noteText) { lines.push("Observações: " + request.noteText); }
  lines.push("Nome: " + request.customerName, "", "Combinamos aqui o horário e o valor final. Obrigado!");
  return { code: "SUCCESS_MESSAGE_BUILT", messageText: lines.join("\n") };
}

/* Oficinas e técnicos (spec v1.1, 4.5): the resident asks for a QUOTE, not a time. The page says what the shop does
   (especialidades), how to ask, and shows photos of finished jobs the owner authorized. The message never promises a
   price or a deadline: both only come after the shop looks at the vehicle. */
var QUOTE_REQUEST_PROBLEM_MAX_LENGTH = 300;
var QUOTE_REQUEST_ITEM_MAX_LENGTH = 80;
var WORK_PHOTOS_MAX = 8;
var SPECIALTIES_MAX = 8;

var SERVICE_REQUEST_KIND_LABELS = {
  appointment: { buttonLabel: "Pedir horário", listLabel: "horário pelo WhatsApp", closedTail: "Dá para pedir um horário; a resposta vem quando o comércio abrir." },
  quote: { buttonLabel: "Pedir orçamento", listLabel: "orçamento pelo WhatsApp", closedTail: "Dá para pedir um orçamento; a resposta vem quando a oficina abrir." }
};

function readServiceRequestKind(business) {
  return business && business.serviceRequestKind === "quote" ? "quote" : "appointment";
}

function describeServiceRequestKind(business) {
  return SERVICE_REQUEST_KIND_LABELS[readServiceRequestKind(business)];
}

/* Only photos the owner authorized, with a local picture and a caption; at most WORK_PHOTOS_MAX. */
function listAuthorizedWorkPhotos(business) {
  var photos = (business && Array.isArray(business.workPhotos)) ? business.workPhotos : [];
  return photos.filter(function (photo) {
    return photo && photo.ownerAuthorized === true && typeof photo.src === "string" && /^assets\/[a-z0-9\/_.-]+$/i.test(photo.src) &&
      cleanServiceRequestText(photo.caption, 120) !== "";
  }).slice(0, WORK_PHOTOS_MAX);
}

function listBusinessSpecialties(business) {
  var specialties = (business && Array.isArray(business.specialties)) ? business.specialties : [];
  return specialties.map(function (specialty) { return cleanServiceRequestText(specialty, 40); })
    .filter(function (specialty) { return specialty !== ""; }).slice(0, SPECIALTIES_MAX);
}

/* What is being fixed, in the shop's words ("Veículo" at a garage, "Aparelho" at a phone repair). */
function readQuoteItemLabel(business) {
  return cleanServiceRequestText(business && business.quoteItemLabel, 30) || "Aparelho ou veículo";
}

function validateQuoteRequestInput(requestInput) {
  var input = requestInput || {};
  var customerName = cleanServiceRequestText(input.customerName, SERVICE_REQUEST_NAME_MAX_LENGTH);
  if (customerName === "") { return { code: "ERROR_REQUEST_NAME_MISSING" }; }
  var problemText = cleanServiceRequestText(input.problemText, QUOTE_REQUEST_PROBLEM_MAX_LENGTH);
  if (problemText === "") { return { code: "ERROR_REQUEST_PROBLEM_MISSING" }; }
  return {
    code: "SUCCESS_REQUEST_VALID",
    request: {
      customerName: customerName, problemText: problemText,
      itemText: cleanServiceRequestText(input.itemText, QUOTE_REQUEST_ITEM_MAX_LENGTH),
      preferredWhenText: cleanServiceRequestText(input.preferredWhenText, SERVICE_REQUEST_WHEN_MAX_LENGTH)
    }
  };
}

/* The WhatsApp text that asks for a quote. The shop's starting price is quoted as "a partir de", never as the price. */
function buildQuoteRequestMessage(business, service, requestInput, cityName) {
  if (!business || !service) { return { code: "ERROR_SERVICE_NOT_FOUND" }; }
  var validation = validateQuoteRequestInput(requestInput);
  if (validation.code !== "SUCCESS_REQUEST_VALID") { return { code: validation.code }; }
  var request = validation.request;
  var lines = [
    "*Pedido de orçamento pela Vitrine de " + (cityName || "sua cidade") + "*",
    "",
    "*" + business.businessName + "*",
    "Serviço: " + service.serviceName + " (" + describeServicePrice(service).priceText + ")"
  ];
  if (request.itemText) { lines.push(readQuoteItemLabel(business) + ": " + request.itemText); }
  lines.push("O que está acontecendo: " + request.problemText);
  if (request.preferredWhenText) { lines.push("Quando posso levar: " + request.preferredWhenText); }
  lines.push("Nome: " + request.customerName, "", "Sei que o valor e o prazo só saem depois que vocês olharem. Obrigado!");
  return { code: "SUCCESS_MESSAGE_BUILT", messageText: lines.join("\n") };
}

/* One entry point for the screen: appointment or quote, by the shop's kind. */
function buildServiceShopMessage(business, service, requestInput, cityName) {
  return readServiceRequestKind(business) === "quote"
    ? buildQuoteRequestMessage(business, service, requestInput, cityName)
    : buildServiceRequestMessage(business, service, requestInput, cityName);
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    describeServicePrice: describeServicePrice, describeServiceDuration: describeServiceDuration, listServicesOfBusiness: listServicesOfBusiness,
    findServiceBySlug: findServiceBySlug, validateServiceRequestInput: validateServiceRequestInput, buildServiceRequestMessage: buildServiceRequestMessage,
    readServiceRequestKind: readServiceRequestKind, describeServiceRequestKind: describeServiceRequestKind, listAuthorizedWorkPhotos: listAuthorizedWorkPhotos,
    listBusinessSpecialties: listBusinessSpecialties, validateQuoteRequestInput: validateQuoteRequestInput, buildQuoteRequestMessage: buildQuoteRequestMessage,
    buildServiceShopMessage: buildServiceShopMessage, readQuoteItemLabel: readQuoteItemLabel, WORK_PHOTOS_MAX: WORK_PHOTOS_MAX
  };
}
