"use strict";
/* The owner's daily switches on this device ("fechado hoje", "feito hoje", "Sobrou hoje"). localStorage only, demo.
   Everything is stamped with the day, so it stops counting by itself tomorrow. Rules live in owner_daily_logic.js. */

var OWNER_DAILY_STORAGE_KEY = "vitrine-demo-daily-v1";

function loadOwnerDailyState() {
  var emptyState = { closedToday: {}, madeToday: {}, leftover: {} };
  try {
    var storedState = JSON.parse(window.localStorage.getItem(OWNER_DAILY_STORAGE_KEY) || "null");
    if (!storedState || typeof storedState !== "object") { return emptyState; }
    ["closedToday", "madeToday", "leftover"].forEach(function (stateKey) {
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
  [DEMO_FOOD_BUSINESSES, DEMO_PHARMACIES].forEach(function (businessList) {
    var businessIndex = businessList.findIndex(function (business) { return business.businessSlug === updatedBusiness.businessSlug; });
    if (businessIndex !== -1) { businessList[businessIndex] = updatedBusiness; }
  });
}

/* Runs once when the page loads: a store marked "fechado hoje" today stays closed after a reload. */
function applyStoredClosedTodayToDemoData() {
  var closedTodayMarks = loadOwnerDailyState().closedToday;
  DEMO_FOOD_BUSINESSES.slice().forEach(function (business) {
    var closeResult = applyClosedTodayToBusiness(business, closedTodayMarks[business.businessSlug], new Date());
    if (closeResult.code === "SUCCESS_CLOSED_TODAY") { replaceDemoBusinessEverywhere(closeResult.business); }
  });
}

function setBusinessClosedToday(business, isClosedToday) {
  var dailyState = loadOwnerDailyState();
  var todayIso = formatLocalIsoDate(new Date());
  var switchResult = isClosedToday ? applyClosedTodayToBusiness(business, todayIso, new Date()) : reopenBusinessToday(business);
  if (!switchResult.business) { return switchResult.code; }
  if (isClosedToday) { dailyState.closedToday[business.businessSlug] = todayIso; }
  if (!isClosedToday) { delete dailyState.closedToday[business.businessSlug]; }
  saveOwnerDailyState(dailyState);
  replaceDemoBusinessEverywhere(switchResult.business);
  return switchResult.code;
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
