"use strict";
/* Home pieces from the research of 07/12: "Pra agora" (moments of the day), "Sobrou hoje na cidade" and
   "Escolhas da cidade" (picked by hand, never paid). Rules live in city_moments_logic.js. */

var CITY_MOMENT_SELECTED = null;

function buildMomentListHtml(momentSlug) {
  var listResult = listMomentBusinesses(momentSlug, getAllDemoBusinesses(), getBusinessOpenStatusNow);
  if (listResult.businesses.length === 0) { return '<p class="muted-text moment-empty">Nada para este momento por enquanto.</p>'; }
  var countText = listResult.openCount === 0 ? "Ninguém aberto agora: veja quando abre." :
    (listResult.openCount === 1 ? "1 aberto agora" : listResult.openCount + " abertos agora");
  return '<p class="muted-text moment-count">' + escapeHtmlText(countText) + "</p>" + buildStorefrontStreetHtml(listResult.businesses);
}

function buildCityMomentsHtml() {
  if (!CITY_MOMENT_SELECTED) { CITY_MOMENT_SELECTED = pickCurrentMomentSlug(new Date()); }
  return '<section class="city-moments" aria-labelledby="city-moments-title"><h2 class="section-heading" id="city-moments-title">Pra agora</h2>' +
    '<div class="moment-chips" role="group" aria-label="Momentos do dia">' + CITY_MOMENTS.map(function (cityMoment) {
      return '<button type="button" class="moment-chip" data-moment-slug="' + cityMoment.momentSlug + '" aria-pressed="' + String(cityMoment.momentSlug === CITY_MOMENT_SELECTED) + '">' +
        escapeHtmlText(cityMoment.momentLabel) + "</button>";
    }).join("") + "</div>" +
    '<div class="moment-list" id="moment-list" aria-live="polite">' + buildMomentListHtml(CITY_MOMENT_SELECTED) + "</div></section>";
}

function buildCityLeftoversHtml() {
  var leftoverRows = getAllDemoBusinesses().map(function (business) {
    return { business: business, offerResult: resolveLeftoverOfferNow(business) };
  }).filter(function (leftoverRow) { return leftoverRow.offerResult.code === "SUCCESS_OFFER_ACTIVE"; });
  if (leftoverRows.length === 0) { return ""; }
  return '<section class="city-leftovers" aria-labelledby="city-leftovers-title"><h2 class="section-heading" id="city-leftovers-title">Sobrou hoje na cidade</h2>' +
    '<div class="city-leftover-list">' + leftoverRows.map(function (leftoverRow) {
      var leftoverOffer = leftoverRow.offerResult.offer;
      return '<a class="city-leftover-row" href="#/loja/' + escapeHtmlText(leftoverRow.business.businessSlug) + '">' +
        '<span class="city-leftover-name">' + escapeHtmlText(leftoverRow.business.businessName) + "</span>" +
        '<span class="city-leftover-content">' + escapeHtmlText(leftoverOffer.contentText) + "</span>" +
        '<span class="city-leftover-meta">' + formatPriceCentsAsBRL(leftoverOffer.priceCents) + " · " + leftoverOffer.quantityLeft +
        (leftoverOffer.quantityLeft === 1 ? " sacola" : " sacolas") + " · até as " + escapeHtmlText(leftoverRow.offerResult.pickupUntilLabel) + "</span></a>";
    }).join("") + "</div></section>";
}

function buildCityPicksHtml() {
  var cityPicks = listValidCityPicks(typeof DEMO_CITY_PICKS === "undefined" ? [] : DEMO_CITY_PICKS, findDemoBusinessBySlug);
  if (cityPicks.length === 0) { return ""; }
  return '<section class="city-picks" aria-labelledby="city-picks-title"><h2 class="section-heading" id="city-picks-title">Escolhas da cidade</h2>' +
    '<p class="muted-text city-picks-note">Escolhidas a dedo por gente daqui. Ninguém paga para aparecer.</p>' +
    '<div class="city-pick-list">' + cityPicks.map(function (cityPick) {
      var business = findDemoBusinessBySlug(cityPick.businessSlug);
      return '<a class="city-pick" href="#/loja/' + escapeHtmlText(business.businessSlug) + '" style="' + buildStoreColorStyle(business) + '">' +
        '<span class="city-pick-title">' + escapeHtmlText(cityPick.pickTitle) + "</span>" +
        '<span class="city-pick-note">' + escapeHtmlText(cityPick.pickNote || "") + "</span>" +
        '<span class="city-pick-store">' + escapeHtmlText(business.businessName) + " →</span></a>";
    }).join("") + "</div></section>";
}

function wireCityMoments(screenRootElement) {
  screenRootElement.querySelectorAll("[data-moment-slug]").forEach(function (chipButton) {
    chipButton.addEventListener("click", function () {
      CITY_MOMENT_SELECTED = chipButton.getAttribute("data-moment-slug");
      screenRootElement.querySelectorAll("[data-moment-slug]").forEach(function (otherChip) {
        otherChip.setAttribute("aria-pressed", String(otherChip === chipButton));
      });
      screenRootElement.querySelector("#moment-list").innerHTML = buildMomentListHtml(CITY_MOMENT_SELECTED);
    });
  });
}
