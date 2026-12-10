"use strict";
/* Moradores ajudam a manter a cidade certa (Especificação Mestra v1.1): "Informar erro" numa loja, "Sugira um estabelecimento"
   e "Tenho interesse" num produto esgotado. Tudo simulado neste aparelho. Regras de confiança e LGPD:
   - não pedimos nome, telefone nem e-mail de quem avisa;
   - "tenho interesse" conta só o total (nunca quem), no máximo 1 por produto e por dia neste aparelho;
   - uma informação errada vira um aviso para a loja conferir, nunca muda o horário nem o telefone sozinha;
   - os avisos somem sozinhos em 30 dias. */

var COMMUNITY_REPORT_RETENTION_DAYS = 30;
var COMMUNITY_REPORT_MAX_ITEMS = 200;
var COMMUNITY_NOTE_MAX_LENGTH = 200;
var COMMUNITY_STORE_NAME_MIN_LENGTH = 2;
var COMMUNITY_STORE_NAME_MAX_LENGTH = 80;

var ERROR_REPORT_REASONS = [
  { reasonKey: "closed_now", reasonLabel: "Está fechado, mas aparece aberto" },
  { reasonKey: "wrong_hours", reasonLabel: "O horário está errado" },
  { reasonKey: "wrong_phone", reasonLabel: "O telefone está errado" },
  { reasonKey: "wrong_address", reasonLabel: "O endereço está errado" },
  { reasonKey: "old_price", reasonLabel: "O preço está desatualizado" },
  { reasonKey: "wrong_duty", reasonLabel: "A farmácia de plantão está errada" },
  { reasonKey: "closed_for_good", reasonLabel: "A loja fechou de vez" },
  { reasonKey: "other", reasonLabel: "Outro problema" }
];

function createEmptyCommunityReports() {
  return { errors: [], suggestions: [], interests: [], searchMisses: [] };
}

function cleanReportText(anyText, maxLength) {
  return String(anyText == null ? "" : anyText).replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function makeDayKey(timeMs) {
  var day = new Date(timeMs);
  return day.getFullYear() + "-" + String(day.getMonth() + 1).padStart(2, "0") + "-" + String(day.getDate()).padStart(2, "0");
}

function validateErrorReportInput(reportInput) {
  var input = reportInput || {};
  if (typeof input.businessSlug !== "string" || input.businessSlug === "") { return { code: "ERROR_REPORT_STORE_MISSING" }; }
  var reason = ERROR_REPORT_REASONS.find(function (candidate) { return candidate.reasonKey === input.reasonKey; });
  if (!reason) { return { code: "ERROR_REPORT_REASON_MISSING" }; }
  var noteText = cleanReportText(input.noteText, COMMUNITY_NOTE_MAX_LENGTH);
  if (reason.reasonKey === "other" && noteText === "") { return { code: "ERROR_REPORT_NOTE_NEEDED" }; }
  return { code: "SUCCESS_ERROR_REPORT_VALID", report: { businessSlug: input.businessSlug, reasonKey: reason.reasonKey, noteText: noteText } };
}

function validateStoreSuggestionInput(suggestionInput) {
  var input = suggestionInput || {};
  var storeName = cleanReportText(input.storeName, COMMUNITY_STORE_NAME_MAX_LENGTH);
  if (storeName.length < COMMUNITY_STORE_NAME_MIN_LENGTH) { return { code: "ERROR_SUGGESTION_NAME_TOO_SHORT" }; }
  return {
    code: "SUCCESS_SUGGESTION_VALID",
    suggestion: { storeName: storeName, categoryText: cleanReportText(input.categoryText, 60), whereText: cleanReportText(input.whereText, 120), noteText: cleanReportText(input.noteText, COMMUNITY_NOTE_MAX_LENGTH) }
  };
}

/* Drops what is older than the retention period and keeps the newest MAX items per list. */
function pruneCommunityReports(storedReports, nowMs) {
  var base = createEmptyCommunityReports();
  var limitMs = nowMs - COMMUNITY_REPORT_RETENTION_DAYS * 86400000;
  Object.keys(base).forEach(function (listName) {
    var list = storedReports && Array.isArray(storedReports[listName]) ? storedReports[listName] : [];
    base[listName] = list.filter(function (item) { return item && Number.isFinite(item.atMs) && item.atMs >= limitMs && item.atMs <= nowMs + 86400000; }).slice(-COMMUNITY_REPORT_MAX_ITEMS);
  });
  return base;
}

function addErrorReport(storedReports, reportInput, nowMs) {
  var validation = validateErrorReportInput(reportInput);
  if (validation.code !== "SUCCESS_ERROR_REPORT_VALID") { return { code: validation.code, reports: storedReports }; }
  var reports = pruneCommunityReports(storedReports, nowMs);
  reports.errors.push(Object.assign({ atMs: nowMs }, validation.report));
  return { code: "SUCCESS_ERROR_REPORT_SAVED", reports: reports };
}

function addStoreSuggestion(storedReports, suggestionInput, nowMs) {
  var validation = validateStoreSuggestionInput(suggestionInput);
  if (validation.code !== "SUCCESS_SUGGESTION_VALID") { return { code: validation.code, reports: storedReports }; }
  var reports = pruneCommunityReports(storedReports, nowMs);
  reports.suggestions.push(Object.assign({ atMs: nowMs }, validation.suggestion));
  return { code: "SUCCESS_SUGGESTION_SAVED", reports: reports };
}

/* A search that found nothing: only the typed term is kept (no person, no device id). Terms that look like a phone,
   an e-mail or a document number are dropped, because a person could be identified by them. */
var SEARCH_MISS_TERM_MIN_LENGTH = 3;
var SEARCH_MISS_TERM_MAX_LENGTH = 40;

function addSearchMiss(storedReports, termText, nowMs) {
  var term = cleanReportText(termText, SEARCH_MISS_TERM_MAX_LENGTH + 20).toLowerCase();
  if (term.length < SEARCH_MISS_TERM_MIN_LENGTH || term.length > SEARCH_MISS_TERM_MAX_LENGTH) { return { code: "ERROR_SEARCH_MISS_TERM_INVALID", reports: storedReports }; }
  if (/\d{4,}|\d[\d\s().-]{6,}\d|@|https?:|www\./.test(term)) { return { code: "ERROR_SEARCH_MISS_TERM_PERSONAL", reports: storedReports }; }
  var reports = pruneCommunityReports(storedReports, nowMs);
  reports.searchMisses.push({ atMs: nowMs, termText: term });
  return { code: "SUCCESS_SEARCH_MISS_SAVED", reports: reports };
}

/* One "tenho interesse" per product per day on this device: tapping twice does not inflate the total. */
function addInterest(storedReports, businessSlug, productSlug, nowMs) {
  if (typeof businessSlug !== "string" || businessSlug === "" || typeof productSlug !== "string" || productSlug === "") {
    return { code: "ERROR_INTEREST_PRODUCT_MISSING", reports: storedReports };
  }
  var reports = pruneCommunityReports(storedReports, nowMs);
  var dayKey = makeDayKey(nowMs);
  var alreadyCounted = reports.interests.some(function (interest) {
    return interest.businessSlug === businessSlug && interest.productSlug === productSlug && makeDayKey(interest.atMs) === dayKey;
  });
  if (alreadyCounted) { return { code: "SUCCESS_INTEREST_ALREADY_COUNTED", reports: reports }; }
  reports.interests.push({ atMs: nowMs, businessSlug: businessSlug, productSlug: productSlug });
  return { code: "SUCCESS_INTEREST_SAVED", reports: reports };
}

function hasInterestToday(storedReports, businessSlug, productSlug, nowMs) {
  var dayKey = makeDayKey(nowMs);
  return pruneCommunityReports(storedReports, nowMs).interests.some(function (interest) {
    return interest.businessSlug === businessSlug && interest.productSlug === productSlug && makeDayKey(interest.atMs) === dayKey;
  });
}

/* What the owner sees: counts only. interestByProduct is a total per product, never a list of people. */
function summarizeReportsForBusiness(storedReports, businessSlug, nowMs) {
  var reports = pruneCommunityReports(storedReports, nowMs);
  var interestByProduct = {};
  reports.interests.forEach(function (interest) {
    if (interest.businessSlug === businessSlug) { interestByProduct[interest.productSlug] = (interestByProduct[interest.productSlug] || 0) + 1; }
  });
  var errorsByReason = {};
  var errorCount = 0;
  reports.errors.forEach(function (errorReport) {
    if (errorReport.businessSlug !== businessSlug) { return; }
    errorCount += 1;
    errorsByReason[errorReport.reasonKey] = (errorsByReason[errorReport.reasonKey] || 0) + 1;
  });
  return { errorCount: errorCount, errorsByReason: errorsByReason, interestByProduct: interestByProduct };
}

function describeErrorReason(reasonKey) {
  var reason = ERROR_REPORT_REASONS.find(function (candidate) { return candidate.reasonKey === reasonKey; });
  return reason ? reason.reasonLabel : "Outro problema";
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    COMMUNITY_REPORT_RETENTION_DAYS: COMMUNITY_REPORT_RETENTION_DAYS, ERROR_REPORT_REASONS: ERROR_REPORT_REASONS,
    createEmptyCommunityReports: createEmptyCommunityReports, validateErrorReportInput: validateErrorReportInput,
    validateStoreSuggestionInput: validateStoreSuggestionInput, pruneCommunityReports: pruneCommunityReports,
    addErrorReport: addErrorReport, addStoreSuggestion: addStoreSuggestion, addInterest: addInterest, addSearchMiss: addSearchMiss,
    hasInterestToday: hasInterestToday, summarizeReportsForBusiness: summarizeReportsForBusiness, describeErrorReason: describeErrorReason
  };
}
