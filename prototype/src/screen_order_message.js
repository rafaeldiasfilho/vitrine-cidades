"use strict";
/* Generated order message: preview, send to the presenter's own WhatsApp (demo), copy. */

/* Per-tab sessionStorage only: the next merchant in a demo must never see or receive the previous number. */
var DEMO_WHATSAPP_STORAGE_KEY = "vitrine_demo_whatsapp_number_v1";

function readStoredDemoWhatsappNumber() {
  try { return window.sessionStorage.getItem(DEMO_WHATSAPP_STORAGE_KEY) || ""; } catch (storageError) { return ""; }
}

function storeDemoWhatsappNumber(whatsappNumber) {
  try {
    if (whatsappNumber) { window.sessionStorage.setItem(DEMO_WHATSAPP_STORAGE_KEY, whatsappNumber); }
    if (!whatsappNumber) { window.sessionStorage.removeItem(DEMO_WHATSAPP_STORAGE_KEY); }
  } catch (storageError) { /* private mode: the number lives only on this screen */ }
}

/* Never the business number from the demo data (fictitious): only a number the presenter typed. */
function buildDemoSendBlockHtml(demoWhatsappNumber, messageText) {
  var linkResult = demoWhatsappNumber ? buildWhatsappShareLink(demoWhatsappNumber, messageText) : { code: "ERROR_NO_DEMO_NUMBER" };
  if (linkResult.code === "SUCCESS_LINK_BUILT") {
    return '<a class="primary-button whatsapp-send-button" href="' + escapeHtmlText(linkResult.linkUrl) + '" target="_blank" rel="noopener">Enviar no WhatsApp de teste</a>' +
      '<p class="muted-text" style="margin:0 16px 10px; text-align:center">Vai para ' + escapeHtmlText(maskDemoWhatsappNumber(demoWhatsappNumber)) +
      ' · <button type="button" class="link-button" id="change-demo-number-button">trocar número</button></p>';
  }
  return '<form id="demo-number-form" novalidate><div class="field-group"><label class="field-label" for="demo-number-input">Para testar: seu WhatsApp recebe o pedido</label>' +
    '<input id="demo-number-input" class="field-input" type="tel" inputmode="tel" autocomplete="off" placeholder="DDD + número" aria-describedby="demo-number-hint demo-number-error">' +
    '<span class="muted-text block-text" id="demo-number-hint">O número fica só nesta aba e some ao fechar ou ao trocar.</span>' +
    '<div class="field-error-text" id="demo-number-error" role="alert"></div></div>' +
    '<button type="submit" class="primary-button whatsapp-send-button">Usar este número</button></form>';
}

/* #/pedido-gerado/<loja>: the WhatsApp message of one store of the send batch (screen_order_send.js). */
function renderOrderMessageScreen(screenRootElement, routeParam) {
  dropStaleOrderSendBatch();
  var sendStep = routeParam ? findSendStep(routeParam) : null;
  if (routeParam && !sendStep) { window.location.hash = ORDER_SEND_BATCH ? "#/enviar" : "#/carrinho"; return; }
  if (sendStep) { LAST_GENERATED_ORDER = { messageText: sendStep.messageText, businessName: sendStep.businessName, businessSlug: sendStep.businessSlug }; }
  if (!LAST_GENERATED_ORDER) { window.location.hash = ORDER_SEND_BATCH ? "#/enviar" : "#/carrinho"; return; }
  var isBatchStep = Boolean(sendStep);
  var isAlreadySent = isBatchStep && sendStep.status === "sent";
  var messageAsHtml = escapeHtmlText(LAST_GENERATED_ORDER.messageText).replace(/\*([^*\n]+)\*/g, "<strong>$1</strong>");
  screenRootElement.innerHTML = '<div class="screen-header"><a class="back-button" href="' + (isBatchStep ? "#/enviar" : "#/carrinho") + '" aria-label="Voltar">←</a>' +
    '<h1 class="screen-title">Mensagem pronta</h1></div>' +
    '<p class="muted-text" style="margin:0 16px">É assim que o pedido chega no WhatsApp de ' + escapeHtmlText(LAST_GENERATED_ORDER.businessName) + ":</p>" +
    /* The message comes out of a printer slot like a comanda (21st receipt-checkout reference); still text, not an image. */
    '<div class="whatsapp-preview-backdrop"><div class="print-slot" aria-hidden="true"></div><div class="whatsapp-bubble">' + messageAsHtml + "</div></div>" +
    buildDemoSendBlockHtml(readStoredDemoWhatsappNumber(), LAST_GENERATED_ORDER.messageText) +
    (isBatchStep && !isAlreadySent ? '<p class="muted-text send-mark-hint">Mandou por outro jeito? <button type="button" class="link-button" id="mark-sent-button">Marcar como enviado</button></p>' : "") +
    (isAlreadySent ? '<p class="send-mark-hint" role="status">✓ Enviado. Pode mandar de novo se precisar.</p>' : "") +
    '<div style="display:flex; gap:8px; justify-content:center; margin-bottom:10px">' +
    '<button class="ghost-button" id="copy-message-button">Copiar mensagem</button>' +
    (isBatchStep ? '<a class="ghost-button" href="#/enviar">Voltar para os envios</a>' : '<a class="ghost-button" href="#/">Voltar ao início</a>') + "</div>" +
    '<div class="demo-footer-note">Demonstração: o número do comércio é fictício. O pedido de teste vai só para o número que você digitar.</div>';

  var numberForm = document.getElementById("demo-number-form");
  if (numberForm) {
    document.getElementById("demo-number-input").addEventListener("input", function (inputEvent) {
      inputEvent.target.removeAttribute("aria-invalid");
      var numberErrorElement = document.getElementById("demo-number-error");
      numberErrorElement.textContent = "";
      numberErrorElement.classList.remove("error-visible");
    });
    numberForm.addEventListener("submit", function (submitEvent) {
      submitEvent.preventDefault();
      var numberInput = document.getElementById("demo-number-input");
      var numberResult = normalizeDemoWhatsappNumber(numberInput.value);
      if (numberResult.code !== "SUCCESS_NUMBER_NORMALIZED") {
        var numberError = document.getElementById("demo-number-error");
        numberError.textContent = "Digite um celular brasileiro com DDD, por exemplo 17 99999 9999.";
        numberError.classList.add("error-visible");
        numberInput.setAttribute("aria-invalid", "true");
        numberInput.focus();
        return;
      }
      storeDemoWhatsappNumber(numberResult.whatsappNumber);
      renderOrderMessageScreen(screenRootElement, routeParam);
      var sendLink = screenRootElement.querySelector("a.whatsapp-send-button");
      if (sendLink) { sendLink.focus(); }
    });
  }
  var changeNumberButton = document.getElementById("change-demo-number-button");
  if (changeNumberButton) {
    changeNumberButton.addEventListener("click", function () {
      storeDemoWhatsappNumber("");
      renderOrderMessageScreen(screenRootElement, routeParam);
      var numberInputAfterReset = document.getElementById("demo-number-input");
      if (numberInputAfterReset) { numberInputAfterReset.focus(); }
    });
  }
  document.getElementById("copy-message-button").addEventListener("click", function () {
    copyTextWithClipboardApi(navigator.clipboard, LAST_GENERATED_ORDER.messageText).then(function (copyResult) {
      showToastMessage(copyResult.code === "SUCCESS_TEXT_COPIED" ? "Mensagem copiada." : "Não deu para copiar. Selecione o texto e copie manualmente.");
    });
  });
  /* Tapping the send link opens WhatsApp in a new tab; back here, the store is already marked and out of the bag. */
  var sendLinkElement = screenRootElement.querySelector("a.whatsapp-send-button");
  if (sendLinkElement && isBatchStep) {
    sendLinkElement.addEventListener("click", function () {
      completeSendStep(sendStep.businessSlug, "whatsapp");
      window.setTimeout(function () { if (document.body.contains(screenRootElement)) { window.location.hash = "#/enviar"; } }, 400);
    });
  }
  var markSentButton = document.getElementById("mark-sent-button");
  if (markSentButton) {
    markSentButton.addEventListener("click", function () {
      completeSendStep(sendStep.businessSlug, "whatsapp");
      window.location.hash = "#/enviar";
    });
  }
}
