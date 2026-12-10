"use strict";
/* The owner's daily switches on this device ("fechado hoje", "feito hoje", "Sobrou hoje"). localStorage only, demo.
   Everything is stamped with the day, so it stops counting by itself tomorrow. Rules live in owner_daily_logic.js. */

var OWNER_DAILY_STORAGE_KEY = "vitrine-demo-daily-v1";

function loadOwnerDailyState() {
  var emptyState = { closedToday: {}, madeToday: {}, leftover: {}, confirmed: {}, todayHours: {}, vacation: {} };
  try {
    var storedState = JSON.parse(window.localStorage.getItem(OWNER_DAILY_STORAGE_KEY) || "null");
    if (!storedState || typeof storedState !== "object") { return emptyState; }
    ["closedToday", "madeToday", "leftover", "confirmed", "todayHours", "vacation"].forEach(function (stateKey) {
      if (storedState[stateKey] && typeof storedState[stateKey] === "object" && !Array.isArray(storedState[stateKey])) { emptyState[stateKey] = storedState[stateKey]; }
    });
    return emptyState;
  } catch (storageError) {
    return emptyState;
  }
}

function saveOwnerDailyState(dailyState) {
  try { window.localStorage.setItem(OWNER_DAILY_STORAGE_KEY, JSON.stringify(dailyState)); } catch (storageError) { /* private mode: lasts until reload */ }
}

function replaceDemoBusinessEverywhere(updatedBusiness) {
  [DEMO_FOOD_BUSINESSES, DEMO_PHARMACIES, DEMO_SERVICE_BUSINESSES, DEMO_RETAIL_BUSINESSES].forEach(function (businessList) {
    var businessIndex = businessList.findIndex(function (business) { return business.businessSlug === updatedBusiness.businessSlug; });
    if (businessIndex !== -1) { businessList[businessIndex] = updatedBusiness; }
  });
}

/* Runs once when the page loads: what the owner set today stays after a reload (recess first, then "fechado hoje",
   then the hours of the day). Each mark carries its day, so it stops counting by itself. */
function applyStoredClosedTodayToDemoData() {
  var storedMarks = loadOwnerDailyState();
  var referenceDate = new Date();
  DEMO_FOOD_BUSINESSES.slice().forEach(function (business) {
    var slug = business.businessSlug;
    var vacationResult = storedMarks.vacation[slug] ? applyVacationToBusiness(business, storedMarks.vacation[slug], referenceDate) : { code: "NONE" };
    if (vacationResult.code === "SUCCESS_VACATION_SET") { replaceDemoBusinessEverywhere(vacationResult.business); return; }
    var closeResult = applyClosedTodayToBusiness(business, storedMarks.closedToday[slug], referenceDate);
    if (closeResult.code === "SUCCESS_CLOSED_TODAY") { replaceDemoBusinessEverywhere(closeResult.business); return; }
    var hoursMark = storedMarks.todayHours[slug];
    if (hoursMark && hoursMark.isoDate === formatLocalIsoDate(referenceDate)) {
      var hoursResult = applyTodayHoursToBusiness(business, hoursMark.openClock, hoursMark.closeClock, referenceDate);
      if (hoursResult.code === "SUCCESS_TODAY_HOURS_SET") { replaceDemoBusinessEverywhere(hoursResult.business); }
    }
  });
}

function setBusinessClosedToday(business, isClosedToday) {
  var dailyState = loadOwnerDailyState();
  var todayIso = formatLocalIsoDate(new Date());
  var baseBusiness = reopenBusinessToday(business).business || business;
  var switchResult = isClosedToday ? applyClosedTodayToBusiness(baseBusiness, todayIso, new Date()) : { code: "SUCCESS_REOPENED", business: baseBusiness };
  if (!switchResult.business) { return switchResult.code; }
  delete dailyState.closedToday[business.businessSlug];
  delete dailyState.todayHours[business.businessSlug];
  delete dailyState.vacation[business.businessSlug];
  if (isClosedToday) { dailyState.closedToday[business.businessSlug] = todayIso; }
  saveOwnerDailyState(dailyState);
  replaceDemoBusinessEverywhere(switchResult.business);
  return switchResult.code;
}

/* "Confirmar funcionamento de hoje": the only thing that makes the store say "confirmado hoje". */
function readOperatingConfirmation(businessSlug) {
  var storedMark = loadOwnerDailyState().confirmed[businessSlug];
  return storedMark && typeof storedMark.isoDate === "string" ? storedMark : null;
}

function confirmBusinessOperatingToday(business) {
  var confirmResult = buildOperatingConfirmation(business, new Date(), Date.now());
  if (confirmResult.code !== "SUCCESS_CONFIRMED") { return confirmResult.code; }
  var dailyState = loadOwnerDailyState();
  dailyState.confirmed[business.businessSlug] = confirmResult.confirmation;
  saveOwnerDailyState(dailyState);
  return confirmResult.code;
}

function setBusinessTodayHours(business, openClock, closeClock) {
  var baseBusiness = reopenBusinessToday(business).business || business;
  var hoursResult = applyTodayHoursToBusiness(baseBusiness, openClock, closeClock, new Date());
  if (!hoursResult.business) { return hoursResult.code; }
  var dailyState = loadOwnerDailyState();
  delete dailyState.closedToday[business.businessSlug];
  delete dailyState.vacation[business.businessSlug];
  dailyState.todayHours[business.businessSlug] = { isoDate: formatLocalIsoDate(new Date()), openClock: openClock, closeClock: closeClock };
  saveOwnerDailyState(dailyState);
  replaceDemoBusinessEverywhere(hoursResult.business);
  return hoursResult.code;
}

function setBusinessVacation(business, untilIso) {
  var baseBusiness = reopenBusinessToday(business).business || business;
  var dailyState = loadOwnerDailyState();
  delete dailyState.closedToday[business.businessSlug];
  delete dailyState.todayHours[business.businessSlug];
  delete dailyState.vacation[business.businessSlug];
  if (!untilIso) {
    saveOwnerDailyState(dailyState);
    replaceDemoBusinessEverywhere(baseBusiness);
    return "SUCCESS_REOPENED";
  }
  var vacationResult = applyVacationToBusiness(baseBusiness, untilIso, new Date());
  if (!vacationResult.business) { return vacationResult.code; }
  dailyState.vacation[business.businessSlug] = untilIso;
  saveOwnerDailyState(dailyState);
  replaceDemoBusinessEverywhere(vacationResult.business);
  return vacationResult.code;
}

function readMadeTodayIsoDate(businessSlug, productSlug) {
  var businessMarks = loadOwnerDailyState().madeToday[businessSlug];
  return businessMarks && typeof businessMarks[productSlug] === "string" ? businessMarks[productSlug] : "";
}

function setProductMadeToday(businessSlug, productSlug, isMadeToday) {
  var dailyState = loadOwnerDailyState();
  var businessMarks = dailyState.madeToday[businessSlug] || {};
  if (isMadeToday) { businessMarks[productSlug] = formatLocalIsoDate(new Date()); }
  if (!isMadeToday) { delete businessMarks[productSlug]; }
  dailyState.madeToday[businessSlug] = businessMarks;
  saveOwnerDailyState(dailyState);
}

function readStoredLeftoverOffer(businessSlug) {
  return loadOwnerDailyState().leftover[businessSlug] || null;
}

function saveLeftoverOffer(businessSlug, leftoverOffer) {
  var dailyState = loadOwnerDailyState();
  dailyState.leftover[businessSlug] = Object.assign({}, leftoverOffer, { offerDate: formatLocalIsoDate(new Date()) });
  saveOwnerDailyState(dailyState);
}

function resolveLeftoverOfferNow(business) {
  return resolveLeftoverOffer(business, readStoredLeftoverOffer(business.businessSlug), new Date(), getBusinessOpenStatusNow(business).isOpenNow);
}

applyStoredClosedTodayToDemoData();
