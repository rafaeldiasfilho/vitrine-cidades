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

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    describeServicePrice: describeServicePrice, describeServiceDuration: describeServiceDuration, listServicesOfBusiness: listServicesOfBusiness,
    findServiceBySlug: findServiceBySlug, validateServiceRequestInput: validateServiceRequestInput, buildServiceRequestMessage: buildServiceRequestMessage
  };
}
