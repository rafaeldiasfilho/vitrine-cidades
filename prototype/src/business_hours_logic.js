"use strict";
/* Pure open/closed logic. Dates always arrive as parameters (testable). */

var WEEKDAY_KEYS_BY_JS_DAY = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
var WEEKDAY_NAMES_PT_BY_JS_DAY = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

function parseClockTimeToMinutes(clockTimeText) {
  if (typeof clockTimeText !== "string") { return null; }
  var clockParts = clockTimeText.split(":");
  if (clockParts.length !== 2) { return null; }
  var hoursValue = Number(clockParts[0]);
  var minutesValue = Number(clockParts[1]);
  if (!Number.isInteger(hoursValue) || !Number.isInteger(minutesValue)) { return null; }
  if (hoursValue < 0 || hoursValue > 23 || minutesValue < 0 || minutesValue > 59) { return null; }
  return hoursValue * 60 + minutesValue;
}

function isValidTurnPair(turnPair) {
  return Array.isArray(turnPair) && turnPair.length === 2 &&
    parseClockTimeToMinutes(turnPair[0]) !== null && parseClockTimeToMinutes(turnPair[1]) !== null;
}

function readValidTurnsForDay(weeklyHours, dayKey) {
  var dayTurns = weeklyHours[dayKey];
  if (!Array.isArray(dayTurns)) { return []; }
  return dayTurns.filter(isValidTurnPair);
}

function isTurnCrossingMidnight(turnPair) {
  if (!isValidTurnPair(turnPair)) { return false; }
  var openMinutes = parseClockTimeToMinutes(turnPair[0]);
  var closeMinutes = parseClockTimeToMinutes(turnPair[1]);
  if (openMinutes === null || closeMinutes === null) { return false; }
  return closeMinutes <= openMinutes;
}

function findActiveTurnForMinute(weeklyHours, jsDayIndex, minuteOfDay) {
  var todayKey = WEEKDAY_KEYS_BY_JS_DAY[jsDayIndex];
  var yesterdayKey = WEEKDAY_KEYS_BY_JS_DAY[(jsDayIndex + 6) % 7];
  var todayTurns = readValidTurnsForDay(weeklyHours, todayKey);
  var yesterdayTurns = readValidTurnsForDay(weeklyHours, yesterdayKey);
  var turnIndex;
  for (turnIndex = 0; turnIndex < todayTurns.length; turnIndex += 1) {
    var openMinutes = parseClockTimeToMinutes(todayTurns[turnIndex][0]);
    var closeMinutes = parseClockTimeToMinutes(todayTurns[turnIndex][1]);
    if (openMinutes === null || closeMinutes === null) { continue; }
    if (closeMinutes > openMinutes && minuteOfDay >= openMinutes && minuteOfDay < closeMinutes) {
      return { closesLabel: todayTurns[turnIndex][1], closesInMinutes: closeMinutes - minuteOfDay };
    }
    if (closeMinutes <= openMinutes && minuteOfDay >= openMinutes) {
      return { closesLabel: todayTurns[turnIndex][1], closesInMinutes: closeMinutes + 1440 - minuteOfDay };
    }
  }
  for (turnIndex = 0; turnIndex < yesterdayTurns.length; turnIndex += 1) {
    if (!isTurnCrossingMidnight(yesterdayTurns[turnIndex])) { continue; }
    var overnightCloseMinutes = parseClockTimeToMinutes(yesterdayTurns[turnIndex][1]);
    if (overnightCloseMinutes !== null && minuteOfDay < overnightCloseMinutes) {
      return { closesLabel: yesterdayTurns[turnIndex][1], closesInMinutes: overnightCloseMinutes - minuteOfDay };
    }
  }
  return null;
}

function buildNextOpeningLabel(weeklyHours, referenceDate) {
  var minuteNow = referenceDate.getHours() * 60 + referenceDate.getMinutes();
  var dayOffset;
  for (dayOffset = 0; dayOffset <= 7; dayOffset += 1) {
    var jsDayIndex = (referenceDate.getDay() + dayOffset) % 7;
    var dayTurns = readValidTurnsForDay(weeklyHours, WEEKDAY_KEYS_BY_JS_DAY[jsDayIndex]);
    var bestOpenText = null;
    var bestOpenMinutes = null;
    var turnIndex;
    for (turnIndex = 0; turnIndex < dayTurns.length; turnIndex += 1) {
      var openMinutes = parseClockTimeToMinutes(dayTurns[turnIndex][0]);
      if (openMinutes === null) { continue; }
      if (dayOffset === 0 && openMinutes <= minuteNow) { continue; }
      if (bestOpenMinutes === null || openMinutes < bestOpenMinutes) {
        bestOpenMinutes = openMinutes;
        bestOpenText = dayTurns[turnIndex][0];
      }
    }
    if (bestOpenText === null) { continue; }
    if (dayOffset === 0) { return "abre hoje às " + bestOpenText; }
    if (dayOffset === 1) { return "abre amanhã às " + bestOpenText; }
    return "abre " + WEEKDAY_NAMES_PT_BY_JS_DAY[jsDayIndex] + " às " + bestOpenText;
  }
  return null;
}

function getBusinessOpenStatus(weeklyHours, referenceDate) {
  if (!weeklyHours || typeof weeklyHours !== "object") {
    return { code: "ERROR_MISSING_WEEKLY_HOURS", isOpenNow: false, nextOpeningLabel: null, closesLabel: null };
  }
  var minuteOfDay = referenceDate.getHours() * 60 + referenceDate.getMinutes();
  var activeTurn = findActiveTurnForMinute(weeklyHours, referenceDate.getDay(), minuteOfDay);
  if (activeTurn) {
    return { code: "SUCCESS_OPEN", isOpenNow: true, nextOpeningLabel: null, closesLabel: "fecha às " + activeTurn.closesLabel,
      closesInMinutes: activeTurn.closesInMinutes };
  }
  return { code: "SUCCESS_CLOSED", isOpenNow: false, nextOpeningLabel: buildNextOpeningLabel(weeklyHours, referenceDate), closesLabel: null };
}

function buildTodayHoursLabel(weeklyHours, referenceDate) {
  if (!weeklyHours || typeof weeklyHours !== "object") { return "hoje: fechado"; }
  var todayTurns = readValidTurnsForDay(weeklyHours, WEEKDAY_KEYS_BY_JS_DAY[referenceDate.getDay()]);
  if (todayTurns.length === 0) { return "hoje: fechado"; }
  return "hoje: " + todayTurns.map(function (turnPair) { return turnPair[0] + " às " + turnPair[1]; }).join(" e ");
}

function checkBusinessAcceptsOrderNow(weeklyHours, referenceDate) {
  var openStatus = getBusinessOpenStatus(weeklyHours, referenceDate);
  if (openStatus.code === "ERROR_MISSING_WEEKLY_HOURS") { return { code: "ERROR_MISSING_WEEKLY_HOURS", nextOpeningLabel: null }; }
  if (!openStatus.isOpenNow) { return { code: "ERROR_BUSINESS_CLOSED", nextOpeningLabel: openStatus.nextOpeningLabel }; }
  return { code: "SUCCESS_BUSINESS_ACCEPTS_ORDER", nextOpeningLabel: null };
}

/* The hanging door sign on the store page: what it says for an open status (display only, orders follow the hours).
   In the last half hour the detail turns into "fecha em N min" so nobody orders at the door as it closes. */
var CLOSING_SOON_MINUTES = 30;

function buildDoorSignContent(openStatus) {
  var safeStatus = openStatus || {};
  if (safeStatus.isOnDuty) { return { signVariant: "duty", signTitle: "Plantão", signDetail: "atende a semana toda" }; }
  if (safeStatus.isOpenNow && Number.isInteger(safeStatus.closesInMinutes) && safeStatus.closesInMinutes > 0 && safeStatus.closesInMinutes <= CLOSING_SOON_MINUTES) {
    return { signVariant: "open", signTitle: "Aberto", signDetail: "fecha em " + safeStatus.closesInMinutes + " min", isClosingSoon: true };
  }
  /* Spec v1.1 (seção 6): the sign says what was checked: "confirmado hoje" only after the owner's tap, otherwise "pelo horário". */
  var operatingKind = safeStatus.operating && safeStatus.operating.stateKind;
  if (safeStatus.isOpenNow && operatingKind === "confirmed_open") { return { signVariant: "open", signTitle: "Aberto", signDetail: "confirmado hoje" }; }
  if (safeStatus.isOpenNow && operatingKind === "usual_unconfirmed") { return { signVariant: "open", signTitle: "Aberto", signDetail: "pelo horário, sem confirmação" }; }
  if (safeStatus.isOpenNow) { return { signVariant: "open", signTitle: "Aberto", signDetail: safeStatus.closesLabel || "" }; }
  return { signVariant: "closed", signTitle: "Fechado", signDetail: safeStatus.nextOpeningLabel || "sem horário informado" };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    buildDoorSignContent: buildDoorSignContent,
    parseClockTimeToMinutes: parseClockTimeToMinutes,
    getBusinessOpenStatus: getBusinessOpenStatus,
    buildNextOpeningLabel: buildNextOpeningLabel,
    checkBusinessAcceptsOrderNow: checkBusinessAcceptsOrderNow,
    buildTodayHoursLabel: buildTodayHoursLabel
  };
}
