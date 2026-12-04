"use strict";
/* Device actions behind buttons: copy to clipboard and phone call links. Pure, API passed in. */

function copyTextWithClipboardApi(clipboardApi, textToCopy) {
  if (typeof textToCopy !== "string" || textToCopy === "") { return Promise.resolve({ code: "ERROR_EMPTY_TEXT" }); }
  if (!clipboardApi || typeof clipboardApi.writeText !== "function") {
    return Promise.resolve({ code: "ERROR_CLIPBOARD_UNAVAILABLE" });
  }
  try {
    return Promise.resolve(clipboardApi.writeText(textToCopy)).then(
      function () { return { code: "SUCCESS_TEXT_COPIED" }; },
      function () { return { code: "ERROR_CLIPBOARD_REJECTED" }; }
    );
  } catch (synchronousClipboardError) {
    return Promise.resolve({ code: "ERROR_CLIPBOARD_REJECTED" });
  }
}

function buildTelephoneCallLink(phoneLineText) {
  if (typeof phoneLineText !== "string") { return { code: "ERROR_INVALID_PHONE_NUMBER" }; }
  var phoneDigits = phoneLineText.replace(/\D/g, "");
  if (phoneDigits.length < 10 || phoneDigits.length > 11) { return { code: "ERROR_INVALID_PHONE_NUMBER" }; }
  return { code: "SUCCESS_LINK_BUILT", linkUrl: "tel:+55" + phoneDigits };
}

function buildPharmacyCallAction(phoneLineText) {
  var linkResult = buildTelephoneCallLink(phoneLineText);
  if (linkResult.code !== "SUCCESS_LINK_BUILT") { return linkResult; }
  if (/fict[ií]cio/i.test(phoneLineText)) { return { code: "SUCCESS_DEMO_CALL" }; }
  return linkResult;
}

/* Index to focus when Tab would leave a modal; -1 means let the browser move focus. */
function pickFocusTrapTargetIndex(focusableCount, activeIndex, isShiftTab) {
  if (!Number.isInteger(focusableCount) || focusableCount <= 0) { return -1; }
  var lastIndex = focusableCount - 1;
  if (isShiftTab && activeIndex <= 0) { return lastIndex; }
  if (!isShiftTab && (activeIndex < 0 || activeIndex >= lastIndex)) { return 0; }
  return -1;
}

/* A tap that lands on a modal's backdrop right after the modal opened is the second tap of a double tap
   (the backdrop appeared under the finger), not a request to close. Bug 2026-12-04: double tap opened and closed at once. */
var BACKDROP_TAP_GRACE_MS = 400;
function isBackdropTapTooSoon(openedAtMs, tappedAtMs) {
  if (!Number.isFinite(openedAtMs) || !Number.isFinite(tappedAtMs)) { return false; }
  return tappedAtMs - openedAtMs < BACKDROP_TAP_GRACE_MS;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    copyTextWithClipboardApi: copyTextWithClipboardApi,
    buildTelephoneCallLink: buildTelephoneCallLink,
    buildPharmacyCallAction: buildPharmacyCallAction,
    pickFocusTrapTargetIndex: pickFocusTrapTargetIndex,
    isBackdropTapTooSoon: isBackdropTapTooSoon
  };
}
