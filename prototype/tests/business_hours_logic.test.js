"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { parseClockTimeToMinutes, getBusinessOpenStatus } = require("../src/business_hours_logic.js");

const SAMPLE_WEEKLY_HOURS = {
  sun: [], mon: [], tue: [["18:00", "23:30"]], wed: [["08:00", "12:00"], ["18:00", "23:30"]],
  thu: [["18:00", "23:30"]], fri: [["18:00", "00:30"]], sat: [["18:00", "00:30"]]
};

test("open during a normal evening turn", () => {
  const tuesdayEvening = new Date(2026, 10, 10, 19, 0); // 2026-11-10 is a Tuesday
  const openStatus = getBusinessOpenStatus(SAMPLE_WEEKLY_HOURS, tuesdayEvening);
  assert.equal(openStatus.code, "SUCCESS_OPEN");
  assert.equal(openStatus.isOpenNow, true);
  assert.equal(openStatus.closesLabel, "fecha às 23:30");
});

test("open past midnight on an overnight turn (Friday 18:00-00:30 reaches Saturday 00:15)", () => {
  const saturdayAfterMidnight = new Date(2026, 10, 14, 0, 15); // 2026-11-14 is a Saturday
  const openStatus = getBusinessOpenStatus(SAMPLE_WEEKLY_HOURS, saturdayAfterMidnight);
  assert.equal(openStatus.isOpenNow, true);
});

test("closed between two turns of the same day points to the next turn", () => {
  const wednesdayAfternoon = new Date(2026, 10, 11, 14, 0);
  const openStatus = getBusinessOpenStatus(SAMPLE_WEEKLY_HOURS, wednesdayAfternoon);
  assert.equal(openStatus.code, "SUCCESS_CLOSED");
  assert.equal(openStatus.nextOpeningLabel, "abre hoje às 18:00");
});

test("closed on a day off points to tomorrow", () => {
  const mondayNight = new Date(2026, 10, 9, 20, 0); // Monday is empty
  const openStatus = getBusinessOpenStatus(SAMPLE_WEEKLY_HOURS, mondayNight);
  assert.equal(openStatus.isOpenNow, false);
  assert.equal(openStatus.nextOpeningLabel, "abre amanhã às 18:00");
});

test("missing weekly hours fails safe as closed with an error code", () => {
  const openStatus = getBusinessOpenStatus(null, new Date(2026, 10, 10, 19, 0));
  assert.equal(openStatus.code, "ERROR_MISSING_WEEKLY_HOURS");
  assert.equal(openStatus.isOpenNow, false);
});

test("invalid clock text parses to null instead of breaking", () => {
  assert.equal(parseClockTimeToMinutes("25:00"), null);
  assert.equal(parseClockTimeToMinutes("abc"), null);
  assert.equal(parseClockTimeToMinutes(null), null);
  assert.equal(parseClockTimeToMinutes("08:30"), 510);
});

// 2026-12-02, bug: a closed business still produced an order message. Root cause: checkout never
// asked whether the business was open (PRD: "pedido bloqueado com explicação").
test("bug closed business accepted orders: checkBusinessAcceptsOrderNow blocks a closed business", () => {
  const { checkBusinessAcceptsOrderNow } = require("../src/business_hours_logic.js");
  const mondayNight = new Date(2026, 10, 9, 20, 0); // 2026-11-09 is a Monday (getDay() === 1), closed all day
  const closedResult = checkBusinessAcceptsOrderNow(SAMPLE_WEEKLY_HOURS, mondayNight);
  assert.equal(closedResult.code, "ERROR_BUSINESS_CLOSED");
  assert.equal(closedResult.nextOpeningLabel, "abre amanhã às 18:00");
  const tuesdayEvening = new Date(2026, 10, 10, 19, 0); // 2026-11-10 is a Tuesday (getDay() === 2)
  assert.equal(checkBusinessAcceptsOrderNow(SAMPLE_WEEKLY_HOURS, tuesdayEvening).code, "SUCCESS_BUSINESS_ACCEPTS_ORDER");
  assert.equal(checkBusinessAcceptsOrderNow(null, tuesdayEvening).code, "ERROR_MISSING_WEEKLY_HOURS");
});

// 2026-12-02, bug: a malformed turn (null instead of a pair) threw a TypeError and broke the screen.
// Root cause: turns were indexed without checking they are two-item arrays.
test("bug malformed turn crashed open status: invalid turns are skipped", () => {
  const brokenHours = { sun: [], mon: [null], tue: [["18:00"], ["18:00", "23:30"]], wed: ["x"], thu: [], fri: [], sat: [] };
  const tuesdayEvening = new Date(2026, 10, 10, 19, 0); // 2026-11-10 is a Tuesday (getDay() === 2)
  assert.equal(getBusinessOpenStatus(brokenHours, tuesdayEvening).isOpenNow, true);
  const mondayNoon = new Date(2026, 10, 9, 12, 0); // 2026-11-09 is a Monday (getDay() === 1)
  assert.equal(getBusinessOpenStatus(brokenHours, mondayNoon).nextOpeningLabel, "abre amanhã às 18:00");
});

test("overnight turn on its own day closes after midnight", () => {
  const fridayLate = new Date(2026, 10, 13, 23, 0); // 2026-11-13 is a Friday (getDay() === 5)
  const openStatus = getBusinessOpenStatus(SAMPLE_WEEKLY_HOURS, fridayLate);
  assert.equal(openStatus.isOpenNow, true);
  assert.equal(openStatus.closesLabel, "fecha às 00:30");
});

test("Saturday overnight turn is still open early on Sunday", () => {
  const sundayAfterMidnight = new Date(2026, 10, 15, 0, 15); // 2026-11-15 is a Sunday (getDay() === 0)
  assert.equal(getBusinessOpenStatus(SAMPLE_WEEKLY_HOURS, sundayAfterMidnight).isOpenNow, true);
});

test("next opening two days ahead names the weekday; a week without hours has no label", () => {
  const sundayMorning = new Date(2026, 10, 15, 10, 0); // 2026-11-15 is a Sunday; Monday is closed
  assert.equal(getBusinessOpenStatus(SAMPLE_WEEKLY_HOURS, sundayMorning).nextOpeningLabel, "abre terça às 18:00");
  const emptyWeek = { sun: [], mon: [], tue: [], wed: [], thu: [], fri: [], sat: [] };
  assert.equal(getBusinessOpenStatus(emptyWeek, sundayMorning).nextOpeningLabel, null);
});

// 2026-12-02, bug (blind gate, package 2): the business page built "hoje: …" from raw weeklyHours, so a malformed
// turn crashed it (TypeError) or printed "18:00 às undefined". Root cause: the screen skipped the valid-turn guard.
test("bug business page crashed on a malformed turn: buildTodayHoursLabel uses only valid turns", () => {
  const { buildTodayHoursLabel } = require("../src/business_hours_logic.js");
  const brokenHours = { sun: [], mon: [null, ["18:00"]], tue: [["08:00", "12:00"], ["18:00", "23:30"]], wed: "x", thu: [], fri: [], sat: [] };
  assert.equal(buildTodayHoursLabel(brokenHours, new Date(2026, 10, 9, 12, 0)), "hoje: fechado"); // 2026-11-09 is a Monday
  assert.equal(buildTodayHoursLabel(brokenHours, new Date(2026, 10, 10, 12, 0)), "hoje: 08:00 às 12:00 e 18:00 às 23:30"); // Tuesday
  assert.equal(buildTodayHoursLabel(brokenHours, new Date(2026, 10, 11, 12, 0)), "hoje: fechado"); // Wednesday, not a list
  assert.equal(buildTodayHoursLabel(null, new Date(2026, 10, 11, 12, 0)), "hoje: fechado");
});
