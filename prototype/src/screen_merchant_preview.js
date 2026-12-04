"use strict";
/* "Seu comércio aqui": the merchant types name, hours and products and sees the shop page live. Demo only. */

var PREVIEW_ERROR_MESSAGES_BY_CODE = {
  ERROR_MISSING_BUSINESS_NAME: "Escreva o nome do comércio.",
  ERROR_INVALID_CATEGORY: "Escolha o tipo de comércio.",
  ERROR_INVALID_HOURS: "Confira o horário: abertura diferente do fechamento.",
  ERROR_NO_PRODUCTS: "Escreva pelo menos um produto com preço.",
  ERROR_PRICE_WITHOUT_PRODUCT_NAME: "Tem um preço sem o nome do produto.",
  ERROR_INVALID_PRODUCT_PRICE: "Confira o preço do produto {n}: use o formato 12,50."
};
var PREVIEW_CATEGORY_SLUGS = ["lanchonetes", "comida-caseira", "sorveterias"];
var PREVIEW_EXAMPLE_PRODUCTS = [["Pastel de carne", "8,00"], ["Caldo de cana", "6,00"], ["Pastel de queijo", "8,00"]];

/* Default hours wrap the current time, so the preview shows the shop open during the demo. */
function buildPreviewDefaultHours(referenceDate) {
  function formatHour(hourValue) { return String((hourValue + 24) % 24).padStart(2, "0") + ":00"; }
  return { opensAt: formatHour(referenceDate.getHours() - 2), closesAt: formatHour(referenceDate.getHours() + 6) };
}

function buildPreviewFormHtml() {
  var defaultHours = buildPreviewDefaultHours(new Date());
  var categoryOptions = DEMO_CATEGORIES.filter(function (category) { return PREVIEW_CATEGORY_SLUGS.indexOf(category.categorySlug) !== -1; })
    .map(function (category) { return '<option value="' + escapeHtmlText(category.categorySlug) + '">' + escapeHtmlText(category.categoryName) + "</option>"; }).join("");
  var productFields = PREVIEW_EXAMPLE_PRODUCTS.map(function (exampleProduct, productIndex) {
    return '<div class="preview-product-pair">' +
      '<input class="field-input" data-preview-product-name="' + productIndex + '" aria-label="Produto ' + (productIndex + 1) + '" value="' + escapeHtmlText(exampleProduct[0]) + '">' +
      '<input class="field-input" data-preview-product-price="' + productIndex + '" aria-label="Preço do produto ' + (productIndex + 1) + '" value="' + exampleProduct[1] + '" inputmode="decimal"></div>';
  }).join("");
  return '<div class="field-group"><label class="field-label" for="preview-name-input">Nome do comércio</label>' +
    '<input id="preview-name-input" class="field-input" value="Pastelaria da Ana"></div>' +
    '<div class="field-group"><label class="field-label" for="preview-category-select">Tipo</label>' +
    '<select id="preview-category-select" class="field-select">' + categoryOptions + "</select></div>" +
    '<div class="field-group"><span class="field-label">Horário de hoje</span><div class="preview-product-pair">' +
    '<input id="preview-opens-input" class="field-input" type="time" value="' + defaultHours.opensAt + '" aria-label="Abre às">' +
    '<input id="preview-closes-input" class="field-input" type="time" value="' + defaultHours.closesAt + '" aria-label="Fecha às"></div></div>' +
    '<div class="field-group"><span class="field-label">Três produtos e preços (troque pelos seus)</span>' + productFields + "</div>" +
    '<div class="field-error-text" id="preview-error-text" role="alert" style="margin:0 16px 10px"></div>' +
    '<div style="text-align:center"><button type="button" class="ghost-button" id="preview-jump-button">Ver prévia ↓</button></div>';
}

function readPreviewFormFields(screenRootElement) {
  return {
    businessName: document.getElementById("preview-name-input").value,
    categorySlug: document.getElementById("preview-category-select").value,
    opensAt: document.getElementById("preview-opens-input").value.trim(),
    closesAt: document.getElementById("preview-closes-input").value.trim(),
    products: [0, 1, 2].map(function (productIndex) {
      return {
        productName: screenRootElement.querySelector('[data-preview-product-name="' + productIndex + '"]').value,
        priceText: screenRootElement.querySelector('[data-preview-product-price="' + productIndex + '"]').value
      };
    })
  };
}

/* Typing refreshes the preview quietly; errors are shown only when a field is left (shouldShowError). */
function refreshMerchantPreview(screenRootElement, shouldShowError) {
  var previewResult = buildPreviewBusinessFromForm(readPreviewFormFields(screenRootElement), PREVIEW_CATEGORY_SLUGS);
  var errorElement = document.getElementById("preview-error-text");
  var frameElement = document.getElementById("merchant-preview-frame");
  if (previewResult.code !== "SUCCESS_PREVIEW_BUILT") {
    frameElement.classList.add("preview-stale");
    if (!shouldShowError) { return; }
    var errorText = PREVIEW_ERROR_MESSAGES_BY_CODE[previewResult.code] || "Confira os dados.";
    errorElement.textContent = errorText.replace("{n}", String((previewResult.productIndex || 0) + 1));
    errorElement.classList.add("error-visible");
    return;
  }
  frameElement.classList.remove("preview-stale");
  errorElement.classList.remove("error-visible");
  errorElement.textContent = "";
  var openStatus = getBusinessOpenStatus(previewResult.business.weeklyHours, new Date());
  frameElement.innerHTML = (buildBusinessHeadHtml(previewResult.business, openStatus) + buildMenuSectionsHtml(previewResult.business))
    .replace(/<h1 /g, "<h2 ").replace(/<\/h1>/g, "</h2>");
}

function renderMerchantPreviewScreen(screenRootElement) {
  screenRootElement.innerHTML = '<div class="screen-header"><a class="back-button" href="#/" aria-label="Voltar">←</a>' +
    '<h1 class="screen-title">Seu comércio aqui</h1></div>' +
    '<p class="muted-text" style="margin:0 16px 14px">Troque os exemplos pelos dados da sua loja e veja como os clientes enxergam.</p>' +
    buildPreviewFormHtml() +
    '<h2 class="section-heading" id="preview-heading">Assim os clientes veem</h2>' +
    '<div class="merchant-preview-frame" id="merchant-preview-frame"></div>' +
    '<div class="demo-footer-note">Prévia de demonstração: nada é salvo nem publicado.</div>';
  screenRootElement.querySelectorAll("input, select").forEach(function (fieldElement) {
    fieldElement.addEventListener("input", function () { refreshMerchantPreview(screenRootElement, false); });
    fieldElement.addEventListener("change", function () { refreshMerchantPreview(screenRootElement, true); });
  });
  document.getElementById("preview-jump-button").addEventListener("click", function () {
    document.getElementById("preview-heading").scrollIntoView({ block: "start", behavior: readPrefersReducedMotion() ? "auto" : "smooth" });
  });
  refreshMerchantPreview(screenRootElement, false);
}
