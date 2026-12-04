"use strict";
/* Printable counter handout with a QR code that opens the app. Demo only. */

var PUBLIC_DEMO_APP_URL = "https://rafaeldiasfilho.github.io/vitrine-cidades/";

function renderMerchantHandoutScreen(screenRootElement) {
  var appUrl = chooseHandoutAppUrl(window.location, PUBLIC_DEMO_APP_URL);
  var qrSvg = buildQrCodeSvg(encodeQrCodeMatrix(appUrl), "QR code que abre o app Vitrine");
  screenRootElement.innerHTML = '<div class="screen-header no-print"><button type="button" class="back-button" id="handout-back-button" aria-label="Voltar">←</button>' +
    '<h1 class="screen-title">Folheto para o balcão</h1></div>' +
    '<div class="handout-card" id="handout-card">' +
    '<p class="handout-kicker">Peça pelo celular</p>' +
    '<p class="handout-title">Vitrine de ' + escapeHtmlText(DEMO_CITY.cityName) + "</p>" +
    '<div class="handout-qr">' + (qrSvg || '<p class="muted-text">Não deu para gerar o QR code.</p>') + "</div>" +
    '<p class="handout-instructions">Aponte a câmera do celular para o código</p>' +
    '<p class="handout-url">' + escapeHtmlText(appUrl.replace(/^https?:\/\//, "")) + "</p>" +
    '<p class="handout-demo-note">Demonstração com comércios fictícios</p></div>' +
    '<div class="no-print" style="text-align:center; margin:16px 0"><button type="button" class="primary-button" id="print-handout-button">Imprimir folheto</button></div>' +
    '<div class="demo-footer-note no-print">Teste o código com a câmera de outro celular antes de imprimir.</div>';
  document.getElementById("print-handout-button").addEventListener("click", function () { window.print(); });
  document.getElementById("handout-back-button").addEventListener("click", function () {
    if (window.history.length > 1) { window.history.back(); return; }
    window.location.hash = "#/";
  });
}
