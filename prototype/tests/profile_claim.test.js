"use strict";
/* Selo de verificação e pedido para assumir o perfil (Especificação Mestra v1.1, 3.3 e 6.5). */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const P = require("../src/profile_claim_logic.js");
const M = require("../src/city_manager_logic.js");
const { DEMO_FOOD_BUSINESSES } = require("../data/demo_food_businesses_data.js");
const { DEMO_PHARMACIES } = require("../data/demo_pharmacy_data.js");

const NOW = Date.UTC(2026, 11, 10, 15, 0);
const UNCLAIMED = DEMO_PHARMACIES.find((business) => business.verificationStatus === "not_claimed");
const CHECKED = DEMO_FOOD_BUSINESSES.find((business) => business.verificationStatus === "documents_checked");
const GOOD_INPUT = { businessSlug: UNCLAIMED.businessSlug, claimantName: "Ana Souza", roleText: "Dono(a)", contactText: "(14) 99123-4567" };

test("the badge says exactly what was checked, with the date, and never promises quality", () => {
  const checked = P.buildProfileBadge(CHECKED, P.createEmptyProfileClaims());
  assert.equal(checked.statusKey, "documents_checked");
  assert.equal(checked.labelText, "Dados conferidos em 1 de dezembro");
  assert.match(checked.meaningText, /Não é garantia de qualidade, preço ou segurança/);
  assert.equal(checked.offersClaim, false);
  const unclaimed = P.buildProfileBadge(UNCLAIMED, P.createEmptyProfileClaims());
  assert.equal(unclaimed.labelText, "Não reivindicado");
  assert.equal(unclaimed.offersClaim, true);
  assert.equal(P.buildProfileBadge(null, null).code, "ERROR_NO_BUSINESS");
});

test("claim input is checked: name, link with the store and a real contact are required", () => {
  assert.equal(P.validateClaimInput(GOOD_INPUT).code, "SUCCESS_CLAIM_VALID");
  assert.equal(P.validateClaimInput(Object.assign({}, GOOD_INPUT, { claimantName: "A" })).code, "ERROR_CLAIM_NAME_MISSING");
  assert.equal(P.validateClaimInput(Object.assign({}, GOOD_INPUT, { roleText: "Cliente" })).code, "ERROR_CLAIM_ROLE_MISSING");
  assert.equal(P.validateClaimInput(Object.assign({}, GOOD_INPUT, { contactText: "123" })).code, "ERROR_CLAIM_CONTACT_INVALID");
  assert.equal(P.validateClaimInput(Object.assign({}, GOOD_INPUT, { contactText: "ana@loja.com" })).code, "SUCCESS_CLAIM_VALID");
  assert.equal(P.validateClaimInput({}).code, "ERROR_CLAIM_STORE_MISSING");
});

test("a request alone never changes the profile: it stays not claimed until the manager approves", () => {
  const saved = P.addProfileClaim(P.createEmptyProfileClaims(), GOOD_INPUT, NOW);
  assert.equal(saved.code, "SUCCESS_CLAIM_SAVED");
  assert.equal(P.resolveProfileStatus(UNCLAIMED, saved.claims), "not_claimed");
  const badge = P.buildProfileBadge(UNCLAIMED, saved.claims);
  assert.equal(badge.isClaimPending, true);
  assert.equal(badge.offersClaim, false);
});

test("only one open request per profile; a second person cannot overwrite the first", () => {
  const first = P.addProfileClaim(P.createEmptyProfileClaims(), GOOD_INPUT, NOW);
  const second = P.addProfileClaim(first.claims, Object.assign({}, GOOD_INPUT, { claimantName: "Outra Pessoa" }), NOW + 1000);
  assert.equal(second.code, "ERROR_CLAIM_ALREADY_PENDING");
  assert.equal(second.claims.claims.length, 1);
  assert.equal(second.claims.claims[0].claimantName, "Ana Souza");
});

test("approval turns not claimed into claimed, records who and when, and cannot be decided twice", () => {
  const saved = P.addProfileClaim(P.createEmptyProfileClaims(), GOOD_INPUT, NOW).claims;
  const claimId = saved.claims[0].claimId;
  assert.equal(P.decideProfileClaim(saved, { claimId, statusKey: "approved", managerName: " " }, NOW).code, "ERROR_CLAIM_MANAGER_MISSING");
  assert.equal(P.decideProfileClaim(saved, { claimId, statusKey: "pendente", managerName: "G" }, NOW).code, "ERROR_CLAIM_STATUS_INVALID");
  assert.equal(P.decideProfileClaim(saved, { claimId: "x", statusKey: "approved", managerName: "G" }, NOW).code, "ERROR_CLAIM_NOT_FOUND");
  const decided = P.decideProfileClaim(saved, { claimId, statusKey: "approved", managerName: "Gestora" }, NOW + 5000);
  assert.equal(decided.code, "SUCCESS_CLAIM_DECIDED");
  assert.equal(decided.claims.claims[0].decidedByName, "Gestora");
  assert.equal(P.resolveProfileStatus(UNCLAIMED, decided.claims), "claimed");
  assert.equal(P.decideProfileClaim(decided.claims, { claimId, statusKey: "rejected", managerName: "G" }, NOW + 6000).code, "ERROR_CLAIM_ALREADY_DECIDED");
});

test("a rejected request leaves the profile not claimed and lets a new request be made", () => {
  const saved = P.addProfileClaim(P.createEmptyProfileClaims(), GOOD_INPUT, NOW).claims;
  const rejected = P.decideProfileClaim(saved, { claimId: saved.claims[0].claimId, statusKey: "rejected", managerName: "G" }, NOW + 1).claims;
  assert.equal(P.resolveProfileStatus(UNCLAIMED, rejected), "not_claimed");
  assert.equal(P.buildProfileBadge(UNCLAIMED, rejected).offersClaim, true);
  assert.equal(P.addProfileClaim(rejected, Object.assign({}, GOOD_INPUT, { claimantName: "Outra Pessoa" }), NOW + 2).code, "SUCCESS_CLAIM_SAVED");
});

test("approval never creates 'dados conferidos' and never downgrades a checked profile", () => {
  const forChecked = { claims: [{ claimId: "c", businessSlug: CHECKED.businessSlug, statusKey: "approved", atMs: NOW }] };
  assert.equal(P.resolveProfileStatus(CHECKED, forChecked), "documents_checked");
  const forUnclaimed = P.decideProfileClaim(P.addProfileClaim(P.createEmptyProfileClaims(), GOOD_INPUT, NOW).claims,
    { claimId: "claim-" + NOW + "-" + UNCLAIMED.businessSlug, statusKey: "approved", managerName: "G" }, NOW).claims;
  assert.notEqual(P.resolveProfileStatus(UNCLAIMED, forUnclaimed), "documents_checked");
});

test("requests older than the retention period are dropped", () => {
  const old = P.addProfileClaim(P.createEmptyProfileClaims(), GOOD_INPUT, NOW - 100 * 86400000).claims;
  assert.equal(P.pruneProfileClaims(old, NOW).claims.length, 0);
  assert.deepEqual(P.pruneProfileClaims("lixo", NOW), { claims: [] });
});

test("the manager's counts follow approved requests when a resolver is given", () => {
  const all = DEMO_FOOD_BUSINESSES.concat(DEMO_PHARMACIES);
  const claims = P.decideProfileClaim(P.addProfileClaim(P.createEmptyProfileClaims(), GOOD_INPUT, NOW).claims,
    { claimId: "claim-" + NOW + "-" + UNCLAIMED.businessSlug, statusKey: "approved", managerName: "G" }, NOW).claims;
  const before = M.buildCityManagerOverview(all, [], null, null);
  const after = M.buildCityManagerOverview(all, [], null, null, (business) => P.resolveProfileStatus(business, claims));
  assert.equal(after.statusCounts.not_claimed, before.statusCounts.not_claimed - 1);
  assert.equal(after.statusCounts.claimed, before.statusCounts.claimed + 1);
});

test("wiring: the store page shows the badge, the claim opens a sheet, the manager decides, scripts load in order", () => {
  const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
  assert.match(read("src/screen_business_page.js"), /buildProfileBadgeHtml\(business\)/);
  assert.match(read("src/screen_business_page.js"), /wireProfileClaim\(screenRootElement, business\)/);
  assert.match(read("src/screen_city_manager.js"), /submitProfileClaimDecision/);
  assert.match(read("src/screen_city_manager.js"), /buildClaimQueueHtml\(profileClaims\)/);
  const indexHtml = read("index.html");
  ["profile_claim_logic", "profile_claim_state", "screen_profile_claim"].forEach((name) => assert.ok(indexHtml.includes("src/" + name + ".js"), name));
  assert.ok(indexHtml.indexOf("src/city_manager_logic.js") < indexHtml.indexOf("src/profile_claim_logic.js"));
  assert.ok(indexHtml.indexOf("src/profile_claim_state.js") < indexHtml.indexOf("src/screen_business_page.js"));
  assert.ok(indexHtml.indexOf("src/screen_profile_claim.js") < indexHtml.indexOf("src/app_router.js"));
  assert.doesNotMatch(read("src/screen_profile_claim.js"), /innerHTML\s*\+?=\s*[^;]*claimantName(?!.*escapeHtmlText)/);
});
