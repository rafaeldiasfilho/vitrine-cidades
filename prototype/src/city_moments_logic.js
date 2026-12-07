"use strict";
/* Discovery by intention (research of 07/12): with 20 to 60 shops, "what fits right now?" beats a feed.
   Moments of the day pick shops by category; the on-duty pharmacy has its own moment.
   Pure, no DOM. */

var CITY_MOMENTS = [
  { momentSlug: "almoco", momentLabel: "Almoço", fromClock: "10:30", toClock: "14:30", categorySlugs: ["comida-caseira", "japonesa"] },
  { momentSlug: "tarde", momentLabel: "Doce pra tarde", fromClock: "14:30", toClock: "18:00", categorySlugs: ["sorveterias", "comida-caseira"] },
  { momentSlug: "noite", momentLabel: "Lanche da noite", fromClock: "18:00", toClock: "23:59", categorySlugs: ["lanchonetes", "japonesa", "sorveterias"] },
  { momentSlug: "plantao", momentLabel: "Plantão hoje", fromClock: null, toClock: null, categorySlugs: ["farmacias"], onlyOnDuty: true }
];

function findCityMoment(momentSlug) {
  return CITY_MOMENTS.find(function (cityMoment) { return cityMoment.momentSlug === momentSlug; }) || null;
}

/* The moment for this clock time; before 10:30 (and after midnight) the on-duty pharmacy is what matters. */
function pickCurrentMomentSlug(referenceDate) {
  if (!(referenceDate instanceof Date)) { return "plantao"; }
  var nowMinutes = referenceDate.getHours() * 60 + referenceDate.getMinutes();
  var currentMoment = CITY_MOMENTS.find(function (cityMoment) {
    if (!cityMoment.fromClock) { return false; }
    return nowMinutes >= parseClockTimeToMinutes(cityMoment.fromClock) && nowMinutes < parseClockTimeToMinutes(cityMoment.toClock);
  });
  return currentMoment ? currentMoment.momentSlug : "plantao";
}

/* Shops for a moment, open ones first; readOpenStatus(business) is passed in so this stays pure. */
function listMomentBusinesses(momentSlug, businessList, readOpenStatus) {
  var cityMoment = findCityMoment(momentSlug);
  if (!cityMoment) { return { code: "ERROR_UNKNOWN_MOMENT", businesses: [] }; }
  var matchedRows = (businessList || []).filter(function (business) {
    return cityMoment.categorySlugs.indexOf(business.categorySlug) !== -1;
  }).map(function (business) { return { business: business, openStatus: readOpenStatus(business) || {} }; })
    .filter(function (matchedRow) { return !cityMoment.onlyOnDuty || matchedRow.openStatus.isOnDuty === true; });
  matchedRows.sort(function (rowA, rowB) { return Number(Boolean(rowB.openStatus.isOpenNow)) - Number(Boolean(rowA.openStatus.isOpenNow)); });
  return { code: "SUCCESS_MOMENT_LISTED", businesses: matchedRows.map(function (matchedRow) { return matchedRow.business; }),
    openCount: matchedRows.filter(function (matchedRow) { return matchedRow.openStatus.isOpenNow; }).length };
}

/* City picks are made by hand: a pick whose shop is gone is dropped, never shown broken. */
function listValidCityPicks(cityPicks, findBusinessBySlug) {
  return (cityPicks || []).filter(function (cityPick) {
    return cityPick && typeof cityPick.pickTitle === "string" && cityPick.pickTitle.trim() && Boolean(findBusinessBySlug(cityPick.businessSlug));
  });
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { CITY_MOMENTS: CITY_MOMENTS, findCityMoment: findCityMoment, pickCurrentMomentSlug: pickCurrentMomentSlug,
    listMomentBusinesses: listMomentBusinesses, listValidCityPicks: listValidCityPicks };
}
