"use strict";
/* Home: awning header, on-duty pharmacy banner, categories, open now, highlights. */

function buildDutyBannerHtml() {
  var dutyResult = findPharmacyOnDutyForDate(DEMO_PHARMACY_DUTY_ROTATION, new Date());
  if (dutyResult.code !== "SUCCESS_DUTY_FOUND") { return ""; }
  var dutyPharmacy = findDemoBusinessBySlug(dutyResult.pharmacySlug);
  if (!dutyPharmacy) { return ""; }
  var callAction = buildPharmacyCallAction(dutyPharmacy.phoneLine);
  var callButtonHtml = "";
  if (callAction.code === "SUCCESS_LINK_BUILT") { callButtonHtml = '<a class="call-button call-button-compact" href="' + callAction.linkUrl + '">Ligar</a>'; }
  if (callAction.code === "SUCCESS_DEMO_CALL") { callButtonHtml = '<button type="button" class="call-button call-button-compact" data-demo-call>Ligar</button>'; }
  return '<div class="duty-banner"><a class="duty-banner-link" href="#/farmacias">' +
    '<span class="duty-banner-label">Farmácia de plantão hoje</span>' +
    '<span class="duty-banner-name">' + escapeHtmlText(dutyPharmacy.businessName) + "</span>" +
    '<span class="duty-banner-address">' + escapeHtmlText(dutyPharmacy.addressLine) + " — toque para ver a semana</span></a>" +
    callButtonHtml + "</div>";
}

function buildCategoryGridHtml() {
  var categoryTiles = DEMO_CATEGORIES.map(function (category) {
    return '<a class="category-tile tile-' + category.categorySlug + '" href="#/categoria/' + category.categorySlug + '">' +
      '<span class="category-tile-emoji" aria-hidden="true">' + category.categoryEmoji + "</span><span>" + escapeHtmlText(category.categoryName) + "</span></a>";
  }).join("");
  return '<div class="category-grid">' + categoryTiles + "</div>";
}

function buildOpenNowRailHtml() {
  var openBusinesses = getAllDemoBusinesses().filter(function (business) {
    return getBusinessOpenStatus(business.weeklyHours, new Date()).isOpenNow;
  });
  if (openBusinesses.length === 0) {
    return '<div class="empty-state">Nenhum comércio aberto neste horário. Os horários são reais: volte mais tarde ou veja os cardápios mesmo assim.</div>';
  }
  var openCards = openBusinesses.map(function (business) {
    return '<a class="open-now-card" href="#/loja/' + business.businessSlug + '">' +
      '<div class="open-now-emoji" aria-hidden="true">' + business.coverEmoji + "</div>" +
      '<div class="open-now-name">' + escapeHtmlText(business.businessName) + "</div>" +
      '<div class="open-now-meta">' + (business.avgPrepMinutes > 0 ? "~" + business.avgPrepMinutes + " min" : "ver horários") + "</div></a>";
  }).join("");
  return '<div class="open-now-rail">' + openCards + "</div>";
}

function buildHighlightedBusinessesHtml() {
  var highlightedBusinesses = getAllDemoBusinesses().filter(function (business) { return business.isHighlighted; });
  if (highlightedBusinesses.length === 0) { return ""; }
  return '<h2 class="section-heading">Destaques da cidade</h2>' +
    '<div class="business-list">' + highlightedBusinesses.map(buildBusinessRowHtml).join("") + "</div>";
}

function renderHomeScreen(screenRootElement) {
  screenRootElement.innerHTML =
    '<header class="home-awning">' +
    '<h1 class="home-city-name">Vitrine de ' + escapeHtmlText(DEMO_CITY.cityName) + "</h1>" +
    '<div class="home-awning-subtitle">O comércio da cidade inteira na sua mão</div>' +
    '<a class="awning-merchant-link" href="#/seu-comercio">Tem um comércio? Veja sua loja aqui →</a></header>' +
    '<div class="home-content">' +
    buildDutyBannerHtml() +
    '<h2 class="section-heading">O que você procura?</h2>' + buildCategoryGridHtml() +
    '<h2 class="section-heading">Abertos agora</h2>' + buildOpenNowRailHtml() +
    buildHighlightedBusinessesHtml() +
    '<h2 class="section-heading">Para comerciantes</h2>' +
    '<div class="merchant-links"><a class="ghost-button" href="#/seu-comercio">Veja sua loja no app</a>' +
    '<a class="ghost-button" href="#/painel">Painel do comerciante</a>' +
    '<a class="ghost-button" href="#/divulgar">Folheto com QR code</a></div>' +
    '<div class="demo-footer-note">Demonstração com comércios, preços e telefones fictícios.</div></div>';
}
