"use strict";
/* Demo sharing: the presenter's own WhatsApp number for test orders, and sharing the on-duty pharmacy. Pure. */

/* Brazilian numbers only: DDD 11-99; mobiles have 9 digits starting with 9, landlines 8 digits starting with 2-5. */
function normalizeDemoWhatsappNumber(inputText) {
  if (typeof inputText !== "string") { return { code: "ERROR_INVALID_DEMO_NUMBER" }; }
  var numberDigits = inputText.replace(/\D/g, "");
  if (numberDigits.length === 10 || numberDigits.length === 11) { numberDigits = "55" + numberDigits; }
  if (!/^55[1-9][1-9](9\d{8}|[2-5]\d{7})$/.test(numberDigits)) { return { code: "ERROR_INVALID_DEMO_NUMBER" }; }
  return { code: "SUCCESS_NUMBER_NORMALIZED", whatsappNumber: numberDigits };
}

function maskDemoWhatsappNumber(whatsappNumber) {
  if (typeof whatsappNumber !== "string" || !/^55\d{10,11}$/.test(whatsappNumber)) { return ""; }
  var areaCode = whatsappNumber.slice(2, 4);
  var localDigits = whatsappNumber.slice(4);
  return "(" + areaCode + ") " + "•".repeat(localDigits.length - 4) + "-" + localDigits.slice(-4);
}

function buildDutyShareMessage(shareDetails) {
  if (!shareDetails || typeof shareDetails.pharmacyName !== "string") { return ""; }
  var shareLines = [
    "Farmácia de plantão" + (shareDetails.periodEndLabel ? " até " + shareDetails.periodEndLabel : "") + ": " + shareDetails.pharmacyName,
    shareDetails.addressLine || ""
  ];
  if (shareDetails.appUrl) { shareLines.push("Veja a escala: " + shareDetails.appUrl); }
  if (shareDetails.isDemo) { shareLines.push("(demonstração com dados fictícios)"); }
  return shareLines.filter(function (shareLine) { return shareLine !== ""; }).join("\n");
}

function buildWhatsappShareLinkWithoutNumber(messageText) {
  if (typeof messageText !== "string" || messageText === "") { return { code: "ERROR_EMPTY_MESSAGE" }; }
  try {
    return { code: "SUCCESS_LINK_BUILT", linkUrl: "https://wa.me/?text=" + encodeURIComponent(messageText) };
  } catch (encodingError) { return { code: "ERROR_INVALID_MESSAGE_TEXT" }; }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    normalizeDemoWhatsappNumber: normalizeDemoWhatsappNumber,
    maskDemoWhatsappNumber: maskDemoWhatsappNumber,
    buildDutyShareMessage: buildDutyShareMessage,
    buildWhatsappShareLinkWithoutNumber: buildWhatsappShareLinkWithoutNumber
  };
}
