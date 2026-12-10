"use strict";
/* On-duty pharmacy screen: today, tomorrow and the next weeks. Also date helpers. */

var MONTH_NAMES_PT = ["janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

function formatIsoDateAsPt(isoDateText) {
  var parsedDate = parseIsoDateAtNoon(isoDateText);
  if (!parsedDate) { return ""; }
  return parsedDate.getDate() + " de " + MONTH_NAMES_PT[parsedDate.getMonth()];
}

function formatDateRangeAsPt(startDate, endDate) {
  if (startDate.getMonth() === endDate.getMonth()) {
    return startDate.getDate() + " a " + endDate.getDate() + " de " + MONTH_NAMES_PT[startDate.getMonth()];
  }
  return startDate.getDate() + " de " + MONTH_NAMES_PT[startDate.getMonth()] + " a " + endDate.getDate() + " de " + MONTH_NAMES_PT[endDate.getMonth()];
}

function buildGoogleMapsSearchLink(addressLine) {
  return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(addressLine + ", " + DEMO_CITY.cityName + " " + DEMO_CITY.stateCode);
}

/* Shares today's duty pharmacy; the app link is added only when served over http(s), never a local file path. */
function buildDutyShareButtonHtml(dutyPharmacy, periodEndDate) {
  var isWebPage = /^https?:$/.test(window.location.protocol);
  var shareText = buildDutyShareMessage({
    pharmacyName: dutyPharmacy.businessName, addressLine: dutyPharmacy.addressLine,
    periodEndLabel: buildDutyEndDayLabel(periodEndDate).replace(/^De plantão até /, "").replace(/^De plantão$/, ""),
    isDemo: true, /* every record in this prototype is fictitious */
    appUrl: isWebPage ? window.location.origin + window.location.pathname + "#/farmacias" : ""
  });
  var shareLink = buildWhatsappShareLinkWithoutNumber(shareText);
  if (shareLink.code !== "SUCCESS_LINK_BUILT") { return ""; }
  return '<a class="ghost-button share-button" href="' + escapeHtmlText(shareLink.linkUrl) + '" target="_blank" rel="noopener">Compartilhar no grupo da família</a>';
}

function buildDutyTodayCardHtml() {
  var todayDutyResult = findPharmacyOnDutyForDate(DEMO_PHARMACY_DUTY_ROSTER, new Date());
  if (todayDutyResult.code !== "SUCCESS_DUTY_FOUND") {
    return '<div class="empty-state">' + escapeHtmlText(describeDutyCardError(todayDutyResult.code)) +
      " Não vamos chutar quem está de plantão: confirme por telefone com a sua farmácia.</div>";
  }
  var dutyPharmacy = findDemoBusinessBySlug(todayDutyResult.pharmacySlug);
  if (!dutyPharmacy) {
    return '<div class="empty-state">Não encontramos a farmácia de plantão desta semana. Confirme por telefone com a sua farmácia.</div>';
  }
  var callAction = buildPharmacyCallAction(dutyPharmacy.phoneLine);
  var callButtonHtml = "";
  if (callAction.code === "SUCCESS_LINK_BUILT") { callButtonHtml = '<a class="call-button" href="' + callAction.linkUrl + '">Ligar agora</a>'; }
  if (callAction.code === "SUCCESS_DEMO_CALL") { callButtonHtml = '<button type="button" class="call-button" data-demo-call>Ligar agora</button>'; }
  return '<div class="duty-today-card"><span class="duty-banner-label">' + escapeHtmlText(buildDutyEndDayLabel(todayDutyResult.periodEndDate)) + "</span>" +
    '<h2 class="duty-banner-name" style="font-size:22px">' + escapeHtmlText(dutyPharmacy.businessName) + "</h2>" +
    '<div class="business-head-meta">' + escapeHtmlText(dutyPharmacy.addressLine) + "<br>" + escapeHtmlText(dutyPharmacy.phoneLine) +
    "<br>Semana de " + formatDateRangeAsPt(todayDutyResult.periodStartDate, todayDutyResult.periodEndDate) + "</div>" +
    callButtonHtml + buildDutyShareButtonHtml(dutyPharmacy, todayDutyResult.periodEndDate) +
    '<button type="button" class="ghost-button" data-duty-card-open>Criar imagem para o status do WhatsApp</button>' +
    '<p class="duty-source-note">' + escapeHtmlText(describeDutyRosterSource(DEMO_PHARMACY_DUTY_ROSTER)) + "</p>" +
    '<div class="report-error-line"><button type="button" class="report-error-button" data-report-error-slug="' + escapeHtmlText(dutyPharmacy.businessSlug) + '">A escala está errada? Informar erro</button></div>' + '<div style="display:flex; gap:8px; margin-top:12px">' +
    '<a class="ghost-button" href="' + buildGoogleMapsSearchLink(dutyPharmacy.addressLine) + '" target="_blank" rel="noopener">Como chegar</a>' +
    '<a class="ghost-button" href="#/loja/' + dutyPharmacy.businessSlug + '">Ver a farmácia</a></div></div>';
}

function buildUpcomingWeeksHtml() {
  var upcomingResult = listUpcomingDutyPeriods(DEMO_PHARMACY_DUTY_ROSTER, new Date(), 4);
  if (upcomingResult.code !== "SUCCESS_PERIODS_LISTED") { return ""; }
  var weekRows = upcomingResult.periods.map(function (dutyPeriod, periodIndex) {
    var dutyPharmacy = findDemoBusinessBySlug(dutyPeriod.pharmacySlug);
    var weekLabel = periodIndex === 0 ? "Esta semana" : formatDateRangeAsPt(dutyPeriod.periodStartDate, dutyPeriod.periodEndDate);
    return '<div class="duty-week-row"><span class="muted-text">' + escapeHtmlText(weekLabel) + "</span><strong>" +
      escapeHtmlText(dutyPharmacy ? dutyPharmacy.businessName : dutyPeriod.pharmacySlug) + "</strong></div>";
  }).join("");
  return '<h2 class="section-heading">Próximas semanas</h2><div class="business-list">' + weekRows + "</div>";
}

function wireDutyTodayCard(screenRootElement) {
  var cardOpenButton = screenRootElement.querySelector("[data-duty-card-open]");
  var todayDutyResult = findPharmacyOnDutyForDate(DEMO_PHARMACY_DUTY_ROSTER, new Date());
  if (!cardOpenButton || todayDutyResult.code !== "SUCCESS_DUTY_FOUND") { return; }
  var dutyPharmacy = findDemoBusinessBySlug(todayDutyResult.pharmacySlug);
  cardOpenButton.addEventListener("click", function () { openDutyCardSheet(DEMO_PHARMACY_DUTY_ROSTER, dutyPharmacy, cardOpenButton); });
  wireCommunityReports(screenRootElement, dutyPharmacy);
}

function renderPharmacyDutyScreen(screenRootElement) {
  screenRootElement.innerHTML = '<div class="screen-header"><h1 class="screen-title">Farmácia de plantão</h1></div>' +
    buildDutyTodayCardHtml() + buildUpcomingWeeksHtml() +
    '<h2 class="section-heading">Todas as farmácias</h2>' +
    buildStorefrontStreetHtml(DEMO_PHARMACIES) +
    '<div class="demo-footer-note">A escala vem de uma fonte informada e confirmada; o app não adivinha. Em caso de dúvida, confirme por telefone antes de sair de casa.</div>';
  wireDutyTodayCard(screenRootElement);
}
