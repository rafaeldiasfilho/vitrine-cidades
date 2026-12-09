"use strict";
/* What the owner switches each day, all of it expiring by itself the next day (research of 07/12):
   "fechado hoje", "feito hoje" on a product, and "Sobrou hoje" (the end-of-day bag). Pure, no DOM.
   Depends on parseClockTimeToMinutes (business_hours_logic.js). Not tied to a plan: plans are on hold (07/12). */

var WEEKDAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
var LEFTOVER_CONTENT_MAX_CHARS = 80;

function formatLocalIsoDate(referenceDate) {
  if (!(referenceDate instanceof Date) || isNaN(referenceDate.getTime())) { return ""; }
  var monthText = String(referenceDate.getMonth() + 1).padStart(2, "0");
  var dayText = String(referenceDate.getDate()).padStart(2, "0");
  return referenceDate.getFullYear() + "-" + monthText + "-" + dayText;
}

/* "Fechado hoje": a copy whose hours for today are empty, so every screen (cart included) sees the store closed
   and "abre amanhã" comes out of the normal hours logic. The real hours stay in weeklyHoursBeforeClosedToday.
   Known limit: a shift from yesterday that runs past midnight still counts until it ends. */
function applyClosedTodayToBusiness(business, closedOnIsoDate, referenceDate) {
  if (!business || !business.weeklyHours) { return { code: "ERROR_MISSING_BUSINESS" }; }
  if (!closedOnIsoDate || closedOnIsoDate !== formatLocalIsoDate(referenceDate)) { return { code: "SUCCESS_NOT_CLOSED_TODAY", business: business }; }
  var originalHours = business.weeklyHoursBeforeClosedToday || business.weeklyHours;
  var todayHours = Object.assign({}, originalHours);
  todayHours[WEEKDAY_KEYS[referenceDate.getDay()]] = [];
  return { code: "SUCCESS_CLOSED_TODAY", business: Object.assign({}, business, { weeklyHours: todayHours, weeklyHoursBeforeClosedToday: originalHours, closedTodayOn: closedOnIsoDate }) };
}

function reopenBusinessToday(business) {
  if (!business) { return { code: "ERROR_MISSING_BUSINESS" }; }
  if (!business.weeklyHoursBeforeClosedToday) { return { code: "SUCCESS_ALREADY_OPEN", business: business }; }
  var reopenedBusiness = Object.assign({}, business, { weeklyHours: business.weeklyHoursBeforeClosedToday });
  delete reopenedBusiness.weeklyHoursBeforeClosedToday;
  delete reopenedBusiness.closedTodayOn;
  delete reopenedBusiness.todayHoursOn; /* hours of the day and recess (operating_status_logic.js) end the same way */
  delete reopenedBusiness.vacationUntil;
  return { code: "SUCCESS_REOPENED", business: reopenedBusiness };
}

/* Owner tags on a product: "feito hoje" (only on the day it was marked), "serve N", "sem açúcar", "vegetariano",
   allergens. All declared by the store; the screen says so. */
var OWNER_ALLERGEN_LABELS = { gluten: "glúten", leite: "leite", ovo: "ovo", amendoim: "amendoim", soja: "soja", peixe: "peixe", crustaceos: "crustáceos", castanhas: "castanhas" };

function resolveProductOwnerTags(menuProduct, madeTodayOnIsoDate, referenceDate) {
  if (!menuProduct) { return { code: "ERROR_MISSING_PRODUCT", tags: [] }; }
  var ownerTags = menuProduct.ownerTags || {};
  var resolvedTags = [];
  if (madeTodayOnIsoDate && madeTodayOnIsoDate === formatLocalIsoDate(referenceDate)) { resolvedTags.push({ tagKind: "made-today", tagLabel: "feito hoje" }); }
  if (Number.isInteger(ownerTags.serves) && ownerTags.serves >= 2 && ownerTags.serves <= 20) { resolvedTags.push({ tagKind: "serves", tagLabel: "serve " + ownerTags.serves }); }
  if (ownerTags.sugarFree === true) { resolvedTags.push({ tagKind: "diet", tagLabel: "sem açúcar" }); }
  if (ownerTags.vegetarian === true) { resolvedTags.push({ tagKind: "diet", tagLabel: "vegetariano" }); }
  var allergenLabels = (Array.isArray(ownerTags.allergens) ? ownerTags.allergens : [])
    .filter(function (allergenKey) { return Object.prototype.hasOwnProperty.call(OWNER_ALLERGEN_LABELS, allergenKey); })
    .map(function (allergenKey) { return OWNER_ALLERGEN_LABELS[allergenKey]; });
  if (allergenLabels.length > 0) {
    var allergenText = allergenLabels.length === 1 ? allergenLabels[0] : allergenLabels.slice(0, -1).join(", ") + " e " + allergenLabels[allergenLabels.length - 1];
    resolvedTags.push({ tagKind: "allergens", tagLabel: "contém " + allergenText });
  }
  return { code: "SUCCESS_TAGS_RESOLVED", tags: resolvedTags };
}

/* "Sobrou hoje": today's saved offer wins; otherwise the store's demo seed counts as today's.
   isOpenNow === false hides it: nobody should be told to pick up a bag at a closed door. */
function resolveLeftoverOffer(business, storedOffer, referenceDate, isOpenNow) {
  if (!business || !(referenceDate instanceof Date)) { return { code: "ERROR_MISSING_BUSINESS" }; }
  /* A discount on medicine is advertising (RDC 44/2009, not legal advice): never for pharmacies. */
  if (Array.isArray(business.pharmacyProducts)) { return { code: "ERROR_NOT_FOR_PHARMACY" }; }
  var todayIso = formatLocalIsoDate(referenceDate);
  var leftoverOffer = storedOffer && storedOffer.offerDate === todayIso ? storedOffer
    : (business.leftoverOfferSeed ? Object.assign({}, business.leftoverOfferSeed, { offerDate: todayIso }) : null);
  if (!leftoverOffer) { return { code: "ERROR_NO_OFFER" }; }
  var pickupUntilMinutes = parseClockTimeToMinutes(leftoverOffer.pickupUntil);
  var contentText = typeof leftoverOffer.contentText === "string" ? leftoverOffer.contentText.trim() : "";
  if (!Number.isInteger(leftoverOffer.quantityLeft) || leftoverOffer.quantityLeft < 0 || !Number.isInteger(leftoverOffer.priceCents) ||
    leftoverOffer.priceCents <= 0 || contentText.length < 3 || contentText.length > LEFTOVER_CONTENT_MAX_CHARS || pickupUntilMinutes === null) {
    return { code: "ERROR_INVALID_OFFER" };
  }
  var nowMinutes = referenceDate.getHours() * 60 + referenceDate.getMinutes();
  if (nowMinutes >= pickupUntilMinutes) { return { code: "ERROR_OFFER_EXPIRED" }; }
  if (isOpenNow === false) { return { code: "ERROR_STORE_CLOSED", offer: leftoverOffer }; }
  var pickupUntilLabel = Math.floor(pickupUntilMinutes / 60) + "h" + (pickupUntilMinutes % 60 ? String(pickupUntilMinutes % 60).padStart(2, "0") : "");
  var resolvedOffer = Object.assign({}, leftoverOffer, { contentText: contentText });
  return { code: leftoverOffer.quantityLeft === 0 ? "SUCCESS_OFFER_SOLD_OUT" : "SUCCESS_OFFER_ACTIVE", offer: resolvedOffer, pickupUntilLabel: pickupUntilLabel };
}

/* The owner hands one bag over (or takes one reservation): the counter goes down, never below zero. */
function takeOneLeftoverBag(leftoverOffer) {
  if (!leftoverOffer || !Number.isInteger(leftoverOffer.quantityLeft)) { return { code: "ERROR_INVALID_OFFER" }; }
  if (leftoverOffer.quantityLeft === 0) { return { code: "ERROR_OFFER_SOLD_OUT", offer: leftoverOffer }; }
  return { code: "SUCCESS_BAG_TAKEN", offer: Object.assign({}, leftoverOffer, { quantityLeft: leftoverOffer.quantityLeft - 1 }) };
}

function buildLeftoverWhatsappMessage(businessName, leftoverOffer, pickupUntilLabel, priceText) {
  if (!businessName || !leftoverOffer || !pickupUntilLabel) { return { code: "ERROR_MISSING_DETAILS" }; }
  return { code: "SUCCESS_MESSAGE_BUILT", messageText: "Olá, " + businessName + "! Quero 1 sacola do *Sobrou hoje*" +
    " (" + leftoverOffer.contentText + ", " + priceText + ").\nRetiro até as " + pickupUntilLabel + ". Pode guardar uma para mim?" };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { WEEKDAY_KEYS: WEEKDAY_KEYS, formatLocalIsoDate: formatLocalIsoDate, applyClosedTodayToBusiness: applyClosedTodayToBusiness,
    reopenBusinessToday: reopenBusinessToday, OWNER_ALLERGEN_LABELS: OWNER_ALLERGEN_LABELS, resolveProductOwnerTags: resolveProductOwnerTags,
    resolveLeftoverOffer: resolveLeftoverOffer, takeOneLeftoverBag: takeOneLeftoverBag, buildLeftoverWhatsappMessage: buildLeftoverWhatsappMessage,
    LEFTOVER_CONTENT_MAX_CHARS: LEFTOVER_CONTENT_MAX_CHARS };
}
