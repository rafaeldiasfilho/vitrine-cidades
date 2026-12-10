"use strict";
/* Category listing and the search screen (pharmacies show up by name only: no medicine prices, spec v1.1). */

function buildCategoryShareHtml(category) {
  var linkResult = buildCategoryLinkUrl(PUBLIC_STORE_BASE_URL, category.categorySlug);
  if (linkResult.code !== "SUCCESS_LINK_BUILT") { return ""; }
  return '<div class="category-share-row">' + buildShareLinkHtml(buildCategoryShareMessage(category.categoryName, DEMO_CITY.cityName, linkResult.linkUrl),
    linkResult.linkUrl, category.categoryName + " em " + DEMO_CITY.cityName, "Compartilhar esta categoria") + "</div>";
}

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
    buildCategoryShareHtml(category) +
    (categorySlug === "farmacias" ? '<div style="margin:14px 16px"><a class="ghost-button" href="#/farmacias">Ver escala de plantão</a></div>' : "");
  wireShareLinks(screenRootElement);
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
  if (foodSearch.code === "ERROR_QUERY_TOO_SHORT") {
    return '<div class="empty-state">Digite pelo menos 2 letras.<br>Experimente “coxinha”, “açaí” ou “bolo”.</div>';
  }
  var resultsHtml = "";
  var businessSearch = searchBusinessesByName(getAllDemoBusinesses(), queryText);
  if (businessSearch.businesses.length > 0) {
    resultsHtml += '<h2 class="section-heading">Comércios</h2>' + buildStorefrontStreetHtml(businessSearch.businesses);
  }
  if (foodSearch.matches.length > 0) { resultsHtml += buildFoodMatchesHtml(foodSearch.matches); }
  if (resultsHtml === "") {
    return '<div class="empty-state"><div class="empty-state-emoji" aria-hidden="true">🔍</div>Nada encontrado com esse nome.<br>Tente outra palavra, ou navegue pelas categorias no início.</div>' + buildSuggestStoreLinkHtml("Não encontrou? Sugira um estabelecimento");
  }
  return resultsHtml;
}

/* Before typing: a notice board with a few things people often look for; each note runs that search. */
var SEARCH_SUGGESTIONS = ["X-tudo", "Bolo", "Açaí", "Marmita", "Sorvete", "Farmácia"];

function buildSearchNoticeBoardHtml() {
  return '<div class="notice-board"><h2 class="notice-board-title">Mais procurados na cidade</h2><div class="notice-board-notes">' +
    SEARCH_SUGGESTIONS.map(function (suggestionText) {
      return '<button type="button" class="notice-note" data-search-suggestion="' + escapeHtmlText(suggestionText) + '">' + escapeHtmlText(suggestionText) + "</button>";
    }).join("") + '</div><p class="notice-board-hint">Compare preços nos cardápios: o mesmo lanche pode custar diferente em cada lugar.</p></div>';
}

/* The query lives in the address (#/buscar/<texto>), so coming back from a store shows the same results. */
function renderSearchScreen(screenRootElement, initialQueryText) {
  screenRootElement.innerHTML =
    '<div class="screen-header"><h1 class="screen-title">Buscar na cidade</h1></div>' +
    '<div class="search-input-wrap"><input id="search-query-input" class="field-input" type="search" ' +
    'placeholder="Lanche, bolo, loja…" autocomplete="off" aria-label="Buscar produto ou comércio"></div>' +
    '<div id="search-results-area">' + buildSearchNoticeBoardHtml() + "</div>";

  var searchInputElement = document.getElementById("search-query-input");
  var searchResultsElement = document.getElementById("search-results-area");
  var searchMissTimer = null;
  function showResultsFor(queryText) {
    searchResultsElement.innerHTML = queryText.trim() === "" ? buildSearchNoticeBoardHtml() : buildSearchResultsHtml(queryText);
    /* The city manager learns what people look for and do not find: noted only when they stop typing. */
    window.clearTimeout(searchMissTimer);
    if (searchResultsElement.querySelector(".empty-state-emoji")) {
      searchMissTimer = window.setTimeout(function () { submitSearchMiss(queryText); }, 1500);
    }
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
