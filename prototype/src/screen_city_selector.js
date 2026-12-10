"use strict";
/* Seletor de cidade no topo do início ("Ibirá ▾", Especificação Mestra v1.1, seção 4.1). Hoje só há Ibirá: a lista mostra a
   cidade ativa e diz que as outras entram quando houver comércios nelas. A escolha ainda não muda nada (uma cidade só). */

function buildCitySelectorButtonHtml() {
  return '<button type="button" class="city-selector-button" id="city-selector-button" aria-haspopup="dialog">' + escapeHtmlText(DEMO_CITY.cityName) + ' <span aria-hidden="true">▾</span>' +
    '<span class="visually-hidden"> (trocar de cidade)</span></button>';
}

function openCitySelectorSheet(opener) {
  var cityRows = DEMO_CITY_OPTIONS.map(function (cityOption) {
    var isCurrent = cityOption.citySlug === DEMO_CITY.citySlug;
    return '<li class="city-option' + (isCurrent ? " city-option-current" : "") + '"' + (isCurrent ? ' aria-current="true"' : "") + ">" +
      "<span>" + escapeHtmlText(cityOption.cityName) + " · " + escapeHtmlText(cityOption.stateCode) + "</span>" + (isCurrent ? '<span class="city-option-tag">você está aqui</span>' : "") + "</li>";
  }).join("");
  var overlayElement = document.createElement("div");
  overlayElement.className = "sheet-overlay";
  overlayElement.innerHTML = '<div class="product-sheet" role="dialog" aria-modal="true" aria-labelledby="city-title">' +
    '<div class="sheet-head"><h2 class="sheet-title" id="city-title" tabindex="-1">Sua cidade</h2>' +
    '<button type="button" class="sheet-close-button" id="city-close" aria-label="Fechar">✕</button></div>' +
    '<ul class="city-option-list">' + cityRows + "</ul>" +
    '<p class="muted-text">Outras cidades entram quando houver comércios nelas. Conhece um comércio de outra cidade? ' +
    '<a href="#/sugerir" id="city-suggest-link">Sugira um estabelecimento</a>.</p></div>';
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
  overlayElement.querySelector("#city-close").addEventListener("click", closeSheet);
  overlayElement.querySelector("#city-suggest-link").addEventListener("click", function () { document.removeEventListener("keydown", onKeydown); overlayElement.remove(); document.body.classList.remove("sheet-open"); });
  overlayElement.querySelector("#city-title").focus();
}

function wireCitySelector(screenRootElement) {
  var selectorButton = screenRootElement.querySelector("#city-selector-button");
  if (selectorButton) { selectorButton.addEventListener("click", function () { openCitySelectorSheet(selectorButton); }); }
}
