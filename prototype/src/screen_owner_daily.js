"use strict";
/* "Hoje na loja" in the owner panel (#/painel): one tap for "fechado hoje", "feito hoje" per product and the
   "Sobrou hoje" bag. Everything expires by itself tomorrow (owner_daily_logic.js, owner_daily_state.js). */

function buildOwnerDailyHtml(business) {
  var isClosedToday = Boolean(business.closedTodayOn);
  var offerResult = resolveLeftoverOfferNow(business);
  var currentOffer = offerResult.offer || readStoredLeftoverOffer(business.businessSlug) || business.leftoverOfferSeed || {};
  var madeTodayRows = (business.menuSections || []).map(function (menuSection) {
    return menuSection.products.map(function (menuProduct) {
      var isMadeToday = Boolean(readMadeTodayIsoDate(business.businessSlug, menuProduct.productSlug)) &&
        readMadeTodayIsoDate(business.businessSlug, menuProduct.productSlug) === formatLocalIsoDate(new Date());
      return '<label class="addon-option"><input type="checkbox" data-made-today-slug="' + escapeHtmlText(menuProduct.productSlug) + '"' + (isMadeToday ? " checked" : "") + "> " +
        escapeHtmlText(menuProduct.productName) + "</label>";
    }).join("");
  }).join("");
  var offerStatusText = {
    SUCCESS_OFFER_ACTIVE: "No ar: " + (offerResult.offer ? offerResult.offer.quantityLeft : 0) + " sacola(s), retirada até as " + (offerResult.pickupUntilLabel || "") + ".",
    SUCCESS_OFFER_SOLD_OUT: "Acabou por hoje: os clientes veem \"acabou\".",
    ERROR_OFFER_EXPIRED: "O horário de retirada de hoje já passou: o aviso saiu sozinho.",
    ERROR_NO_OFFER: "Nenhuma sacola hoje.",
    ERROR_STORE_CLOSED: "A loja está fechada agora: a sacola só aparece para os clientes com a loja aberta."
  }[offerResult.code] || "Confira os campos.";
  return '<section class="owner-daily" aria-labelledby="owner-daily-title"><h2 class="section-heading" id="owner-daily-title">Hoje na loja</h2>' +
    '<div class="owner-daily-card"><label class="owner-daily-switch"><input type="checkbox" id="closed-today-switch"' + (isClosedToday ? " checked" : "") + ">" +
    "<span><strong>Fechado hoje</strong><span class=\"muted-text block-text\">Imprevisto? Um toque e a loja aparece fechada até amanhã, sem receber pedido.</span></span></label></div>" +
    '<div class="owner-daily-card"><p class="owner-daily-card-title"><strong>Feito hoje</strong> <span class="muted-text">a etiqueta some sozinha amanhã</span></p>' + madeTodayRows + "</div>" +
    '<form class="owner-daily-card" id="leftover-form" novalidate><p class="owner-daily-card-title"><strong>Sobrou hoje</strong> <span class="muted-text">sacola do fim do dia, com retirada</span></p>' +
    '<p class="muted-text leftover-status" id="leftover-status" aria-live="polite">' + escapeHtmlText(offerStatusText) + "</p>" +
    '<div class="field-group"><label class="field-label" for="leftover-content-input">O que vem na sacola</label>' +
    '<input id="leftover-content-input" class="field-input" maxlength="' + LEFTOVER_CONTENT_MAX_CHARS + '" value="' + escapeHtmlText(currentOffer.contentText || "") + '" placeholder="Ex.: pães doces e salgados, uns 6"></div>' +
    '<div class="leftover-form-row"><div class="field-group"><label class="field-label" for="leftover-quantity-input">Quantas</label>' +
    '<input id="leftover-quantity-input" class="field-input" type="number" inputmode="numeric" min="0" max="50" value="' + (Number.isInteger(currentOffer.quantityLeft) ? currentOffer.quantityLeft : 5) + '"></div>' +
    '<div class="field-group"><label class="field-label" for="leftover-price-input">Preço</label>' +
    '<input id="leftover-price-input" class="field-input" inputmode="decimal" value="' + (Number.isInteger(currentOffer.priceCents) ? formatPriceCentsAsBRL(currentOffer.priceCents) : "") + '" placeholder="R$ 10,00"></div>' +
    '<div class="field-group"><label class="field-label" for="leftover-until-input">Retirar até</label>' +
    '<input id="leftover-until-input" class="field-input" type="time" value="' + escapeHtmlText(currentOffer.pickupUntil || "18:00") + '"></div></div>' +
    '<div class="leftover-form-actions"><button type="submit" class="primary-button">Pôr no ar</button>' +
    '<button type="button" class="ghost-button" id="leftover-take-button">Saiu uma</button>' +
    '<button type="button" class="ghost-button" id="leftover-end-button">Acabou</button></div></form></section>';
}

function readLeftoverFormOffer(screenRootElement) {
  return {
    contentText: screenRootElement.querySelector("#leftover-content-input").value.trim(),
    quantityLeft: Number(screenRootElement.querySelector("#leftover-quantity-input").value),
    priceCents: parseBrlPriceToCents(screenRootElement.querySelector("#leftover-price-input").value),
    pickupUntil: screenRootElement.querySelector("#leftover-until-input").value
  };
}

function wireOwnerDaily(screenRootElement, business, rerenderPanel) {
  var closedSwitch = screenRootElement.querySelector("#closed-today-switch");
  if (!closedSwitch) { return; }
  closedSwitch.addEventListener("change", function () {
    setBusinessClosedToday(findDemoBusinessBySlug(business.businessSlug), closedSwitch.checked);
    showToastMessage(closedSwitch.checked ? "Pronto: a loja aparece fechada hoje. Amanhã volta sozinha." : "Pronto: a loja voltou ao horário normal.");
    rerenderPanel();
  });
  screenRootElement.querySelectorAll("[data-made-today-slug]").forEach(function (madeTodayCheckbox) {
    madeTodayCheckbox.addEventListener("change", function () {
      setProductMadeToday(business.businessSlug, madeTodayCheckbox.getAttribute("data-made-today-slug"), madeTodayCheckbox.checked);
      showToastMessage(madeTodayCheckbox.checked ? "Pronto: \"feito hoje\" aparece no cardápio até o fim do dia." : "Etiqueta tirada.");
    });
  });
  screenRootElement.querySelector("#leftover-form").addEventListener("submit", function (submitEvent) {
    submitEvent.preventDefault();
    var formOffer = readLeftoverFormOffer(screenRootElement);
    var checkResult = resolveLeftoverOffer(business, Object.assign({}, formOffer, { offerDate: formatLocalIsoDate(new Date()) }), new Date());
    if (checkResult.code === "ERROR_OFFER_EXPIRED") { showToastMessage("Esse horário de retirada já passou. Escolha um mais tarde."); return; }
    if (checkResult.code.indexOf("SUCCESS") !== 0) { showToastMessage("Confira o que vem na sacola, a quantidade e o preço."); return; }
    saveLeftoverOffer(business.businessSlug, formOffer);
    showToastMessage("Pronto: a sacola está no ar na loja e no início do app.");
    rerenderPanel();
  });
  [["#leftover-take-button", false], ["#leftover-end-button", true]].forEach(function (buttonRow) {
    screenRootElement.querySelector(buttonRow[0]).addEventListener("click", function () {
      var offerResult = resolveLeftoverOfferNow(business);
      if (!offerResult.offer) { showToastMessage("Ponha uma sacola no ar primeiro."); return; }
      var updatedOffer = buttonRow[1] ? Object.assign({}, offerResult.offer, { quantityLeft: 0 }) : (takeOneLeftoverBag(offerResult.offer).offer || offerResult.offer);
      saveLeftoverOffer(business.businessSlug, updatedOffer);
      rerenderPanel();
    });
  });
}
