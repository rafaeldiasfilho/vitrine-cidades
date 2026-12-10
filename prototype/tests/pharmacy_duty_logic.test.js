"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../src/pharmacy_duty_logic.js");
const { findPharmacyOnDutyForDate, listUpcomingDutyPeriods, describeDutyRosterSource, checkDutyRosterIsUsable, buildDutyEndDayLabel, formatDutyPeriodLabel } = L;

const SAMPLE_ROSTER = {
  sourceLabel: "associação de farmácias", responsibleName: "Maria", updatedAtIso: "2026-11-08", isConfirmed: true,
  entries: [
    { pharmacySlug: "pharmacy-b", startDate: "2026-11-16", endDate: "2026-11-22" },
    { pharmacySlug: "pharmacy-a", startDate: "2026-11-09", endDate: "2026-11-15" },
    { pharmacySlug: "pharmacy-c", startDate: "2026-11-23", endDate: "2026-11-29" }
  ]
};

test("duty is whoever the roster says for that day, with both ends of the period included", () => {
  assert.equal(findPharmacyOnDutyForDate(SAMPLE_ROSTER, new Date(2026, 10, 9, 8, 0)).pharmacySlug, "pharmacy-a");
  assert.equal(findPharmacyOnDutyForDate(SAMPLE_ROSTER, new Date(2026, 10, 15, 23, 59)).pharmacySlug, "pharmacy-a");
  const secondWeek = findPharmacyOnDutyForDate(SAMPLE_ROSTER, new Date(2026, 10, 16, 0, 5));
  assert.equal(secondWeek.code, "SUCCESS_DUTY_FOUND");
  assert.equal(secondWeek.pharmacySlug, "pharmacy-b");
  assert.equal(secondWeek.periodEndDate.getDate(), 22);
});

test("the app never infers: a day the roster does not cover has no duty pharmacy", () => {
  assert.equal(findPharmacyOnDutyForDate(SAMPLE_ROSTER, new Date(2026, 10, 30, 9, 0)).code, "ERROR_NO_DUTY_FOR_DATE");
  assert.equal(findPharmacyOnDutyForDate(SAMPLE_ROSTER, new Date(2026, 10, 2, 9, 0)).code, "ERROR_NO_DUTY_FOR_DATE");
});

test("an unconfirmed roster, one without source or update date, or an old one is never shown as current", () => {
  const today = new Date(2026, 10, 12, 9, 0);
  assert.equal(findPharmacyOnDutyForDate(Object.assign({}, SAMPLE_ROSTER, { isConfirmed: false }), today).code, "ERROR_ROSTER_NOT_CONFIRMED");
  assert.equal(findPharmacyOnDutyForDate(Object.assign({}, SAMPLE_ROSTER, { sourceLabel: " " }), today).code, "ERROR_ROSTER_WITHOUT_SOURCE");
  assert.equal(findPharmacyOnDutyForDate(Object.assign({}, SAMPLE_ROSTER, { responsibleName: "" }), today).code, "ERROR_ROSTER_WITHOUT_SOURCE");
  assert.equal(findPharmacyOnDutyForDate(Object.assign({}, SAMPLE_ROSTER, { updatedAtIso: "" }), today).code, "ERROR_ROSTER_WITHOUT_UPDATE_DATE");
  const staleRoster = Object.assign({}, SAMPLE_ROSTER, { updatedAtIso: "2026-08-01" });
  assert.equal(findPharmacyOnDutyForDate(staleRoster, today).code, "ERROR_ROSTER_TOO_OLD");
  assert.equal(checkDutyRosterIsUsable(SAMPLE_ROSTER, today), "");
});

test("missing or broken rosters return error codes", () => {
  assert.equal(findPharmacyOnDutyForDate(null, new Date()).code, "ERROR_MISSING_DUTY_ROSTER");
  assert.equal(findPharmacyOnDutyForDate({ entries: [{ pharmacySlug: "a", startDate: "x", endDate: "y" }] }, new Date()).code, "ERROR_INVALID_DUTY_ROSTER");
  assert.equal(findPharmacyOnDutyForDate({ entries: [{ pharmacySlug: "a", startDate: "2026-11-10", endDate: "2026-11-01" }] }, new Date()).code, "ERROR_INVALID_DUTY_ROSTER");
});

test("upcoming periods start with the current one, keep date order and stop where the roster ends", () => {
  const listResult = listUpcomingDutyPeriods(SAMPLE_ROSTER, new Date(2026, 10, 12, 9, 0), 4);
  assert.equal(listResult.code, "SUCCESS_PERIODS_LISTED");
  assert.deepEqual(listResult.periods.map((period) => period.pharmacySlug), ["pharmacy-a", "pharmacy-b", "pharmacy-c"]);
  assert.equal(listUpcomingDutyPeriods(SAMPLE_ROSTER, new Date(2026, 10, 12, 9, 0), 2).periods.length, 2);
  assert.equal(listUpcomingDutyPeriods(SAMPLE_ROSTER, new Date(2026, 11, 20, 9, 0), 4).periods.length, 0);
});

test("source line names the source, the date of the last update and who updated it", () => {
  assert.equal(describeDutyRosterSource(SAMPLE_ROSTER), "Fonte: associação de farmácias. Atualizada em 8 de novembro por Maria.");
  assert.equal(describeDutyRosterSource(null), "");
});

test("duty end-day label and period label come from the dates", () => {
  assert.equal(buildDutyEndDayLabel(new Date(2026, 10, 15, 12, 0)), "De plantão até domingo");
  assert.equal(buildDutyEndDayLabel(null), "De plantão");
  assert.equal(formatDutyPeriodLabel(new Date(2026, 10, 9, 12), new Date(2026, 10, 15, 12)), "9 a 15 de novembro");
  assert.equal(formatDutyPeriodLabel(new Date(2026, 10, 30, 12), new Date(2026, 11, 6, 12)), "30 de novembro a 6 de dezembro");
});
