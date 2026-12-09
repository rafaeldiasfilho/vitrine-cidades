"use strict";
/* Horário confiável (Especificação Mestra v1.1, seção 6): cinco estados, confirmação explícita, 7 dias, recesso. */
const test = require("node:test");
const assert = require("node:assert/strict");
Object.assign(global, require("../src/business_hours_logic.js"));
const op = require("../src/operating_status_logic.js");
const daily = require("../src/owner_daily_logic.js");

/* 2026-12-07 is a Monday. */
const MONDAY_NOON = new Date(2026, 11, 7, 12, 0);
const MONDAY_NIGHT = new Date(2026, 11, 7, 23, 30);
const TODAY = "2026-12-07";
const HOURS = { sun: [], mon: [["08:00", "20:00"]], tue: [["08:00", "20:00"]], wed: [], thu: [], fri: [], sat: [] };
const STORE = { businessSlug: "loja", weeklyHours: HOURS };
const stateFor = (business, confirmation, now) => op.resolveOperatingState(business, getBusinessOpenStatus(business.weeklyHours, now), confirmation, now);

test("aberto pelo horário e confirmado hoje vira 'confirmado hoje', com a hora da confirmação", () => {
  const confirmedAt = new Date(2026, 11, 7, 9, 5).getTime();
  const state = stateFor(STORE, { isoDate: TODAY, atMs: confirmedAt }, MONDAY_NOON);
  assert.equal(state.stateKind, "confirmed_open");
  assert.match(state.chipText, /confirmado hoje/);
  assert.match(state.noticeText, /09:05/);
});

test("abrir o painel não confirma: sem toque do dono a loja fica 'horário habitual, não confirmado'", () => {
  const state = stateFor(STORE, null, MONDAY_NOON);
  assert.equal(state.stateKind, "usual_unconfirmed");
  assert.doesNotMatch(state.chipText, /confirmado/);
  assert.match(state.noticeText, /Confirme no WhatsApp/);
});

test("confirmação de ontem não vale hoje; passou de 7 dias volta a pedir confirmação no WhatsApp", () => {
  const yesterday = stateFor(STORE, { isoDate: "2026-12-06", atMs: 1 }, MONDAY_NOON);
  assert.equal(yesterday.stateKind, "usual_unconfirmed");
  assert.match(yesterday.noticeText, /ainda não confirmou que abriu hoje/);
  const sevenDays = stateFor(STORE, { isoDate: "2026-11-30", atMs: 1 }, MONDAY_NOON);
  assert.match(sevenDays.noticeText, /ainda não confirmou/);
  const eightDays = stateFor(STORE, { isoDate: "2026-11-29", atMs: 1 }, MONDAY_NOON);
  assert.match(eightDays.noticeText, /Confirme no WhatsApp/);
});

test("fora do horário: fechado pelo horário; confirmação não abre a loja fora do horário", () => {
  const state = stateFor(STORE, { isoDate: TODAY, atMs: 1 }, MONDAY_NIGHT);
  assert.equal(state.stateKind, "closed_by_hours");
  assert.match(state.chipText, /^fechado/);
});

test("fechado hoje por aviso do dono e recesso são 'fechado excepcionalmente', mesmo no horário", () => {
  const closedToday = daily.applyClosedTodayToBusiness(STORE, TODAY, MONDAY_NOON).business;
  assert.equal(stateFor(closedToday, null, MONDAY_NOON).stateKind, "closed_exceptional");
  const vacation = op.applyVacationToBusiness(STORE, "2026-12-15", MONDAY_NOON);
  assert.equal(vacation.code, "SUCCESS_VACATION_SET");
  const vacationState = stateFor(vacation.business, null, MONDAY_NOON);
  assert.equal(vacationState.stateKind, "closed_exceptional");
  assert.equal(vacationState.chipText, "recesso até 15/12");
  const afterVacation = stateFor(vacation.business, null, new Date(2026, 11, 16, 12, 0));
  assert.notEqual(afterVacation.stateKind, "closed_exceptional");
});

test("sem horário cadastrado: 'informação indisponível', sem quebrar", () => {
  const state = op.resolveOperatingState({ businessSlug: "x" }, { code: "ERROR_MISSING_WEEKLY_HOURS", isOpenNow: false }, null, MONDAY_NOON);
  assert.equal(state.stateKind, "unavailable");
});

test("farmácia de plantão mantém 'de plantão' (a escala é outra fonte)", () => {
  assert.equal(op.resolveOperatingState(STORE, { isOnDuty: true, isOpenNow: true }, null, MONDAY_NOON).stateKind, "on_duty");
});

test("confirmar: só em dia com horário e loja não fechada por aviso", () => {
  const ok = op.buildOperatingConfirmation(STORE, MONDAY_NOON, 123);
  assert.deepEqual(ok, { code: "SUCCESS_CONFIRMED", confirmation: { isoDate: TODAY, atMs: 123 } });
  assert.equal(op.buildOperatingConfirmation(STORE, new Date(2026, 11, 9, 12, 0), 1).code, "ERROR_NO_HOURS_TODAY");
  const closed = daily.applyClosedTodayToBusiness(STORE, TODAY, MONDAY_NOON).business;
  assert.equal(op.buildOperatingConfirmation(closed, MONDAY_NOON, 1).code, "ERROR_CLOSED_TODAY");
  assert.equal(op.buildOperatingConfirmation(null, MONDAY_NOON, 1).code, "ERROR_MISSING_BUSINESS");
});

test("horário só de hoje: troca o turno de hoje e guarda o horário de verdade", () => {
  const result = op.applyTodayHoursToBusiness(STORE, "10:00", "14:00", MONDAY_NOON);
  assert.equal(result.code, "SUCCESS_TODAY_HOURS_SET");
  assert.deepEqual(result.business.weeklyHours.mon, [["10:00", "14:00"]]);
  assert.deepEqual(result.business.weeklyHours.tue, HOURS.tue);
  assert.deepEqual(result.business.weeklyHoursBeforeClosedToday.mon, HOURS.mon);
  assert.equal(getBusinessOpenStatus(result.business.weeklyHours, new Date(2026, 11, 7, 15, 0)).isOpenNow, false);
  assert.equal(op.applyTodayHoursToBusiness(STORE, "10:00", "10:00", MONDAY_NOON).code, "ERROR_EMPTY_TURN");
  assert.equal(op.applyTodayHoursToBusiness(STORE, "25:00", "14:00", MONDAY_NOON).code, "ERROR_INVALID_CLOCK");
  assert.equal(op.applyTodayHoursToBusiness(STORE, "", "", MONDAY_NOON).code, "ERROR_INVALID_CLOCK");
});

test("reabrir devolve o horário de verdade e apaga as marcas de recesso e de horário do dia", () => {
  const changed = op.applyTodayHoursToBusiness(STORE, "10:00", "14:00", MONDAY_NOON).business;
  const reopened = daily.reopenBusinessToday(changed).business;
  assert.deepEqual(reopened.weeklyHours, HOURS);
  assert.equal(reopened.todayHoursOn, undefined);
  const vacation = op.applyVacationToBusiness(STORE, "2026-12-15", MONDAY_NOON).business;
  assert.equal(daily.reopenBusinessToday(vacation).business.vacationUntil, undefined);
});

test("recesso: data inválida ou no passado não vale", () => {
  assert.equal(op.applyVacationToBusiness(STORE, "2026-12-06", MONDAY_NOON).code, "ERROR_VACATION_DATE_PAST");
  assert.equal(op.applyVacationToBusiness(STORE, "amanhã", MONDAY_NOON).code, "ERROR_INVALID_DATE");
  assert.equal(op.applyVacationToBusiness(STORE, "2026-13-40", MONDAY_NOON).code, "ERROR_INVALID_DATE");
});
