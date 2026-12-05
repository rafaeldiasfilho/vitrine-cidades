"use strict";
/* Category listing and the search screen with pharmacy price comparison. */

function renderCategoryScreen(screenRootElement, categorySlug) {
  var category = findDemoCategoryBySlug(categorySlug);
  if (!category) {
    screenRootElement.innerHTML = '<div class="empty-state"><div class="empty-state-emoji" aria-hidden="true">🤔</div><h1 class="screen-title">Categoria não encontrada</h1>' +
      "<p>O link pode estar errado ou a categoria saiu da vitrine.</p></div>" +
      '<a class="primary-button empty-state-action" href="#/">Voltar ao início</a>';
    return;
  }
  var categoryBusinesses = getAllDemoBusinesses().filter(function (business) { return business.categorySlug === categorySlug; });
  screenRootElement.innerHTML =
    '<div class="screen-header"><a class="back-button" href="#/" aria-label="Voltar">←</a>' +
    '<h1 class="screen-title"><span aria-hidden="true">' + category.categoryEmoji + "</span> " + escapeHtmlText(category.categoryName) + "</h1></div>" +
    (categoryBusinesses.length === 0
      ? '<div class="empty-state">Ainda não há comércios nesta categoria.</div>'
      : buildStorefrontStreetHtml(categoryBusinesses)) +
    (categorySlug === "farmacias" ? '<div style="margin:14px 16px"><a class="ghost-button" href="#/farmacias">Ver escala de plantão</a></div>' : "");
}

function buildPharmacyOffersHtml(pharmacyOffers) {
  var offerRows = pharmacyOffers.map(function (offer) {
    var priceHtml = offer.quoteOnly
      ? '<span class="info-tag">sob orçamento</span>'
      : (Number.isInteger(offer.priceCents) ? "<span class=\"price-tag\">" + formatPriceCentsAsBRL(offer.priceCents) + "</span>" : '<span class="muted-text">preço indisponível</span>');
    return '<div class="pharmacy-price-row"><span>' + escapeHtmlText(offer.productName) +
      '<span class="price-updated-note">' + escapeHtmlText(offer.pharmacyName) + " — atualizado em " + formatIsoDateAsPt(offer.priceUpdatedOn) + "</span></span>" +
      "<span>" + priceHtml + "</span></div>";
  }).join("");
  return '<h2 class="section-heading">Preços nas farmácias (menor primeiro)</h2>' +
    '<div class="business-list">' + offerRows + "</div>";
}

function buildFoodMatchesHtml(foodMatches) {
  var matchRows = annotateCheapestFoodMatches(foodMatches).map(function (foodMatch) {
    var cheapestHtml = foodMatch.isCheapest ? ' <span class="info-tag tag-cheapest">mais barato entre ' + foodMatch.placesCount + " lugares</span>" : "";
    return '<a class="business-row" href="#/loja/' + foodMatch.businessSlug + '">' +
      '<span class="business-row-emoji business-row-ad" aria-hidden="true">' + buildProductAdPictureHtml(resolveProductAd(findDemoBusinessBySlug(foodMatch.businessSlug), foodMatch.product), "thumb") + "</span>" +
      "<span><span class=\"business-row-name\">" + escapeHtmlText(foodMatch.product.productName) + "</span>" +
      '<span class="business-row-meta">' + escapeHtmlText(foodMatch.businessName) + "</span>" + '<span class="menu-product-price"><span class="price-tag">' + formatPriceCentsAsBRL(foodMatch.product.priceCents) + "</span></span>" + cheapestHtml +
      (foodMatch.product.soldOut ? ' <span class="info-tag tag-soldout">esgotado</span>' : "") + "</span></a>";
  }).join("");
  return '<h2 class="section-heading">Nos cardápios</h2><div class="business-list">' + matchRows + "</div>";
}

function buildSearchResultsHtml(queryText) {
  var foodSearch = searchFoodProductMatches(DEMO_FOOD_BUSINESSES, queryText);
  var pharmacySearch = searchPharmacyProductOffers(DEMO_PHARMACIES, queryText);
  if (foodSearch.code === "ERROR_QUERY_TOO_SHORT") {
    return '<div class="empty-state">Digite pelo menos 2 letras.<br>Experimente “coxinha”, “açaí” ou “dipirona”.</div>';
  }
  var resultsHtml = "";
  var businessSearch = searchBusinessesByName(getAllDemoBusinesses(), queryText);
  if (businessSearch.businesses.length > 0) {
    resultsHtml += '<h2 class="section-heading">Comércios</h2>' + buildStorefrontStreetHtml(businessSearch.businesses);
  }
  if (foodSearch.matches.length > 0) { resultsHtml += buildFoodMatchesHtml(foodSearch.matches); }
  if (pharmacySearch.offers.length > 0) { resultsHtml += buildPharmacyOffersHtml(pharmacySearch.offers); }
  if (resultsHtml === "") {
    return '<div class="empty-state"><div class="empty-state-emoji" aria-hidden="true">🔍</div>Nada encontrado com esse nome.<br>Tente outra palavra, ou navegue pelas categorias no início.</div>';
  }
  return resultsHtml;
}

/* Before typing: a notice board with a few things people often look for; each note runs that search. */
var SEARCH_SUGGESTIONS = ["X-tudo", "Bolo", "Açaí", "Dipirona", "Marmita", "Protetor solar"];

function buildSearchNoticeBoardHtml() {
  return '<div class="notice-board"><h2 class="notice-board-title">Mais procurados na cidade</h2><div class="notice-board-notes">' +
    SEARCH_SUGGESTIONS.map(function (suggestionText) {
      return '<button type="button" class="notice-note" data-search-suggestion="' + escapeHtmlText(suggestionText) + '">' + escapeHtmlText(suggestionText) + "</button>";
    }).join("") + '</div><p class="notice-board-hint">Compare preços: a mesma dipirona pode custar diferente em cada farmácia.</p></div>';
}

/* The query lives in the address (#/buscar/<texto>), so coming back from a store shows the same results. */
function renderSearchScreen(screenRootElement, initialQueryText) {
  screenRootElement.innerHTML =
    '<div class="screen-header"><h1 class="screen-title">Buscar na cidade</h1></div>' +
    '<div class="search-input-wrap"><input id="search-query-input" class="field-input" type="search" ' +
    'placeholder="Lanche, bolo, remédio…" autocomplete="off" aria-label="Buscar produto ou comércio"></div>' +
    '<div id="search-results-area">' + buildSearchNoticeBoardHtml() + "</div>";

  var searchInputElement = document.getElementById("search-query-input");
  var searchResultsElement = document.getElementById("search-results-area");
  function showResultsFor(queryText) {
    searchResultsElement.innerHTML = queryText.trim() === "" ? buildSearchNoticeBoardHtml() : buildSearchResultsHtml(queryText);
  }
  function rememberQueryInAddress(queryText) {
    var trimmedQuery = queryText.trim();
    var searchHash = trimmedQuery ? "#/buscar/" + encodeURIComponent(trimmedQuery) : "#/buscar";
    try { window.history.replaceState(window.history.state, "", searchHash); } catch (historyError) { /* file:// on some browsers */ }
  }
  searchInputElement.addEventListener("input", function () { showResultsFor(searchInputElement.value); rememberQueryInAddress(searchInputElement.value); });
  searchResultsElement.addEventListener("click", function (clickEvent) {
    var suggestionButton = clickEvent.target.closest("[data-search-suggestion]");
    if (!suggestionButton) { return; }
    searchInputElement.value = suggestionButton.getAttribute("data-search-suggestion");
    showResultsFor(searchInputElement.value);
    rememberQueryInAddress(searchInputElement.value);
  });
  if (typeof initialQueryText === "string" && initialQueryText.trim() !== "") {
    searchInputElement.value = initialQueryText;
    showResultsFor(initialQueryText);
    return; /* coming back to results: no keyboard popping up */
  }
  searchInputElement.focus();
}
