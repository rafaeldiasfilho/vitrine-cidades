"use strict";
/* Página de uma loja de varejo (Especificação Mestra v1.1, seção 4.5): catálogo com preço de referência, variações e o que a
   loja disse sobre a disponibilidade, e "Perguntar" pelo WhatsApp. Sem sacola, sem total, sem entrega prometida. A mensagem
   é montada em retail_catalog_logic.js. Na demonstração o número da loja é fictício: só vai para o número que quem apresenta
   digitou (o mesmo da tela de pedido), senão a pessoa copia a mensagem. */

function buildRetailCatalogHtml(business) {
  var checkedOn = describeCatalogCheckedOn(business);
  var introHtml = '<div class="retail-catalog-note" role="note"><strong>Catálogo sem estoque em tempo real.</strong> ' +
    "Os preços são de referência" + (checkedOn ? ", informados pela loja em " + escapeHtmlText(checkedOn) : "") +
    ", e podem ter mudado. Antes de ir, pergunte pelo WhatsApp se tem e quanto está.</div>";
  var sectionsHtml = business.catalogSections.map(function (catalogSection) {
    var rows = catalogSection.products.map(function (product) {
      var price = describeRetailPrice(product);
      var availability = describeRetailAvailability(product);
      var variationsText = describeRetailVariations(product);
      return '<div class="service-row retail-row"><div class="service-row-text"><span class="service-row-name">' + escapeHtmlText(product.productName) + "</span>" +
        '<span class="service-row-price retail-price-' + price.priceKind + '">' + escapeHtmlText(price.priceText) +
        (price.priceLabel ? ' <span class="retail-price-label">' + escapeHtmlText(price.priceLabel) + "</span>" : "") + "</span>" +
        '<span class="menu-product-description">' + escapeHtmlText(product.productDescription) + "</span>" +
        (variationsText ? '<span class="retail-variations">' + escapeHtmlText(variationsText) + "</span>" : "") +
        '<span class="retail-availability retail-availability-' + availability.availabilityKind + '">' + escapeHtmlText(availability.availabilityText) + "</span></div>" +
        '<button type="button" class="ghost-button service-request-button" data-retail-product-slug="' + escapeHtmlText(product.productSlug) +
        '" aria-label="Perguntar à loja: ' + escapeHtmlText(product.productName) + '">Perguntar</button></div>';
    }).join("");
    return '<section class="menu-section service-section"><h2 class="section-heading">' + escapeHtmlText(catalogSection.sectionName) + '</h2><div class="business-list">' + rows + "</div></section>";
  }).join("");
  return introHtml + sectionsHtml + '<div class="demo-footer-note service-footer-note">Preço, disponibilidade e como buscar são combinados com ' +
    escapeHtmlText(business.businessName) + " pelo WhatsApp. O Vitrine não reserva, não vende e não entrega: a pergunta é só um recado.</div>";
}

var RETAIL_QUESTION_ERROR_MESSAGES = {
  ERROR_QUESTION_OPTION_MISSING: "Escolha uma opção em cada lista.",
  ERROR_QUESTION_QUANTITY_INVALID: "A quantidade vai de 1 a 20.",
  ERROR_QUESTION_NAME_MISSING: "Escreva seu nome."
};

function buildRetailVariationFieldsHtml(product) {
  return (product.variations || []).map(function (variation, variationIndex) {
    var fieldId = "retail-variation-" + variationIndex;
    return '<div class="field-group"><label class="field-label" for="' + fieldId + '">' + escapeHtmlText(variation.variationName) + "</label>" +
      '<select id="' + fieldId + '" class="field-input" data-variation-name="' + escapeHtmlText(variation.variationName) + '">' +
      '<option value="">Escolha</option>' + variation.options.map(function (optionName) {
        return '<option value="' + escapeHtmlText(optionName) + '">' + escapeHtmlText(optionName) + "</option>";
      }).join("") + "</select></div>";
  }).join("");
}

function openRetailQuestionSheet(business, product, opener) {
  var price = describeRetailPrice(product);
  var availability = describeRetailAvailability(product);
  var overlayElement = document.createElement("div");
  overlayElement.className = "sheet-overlay";
  overlayElement.innerHTML = '<div class="product-sheet" role="dialog" aria-modal="true" aria-labelledby="retail-title">' +
    '<div class="sheet-head"><h2 class="sheet-title" id="retail-title" tabindex="-1">' + escapeHtmlText(product.productName) + "</h2>" +
    '<button type="button" class="sheet-close-button" id="retail-close" aria-label="Fechar">✕</button></div>' +
    '<p class="muted-text">' + escapeHtmlText(price.priceText) + (price.priceLabel ? " (" + escapeHtmlText(price.priceLabel) + ")" : "") + ". " +
    escapeHtmlText(availability.availabilityText) + "</p>" +
    buildRetailVariationFieldsHtml(product) +
    '<div class="field-group"><label class="field-label" for="retail-quantity">Quantidade</label><input id="retail-quantity" class="field-input" type="number" inputmode="numeric" min="1" max="20" value="1"></div>' +
    '<div class="field-group"><label class="field-label" for="retail-name">Seu nome</label><input id="retail-name" class="field-input" maxlength="60" autocomplete="given-name"></div>' +
    '<div class="field-group"><label class="field-label" for="retail-note">Observações (opcional)</label><input id="retail-note" class="field-input" maxlength="200" placeholder="Ex.: pode mandar foto?"></div>' +
    '<p class="field-error-text error-visible" id="retail-error" role="alert"></p>' +
    '<button type="button" class="primary-button" id="retail-make" style="margin:0">Preparar pergunta</button>' +
    '<div id="retail-result"></div></div>';
  document.body.appendChild(overlayElement);
  document.body.classList.add("sheet-open");
  function closeSheet() {
    document.removeEventListener("keydown", onKeydown);
    overlayElement.remove();
    document.body.classList.remove("sheet-open");
    if (opener && opener.focus) { opener.focus(); }
  }
  function onKeydown(keyEvent) { if (keyEvent.key === "Escape") { closeSheet(); } }
  document.addEventListener("keydown", onKeydown);
  overlayElement.addEventListener("click", function (clickEvent) { if (clickEvent.target === overlayElement) { closeSheet(); } });
  overlayElement.querySelector("#retail-close").addEventListener("click", closeSheet);
  overlayElement.querySelector("#retail-make").addEventListener("click", function () {
    var chosenOptions = {};
    overlayElement.querySelectorAll("[data-variation-name]").forEach(function (selectElement) {
      chosenOptions[selectElement.getAttribute("data-variation-name")] = selectElement.value;
    });
    var messageResult = buildRetailQuestionMessage(business, product, {
      chosenOptions: chosenOptions, quantity: overlayElement.querySelector("#retail-quantity").value,
      customerName: overlayElement.querySelector("#retail-name").value, noteText: overlayElement.querySelector("#retail-note").value
    }, DEMO_CITY.cityName);
    var errorElement = overlayElement.querySelector("#retail-error");
    if (messageResult.code !== "SUCCESS_MESSAGE_BUILT") {
      errorElement.textContent = messageResult.code === "ERROR_QUESTION_OPTION_MISSING" && messageResult.variationName
        ? "Escolha: " + messageResult.variationName.toLowerCase() + "."
        : RETAIL_QUESTION_ERROR_MESSAGES[messageResult.code] || "Não deu para preparar a pergunta.";
      return;
    }
    errorElement.textContent = "";
    var messageAsHtml = escapeHtmlText(messageResult.messageText).replace(/\*([^*\n]+)\*/g, "<strong>$1</strong>");
    var demoNumber = typeof readStoredDemoWhatsappNumber === "function" ? readStoredDemoWhatsappNumber() : "";
    var linkResult = demoNumber ? buildWhatsappShareLink(demoNumber, messageResult.messageText) : { code: "ERROR_NO_DEMO_NUMBER" };
    overlayElement.querySelector("#retail-result").innerHTML = '<div class="whatsapp-bubble service-message-preview">' + messageAsHtml + "</div>" +
      (linkResult.code === "SUCCESS_LINK_BUILT"
        ? '<a class="primary-button whatsapp-send-button" href="' + escapeHtmlText(linkResult.linkUrl) + '" target="_blank" rel="noopener">Enviar no WhatsApp de teste</a>'
        : '<p class="muted-text">Demonstração: o número da loja é fictício. No app real, aqui abre o WhatsApp de ' + escapeHtmlText(business.businessName) + ".</p>") +
      '<button type="button" class="ghost-button" id="retail-copy" style="margin:8px 0 0">Copiar mensagem</button>';
    overlayElement.querySelector("#retail-copy").addEventListener("click", function () {
      var copyPromise = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(messageResult.messageText) : Promise.reject(new Error("no clipboard"));
      copyPromise.then(function () { showToastMessage("Mensagem copiada."); }, function () { showToastMessage("Não deu para copiar. Selecione o texto e copie."); });
    });
  });
  overlayElement.querySelector("#retail-title").focus();
}

function wireRetailPage(screenRootElement, business) {
  screenRootElement.querySelectorAll("[data-retail-product-slug]").forEach(function (questionButton) {
    questionButton.addEventListener("click", function () {
      var product = findCatalogProductBySlug(business, questionButton.getAttribute("data-retail-product-slug"));
      if (product) { openRetailQuestionSheet(business, product, questionButton); }
    });
  });
}
