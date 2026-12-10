"use strict";
/* Vertical card (1080 x 1920) of the on-duty pharmacy for the WhatsApp status. Spec v1.1, 11.2: only built from a
   confirmed roster that covers today; an expired or unconfirmed roster never becomes an image. Pure functions. */

var dutyCardRosterApi = (typeof module !== "undefined" && module.exports) ? require("./pharmacy_duty_logic.js") : {
  findPharmacyOnDutyForDate: findPharmacyOnDutyForDate, formatDutyPeriodLabel: formatDutyPeriodLabel, describeDutyRosterSource: describeDutyRosterSource
};

var DUTY_CARD_WIDTH = 1080;
var DUTY_CARD_HEIGHT = 1920;

var DUTY_CARD_ERROR_MESSAGES = {
  ERROR_MISSING_DUTY_ROSTER: "A escala de plantão ainda não foi cadastrada.",
  ERROR_INVALID_DUTY_ROSTER: "A escala cadastrada tem um erro e não pode ser usada.",
  ERROR_ROSTER_NOT_CONFIRMED: "A escala ainda não foi confirmada.",
  ERROR_ROSTER_WITHOUT_SOURCE: "A escala não diz de onde veio nem quem a atualizou.",
  ERROR_ROSTER_WITHOUT_UPDATE_DATE: "A escala não tem a data da última atualização.",
  ERROR_ROSTER_TOO_OLD: "A escala está desatualizada.",
  ERROR_NO_DUTY_FOR_DATE: "A escala não cobre o dia de hoje."
};

function describeDutyCardError(errorCode) {
  return DUTY_CARD_ERROR_MESSAGES[errorCode] || "Não foi possível montar o cartão de plantão.";
}

/* options: { appUrl: "https://..." or "", isDemo: boolean } */
function buildDutyCardContent(dutyRoster, pharmacy, referenceDate, options) {
  var settings = options || {};
  var dutyResult = dutyCardRosterApi.findPharmacyOnDutyForDate(dutyRoster, referenceDate);
  if (dutyResult.code !== "SUCCESS_DUTY_FOUND") { return { code: dutyResult.code, message: describeDutyCardError(dutyResult.code) }; }
  if (!pharmacy || pharmacy.businessSlug !== dutyResult.pharmacySlug) {
    return { code: "ERROR_DUTY_PHARMACY_NOT_FOUND", message: "Não encontramos a farmácia escalada." };
  }
  var cardLines = {
    kickerText: "Farmácia de plantão",
    pharmacyName: pharmacy.businessName,
    validityText: "Semana de " + dutyCardRosterApi.formatDutyPeriodLabel(dutyResult.periodStartDate, dutyResult.periodEndDate),
    addressLine: pharmacy.addressLine || "",
    phoneLine: pharmacy.phoneLine || "",
    sourceText: dutyCardRosterApi.describeDutyRosterSource(dutyRoster),
    linkText: typeof settings.appUrl === "string" && /^https:\/\//.test(settings.appUrl) ? settings.appUrl : "",
    demoText: settings.isDemo ? "DEMONSTRAÇÃO — dados fictícios" : "",
    footerText: "Em caso de dúvida, ligue antes de sair de casa."
  };
  return { code: "SUCCESS_CARD_BUILT", width: DUTY_CARD_WIDTH, height: DUTY_CARD_HEIGHT, lines: cardLines,
    fileName: "plantao-" + dutyResult.periodStartDate.getFullYear() + "-" +
      String(dutyResult.periodStartDate.getMonth() + 1).padStart(2, "0") + "-" + String(dutyResult.periodStartDate.getDate()).padStart(2, "0") + ".png" };
}

/* Greedy word wrap; measureWidth(text) returns pixels. Never returns more than maxLines lines (the last gets an ellipsis). */
function wrapCardText(text, maxWidth, maxLines, measureWidth) {
  var words = String(text || "").split(/\s+/).filter(function (word) { return word !== ""; });
  var wrappedLines = [];
  var currentLine = "";
  words.forEach(function (word) {
    var candidateLine = currentLine === "" ? word : currentLine + " " + word;
    if (currentLine !== "" && measureWidth(candidateLine) > maxWidth) { wrappedLines.push(currentLine); currentLine = word; } else { currentLine = candidateLine; }
  });
  if (currentLine !== "") { wrappedLines.push(currentLine); }
  if (wrappedLines.length > maxLines) {
    wrappedLines = wrappedLines.slice(0, maxLines);
    wrappedLines[maxLines - 1] = wrappedLines[maxLines - 1].replace(/[\s.,;:]*$/, "") + "…";
  }
  return wrappedLines;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { DUTY_CARD_WIDTH: DUTY_CARD_WIDTH, DUTY_CARD_HEIGHT: DUTY_CARD_HEIGHT, buildDutyCardContent: buildDutyCardContent,
    describeDutyCardError: describeDutyCardError, wrapCardText: wrapCardText };
}
