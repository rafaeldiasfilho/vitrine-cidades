"use strict";
/* Plantão com fonte e data + cartão do WhatsApp (Especificação Mestra v1.1, 9.1 e 11.2). */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const C = require("../src/duty_card_logic.js");
const { findPharmacyOnDutyForDate, checkDutyRosterIsUsable } = require("../src/pharmacy_duty_logic.js");
const { DEMO_PHARMACY_DUTY_ROSTER } = require("../data/demo_city_data.js");

const ROSTER = { sourceLabel: "associação", responsibleName: "Maria", updatedAtIso: "2026-11-08", isConfirmed: true,
  entries: [{ pharmacySlug: "farm-a", startDate: "2026-11-09", endDate: "2026-11-15" }] };
const PHARMACY = { businessSlug: "farm-a", businessName: "Farmácia A", addressLine: "Rua 1, 10", phoneLine: "(14) 3000-0000" };
const WEDNESDAY = new Date(2026, 10, 11, 10, 0);

test("the card has the pharmacy on duty, the period, address, phone and the source, in 1080 x 1920", () => {
  const card = C.buildDutyCardContent(ROSTER, PHARMACY, WEDNESDAY, { appUrl: "https://vitrine.example/ibira", isDemo: true });
  assert.equal(card.code, "SUCCESS_CARD_BUILT");
  assert.equal(card.width, 1080);
  assert.equal(card.height, 1920);
  assert.equal(card.lines.pharmacyName, "Farmácia A");
  assert.equal(card.lines.validityText, "Semana de 9 a 15 de novembro");
  assert.match(card.lines.sourceText, /Fonte: associação\. Atualizada em 8 de novembro por Maria\./);
  assert.equal(card.lines.linkText, "https://vitrine.example/ibira");
  assert.match(card.lines.demoText, /fictícios/);
  assert.equal(card.fileName, "plantao-2026-11-09.png");
});

test("an expired or unconfirmed roster never becomes an image", () => {
  const afterEnd = C.buildDutyCardContent(ROSTER, PHARMACY, new Date(2026, 10, 20, 10, 0), {});
  assert.equal(afterEnd.code, "ERROR_NO_DUTY_FOR_DATE");
  assert.match(afterEnd.message, /não cobre/);
  const unconfirmed = C.buildDutyCardContent(Object.assign({}, ROSTER, { isConfirmed: false }), PHARMACY, WEDNESDAY, {});
  assert.equal(unconfirmed.code, "ERROR_ROSTER_NOT_CONFIRMED");
  assert.equal(C.buildDutyCardContent(null, PHARMACY, WEDNESDAY, {}).code, "ERROR_MISSING_DUTY_ROSTER");
});

test("the card refuses a pharmacy that is not the one on the roster, and a link that is not https", () => {
  assert.equal(C.buildDutyCardContent(ROSTER, Object.assign({}, PHARMACY, { businessSlug: "farm-b" }), WEDNESDAY, {}).code, "ERROR_DUTY_PHARMACY_NOT_FOUND");
  assert.equal(C.buildDutyCardContent(ROSTER, PHARMACY, WEDNESDAY, { appUrl: "file:///C:/x/index.html" }).lines.linkText, "");
  assert.equal(C.buildDutyCardContent(ROSTER, PHARMACY, WEDNESDAY, { appUrl: "http://x.test" }).lines.linkText, "");
});

test("wrapCardText breaks on words and caps the lines with an ellipsis", () => {
  const measure = (text) => text.length * 10;
  assert.deepEqual(C.wrapCardText("aaa bbb ccc ddd", 70, 5, measure), ["aaa bbb", "ccc ddd"]);
  assert.deepEqual(C.wrapCardText("aaa bbb ccc ddd", 40, 2, measure), ["aaa", "bbb…"]);
  assert.deepEqual(C.wrapCardText("", 40, 2, measure), []);
});

test("the demo roster is explicit, confirmed, has a source, and the demo pharmacies are the ones in it", () => {
  const today = new Date();
  assert.equal(checkDutyRosterIsUsable(DEMO_PHARMACY_DUTY_ROSTER, today), "");
  assert.equal(findPharmacyOnDutyForDate(DEMO_PHARMACY_DUTY_ROSTER, new Date(2026, 11, 10, 9, 0)).pharmacySlug, "farmacia-sao-bento-demo");
  assert.match(DEMO_PHARMACY_DUTY_ROSTER.sourceLabel, /fictícios/);
});

test("regression: the demo no longer wraps a rotation around forever, a date past the roster has no duty pharmacy", () => {
  assert.equal(findPharmacyOnDutyForDate(DEMO_PHARMACY_DUTY_ROSTER, new Date(2030, 0, 10, 9, 0)).code, "ERROR_ROSTER_TOO_OLD");
  const lastEntry = DEMO_PHARMACY_DUTY_ROSTER.entries[DEMO_PHARMACY_DUTY_ROSTER.entries.length - 1];
  const afterLast = new Date(Number(lastEntry.endDate.slice(0, 4)), Number(lastEntry.endDate.slice(5, 7)) - 1, Number(lastEntry.endDate.slice(8)) + 3, 9, 0);
  assert.equal(findPharmacyOnDutyForDate(Object.assign({}, DEMO_PHARMACY_DUTY_ROSTER, { updatedAtIso: lastEntry.endDate }), afterLast).code, "ERROR_NO_DUTY_FOR_DATE");
});

test("wiring: the duty screen shows the source, offers the card and 'informar erro' for the roster", () => {
  const dutyScreen = fs.readFileSync(path.join(__dirname, "../src/screen_pharmacy_duty.js"), "utf8");
  assert.match(dutyScreen, /describeDutyRosterSource\(DEMO_PHARMACY_DUTY_ROSTER\)/);
  assert.match(dutyScreen, /data-duty-card-open/);
  assert.match(dutyScreen, /A escala está errada\? Informar erro/);
  assert.match(dutyScreen, /wireCommunityReports\(screenRootElement, dutyPharmacy\)/);
  assert.match(fs.readFileSync(path.join(__dirname, "../src/community_reports_logic.js"), "utf8"), /wrong_duty/);
  const indexHtml = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
  assert.ok(indexHtml.indexOf("src/duty_card_logic.js") > indexHtml.indexOf("src/pharmacy_duty_logic.js"));
  assert.ok(indexHtml.indexOf("src/screen_duty_card.js") < indexHtml.indexOf("src/screen_pharmacy_duty.js"));
});
