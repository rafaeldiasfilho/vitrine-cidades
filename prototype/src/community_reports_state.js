"use strict";
/* Browser storage for community_reports_logic.js (this device only, never sent anywhere). */

var COMMUNITY_REPORTS_STORAGE_KEY = "vitrine-demo-community-reports-v1";

function loadCommunityReports() {
  try {
    var storedText = window.localStorage.getItem(COMMUNITY_REPORTS_STORAGE_KEY);
    return pruneCommunityReports(storedText ? JSON.parse(storedText) : null, Date.now());
  } catch (storageError) { return createEmptyCommunityReports(); }
}

function saveCommunityReports(reports) {
  try { window.localStorage.setItem(COMMUNITY_REPORTS_STORAGE_KEY, JSON.stringify(reports)); } catch (storageError) { /* private mode: the demo goes on */ }
}

function submitErrorReport(reportInput) {
  var result = addErrorReport(loadCommunityReports(), reportInput, Date.now());
  if (result.code === "SUCCESS_ERROR_REPORT_SAVED") { saveCommunityReports(result.reports); }
  return result.code;
}

function submitStoreSuggestion(suggestionInput) {
  var result = addStoreSuggestion(loadCommunityReports(), suggestionInput, Date.now());
  if (result.code === "SUCCESS_SUGGESTION_SAVED") { saveCommunityReports(result.reports); }
  return result.code;
}

function submitSearchMiss(termText) {
  var result = addSearchMiss(loadCommunityReports(), termText, Date.now());
  if (result.code === "SUCCESS_SEARCH_MISS_SAVED") { saveCommunityReports(result.reports); }
  return result.code;
}

function submitInterest(businessSlug, productSlug) {
  var result = addInterest(loadCommunityReports(), businessSlug, productSlug, Date.now());
  if (result.code === "SUCCESS_INTEREST_SAVED") { saveCommunityReports(result.reports); }
  return result.code;
}

function readCommunitySummaryForBusiness(businessSlug) {
  return summarizeReportsForBusiness(loadCommunityReports(), businessSlug, Date.now());
}

function readHasInterestToday(businessSlug, productSlug) {
  return hasInterestToday(loadCommunityReports(), businessSlug, productSlug, Date.now());
}
