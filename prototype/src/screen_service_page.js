"use strict";
/* Página de uma loja de serviços (Especificação Mestra v1.1, seção 4.5): lista de serviços e "Pedir horário" (salão) ou
   "Pedir orçamento" (oficina) pelo WhatsApp. Sem cardápio, sem sacola. A oficina mostra também especialidades, como pedir
   e as fotos de trabalhos que o dono autorizou (galeria simples: toca e amplia). A mensagem é montada em service_request_logic.js. Na demonstração, o número do salão é fictício:
   só vai para o número que quem apresenta digitou (o mesmo da tela de pedido), senão a pessoa copia a mensagem. */

function buildServiceListHtml(business) {
  var kindLabels = describeServiceRequestKind(business);
  var isQuoteShop = readServiceRequestKind(business) === "quote";
  var sectionsHtml = business.serviceSections.map(function (serviceSection) {
    var rows = serviceSection.services.map(function (service) {
      var price = describeServicePrice(service);
      var duration = describeServiceDuration(service);
      return '<div class="service-row"><div class="service-row-text"><span class="service-row-name">' + escapeHtmlText(service.serviceName) + "</span>" +
        '<span class="service-row-price service-price-' + price.priceKind + '">' + escapeHtmlText(price.priceText) + "</span>" +
        '<span class="menu-product-description">' + escapeHtmlText(service.serviceDescription) + (duration ? " · " + escapeHtmlText(duration) : "") + "</span></div>" +
        '<button type="button" class="ghost-button service-request-button" data-service-slug="' + escapeHtmlText(service.serviceSlug) + '" aria-label="' +
        escapeHtmlText(kindLabels.buttonLabel) + ": " + escapeHtmlText(service.serviceName) + '">' + escapeHtmlText(kindLabels.buttonLabel) + "</button></div>";
    }).join("");
    return '<section class="menu-section service-section"><h2 class="section-heading">' + escapeHtmlText(serviceSection.sectionName) + '</h2><div class="business-list">' + rows + "</div></section>";
  }).join("");
  if (!isQuoteShop) {
    return sectionsHtml + '<div class="demo-footer-note service-footer-note">O horário e o valor final são combinados com ' + escapeHtmlText(business.businessName) +
      ' pelo WhatsApp. O Vitrine não mostra horário livre nem cobra nada: o pedido é só um recado.</div>';
  }
  return buildQuoteIntroHtml(business) + sectionsHtml + buildWorkPhotosHtml(business) +
    '<div class="demo-footer-note service-footer-note">O valor e o prazo são combinados com ' + escapeHtmlText(business.businessName) +
    ' pelo WhatsApp, depois que a oficina olhar. O Vitrine não promete preço nem prazo e não cobra nada: o pedido é só um recado.</div>';
}

/* Especialidades + como pedir (spec v1.1, 4.5: "Contato direto e instruções para solicitar atendimento"). */
function buildQuoteIntroHtml(business) {
  var specialties = listBusinessSpecialties(business);
  return '<section class="menu-section quote-intro"><h2 class="section-heading">O que a oficina faz</h2>' +
    (specialties.length ? '<ul class="specialty-chip-row" aria-label="Especialidades">' + specialties.map(function (specialty) {
      return '<li class="payment-chip specialty-chip">' + escapeHtmlText(specialty) + "</li>";
    }).join("") + "</ul>" : "") +
    (business.quoteInstructions ? '<p class="quote-instructions"><strong>Como pedir orçamento:</strong> ' + escapeHtmlText(business.quoteInstructions) + "</p>" : "") +
    "</section>";
}

/* Fotos de trabalhos: só as autorizadas. Na demonstração são desenhos, e a legenda diz isso. */
function buildWorkPhotosHtml(business) {
  var photos = listAuthorizedWorkPhotos(business);
  if (!photos.length) { return ""; }
  return '<section class="menu-section work-photos"><h2 class="section-heading">Trabalhos feitos</h2><ul class="work-photo-grid">' +
    photos.map(function (photo) {
      return '<li><button type="button" class="work-photo-button" data-work-photo="' + escapeHtmlText(photo.photoSlug) + '" aria-label="Ampliar: ' + escapeHtmlText(photo.caption) + '">' +
        '<img src="' + escapeHtmlText(photo.src) + '" alt="" loading="lazy" width="320" height="240"><span class="work-photo-caption">' + escapeHtmlText(photo.caption) + "</span></button></li>";
    }).join("") + '</ul><p class="photo-credits">Demonstração: desenhos no lugar das fotos. No app, a oficina só publica fotos de trabalhos que pode mostrar, sem placa nem rosto de cliente.</p></section>';
}

function openWorkPhotoSheet(photo, opener) {
  var overlayElement = document.createElement("div");
  overlayElement.className = "sheet-overlay";
  overlayElement.innerHTML = '<div class="product-sheet work-photo-sheet" role="dialog" aria-modal="true" aria-labelledby="work-photo-title">' +
    '<div class="sheet-head"><h2 class="sheet-title" id="work-photo-title" tabindex="-1">' + escapeHtmlText(photo.caption) + "</h2>" +
    '<button type="button" class="sheet-close-button" id="work-photo-close" aria-label="Fechar">✕</button></div>' +
    '<img class="work-photo-large" src="' + escapeHtmlText(photo.src) + '" alt="' + escapeHtmlText(photo.caption) + ' (desenho de demonstração)" width="640" height="480"></div>';
  wireSimpleSheet(overlayElement, "#work-photo-close", opener);
  overlayElement.querySelector("#work-photo-title").focus();
}

/* Opens a sheet and closes it on ✕, Esc or a tap outside, giving focus back to the button that opened it. */
function wireSimpleSheet(overlayElement, closeSelector, opener) {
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
  overlayElement.querySelector(closeSelector).addEventListener("click", closeSheet);
  return closeSheet;
}

var SERVICE_REQUEST_ERROR_MESSAGES = {
  ERROR_REQUEST_NAME_MISSING: "Escreva seu nome.",
  ERROR_REQUEST_WHEN_MISSING: "Diga o dia e o horário que prefere, mesmo que seja um palpite.",
  ERROR_REQUEST_PROBLEM_MISSING: "Conte o que está acontecendo, do seu jeito."
};

function buildServiceRequestFieldsHtml(business) {
  var nameField = '<div class="field-group"><label class="field-label" for="service-name">Seu nome</label><input id="service-name" class="field-input" maxlength="60" autocomplete="given-name"></div>';
  if (readServiceRequestKind(business) !== "quote") {
    return nameField +
      '<div class="field-group"><label class="field-label" for="service-when">Dia e horário que prefere</label><input id="service-when" class="field-input" maxlength="80" placeholder="Ex.: sexta de manhã"></div>' +
      '<div class="field-group"><label class="field-label" for="service-note">Observações (opcional)</label><input id="service-note" class="field-input" maxlength="200"></div>';
  }
  return nameField +
    '<div class="field-group"><label class="field-label" for="service-item">' + escapeHtmlText(readQuoteItemLabel(business)) + ' (opcional)</label><input id="service-item" class="field-input" maxlength="80" placeholder="' +
    escapeHtmlText(business.quoteItemPlaceholder || "") + '"></div>' +
    '<div class="field-group"><label class="field-label" for="service-problem">O que está acontecendo</label><textarea id="service-problem" class="field-input" rows="3" maxlength="300" placeholder="Ex.: chia quando freia"></textarea></div>' +
    '<div class="field-group"><label class="field-label" for="service-when">Quando pode levar (opcional)</label><input id="service-when" class="field-input" maxlength="80" placeholder="Ex.: segunda cedo"></div>';
}

function readServiceRequestFields(overlayElement) {
  function valueOf(selector) { var fieldElement = overlayElement.querySelector(selector); return fieldElement ? fieldElement.value : ""; }
  return {
    customerName: valueOf("#service-name"), preferredWhenText: valueOf("#service-when"), noteText: valueOf("#service-note"),
    itemText: valueOf("#service-item"), problemText: valueOf("#service-problem")
  };
}

function openServiceRequestSheet(business, service, opener) {
  var price = describeServicePrice(service);
  var isQuoteShop = readServiceRequestKind(business) === "quote";
  var leadText = isQuoteShop
    ? price.priceText + ". Você pede um orçamento e " + business.businessName + " responde pelo WhatsApp. Valor e prazo, só depois de olhar."
    : price.priceText + ". Você pede um horário e " + business.businessName + " responde pelo WhatsApp.";
  var overlayElement = document.createElement("div");
  overlayElement.className = "sheet-overlay";
  overlayElement.innerHTML = '<div class="product-sheet" role="dialog" aria-modal="true" aria-labelledby="service-title">' +
    '<div class="sheet-head"><h2 class="sheet-title" id="service-title" tabindex="-1">' + escapeHtmlText(service.serviceName) + "</h2>" +
    '<button type="button" class="sheet-close-button" id="service-close" aria-label="Fechar">✕</button></div>' +
    '<p class="muted-text">' + escapeHtmlText(leadText) + "</p>" + buildServiceRequestFieldsHtml(business) +
    '<p class="field-error-text error-visible" id="service-error" role="alert"></p>' +
    '<button type="button" class="primary-button" id="service-make" style="margin:0">Preparar mensagem</button>' +
    '<div id="service-result"></div></div>';
  wireSimpleSheet(overlayElement, "#service-close", opener);
  overlayElement.querySelector("#service-make").addEventListener("click", function () {
    var messageResult = buildServiceShopMessage(business, service, readServiceRequestFields(overlayElement), DEMO_CITY.cityName);
    var errorElement = overlayElement.querySelector("#service-error");
    if (messageResult.code !== "SUCCESS_MESSAGE_BUILT") {
      errorElement.textContent = SERVICE_REQUEST_ERROR_MESSAGES[messageResult.code] || "Não deu para preparar a mensagem.";
      return;
    }
    errorElement.textContent = "";
    var messageAsHtml = escapeHtmlText(messageResult.messageText).replace(/\*([^*\n]+)\*/g, "<strong>$1</strong>");
    var demoNumber = typeof readStoredDemoWhatsappNumber === "function" ? readStoredDemoWhatsappNumber() : "";
    var linkResult = demoNumber ? buildWhatsappShareLink(demoNumber, messageResult.messageText) : { code: "ERROR_NO_DEMO_NUMBER" };
    overlayElement.querySelector("#service-result").innerHTML = '<div class="whatsapp-bubble service-message-preview">' + messageAsHtml + "</div>" +
      (linkResult.code === "SUCCESS_LINK_BUILT"
        ? '<a class="primary-button whatsapp-send-button" href="' + escapeHtmlText(linkResult.linkUrl) + '" target="_blank" rel="noopener">Enviar no WhatsApp de teste</a>'
        : '<p class="muted-text">Demonstração: o número de ' + escapeHtmlText(business.businessName) + " é fictício. No app real, aqui abre o WhatsApp de " + escapeHtmlText(business.businessName) + ".</p>") +
      '<button type="button" class="ghost-button" id="service-copy" style="margin:8px 0 0">Copiar mensagem</button>';
    overlayElement.querySelector("#service-copy").addEventListener("click", function () {
      var copyPromise = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(messageResult.messageText) : Promise.reject(new Error("no clipboard"));
      copyPromise.then(function () { showToastMessage("Mensagem copiada."); }, function () { showToastMessage("Não deu para copiar. Selecione o texto e copie."); });
    });
  });
  overlayElement.querySelector("#service-title").focus();
}

function wireServicePage(screenRootElement, business) {
  screenRootElement.querySelectorAll("[data-service-slug]").forEach(function (requestButton) {
    requestButton.addEventListener("click", function () {
      var service = findServiceBySlug(business, requestButton.getAttribute("data-service-slug"));
      if (service) { openServiceRequestSheet(business, service, requestButton); }
    });
  });
  var photos = listAuthorizedWorkPhotos(business);
  screenRootElement.querySelectorAll("[data-work-photo]").forEach(function (photoButton) {
    photoButton.addEventListener("click", function () {
      var photo = photos.find(function (candidate) { return candidate.photoSlug === photoButton.getAttribute("data-work-photo"); });
      if (photo) { openWorkPhotoSheet(photo, photoButton); }
    });
  });
}
