"use strict";
/* Profile status and claim requests (Especificação Mestra v1.1, 3.3 e 6.5). A profile the platform created stays "não
   reivindicado" until the city manager approves a request; knowing the phone or address is never enough. The badge says
   exactly what was checked. Pure functions. */

var profileClaimStatusApi = (typeof module !== "undefined" && module.exports) ? require("./city_manager_logic.js") : {
  VERIFICATION_STATUS_LABELS: VERIFICATION_STATUS_LABELS, readVerificationStatus: readVerificationStatus
};

var PROFILE_CLAIM_RETENTION_DAYS = 90;
var PROFILE_CLAIM_MAX_ITEMS = 100;
var CLAIM_ROLE_OPTIONS = ["Dono(a)", "Sócio(a)", "Funcionário(a) autorizado(a)"];
var CLAIM_STATUSES = [
  { statusKey: "pending", statusLabel: "Aguardando conferência" },
  { statusKey: "approved", statusLabel: "Aprovado" },
  { statusKey: "rejected", statusLabel: "Recusado" }
];

function createEmptyProfileClaims() { return { claims: [] }; }

function cleanClaimText(anyText, maxLength) {
  return String(anyText == null ? "" : anyText).replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function pruneProfileClaims(storedClaims, nowMs) {
  var limitMs = nowMs - PROFILE_CLAIM_RETENTION_DAYS * 86400000;
  var list = storedClaims && Array.isArray(storedClaims.claims) ? storedClaims.claims : [];
  return { claims: list.filter(function (claim) {
    return claim && typeof claim.claimId === "string" && Number.isFinite(claim.atMs) && claim.atMs >= limitMs;
  }).slice(-PROFILE_CLAIM_MAX_ITEMS) };
}

function validateClaimInput(claimInput) {
  var input = claimInput || {};
  if (typeof input.businessSlug !== "string" || input.businessSlug === "") { return { code: "ERROR_CLAIM_STORE_MISSING" }; }
  var claimantName = cleanClaimText(input.claimantName, 80);
  if (claimantName.length < 3) { return { code: "ERROR_CLAIM_NAME_MISSING" }; }
  if (CLAIM_ROLE_OPTIONS.indexOf(input.roleText) === -1) { return { code: "ERROR_CLAIM_ROLE_MISSING" }; }
  var contactText = cleanClaimText(input.contactText, 80);
  var contactDigits = contactText.replace(/\D/g, "");
  var looksLikeEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactText);
  if (!looksLikeEmail && (contactDigits.length < 10 || contactDigits.length > 13)) { return { code: "ERROR_CLAIM_CONTACT_INVALID" }; }
  return { code: "SUCCESS_CLAIM_VALID", claim: { businessSlug: input.businessSlug, claimantName: claimantName, roleText: input.roleText, contactText: contactText } };
}

/* One open request per profile: a second person cannot jump the queue or overwrite the first. */
function addProfileClaim(storedClaims, claimInput, nowMs) {
  var validation = validateClaimInput(claimInput);
  if (validation.code !== "SUCCESS_CLAIM_VALID") { return { code: validation.code, claims: storedClaims }; }
  var claims = pruneProfileClaims(storedClaims, nowMs);
  var alreadyPending = claims.claims.some(function (claim) { return claim.businessSlug === validation.claim.businessSlug && claim.statusKey === "pending"; });
  if (alreadyPending) { return { code: "ERROR_CLAIM_ALREADY_PENDING", claims: claims }; }
  claims.claims.push(Object.assign({ claimId: "claim-" + nowMs + "-" + validation.claim.businessSlug, atMs: nowMs, statusKey: "pending", decidedByName: "", decidedAtMs: 0 }, validation.claim));
  return { code: "SUCCESS_CLAIM_SAVED", claims: claims };
}

function decideProfileClaim(storedClaims, decisionInput, nowMs) {
  var input = decisionInput || {};
  if (input.statusKey !== "approved" && input.statusKey !== "rejected") { return { code: "ERROR_CLAIM_STATUS_INVALID", claims: storedClaims }; }
  var managerName = cleanClaimText(input.managerName, 60);
  if (managerName === "") { return { code: "ERROR_CLAIM_MANAGER_MISSING", claims: storedClaims }; }
  var claims = pruneProfileClaims(storedClaims, nowMs);
  var claim = claims.claims.find(function (candidate) { return candidate.claimId === input.claimId; });
  if (!claim) { return { code: "ERROR_CLAIM_NOT_FOUND", claims: claims }; }
  if (claim.statusKey !== "pending") { return { code: "ERROR_CLAIM_ALREADY_DECIDED", claims: claims }; }
  claim.statusKey = input.statusKey;
  claim.decidedByName = managerName;
  claim.decidedAtMs = nowMs;
  return { code: "SUCCESS_CLAIM_DECIDED", claims: claims };
}

function findClaimForBusiness(storedClaims, businessSlug) {
  var list = storedClaims && Array.isArray(storedClaims.claims) ? storedClaims.claims : [];
  var forBusiness = list.filter(function (claim) { return claim.businessSlug === businessSlug; });
  return forBusiness.length === 0 ? null : forBusiness[forBusiness.length - 1];
}

/* An approved request turns "não reivindicado" into "reivindicado"; it never creates "dados conferidos" by itself. */
function resolveProfileStatus(business, storedClaims) {
  var baseStatus = profileClaimStatusApi.readVerificationStatus(business);
  if (baseStatus !== "not_claimed" || !business) { return baseStatus; }
  var list = storedClaims && Array.isArray(storedClaims.claims) ? storedClaims.claims : [];
  var hasApproved = list.some(function (candidate) { return candidate.businessSlug === business.businessSlug && candidate.statusKey === "approved"; });
  return hasApproved ? "claimed" : "not_claimed";
}

var MONTH_NAMES_FOR_BADGE = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/* What the store page shows: label, what it means, and whether to offer "É o dono?". */
function buildProfileBadge(business, storedClaims) {
  if (!business) { return { code: "ERROR_NO_BUSINESS" }; }
  var statusKey = resolveProfileStatus(business, storedClaims);
  var statusInfo = profileClaimStatusApi.VERIFICATION_STATUS_LABELS[statusKey];
  var labelText = statusInfo.statusLabel;
  if (statusKey === "documents_checked" && typeof business.verifiedAtIso === "string") {
    var dateParts = business.verifiedAtIso.split("-");
    var monthIndex = Number(dateParts[1]) - 1;
    if (dateParts.length === 3 && monthIndex >= 0 && monthIndex < 12) { labelText += " em " + Number(dateParts[2]) + " de " + MONTH_NAMES_FOR_BADGE[monthIndex]; }
  }
  var pendingClaim = findClaimForBusiness(storedClaims, business.businessSlug);
  var isPending = statusKey === "not_claimed" && !!pendingClaim && pendingClaim.statusKey === "pending";
  return { code: "SUCCESS_BADGE_BUILT", statusKey: statusKey, labelText: labelText, meaningText: statusInfo.statusMeaning,
    offersClaim: statusKey === "not_claimed" && !isPending, isClaimPending: isPending };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    CLAIM_ROLE_OPTIONS: CLAIM_ROLE_OPTIONS, CLAIM_STATUSES: CLAIM_STATUSES, PROFILE_CLAIM_RETENTION_DAYS: PROFILE_CLAIM_RETENTION_DAYS,
    createEmptyProfileClaims: createEmptyProfileClaims, pruneProfileClaims: pruneProfileClaims, validateClaimInput: validateClaimInput,
    addProfileClaim: addProfileClaim, decideProfileClaim: decideProfileClaim, findClaimForBusiness: findClaimForBusiness,
    resolveProfileStatus: resolveProfileStatus, buildProfileBadge: buildProfileBadge
  };
}
