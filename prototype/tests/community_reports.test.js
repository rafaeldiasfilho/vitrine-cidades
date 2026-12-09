"use strict";
/* Moradores ajudam (Especificação Mestra v1.1): informar erro, sugerir loja e tenho interesse. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const L = require("../src/community_reports_logic.js");

const NOW = new Date("2026-12-09T15:00:00-03:00").getTime();
const DAY = 86400000;
const readProjectFile = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8").replace(/\?v=[0-9a-f]+"/g, '"');

test("informar erro: precisa de loja e de motivo; 'outro' exige uma frase", () => {
  assert.equal(L.validateErrorReportInput({ reasonKey: "wrong_phone" }).code, "ERROR_REPORT_STORE_MISSING");
  assert.equal(L.validateErrorReportInput({ businessSlug: "a" }).code, "ERROR_REPORT_REASON_MISSING");
  assert.equal(L.validateErrorReportInput({ businessSlug: "a", reasonKey: "inventado" }).code, "ERROR_REPORT_REASON_MISSING");
  assert.equal(L.validateErrorReportInput({ businessSlug: "a", reasonKey: "other", noteText: "  " }).code, "ERROR_REPORT_NOTE_NEEDED");
  assert.equal(L.validateErrorReportInput({ businessSlug: "a", reasonKey: "wrong_phone" }).code, "SUCCESS_ERROR_REPORT_VALID");
});

test("informar erro: o aviso guarda só loja, motivo e frase (nenhum dado pessoal) e corta a frase em 200 letras", () => {
  const result = L.addErrorReport(L.createEmptyCommunityReports(), { businessSlug: "a", reasonKey: "old_price", noteText: "x".repeat(500), customerName: "Maria", phone: "17999" }, NOW);
  assert.equal(result.code, "SUCCESS_ERROR_REPORT_SAVED");
  assert.deepEqual(Object.keys(result.reports.errors[0]).sort(), ["atMs", "businessSlug", "noteText", "reasonKey"]);
  assert.equal(result.reports.errors[0].noteText.length, 200);
});

test("sugerir loja: nome é obrigatório e nada de contato é guardado", () => {
  assert.equal(L.addStoreSuggestion(L.createEmptyCommunityReports(), { storeName: " a " }, NOW).code, "ERROR_SUGGESTION_NAME_TOO_SHORT");
  const result = L.addStoreSuggestion(L.createEmptyCommunityReports(), { storeName: "Padaria Pão Quente", whereText: "Rua 7", email: "a@b.c" }, NOW);
  assert.equal(result.code, "SUCCESS_SUGGESTION_SAVED");
  assert.deepEqual(Object.keys(result.reports.suggestions[0]).sort(), ["atMs", "categoryText", "noteText", "storeName", "whereText"]);
});

test("tenho interesse: conta 1 por produto e por dia neste aparelho; outro dia conta de novo", () => {
  let reports = L.createEmptyCommunityReports();
  let r = L.addInterest(reports, "trevo", "suco", NOW);
  assert.equal(r.code, "SUCCESS_INTEREST_SAVED");
  r = L.addInterest(r.reports, "trevo", "suco", NOW + 1000);
  assert.equal(r.code, "SUCCESS_INTEREST_ALREADY_COUNTED");
  assert.equal(r.reports.interests.length, 1);
  assert.equal(L.hasInterestToday(r.reports, "trevo", "suco", NOW + 2000), true);
  r = L.addInterest(r.reports, "trevo", "suco", NOW + DAY);
  assert.equal(r.code, "SUCCESS_INTEREST_SAVED");
  assert.equal(L.addInterest(reports, "", "suco", NOW).code, "ERROR_INTEREST_PRODUCT_MISSING");
});

test("o dono vê só totais por produto e por motivo, sem nome de ninguém", () => {
  let reports = L.createEmptyCommunityReports();
  reports = L.addInterest(reports, "trevo", "suco", NOW).reports;
  reports = L.addInterest(reports, "trevo", "suco", NOW - DAY).reports;
  reports = L.addInterest(reports, "outra", "suco", NOW).reports;
  reports = L.addErrorReport(reports, { businessSlug: "trevo", reasonKey: "wrong_hours" }, NOW).reports;
  reports = L.addErrorReport(reports, { businessSlug: "trevo", reasonKey: "wrong_hours" }, NOW).reports;
  const summary = L.summarizeReportsForBusiness(reports, "trevo", NOW);
  assert.equal(summary.interestByProduct.suco, 2);
  assert.equal(summary.errorCount, 2);
  assert.equal(summary.errorsByReason.wrong_hours, 2);
  assert.equal(JSON.stringify(summary).includes("customer"), false);
});

test("os avisos somem em 30 dias", () => {
  let reports = L.addErrorReport(L.createEmptyCommunityReports(), { businessSlug: "a", reasonKey: "other", noteText: "x" }, NOW).reports;
  reports = L.addInterest(reports, "a", "p", NOW).reports;
  assert.equal(L.pruneCommunityReports(reports, NOW + 29 * DAY).errors.length, 1);
  const later = L.pruneCommunityReports(reports, NOW + 31 * DAY);
  assert.equal(later.errors.length + later.interests.length, 0);
  assert.deepEqual(L.pruneCommunityReports("lixo", NOW), L.createEmptyCommunityReports());
});

test("ligações: loja tem 'Informar erro', esgotado tem 'Tenho interesse', início e busca vazia têm 'Sugira', rota #/sugerir e cartão do dono", () => {
  const business = readProjectFile("src/screen_business_page.js");
  assert.match(business, /buildReportErrorButtonHtml\(business\)/);
  assert.match(business, /menuProduct\.soldOut \? buildInterestButtonHtml/);
  assert.match(business, /wireCommunityReports\(screenRootElement, business\)/);
  assert.match(readProjectFile("src/screen_home.js"), /buildSuggestStoreLinkHtml/);
  assert.match(readProjectFile("src/screen_category_and_search.js"), /Nada encontrado[^]*buildSuggestStoreLinkHtml/);
  assert.match(readProjectFile("src/app_router.js"), /routeName === "sugerir"/);
  assert.match(readProjectFile("src/screen_owner_dashboard.js"), /buildOwnerCommunityCardHtml\(business\)/);
  const index = readProjectFile("index.html");
  ["community_reports_logic", "community_reports_state", "screen_community_reports"].forEach((name) => assert.ok(index.includes(`src/${name}.js`), name));
  assert.ok(index.indexOf("community_reports_logic.js") < index.indexOf("community_reports_state.js"));
  assert.ok(index.indexOf("community_reports_state.js") < index.indexOf("screen_community_reports.js"));
});

test("o aviso nunca muda dado da loja nem fala em venda", () => {
  const screen = readProjectFile("src/screen_community_reports.js") + readProjectFile("src/community_reports_state.js");
  assert.doesNotMatch(screen, /setBusinessClosedToday|applyStoredClosedTodayToDemoData|confirmBusinessOperatingToday/);
  assert.doesNotMatch(screen, /\bvendas?\b/i);
});
