"use strict";
/* Moradores ajudam a manter a cidade certa: "Informar erro" (janela na loja), "Sugira um estabelecimento" (#/sugerir) e
   "Tenho interesse" nos produtos esgotados. Lógica em community_reports_logic.js; guardado só neste aparelho. */

var COMMUNITY_ERROR_MESSAGES = {
  ERROR_REPORT_REASON_MISSING: "Escolha o que está errado.",
  ERROR_REPORT_NOTE_NEEDED: "Conte em uma frase qual é o problema.",
  ERROR_REPORT_STORE_MISSING: "Não achamos a loja. Volte e tente de novo.",
  ERROR_SUGGESTION_NAME_TOO_SHORT: "Escreva o nome do estabelecimento."
};

function buildReportErrorButtonHtml(business) {
  return '<div class="report-error-line"><button type="button" class="report-error-button" data-report-error-slug="' + escapeHtmlText(business.businessSlug) + '">Algo errado aqui? Informar erro</button></div>';
}

function buildSuggestStoreLinkHtml(introText) {
  return '<a class="suggest-store-link" href="#/sugerir"><span aria-hidden="true">➕</span> ' + escapeHtmlText(introText) + "</a>";
}

function buildInterestButtonHtml(business, menuProduct) {
  var alreadyCounted = readHasInterestToday(business.businessSlug, menuProduct.productSlug);
  return '<div class="interest-line"><button type="button" class="interest-button" data-interest-product="' + escapeHtmlText(menuProduct.productSlug) + '" aria-label="Tenho interesse em ' + escapeHtmlText(menuProduct.productName) + '"' +
    (alreadyCounted ? ' disabled aria-disabled="true">Interesse anotado ✓' : ">Tenho interesse") + "</button></div>";
}

/* The sheet closes with the ✕, the Escape key or a tap on the dark area; focus goes back to the button that opened it. */
function openErrorReportSheet(business, opener) {
  var reasonRows = ERROR_REPORT_REASONS.map(function (reason) {
    return '<label class="addon-option"><input type="radio" name="report-reason" value="' + reason.reasonKey + '"> ' + escapeHtmlText(reason.reasonLabel) + "</label>";
  }).join("");
  var overlayElement = document.createElement("div");
  overlayElement.className = "sheet-overlay";
  overlayElement.innerHTML = '<div class="product-sheet" role="dialog" aria-modal="true" aria-labelledby="report-title">' +
    '<div class="sheet-head"><h2 class="sheet-title" id="report-title" tabindex="-1">Informar erro em ' + escapeHtmlText(business.businessName) + "</h2>" +
    '<button type="button" class="sheet-close-button" id="report-close" aria-label="Fechar">✕</button></div>' +
    '<p class="muted-text">Seu aviso vai para a loja conferir. Ele não muda nada sozinho e não pede seu nome nem seu telefone.</p>' +
    '<fieldset class="report-reasons"><legend class="field-label">O que está errado?</legend>' + reasonRows + "</fieldset>" +
    '<div class="field-group" style="margin:14px 0"><label class="field-label" for="report-note">Quer explicar? (opcional)</label>' +
    '<input id="report-note" class="field-input" maxlength="200" placeholder="Ex.: o número agora termina em 45"></div>' +
    '<p class="field-error-text error-visible" id="report-error" role="alert"></p>' +
    '<button type="button" class="primary-button" id="report-send" style="margin:0">Enviar aviso</button></div>';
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
  overlayElement.querySelector("#report-close").addEventListener("click", closeSheet);
  overlayElement.querySelector("#report-send").addEventListener("click", function () {
    var checkedReason = overlayElement.querySelector('input[name="report-reason"]:checked');
    var resultCode = submitErrorReport({
      businessSlug: business.businessSlug, reasonKey: checkedReason ? checkedReason.value : "", noteText: overlayElement.querySelector("#report-note").value
    });
    if (resultCode !== "SUCCESS_ERROR_REPORT_SAVED") {
      overlayElement.querySelector("#report-error").textContent = COMMUNITY_ERROR_MESSAGES[resultCode] || "Não deu para enviar. Tente de novo.";
      return;
    }
    closeSheet();
    showToastMessage("Obrigado! A loja vai conferir o aviso.");
  });
  overlayElement.querySelector("#report-title").focus();
}

function wireCommunityReports(screenRootElement, business) {
  screenRootElement.querySelectorAll("[data-report-error-slug]").forEach(function (reportButton) {
    reportButton.addEventListener("click", function () { openErrorReportSheet(business, reportButton); });
  });
  screenRootElement.querySelectorAll("[data-interest-product]").forEach(function (interestButton) {
    interestButton.addEventListener("click", function () {
      var resultCode = submitInterest(business.businessSlug, interestButton.getAttribute("data-interest-product"));
      if (resultCode === "SUCCESS_INTEREST_SAVED" || resultCode === "SUCCESS_INTEREST_ALREADY_COUNTED") {
        interestButton.textContent = "Interesse anotado ✓";
        interestButton.disabled = true;
        interestButton.setAttribute("aria-disabled", "true");
        showToastMessage("Anotado. A loja vê só quantas pessoas querem, não quem.");
      }
    });
  });
}

function renderSuggestStoreScreen(screenRootElement) {
  var categoryOptions = DEMO_CATEGORIES.map(function (category) {
    return '<option value="' + escapeHtmlText(category.categoryName) + '">' + escapeHtmlText(category.categoryName) + "</option>";
  }).join("");
  screenRootElement.innerHTML = '<div class="suggest-store"><div class="screen-header"><a class="back-button" href="#/" aria-label="Voltar">←</a></div>' +
    '<h1 class="screen-title" tabindex="-1">Sugira um estabelecimento</h1>' +
    '<p class="muted-text">Conhece um comércio de ' + escapeHtmlText(DEMO_CITY.cityName) + " que ainda não está aqui? Conte. Não pedimos seu nome nem seu telefone, e a sugestão não publica nada: a equipe confere antes.</p>" +
    '<div class="field-group"><label class="field-label" for="suggest-name">Nome do estabelecimento</label><input id="suggest-name" class="field-input" maxlength="80" autocomplete="off"></div>' +
    '<div class="field-group"><label class="field-label" for="suggest-category">Tipo de comércio (opcional)</label><select id="suggest-category" class="field-input"><option value="">Escolha…</option>' + categoryOptions + '<option value="Outro">Outro</option></select></div>' +
    '<div class="field-group"><label class="field-label" for="suggest-where">Onde fica? (opcional)</label><input id="suggest-where" class="field-input" maxlength="120" placeholder="Rua ou bairro"></div>' +
    '<div class="field-group"><label class="field-label" for="suggest-note">Mais alguma coisa? (opcional)</label><input id="suggest-note" class="field-input" maxlength="200"></div>' +
    '<p class="field-error-text error-visible" id="suggest-error" role="alert"></p>' +
    '<button type="button" class="primary-button" id="suggest-send">Enviar sugestão</button>' +
    '<p class="muted-text" id="suggest-done" role="status"></p></div>';
  screenRootElement.querySelector("#suggest-send").addEventListener("click", function () {
    var resultCode = submitStoreSuggestion({
      storeName: screenRootElement.querySelector("#suggest-name").value, categoryText: screenRootElement.querySelector("#suggest-category").value,
      whereText: screenRootElement.querySelector("#suggest-where").value, noteText: screenRootElement.querySelector("#suggest-note").value
    });
    if (resultCode !== "SUCCESS_SUGGESTION_SAVED") {
      screenRootElement.querySelector("#suggest-error").textContent = COMMUNITY_ERROR_MESSAGES[resultCode] || "Não deu para enviar. Tente de novo.";
      return;
    }
    screenRootElement.querySelector("#suggest-error").textContent = "";
    ["#suggest-name", "#suggest-where", "#suggest-note"].forEach(function (fieldSelector) { screenRootElement.querySelector(fieldSelector).value = ""; });
    screenRootElement.querySelector("#suggest-done").textContent = "Obrigado! Sua sugestão foi anotada. Quer sugerir outro? É só escrever de novo.";
  });
}

/* Owner dashboard card: only counts. "Tenho interesse" never shows who. */
function buildOwnerCommunityCardHtml(business) {
  var summary = readCommunitySummaryForBusiness(business.businessSlug);
  var interestRows = [];
  business.menuSections.forEach(function (menuSection) {
    menuSection.products.forEach(function (menuProduct) {
      var interestCount = summary.interestByProduct[menuProduct.productSlug];
      if (interestCount) { interestRows.push("<li>" + escapeHtmlText(menuProduct.productName) + ": <strong>" + interestCount + (interestCount === 1 ? " pessoa quer" : " pessoas querem") + "</strong></li>"); }
    });
  });
  var errorRows = Object.keys(summary.errorsByReason).map(function (reasonKey) {
    return "<li>" + escapeHtmlText(describeErrorReason(reasonKey)) + ": <strong>" + summary.errorsByReason[reasonKey] + "</strong></li>";
  });
  var bodyHtml = interestRows.length + errorRows.length === 0
    ? '<p class="owner-lead">Nenhum aviso de moradores nos últimos 30 dias.</p>'
    : (errorRows.length ? '<h3 class="owner-subtitle">Avisos de erro (confira se está certo)</h3><ul class="tip-list">' + errorRows.join("") + "</ul>" : "") +
      (interestRows.length ? '<h3 class="owner-subtitle">Tenho interesse (produto esgotado)</h3><ul class="tip-list">' + interestRows.join("") + "</ul>" : "");
  return '<section class="owner-card owner-community" aria-labelledby="owner-community-title"><h2 class="owner-card-title" id="owner-community-title">O que os moradores avisaram</h2>' + bodyHtml +
    '<p class="muted-text">Só totais, sem nome de ninguém. Os avisos somem sozinhos em 30 dias.</p></section>';
}
