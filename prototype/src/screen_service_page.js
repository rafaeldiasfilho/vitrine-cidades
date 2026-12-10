"use strict";
/* Página de uma loja de serviços (Especificação Mestra v1.1, seção 4.5): lista de serviços e "Pedir horário" pelo WhatsApp.
   Sem cardápio, sem sacola. A mensagem é montada em service_request_logic.js. Na demonstração, o número do salão é fictício:
   só vai para o número que quem apresenta digitou (o mesmo da tela de pedido), senão a pessoa copia a mensagem. */

function buildServiceListHtml(business) {
  var sectionsHtml = business.serviceSections.map(function (serviceSection) {
    var rows = serviceSection.services.map(function (service) {
      var price = describeServicePrice(service);
      var duration = describeServiceDuration(service);
      return '<div class="service-row"><div class="service-row-text"><span class="service-row-name">' + escapeHtmlText(service.serviceName) + "</span>" +
        '<span class="service-row-price service-price-' + price.priceKind + '">' + escapeHtmlText(price.priceText) + "</span>" +
        '<span class="menu-product-description">' + escapeHtmlText(service.serviceDescription) + (duration ? " · " + escapeHtmlText(duration) : "") + "</span></div>" +
        '<button type="button" class="ghost-button service-request-button" data-service-slug="' + escapeHtmlText(service.serviceSlug) + '" aria-label="Pedir horário: ' + escapeHtmlText(service.serviceName) + '">Pedir horário</button></div>';
    }).join("");
    return '<section class="menu-section service-section"><h2 class="section-heading">' + escapeHtmlText(serviceSection.sectionName) + '</h2><div class="business-list">' + rows + "</div></section>";
  }).join("");
  return sectionsHtml + '<div class="demo-footer-note service-footer-note">O horário e o valor final são combinados com ' + escapeHtmlText(business.businessName) +
    ' pelo WhatsApp. O Vitrine não mostra horário livre nem cobra nada: o pedido é só um recado.</div>';
}

var SERVICE_REQUEST_ERROR_MESSAGES = {
  ERROR_REQUEST_NAME_MISSING: "Escreva seu nome.",
  ERROR_REQUEST_WHEN_MISSING: "Diga o dia e o horário que prefere, mesmo que seja um palpite."
};

function openServiceRequestSheet(business, service, opener) {
  var price = describeServicePrice(service);
  var overlayElement = document.createElement("div");
  overlayElement.className = "sheet-overlay";
  overlayElement.innerHTML = '<div class="product-sheet" role="dialog" aria-modal="true" aria-labelledby="service-title">' +
    '<div class="sheet-head"><h2 class="sheet-title" id="service-title" tabindex="-1">' + escapeHtmlText(service.serviceName) + "</h2>" +
    '<button type="button" class="sheet-close-button" id="service-close" aria-label="Fechar">✕</button></div>' +
    '<p class="muted-text">' + escapeHtmlText(price.priceText) + ". Você pede um horário e " + escapeHtmlText(business.businessName) + " responde pelo WhatsApp.</p>" +
    '<div class="field-group"><label class="field-label" for="service-name">Seu nome</label><input id="service-name" class="field-input" maxlength="60" autocomplete="given-name"></div>' +
    '<div class="field-group"><label class="field-label" for="service-when">Dia e horário que prefere</label><input id="service-when" class="field-input" maxlength="80" placeholder="Ex.: sexta de manhã"></div>' +
    '<div class="field-group"><label class="field-label" for="service-note">Observações (opcional)</label><input id="service-note" class="field-input" maxlength="200"></div>' +
    '<p class="field-error-text error-visible" id="service-error" role="alert"></p>' +
    '<button type="button" class="primary-button" id="service-make" style="margin:0">Preparar mensagem</button>' +
    '<div id="service-result"></div></div>';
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
  overlayElement.querySelector("#service-close").addEventListener("click", closeSheet);
  overlayElement.querySelector("#service-make").addEventListener("click", function () {
    var messageResult = buildServiceRequestMessage(business, service, {
      customerName: overlayElement.querySelector("#service-name").value, preferredWhenText: overlayElement.querySelector("#service-when").value,
      noteText: overlayElement.querySelector("#service-note").value
    }, DEMO_CITY.cityName);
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
        : '<p class="muted-text">Demonstração: o número do salão é fictício. No app real, aqui abre o WhatsApp de ' + escapeHtmlText(business.businessName) + ".</p>") +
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
}
