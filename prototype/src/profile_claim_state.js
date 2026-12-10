"use strict";
/* Browser storage for profile_claim_logic.js (this device only, never sent anywhere). */

var PROFILE_CLAIMS_STORAGE_KEY = "vitrine-demo-profile-claims-v1";

function loadProfileClaims() {
  try {
    var storedText = window.localStorage.getItem(PROFILE_CLAIMS_STORAGE_KEY);
    return pruneProfileClaims(storedText ? JSON.parse(storedText) : null, Date.now());
  } catch (storageError) { return createEmptyProfileClaims(); }
}

function saveProfileClaims(claims) {
  try { window.localStorage.setItem(PROFILE_CLAIMS_STORAGE_KEY, JSON.stringify(claims)); } catch (storageError) { /* private mode: the demo goes on */ }
}

function submitProfileClaim(claimInput) {
  var result = addProfileClaim(loadProfileClaims(), claimInput, Date.now());
  if (result.code === "SUCCESS_CLAIM_SAVED") { saveProfileClaims(result.claims); }
  return result.code;
}

function submitProfileClaimDecision(claimId, statusKey) {
  var result = decideProfileClaim(loadProfileClaims(), { claimId: claimId, statusKey: statusKey, managerName: CITY_MANAGER_DEMO_NAME }, Date.now());
  if (result.code === "SUCCESS_CLAIM_DECIDED") { saveProfileClaims(result.claims); }
  return result.code;
}
