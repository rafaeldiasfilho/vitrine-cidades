"use strict";
/* Draws the on-duty card (duty_card_logic.js) on a canvas, shows it in a sheet and lets the person save the PNG
   to post on the WhatsApp status. Nothing leaves the device. */

function drawDutyCardOnCanvas(canvasElement, cardContent) {
  var drawingContext = canvasElement.getContext("2d");
  var cardLines = cardContent.lines;
  var cardWidth = cardContent.width;
  var cardHeight = cardContent.height;
  canvasElement.width = cardWidth;
  canvasElement.height = cardHeight;
  var fontFamily = "Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
  drawingContext.fillStyle = "#F7F7F5";
  drawingContext.fillRect(0, 0, cardWidth, cardHeight);
  drawingContext.fillStyle = "#111111";
  drawingContext.fillRect(0, 0, cardWidth, 28);
  drawingContext.textBaseline = "alphabetic";
  var contentLeft = 96;
  var contentWidth = cardWidth - contentLeft * 2;
  var cursorY = 300;

  function drawWrapped(text, fontSize, fontWeight, color, maxLines, lineHeight) {
    drawingContext.font = fontWeight + " " + fontSize + "px " + fontFamily;
    drawingContext.fillStyle = color;
    var wrappedLines = wrapCardText(text, contentWidth, maxLines, function (lineText) { return drawingContext.measureText(lineText).width; });
    wrappedLines.forEach(function (lineText) { drawingContext.fillText(lineText, contentLeft, cursorY); cursorY += lineHeight; });
  }

  drawWrapped(cardLines.kickerText.toUpperCase(), 44, "700", "#B3261E", 1, 64);
  cursorY += 40;
  drawWrapped(cardLines.pharmacyName, 112, "800", "#111111", 3, 132);
  cursorY += 56;
  drawWrapped(cardLines.validityText, 52, "600", "#111111", 2, 70);
  cursorY += 72;
  drawWrapped(cardLines.addressLine, 50, "500", "#3B3B38", 3, 68);
  cursorY += 12;
  drawWrapped(cardLines.phoneLine, 64, "700", "#111111", 1, 84);
  cursorY += 64;
  drawingContext.fillStyle = "#D9D9D4";
  drawingContext.fillRect(contentLeft, cursorY, contentWidth, 3);
  cursorY += 80;
  drawWrapped(cardLines.footerText, 42, "500", "#3B3B38", 2, 60);
  cursorY += 40;
  drawWrapped(cardLines.sourceText, 36, "500", "#5E5E59", 5, 52);

  var bottomY = cardHeight - 120;
  if (cardLines.linkText !== "") {
    drawingContext.font = "600 40px " + fontFamily; drawingContext.fillStyle = "#111111";
    drawingContext.fillText(cardLines.linkText.replace(/^https:\/\//, ""), contentLeft, bottomY);
    bottomY -= 64;
  }
  if (cardLines.demoText !== "") {
    drawingContext.font = "800 40px " + fontFamily; drawingContext.fillStyle = "#B3261E";
    drawingContext.fillText(cardLines.demoText, contentLeft, bottomY);
  }
}

function openDutyCardSheet(dutyRoster, dutyPharmacy, opener) {
  var isWebPage = /^https?:$/.test(window.location.protocol);
  var cardContent = buildDutyCardContent(dutyRoster, dutyPharmacy, new Date(), {
    appUrl: isWebPage && window.location.protocol === "https:" ? window.location.origin + window.location.pathname : "",
    isDemo: true /* every record in this prototype is fictitious */
  });
  var overlayElement = document.createElement("div");
  overlayElement.className = "sheet-overlay";
  var sheetBodyHtml;
  if (cardContent.code !== "SUCCESS_CARD_BUILT") {
    sheetBodyHtml = '<p class="muted-text">' + escapeHtmlText(cardContent.message) + " Por isso a imagem não foi criada. Confirme por telefone com as farmácias.</p>";
  } else {
    sheetBodyHtml = '<canvas class="duty-card-canvas" data-duty-card-canvas aria-label="Prévia do cartão de plantão para o status do WhatsApp"></canvas>' +
      '<p class="muted-text">Imagem de 1080 × 1920, do tamanho do status do WhatsApp. Salve e publique no seu status.</p>' +
      '<a class="primary-button" data-duty-card-download download="' + escapeHtmlText(cardContent.fileName) + '" href="#">Salvar imagem</a>';
  }
  overlayElement.innerHTML = '<div class="product-sheet" role="dialog" aria-modal="true" aria-labelledby="duty-card-title">' +
    '<div class="sheet-head"><h2 class="sheet-title" id="duty-card-title" tabindex="-1">Imagem para o status do WhatsApp</h2>' +
    '<button type="button" class="sheet-close-button" data-duty-card-close aria-label="Fechar">✕</button></div>' + sheetBodyHtml + "</div>";
  document.body.appendChild(overlayElement);
  document.body.classList.add("sheet-open");
  if (cardContent.code === "SUCCESS_CARD_BUILT") {
    var canvasElement = overlayElement.querySelector("[data-duty-card-canvas]");
    drawDutyCardOnCanvas(canvasElement, cardContent);
    overlayElement.querySelector("[data-duty-card-download]").addEventListener("click", function (clickEvent) {
      try { clickEvent.currentTarget.href = canvasElement.toDataURL("image/png"); } catch (drawError) { clickEvent.preventDefault(); }
    });
  }
  function closeSheet() {
    overlayElement.remove();
    document.body.classList.remove("sheet-open");
    document.removeEventListener("keydown", onKeydown);
    if (opener && opener.focus) { opener.focus(); }
  }
  function onKeydown(keyEvent) { if (keyEvent.key === "Escape") { closeSheet(); } }
  document.addEventListener("keydown", onKeydown);
  overlayElement.addEventListener("click", function (clickEvent) { if (clickEvent.target === overlayElement) { closeSheet(); } });
  overlayElement.querySelector("[data-duty-card-close]").addEventListener("click", closeSheet);
  overlayElement.querySelector("#duty-card-title").focus();
}
