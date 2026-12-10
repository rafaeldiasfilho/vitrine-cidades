"use strict";
/* Comércio varejista (Especificação Mestra v1.1, seção 4.5): catálogo de produtos com preço de referência (ou "consultar
   preço"), variações (tamanho, cor, número) e o que o DONO disse sobre a disponibilidade. O app não tem estoque em tempo
   real: nunca escreve "disponível agora" nem "em estoque". O morador pergunta pelo WhatsApp da loja; nada de sacola, total
   ou entrega. Puro, sem tela. */

var RETAIL_QUESTION_NAME_MAX_LENGTH = 60;
var RETAIL_QUESTION_NOTE_MAX_LENGTH = 200;
var RETAIL_QUANTITY_MAX = 20;

var RETAIL_AVAILABILITY_TEXTS = {
  usually_has: "A loja costuma ter. Confirme a disponibilidade com ela antes de ir.",
  on_order: "Sob encomenda: a loja combina o prazo com você.",
  sold_out: "A loja avisou que acabou. Pergunte se vai chegar mais.",
  unknown: "Confirme a disponibilidade com a loja antes de ir."
};

function cleanRetailText(anyText, maxLength) {
  return String(anyText == null ? "" : anyText).replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function formatRetailCents(cents) {
  return "R$ " + Math.floor(cents / 100) + "," + String(cents % 100).padStart(2, "0");
}

/* "R$ 29,90" as a reference price when the shop gave one, otherwise "consultar preço". */
function describeRetailPrice(product) {
  if (product && Number.isInteger(product.referencePriceCents) && product.referencePriceCents > 0) {
    return { priceKind: "reference", priceText: formatRetailCents(product.referencePriceCents), priceLabel: "preço de referência" };
  }
  return { priceKind: "ask", priceText: "consultar preço", priceLabel: "" };
}

/* Only what the owner said; anything else (or nothing) falls back to "confirme com a loja". */
function describeRetailAvailability(product) {
  var kind = product && RETAIL_AVAILABILITY_TEXTS[product.availabilityKind] && product.availabilityKind !== "unknown" ? product.availabilityKind : "unknown";
  return { availabilityKind: kind, availabilityText: RETAIL_AVAILABILITY_TEXTS[kind] };
}

/* "Tamanho: P, M, G · Cor: Branca, Preta" for the catalog row. */
function describeRetailVariations(product) {
  return ((product && product.variations) || []).filter(function (variation) { return variation.options && variation.options.length; })
    .map(function (variation) { return variation.variationName + ": " + variation.options.join(", "); }).join(" · ");
}

/* "conferidos pela loja em 08/12/2026": the date the owner last checked the list, never shown as "agora". */
function describeCatalogCheckedOn(business) {
  var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((business && business.catalogCheckedOn) || "");
  return match ? match[3] + "/" + match[2] + "/" + match[1] : "";
}

function listCatalogProducts(business) {
  var products = [];
  ((business && business.catalogSections) || []).forEach(function (catalogSection) {
    (catalogSection.products || []).forEach(function (product) { products.push(product); });
  });
  return products;
}

function findCatalogProductBySlug(business, productSlug) {
  return listCatalogProducts(business).find(function (product) { return product.productSlug === productSlug; }) || null;
}

/* Every variation needs one of its own options; quantity is a whole number from 1 to 20; the name is required. */
function validateRetailQuestionInput(product, questionInput) {
  var input = questionInput || {};
  var chosen = input.chosenOptions || {};
  var choices = [];
  var variations = (product && product.variations) || [];
  for (var index = 0; index < variations.length; index += 1) {
    var variation = variations[index];
    var pickedOption = chosen[variation.variationName];
    if (variation.options.indexOf(pickedOption) === -1) { return { code: "ERROR_QUESTION_OPTION_MISSING", variationName: variation.variationName }; }
    choices.push({ variationName: variation.variationName, optionName: pickedOption });
  }
  var quantity = Number(input.quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > RETAIL_QUANTITY_MAX) { return { code: "ERROR_QUESTION_QUANTITY_INVALID" }; }
  var customerName = cleanRetailText(input.customerName, RETAIL_QUESTION_NAME_MAX_LENGTH);
  if (customerName === "") { return { code: "ERROR_QUESTION_NAME_MISSING" }; }
  return {
    code: "SUCCESS_QUESTION_VALID",
    question: { choices: choices, quantity: quantity, customerName: customerName, noteText: cleanRetailText(input.noteText, RETAIL_QUESTION_NOTE_MAX_LENGTH) }
  };
}

var RETAIL_QUESTION_CLOSINGS = {
  on_order: "Dá para encomendar? Qual o prazo e o valor?",
  sold_out: "Vai chegar mais? Se chegar, me avisem por aqui.",
  unknown: "Vocês têm? Qual o valor hoje?"
};

/* The WhatsApp text: a question to the shop, not an order. No total, no delivery, no "disponível". */
function buildRetailQuestionMessage(business, product, questionInput, cityName) {
  if (!business || !product) { return { code: "ERROR_PRODUCT_NOT_FOUND" }; }
  var validation = validateRetailQuestionInput(product, questionInput);
  if (validation.code !== "SUCCESS_QUESTION_VALID") { return { code: validation.code, variationName: validation.variationName }; }
  var question = validation.question;
  var price = describeRetailPrice(product);
  var availability = describeRetailAvailability(product);
  var lines = [
    "*Pergunta pela Vitrine de " + (cityName || "sua cidade") + "*",
    "",
    "*" + business.businessName + "*",
    "Produto: " + product.productName + " (" + (price.priceKind === "reference" ? "vi " + price.priceText + " como preço de referência" : "preço a consultar") + ")"
  ];
  question.choices.forEach(function (choice) { lines.push(choice.variationName + ": " + choice.optionName); });
  lines.push("Quantidade: " + question.quantity);
  if (question.noteText) { lines.push("Observações: " + question.noteText); }
  lines.push("Nome: " + question.customerName, "", RETAIL_QUESTION_CLOSINGS[availability.availabilityKind] || RETAIL_QUESTION_CLOSINGS.unknown);
  return { code: "SUCCESS_MESSAGE_BUILT", messageText: lines.join("\n") };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    RETAIL_QUANTITY_MAX: RETAIL_QUANTITY_MAX, describeRetailPrice: describeRetailPrice, describeRetailAvailability: describeRetailAvailability,
    describeRetailVariations: describeRetailVariations, describeCatalogCheckedOn: describeCatalogCheckedOn, listCatalogProducts: listCatalogProducts,
    findCatalogProductBySlug: findCatalogProductBySlug, validateRetailQuestionInput: validateRetailQuestionInput, buildRetailQuestionMessage: buildRetailQuestionMessage
  };
}
