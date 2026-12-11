"use strict";
/* On-duty pharmacy read from a confirmed roster with a named source. Pure functions. */

var MILLISECONDS_PER_DAY = 86400000;

function parseIsoDateAtNoon(isoDateText) {
  if (typeof isoDateText !== "string") { return null; }
  var dateParts = isoDateText.split("-");
  if (dateParts.length !== 3) { return null; }
  var yearValue = Number(dateParts[0]);
  var monthValue = Number(dateParts[1]);
  var dayValue = Number(dateParts[2]);
  if (!Number.isInteger(yearValue) || !Number.isInteger(monthValue) || !Number.isInteger(dayValue)) { return null; }
  var parsedDate = new Date(yearValue, monthValue - 1, dayValue, 12, 0, 0);
  if (Number.isNaN(parsedDate.getTime())) { return null; }
  return parsedDate;
}

function normalizeDateToNoon(anyDate) {
  return new Date(anyDate.getFullYear(), anyDate.getMonth(), anyDate.getDate(), 12, 0, 0);
}

function countDaysBetweenDates(fromDate, toDate) {
  return Math.round((normalizeDateToNoon(toDate).getTime() - normalizeDateToNoon(fromDate).getTime()) / MILLISECONDS_PER_DAY);
}

function addDaysToDate(baseDate, daysToAdd) {
  return new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + daysToAdd, 12, 0, 0);
}

/* Spec v1.1, section 9.1: the app never invents or infers who is on duty. It only shows what a roster says, and
   only while that roster is confirmed and covers the day. A roster is
   { sourceLabel, responsibleName, updatedAtIso, isConfirmed, entries: [{ pharmacySlug, startDate, endDate }] }
   with ISO dates (both ends included). */

var DUTY_ROSTER_MAX_AGE_DAYS = 60;

function readRosterEntries(dutyRoster) {
  if (!dutyRoster || !Array.isArray(dutyRoster.entries)) { return null; }
  var readEntries = [];
  var entryIndex;
  for (entryIndex = 0; entryIndex < dutyRoster.entries.length; entryIndex += 1) {
    var rawEntry = dutyRoster.entries[entryIndex];
    var startDate = rawEntry ? parseIsoDateAtNoon(rawEntry.startDate) : null;
    var endDate = rawEntry ? parseIsoDateAtNoon(rawEntry.endDate) : null;
    if (!startDate || !endDate || endDate.getTime() < startDate.getTime() || typeof rawEntry.pharmacySlug !== "string" || rawEntry.pharmacySlug === "") { return null; }
    readEntries.push({ pharmacySlug: rawEntry.pharmacySlug, periodStartDate: startDate, periodEndDate: endDate });
  }
  readEntries.sort(function (firstEntry, secondEntry) { return firstEntry.periodStartDate.getTime() - secondEntry.periodStartDate.getTime(); });
  return readEntries;
}

/* Why a roster may not be shown as current, or "" when it may. */
function checkDutyRosterIsUsable(dutyRoster, referenceDate) {
  if (!dutyRoster) { return "ERROR_MISSING_DUTY_ROSTER"; }
  if (readRosterEntries(dutyRoster) === null) { return "ERROR_INVALID_DUTY_ROSTER"; }
  if (dutyRoster.isConfirmed !== true) { return "ERROR_ROSTER_NOT_CONFIRMED"; }
  if (typeof dutyRoster.sourceLabel !== "string" || dutyRoster.sourceLabel.trim() === "" ||
      typeof dutyRoster.responsibleName !== "string" || dutyRoster.responsibleName.trim() === "") { return "ERROR_ROSTER_WITHOUT_SOURCE"; }
  var updatedDate = parseIsoDateAtNoon(dutyRoster.updatedAtIso);
  if (!updatedDate) { return "ERROR_ROSTER_WITHOUT_UPDATE_DATE"; }
  if (countDaysBetweenDates(updatedDate, referenceDate) > DUTY_ROSTER_MAX_AGE_DAYS) { return "ERROR_ROSTER_TOO_OLD"; }
  return "";
}

function findPharmacyOnDutyForDate(dutyRoster, referenceDate) {
  var unusableCode = checkDutyRosterIsUsable(dutyRoster, referenceDate);
  if (unusableCode !== "") { return { code: unusableCode }; }
  var referenceDay = normalizeDateToNoon(referenceDate).getTime();
  var coveringEntry = readRosterEntries(dutyRoster).find(function (entry) {
    return entry.periodStartDate.getTime() <= referenceDay && referenceDay <= entry.periodEndDate.getTime();
  });
  if (!coveringEntry) { return { code: "ERROR_NO_DUTY_FOR_DATE" }; }
  return { code: "SUCCESS_DUTY_FOUND", pharmacySlug: coveringEntry.pharmacySlug,
    periodStartDate: coveringEntry.periodStartDate, periodEndDate: coveringEntry.periodEndDate };
}

/* The period of today and the ones after it, in date order, as many as the roster holds up to periodsCount. */
function listUpcomingDutyPeriods(dutyRoster, fromDate, periodsCount) {
  var todayResult = findPharmacyOnDutyForDate(dutyRoster, fromDate);
  if (todayResult.code !== "SUCCESS_DUTY_FOUND") { return { code: todayResult.code, periods: [] }; }
  var fromDay = normalizeDateToNoon(fromDate).getTime();
  var upcomingPeriods = readRosterEntries(dutyRoster).filter(function (entry) {
    return entry.periodEndDate.getTime() >= fromDay;
  }).slice(0, periodsCount).map(function (entry) {
    return { code: "SUCCESS_DUTY_FOUND", pharmacySlug: entry.pharmacySlug, periodStartDate: entry.periodStartDate, periodEndDate: entry.periodEndDate };
  });
  return { code: "SUCCESS_PERIODS_LISTED", periods: upcomingPeriods };
}

var DUTY_MONTH_NAMES_PT = ["janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

function formatDutyUpdatedDate(dutyRoster) {
  var updatedDate = dutyRoster ? parseIsoDateAtNoon(dutyRoster.updatedAtIso) : null;
  if (!updatedDate) { return ""; }
  return updatedDate.getDate() + " de " + DUTY_MONTH_NAMES_PT[updatedDate.getMonth()];
}

function formatDutyPeriodLabel(periodStartDate, periodEndDate) {
  var startMonth = DUTY_MONTH_NAMES_PT[periodStartDate.getMonth()];
  if (periodStartDate.getMonth() === periodEndDate.getMonth()) {
    return periodStartDate.getDate() + " a " + periodEndDate.getDate() + " de " + startMonth;
  }
  return periodStartDate.getDate() + " de " + startMonth + " a " + periodEndDate.getDate() + " de " + DUTY_MONTH_NAMES_PT[periodEndDate.getMonth()];
}

/* "por" + article contracts in Portuguese: "por o apresentador" -> "pelo apresentador", "por a" -> "pela". */
function joinPortuguesePor(nameText) {
  var articleMatch = /^(o|a|os|as)\s+/i.exec(nameText);
  if (!articleMatch) { return "por " + nameText; }
  var contracted = { o: "pelo", a: "pela", os: "pelos", as: "pelas" }[articleMatch[1].toLowerCase()];
  return contracted + " " + nameText.slice(articleMatch[0].length);
}

/* "Fonte: <who>. Atualizada em 7 de dezembro por <name>." Empty when the roster has no valid source. */
function describeDutyRosterSource(dutyRoster) {
  var updatedDate = dutyRoster ? parseIsoDateAtNoon(dutyRoster.updatedAtIso) : null;
  if (!updatedDate || typeof dutyRoster.sourceLabel !== "string" || typeof dutyRoster.responsibleName !== "string") { return ""; }
  return "Fonte: " + dutyRoster.sourceLabel + ". Atualizada em " + updatedDate.getDate() + " de " +
    DUTY_MONTH_NAMES_PT[updatedDate.getMonth()] + " " + joinPortuguesePor(dutyRoster.responsibleName) + ".";
}

var DUTY_WEEKDAY_NAMES_PT_BY_JS_DAY = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

function buildDutyEndDayLabel(periodEndDate) {
  if (!(periodEndDate instanceof Date) || isNaN(periodEndDate.getTime())) { return "De plantão"; }
  return "De plantão até " + DUTY_WEEKDAY_NAMES_PT_BY_JS_DAY[periodEndDate.getDay()];
}

/* The duty pharmacy serves outside its normal hours, so it must never read as "fechado" during its duty week. */
function applyDutyToOpenStatus(openStatus, businessSlug, dutyRoster, referenceDate) {
  if (!openStatus || openStatus.isOpenNow) { return openStatus; }
  var dutyResult = findPharmacyOnDutyForDate(dutyRoster, referenceDate);
  if (dutyResult.code !== "SUCCESS_DUTY_FOUND" || dutyResult.pharmacySlug !== businessSlug) { return openStatus; }
  return { code: "SUCCESS_OPEN_ON_DUTY", isOpenNow: true, isOnDuty: true, nextOpeningLabel: null, closesLabel: "fora do horário normal" };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    parseIsoDateAtNoon: parseIsoDateAtNoon,
    joinPortuguesePor: joinPortuguesePor,
    countDaysBetweenDates: countDaysBetweenDates,
    addDaysToDate: addDaysToDate,
    findPharmacyOnDutyForDate: findPharmacyOnDutyForDate,
    listUpcomingDutyPeriods: listUpcomingDutyPeriods,
    checkDutyRosterIsUsable: checkDutyRosterIsUsable,
    describeDutyRosterSource: describeDutyRosterSource,
    formatDutyPeriodLabel: formatDutyPeriodLabel,
    formatDutyUpdatedDate: formatDutyUpdatedDate,
    DUTY_ROSTER_MAX_AGE_DAYS: DUTY_ROSTER_MAX_AGE_DAYS,
    buildDutyEndDayLabel: buildDutyEndDayLabel,
    applyDutyToOpenStatus: applyDutyToOpenStatus
  };
}
