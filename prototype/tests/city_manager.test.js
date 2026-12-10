"use strict";
/* Painel do gestor da cidade (Especificação Mestra v1.1, 3.3, 11.4, 17.3 e 17.4). */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const M = require("../src/city_manager_logic.js");
const R = require("../src/community_reports_logic.js");
const { DEMO_CATEGORIES } = require("../data/demo_city_data.js");
const { DEMO_FOOD_BUSINESSES } = require("../data/demo_food_businesses_data.js");
const { DEMO_PHARMACIES } = require("../data/demo_pharmacy_data.js");
const { DEMO_SERVICE_BUSINESSES } = require("../data/demo_service_businesses_data.js");
const { DEMO_RETAIL_BUSINESSES } = require("../data/demo_retail_businesses_data.js");

const NOW = Date.UTC(2026, 11, 10, 15, 0);
const ALL_BUSINESSES = DEMO_FOOD_BUSINESSES.concat(DEMO_PHARMACIES, DEMO_SERVICE_BUSINESSES, DEMO_RETAIL_BUSINESSES);

function makeReports() {
  let reports = R.createEmptyCommunityReports();
  reports = R.addErrorReport(reports, { businessSlug: "sushi-hana-demo", reasonKey: "wrong_hours", noteText: "fecha às 22h" }, NOW - 5000).reports;
  reports = R.addErrorReport(reports, { businessSlug: "farmacia-central-demo", reasonKey: "wrong_duty", noteText: "" }, NOW - 1000).reports;
  reports = R.addStoreSuggestion(reports, { storeName: "Padaria do Zé", categoryText: "Padaria", whereText: "Rua 3", noteText: "" }, NOW - 2000).reports;
  return reports;
}

test("every demo business has a verification state and the counts add up", () => {
  const overview = M.buildCityManagerOverview(ALL_BUSINESSES, DEMO_CATEGORIES, R.createEmptyCommunityReports(), M.createEmptyManagerDecisions());
  assert.equal(overview.registeredCount, ALL_BUSINESSES.length);
  assert.equal(overview.statusCounts.not_claimed + overview.statusCounts.claimed + overview.statusCounts.documents_checked, ALL_BUSINESSES.length);
  assert.equal(overview.checkedCount, overview.statusCounts.documents_checked);
  assert.ok(overview.statusCounts.not_claimed >= 1, "the demo shows at least one profile created by the platform and not claimed");
  assert.equal(overview.withHoursCount, ALL_BUSINESSES.length);
  ALL_BUSINESSES.forEach((business) => assert.ok(M.VERIFICATION_STATUS_LABELS[business.verificationStatus], business.businessSlug));
});

test("a profile with no state is treated as not claimed, never as verified", () => {
  assert.equal(M.readVerificationStatus({ businessSlug: "x" }), "not_claimed");
  assert.equal(M.readVerificationStatus({ verificationStatus: "garantido" }), "not_claimed");
});

test("the verification texts say what was checked and do not promise quality", () => {
  const checked = M.VERIFICATION_STATUS_LABELS.documents_checked.statusMeaning;
  assert.match(checked, /Não é garantia de qualidade, preço ou segurança/);
  assert.doesNotMatch(JSON.stringify(M.VERIFICATION_STATUS_LABELS), /seguro|recomendado pela/i);
});

test("every metric has name, definition, origin event and limitation (spec 17.4)", () => {
  assert.ok(M.CITY_MANAGER_METRIC_DEFINITIONS.length >= 7);
  M.CITY_MANAGER_METRIC_DEFINITIONS.forEach((metric) => {
    ["metricName", "definition", "originEvent", "limitation"].forEach((field) => assert.ok(metric[field] && metric[field].length > 10, metric.metricKey + " " + field));
  });
});

test("queues list newest first and open counts follow the manager's decisions", () => {
  const reports = makeReports();
  let overview = M.buildCityManagerOverview(ALL_BUSINESSES, DEMO_CATEGORIES, reports, M.createEmptyManagerDecisions());
  assert.deepEqual(overview.errorItems.map((item) => item.reasonKey), ["wrong_duty", "wrong_hours"]);
  assert.equal(overview.openErrorsCount, 2);
  assert.equal(overview.openSuggestionsCount, 1);
  const decided = M.applyQueueDecision(M.createEmptyManagerDecisions(),
    { queueKind: "error", itemKey: overview.errorItems[0].itemKey, statusKey: "fixed", managerName: "Gestora", summaryText: "Farmácia Central" }, NOW);
  assert.equal(decided.code, "SUCCESS_QUEUE_DECISION_SAVED");
  overview = M.buildCityManagerOverview(ALL_BUSINESSES, DEMO_CATEGORIES, reports, decided.decisions);
  assert.equal(overview.openErrorsCount, 1);
  assert.equal(overview.errorItems[0].statusKey, "fixed");
  assert.equal(overview.errorItems[0].decidedByName, "Gestora");
  assert.equal(decided.decisions.log.length, 1);
  assert.equal(decided.decisions.log[0].managerName, "Gestora");
});

test("decisions are checked: kind, item, status and the manager's name are required", () => {
  const empty = M.createEmptyManagerDecisions();
  const base = { queueKind: "suggestion", itemKey: "suggestion:1:Padaria", statusKey: "reviewing", managerName: "G" };
  assert.equal(M.applyQueueDecision(empty, Object.assign({}, base, { queueKind: "x" }), NOW).code, "ERROR_QUEUE_KIND_INVALID");
  assert.equal(M.applyQueueDecision(empty, Object.assign({}, base, { itemKey: "error:1:a" }), NOW).code, "ERROR_QUEUE_ITEM_MISSING");
  assert.equal(M.applyQueueDecision(empty, Object.assign({}, base, { statusKey: "fixed" }), NOW).code, "ERROR_QUEUE_STATUS_INVALID");
  assert.equal(M.applyQueueDecision(empty, Object.assign({}, base, { managerName: " " }), NOW).code, "ERROR_MANAGER_NAME_MISSING");
  assert.equal(M.applyQueueDecision(empty, base, NOW).code, "SUCCESS_QUEUE_DECISION_SAVED");
});

test("old decisions and log lines are dropped after the retention period", () => {
  const old = { decisions: { "error:1:a": { statusKey: "fixed", atMs: NOW - 100 * 86400000, managerName: "G" } }, log: [{ atMs: NOW - 100 * 86400000 }] };
  const pruned = M.pruneManagerDecisions(old, NOW);
  assert.deepEqual(pruned, { decisions: {}, log: [] });
  assert.deepEqual(M.pruneManagerDecisions("lixo", NOW), { decisions: {}, log: [] });
});

test("categories with fewer than 2 shops are flagged as thin offer", () => {
  const overview = M.buildCityManagerOverview(ALL_BUSINESSES, DEMO_CATEGORIES, R.createEmptyCommunityReports(), M.createEmptyManagerDecisions());
  const thinSlugs = overview.thinCategories.map((row) => row.categorySlug).sort();
  assert.deepEqual(thinSlugs, ["beleza", "comida-caseira", "japonesa", "lanchonetes", "oficinas", "sorveterias", "varejo"].sort());
  assert.equal(overview.categoryRows.find((row) => row.categorySlug === "farmacias").isThin, false);
  const withEmptyCategory = M.buildCityManagerOverview([], [{ categorySlug: "oficina", categoryName: "Oficina", categoryEmoji: "🔧" }], null, null);
  assert.equal(withEmptyCategory.thinCategories[0].shopsCount, 0);
});

test("searches without result: personal-looking terms are never stored, and a term shows only from 2 searches", () => {
  let reports = R.createEmptyCommunityReports();
  ["14 99123-4567", "joao@email.com", "12345678901", "https://x.com", "ab", "x".repeat(41)].forEach((term) => {
    assert.match(R.addSearchMiss(reports, term, NOW).code, /^ERROR_SEARCH_MISS_TERM_/, term);
  });
  reports = R.addSearchMiss(reports, "Pizza", NOW - 3000).reports;
  assert.equal(M.summarizeSearchMisses(reports).totalMisses, 1);
  assert.deepEqual(M.summarizeSearchMisses(reports).visibleTerms, []);
  reports = R.addSearchMiss(reports, "pizza ", NOW - 2000).reports;
  reports = R.addSearchMiss(reports, "chaveiro", NOW - 1000).reports;
  const summary = M.summarizeSearchMisses(reports);
  assert.equal(summary.totalMisses, 3);
  assert.deepEqual(summary.visibleTerms, [{ termText: "pizza", searchCount: 2 }]);
});

test("the report store keeps the new list and prunes it like the others", () => {
  assert.deepEqual(R.createEmptyCommunityReports().searchMisses, []);
  const saved = R.addSearchMiss(R.createEmptyCommunityReports(), "pizza", NOW - 40 * 86400000).reports;
  assert.equal(R.pruneCommunityReports(saved, NOW).searchMisses.length, 0);
});

test("wiring: route, page title, footer link, scripts in order, search records misses, texts are escaped", () => {
  const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
  assert.match(read("src/app_router.js"), /routeName === "gestor"\) \{ renderCityManagerScreen/);
  assert.match(read("src/page_meta_logic.js"), /gestor: "Painel do gestor da cidade"/);
  const indexHtml = read("index.html");
  assert.match(indexHtml, /href="#\/gestor"/);
  assert.ok(indexHtml.indexOf("src/city_manager_logic.js") < indexHtml.indexOf("src/screen_city_manager.js"));
  assert.ok(indexHtml.indexOf("src/screen_city_manager.js") < indexHtml.indexOf("src/app_router.js"));
  assert.match(read("src/screen_category_and_search.js"), /submitSearchMiss\(queryText\)/);
  const managerScreen = read("src/screen_city_manager.js");
  assert.match(managerScreen, /escapeHtmlText\(queueItem\.storeName\)|escapeHtmlText\(titleText\)/);
  assert.match(managerScreen, /escapeHtmlText\(term\.termText\)/);
  assert.doesNotMatch(managerScreen, /innerHTML\s*\+?=\s*[^;]*queueItem\.noteText/);
});
