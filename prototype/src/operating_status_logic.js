"use strict";
/* "Horário confiável" (Especificação Mestra v1.1, seção 6, aceita em 09/12): o que a loja mostra sobre estar aberta.
   Cinco estados, e só um toque explícito do dono ("Confirmar funcionamento de hoje") gera "confirmado hoje";
   abrir o painel não confirma nada. Sem confirmação há 7 dias a loja volta a "horário habitual, confirme no WhatsApp".
   Pure, no DOM. Depends on parseClockTimeToMinutes (business_hours_logic.js) when it runs in the browser. */

var OPERATING_CONFIRMATION_STALE_DAYS = 7;

function formatOperatingIsoDate(referenceDate) {
  if (!(referenceDate instanceof Date) || isNaN(referenceDate.getTime())) { return ""; }
  return referenceDate.getFullYear() + "-" + String(referenceDate.getMonth() + 1).padStart(2, "0") + "-" + String(referenceDate.getDate()).padStart(2, "0");
}

function isOperatingIsoDate(isoText) {
  return typeof isoText === "string" && /^\d{4}-\d{2}-\d{2}$/.test(isoText) && !isNaN(Date.parse(isoText + "T12:00:00Z"));
}

function countDaysBetweenIsoDates(fromIso, toIso) {
  if (!isOperatingIsoDate(fromIso) || !isOperatingIsoDate(toIso)) { return null; }
  return Math.round((Date.parse(toIso + "T12:00:00Z") - Date.parse(fromIso + "T12:00:00Z")) / 86400000);
}

function formatOperatingClock(timestampMs) {
  var instant = new Date(timestampMs);
  return String(instant.getHours()).padStart(2, "0") + ":" + String(instant.getMinutes()).padStart(2, "0");
}

/* confirmation = { isoDate, atMs } the owner left on the last tap, or null. */
function resolveOperatingState(business, openStatus, confirmation, referenceDate) {
  var todayIso = formatOperatingIsoDate(referenceDate);
  var safeStatus = openStatus || {};
  if (safeStatus.isOnDuty) { return { stateKind: "on_duty", chipText: "de plantão", noticeText: "" }; }
  if (!business || !business.weeklyHours || safeStatus.code === "ERROR_MISSING_WEEKLY_HOURS") {
    return { stateKind: "unavailable", chipText: "sem informação de horário", noticeText: "A loja ainda não informou o horário. Confirme pelo telefone." };
  }
  if (isOperatingIsoDate(business.vacationUntil) && business.vacationUntil >= todayIso) {
    var untilParts = business.vacationUntil.split("-");
    return { stateKind: "closed_exceptional", chipText: "recesso até " + untilParts[2] + "/" + untilParts[1],
      noticeText: "A loja avisou que está em recesso até " + untilParts[2] + "/" + untilParts[1] + ". " };
  }
  if (business.closedTodayOn && business.closedTodayOn === todayIso) {
    return { stateKind: "closed_exceptional", chipText: "fechado hoje", noticeText: "A loja avisou que hoje não abre. " };
  }
  if (!safeStatus.isOpenNow) {
    return { stateKind: "closed_by_hours", chipText: safeStatus.nextOpeningLabel ? "fechado, " + safeStatus.nextOpeningLabel : "fechado", noticeText: "Fechado agora. " };
  }
  if (confirmation && confirmation.isoDate === todayIso) {
    var clockText = Number.isFinite(confirmation.atMs) ? " às " + formatOperatingClock(confirmation.atMs) : "";
    return { stateKind: "confirmed_open", chipText: "aberto · confirmado hoje", noticeText: "A loja confirmou hoje" + clockText + " que está funcionando." };
  }
  var daysSinceConfirmation = confirmation ? countDaysBetweenIsoDates(confirmation.isoDate, todayIso) : null;
  var isStale = daysSinceConfirmation === null || daysSinceConfirmation > OPERATING_CONFIRMATION_STALE_DAYS;
  return { stateKind: "usual_unconfirmed", chipText: "aberto pelo horário",
    noticeText: isStale ? "Horário habitual, sem confirmação recente da loja. Confirme no WhatsApp antes de ir."
      : "Horário habitual: a loja ainda não confirmou que abriu hoje." };
}

function buildOperatingConfirmation(business, referenceDate, nowMs) {
  if (!business || !business.weeklyHours) { return { code: "ERROR_MISSING_BUSINESS" }; }
  var todayIso = formatOperatingIsoDate(referenceDate);
  if (business.closedTodayOn === todayIso || (isOperatingIsoDate(business.vacationUntil) && business.vacationUntil >= todayIso)) {
    return { code: "ERROR_CLOSED_TODAY" };
  }
  var todayTurns = business.weeklyHours[["sun", "mon", "tue", "wed", "thu", "fri", "sat"][referenceDate.getDay()]];
  if (!Array.isArray(todayTurns) || todayTurns.length === 0) { return { code: "ERROR_NO_HOURS_TODAY" }; }
  return { code: "SUCCESS_CONFIRMED", confirmation: { isoDate: todayIso, atMs: nowMs } };
}

/* A copy whose hours for today are the owner's own ("hoje só das 10h às 14h"); the real hours stay in weeklyHoursBeforeClosedToday. */
function applyTodayHoursToBusiness(business, openClock, closeClock, referenceDate) {
  if (!business || !business.weeklyHours) { return { code: "ERROR_MISSING_BUSINESS" }; }
  var openMinutes = parseClockTimeToMinutes(openClock);
  var closeMinutes = parseClockTimeToMinutes(closeClock);
  if (openMinutes === null || closeMinutes === null || openMinutes === undefined || closeMinutes === undefined || isNaN(openMinutes) || isNaN(closeMinutes)) { return { code: "ERROR_INVALID_CLOCK" }; }
  if (openMinutes === closeMinutes) { return { code: "ERROR_EMPTY_TURN" }; }
  var originalHours = business.weeklyHoursBeforeClosedToday || business.weeklyHours;
  var todayHours = Object.assign({}, originalHours);
  todayHours[["sun", "mon", "tue", "wed", "thu", "fri", "sat"][referenceDate.getDay()]] = [[openClock, closeClock]];
  return { code: "SUCCESS_TODAY_HOURS_SET", business: Object.assign({}, business, { weeklyHours: todayHours, weeklyHoursBeforeClosedToday: originalHours, todayHoursOn: formatOperatingIsoDate(referenceDate) }) };
}

/* Recess or vacation: closed today and every day until untilIso (inclusive). The screens read it on each load. */
function applyVacationToBusiness(business, untilIso, referenceDate) {
  if (!business || !business.weeklyHours) { return { code: "ERROR_MISSING_BUSINESS" }; }
  if (!isOperatingIsoDate(untilIso)) { return { code: "ERROR_INVALID_DATE" }; }
  var todayIso = formatOperatingIsoDate(referenceDate);
  if (untilIso < todayIso) { return { code: "ERROR_VACATION_DATE_PAST" }; }
  var originalHours = business.weeklyHoursBeforeClosedToday || business.weeklyHours;
  var todayHours = Object.assign({}, originalHours);
  todayHours[["sun", "mon", "tue", "wed", "thu", "fri", "sat"][referenceDate.getDay()]] = [];
  return { code: "SUCCESS_VACATION_SET", business: Object.assign({}, business, { weeklyHours: todayHours, weeklyHoursBeforeClosedToday: originalHours, vacationUntil: untilIso }) };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { OPERATING_CONFIRMATION_STALE_DAYS: OPERATING_CONFIRMATION_STALE_DAYS, resolveOperatingState: resolveOperatingState,
    buildOperatingConfirmation: buildOperatingConfirmation, applyTodayHoursToBusiness: applyTodayHoursToBusiness,
    applyVacationToBusiness: applyVacationToBusiness, countDaysBetweenIsoDates: countDaysBetweenIsoDates };
}
