"use strict";
/* Home: awning header, on-duty pharmacy banner, categories, open now, highlights. */

function buildDutyBannerHtml() {
  var dutyResult = findPharmacyOnDutyForDate(DEMO_PHARMACY_DUTY_ROSTER, new Date());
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
    '<span class="duty-banner-address">' + escapeHtmlText(dutyPharmacy.addressLine) + " — toque para ver a semana</span>" +
    '<span class="duty-banner-address">Semana de ' + escapeHtmlText(formatDutyPeriodLabel(dutyResult.periodStartDate, dutyResult.periodEndDate)) +
    " · escala atualizada em " + escapeHtmlText(formatDutyUpdatedDate(DEMO_PHARMACY_DUTY_ROSTER)) + "</span></a>" +
    callButtonHtml + "</div>";
}

function buildCategoryGridHtml() {
  var categoryTiles = DEMO_CATEGORIES.map(function (category) {
    return '<a class="category-tile tile-' + category.categorySlug + '" href="#/categoria/' + category.categorySlug + '">' +
      '<span class="category-tile-emoji" aria-hidden="true">' + category.categoryEmoji + "</span><span>" + escapeHtmlText(category.categoryName) + "</span></a>";
  }).join("");
  return '<div class="category-grid">' + categoryTiles + "</div>";
}

/* "Abertos agora" hangs on a clothesline: cards on cords of different lengths (adapted from the lanyard-rail and
   pendulum prompts). Scrolling the line sideways makes them swing and settle; nothing moves with reduced motion. */
var HANG_DROPS_PX = [0, 8, 3, 11];

function attachClotheslineSway(railElement) {
  if (readPrefersReducedMotion()) { return; }
  var cardElements = Array.prototype.slice.call(railElement.querySelectorAll(".open-now-card"));
  if (cardElements.length === 0) { return; }
  var swingStates = cardElements.map(function (cardElement, cardIndex) {
    return { angle: 0, velocity: 0, stiffness: 120 - (cardIndex % 4) * 14 };
  });
  var lastScrollLeft = railElement.scrollLeft;
  var lastFrameTime = 0;
  var frameId = 0;
  function stepClothesline(frameTime) {
    if (!railElement.isConnected) { frameId = 0; return; }
    var elapsedSeconds = Math.min(0.05, (frameTime - lastFrameTime) / 1000) / 2;
    lastFrameTime = frameTime;
    var stillMoving = false;
    swingStates.forEach(function (swingState, cardIndex) {
      for (var stepIndex = 0; stepIndex < 2; stepIndex++) {
        swingState.velocity += (-swingState.stiffness * swingState.angle - 0.36 * Math.sqrt(swingState.stiffness) * swingState.velocity) * elapsedSeconds;
        swingState.angle = Math.max(-9, Math.min(9, swingState.angle + swingState.velocity * elapsedSeconds));
      }
      if (Math.abs(swingState.angle) > 0.05 || Math.abs(swingState.velocity) > 0.5) { stillMoving = true; }
      cardElements[cardIndex].style.transform = "rotate(" + swingState.angle.toFixed(2) + "deg)";
    });
    if (stillMoving) { frameId = window.requestAnimationFrame(stepClothesline); return; }
    frameId = 0;
    cardElements.forEach(function (cardElement) { cardElement.style.transform = ""; });
  }
  railElement.addEventListener("scroll", function () {
    var deltaX = railElement.scrollLeft - lastScrollLeft;
    lastScrollLeft = railElement.scrollLeft;
    var kickSpeed = Math.max(-40, Math.min(40, -deltaX * 1.6));
    swingStates.forEach(function (swingState) { swingState.velocity += kickSpeed; });
    if (!frameId) { lastFrameTime = performance.now(); frameId = window.requestAnimationFrame(stepClothesline); }
  }, { passive: true });
}

function buildOpenNowRailHtml() {
  var openBusinesses = getAllDemoBusinesses().filter(function (business) {
    return getBusinessOpenStatusNow(business).isOpenNow;
  });
  if (openBusinesses.length === 0) {
    return '<div class="empty-state">Nenhum comércio aberto neste horário. Os horários são reais: volte mais tarde ou veja os cardápios mesmo assim.</div>';
  }
  var openCards = openBusinesses.map(function (business, cardIndex) {
    return '<a class="open-now-card" href="#/loja/' + business.businessSlug + '" style="' + buildStoreColorStyle(business) + ";--hang-drop:" + HANG_DROPS_PX[cardIndex % HANG_DROPS_PX.length] + 'px">' +
      '<div class="open-now-emoji" aria-hidden="true">' + business.coverEmoji + "</div>" +
      '<div class="open-now-name">' + escapeHtmlText(business.businessName) + "</div>" +
      '<div class="open-now-meta">' + (business.avgPrepMinutes > 0 ? "~" + business.avgPrepMinutes + " min" : "ver horários") + "</div></a>";
  }).join("");
  return '<div class="open-now-line"><div class="open-now-rail">' + openCards + "</div></div>";
}

function buildHighlightedBusinessesHtml() {
  var highlightedBusinesses = getAllDemoBusinesses().filter(function (business) { return business.isHighlighted; });
  if (highlightedBusinesses.length === 0) { return ""; }
  return '<h2 class="section-heading">Destaques da cidade</h2>' +
    buildStorefrontStreetHtml(highlightedBusinesses);
}

function renderHomeScreen(screenRootElement) {
  screenRootElement.innerHTML =
    '<header class="home-awning">' +
    buildCitySelectorButtonHtml() +
    '<h1 class="home-city-name">Vitrine de ' + escapeHtmlText(DEMO_CITY.cityName) + "</h1>" +
    '<div class="home-awning-subtitle">O comércio da cidade inteira na sua mão</div>' +
    '<a class="awning-merchant-link" href="#/seu-comercio">Tem um comércio? Veja sua loja aqui →</a></header>' +
    '<div class="home-content">' +
    buildDutyBannerHtml() +
    '<h2 class="section-heading">O que você procura?</h2>' + buildCategoryGridHtml() +
    buildCityMomentsHtml() + buildCityLeftoversHtml() +
    '<h2 class="section-heading">Abertos agora</h2>' + buildOpenNowRailHtml() +
    buildHighlightedBusinessesHtml() + buildCityPicksHtml() +
    buildSuggestStoreLinkHtml("Não encontrou? Sugira um estabelecimento") +
    '<h2 class="section-heading">Para comerciantes</h2>' +
    '<div class="merchant-links"><a class="ghost-button" href="#/planos">Planos e lojas de exemplo</a>' +
    '<a class="ghost-button" href="#/seu-comercio">Veja sua loja no app</a>' +
    '<a class="ghost-button" href="#/dono">Painel do dono: pedidos e cliques</a>' +
    '<a class="ghost-button" href="#/divulgar">Folheto com QR code</a>' +
    '<a class="ghost-button" href="#/o-que-voce-paga">O que a loja paga</a></div>' +
    '<div class="demo-footer-note">Demonstração com comércios, preços e telefones fictícios.</div></div>';
  var railElement = screenRootElement.querySelector(".open-now-rail");
  if (railElement) { attachClotheslineSway(railElement); }
  wireCityMoments(screenRootElement);
  wireCitySelector(screenRootElement);
}
