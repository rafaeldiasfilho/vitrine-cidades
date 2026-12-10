"use strict";
/* #/gestor: city manager panel (spec v1.1, 3.3 and 17.3). Counts and queues come from city_manager_logic.js; what the
   manager decides is saved on this device with their name and the time. Everything written by residents is escaped. */

function formatManagerDateTime(timeMs) {
  var moment = new Date(timeMs);
  return moment.getDate() + " de " + DUTY_MONTH_NAMES_PT[moment.getMonth()] + ", " +
    String(moment.getHours()).padStart(2, "0") + ":" + String(moment.getMinutes()).padStart(2, "0");
}

function buildManagerTilesHtml(overview) {
  var tileRows = [
    ["Estabelecimentos cadastrados", overview.registeredCount],
    ["Com dados conferidos", overview.checkedCount],
    ["Com horário informado", overview.withHoursCount],
    ["Relatos de erro em aberto", overview.openErrorsCount],
    ["Sugestões em aberto", overview.openSuggestionsCount],
    ["Buscas sem resultado", overview.searchMisses.totalMisses],
    ["Interesses em produto esgotado", overview.interestCount]
  ];
  var definitionRows = CITY_MANAGER_METRIC_DEFINITIONS.map(function (metric) {
    return "<dt>" + escapeHtmlText(metric.metricName) + "</dt><dd>" + escapeHtmlText(metric.definition) +
      " <em>Origem:</em> " + escapeHtmlText(metric.originEvent) + " <em>Limite:</em> " + escapeHtmlText(metric.limitation) + "</dd>";
  }).join("");
  return '<div class="owner-tiles">' + tileRows.map(function (tileRow) {
    return '<div class="owner-tile"><span class="owner-tile-label">' + escapeHtmlText(tileRow[0]) + '</span><span class="owner-tile-value">' + tileRow[1] + "</span></div>";
  }).join("") + "</div>" +
    '<details class="manager-definitions"><summary>Como cada número é calculado</summary><dl>' + definitionRows + "</dl></details>";
}

function buildManagerProfilesHtml(businesses, profileClaims) {
  var rows = businesses.map(function (business) {
    var statusKey = resolveProfileStatus(business, profileClaims);
    var statusInfo = VERIFICATION_STATUS_LABELS[statusKey];
    var checkedText = statusKey === "documents_checked" && business.verifiedAtIso ? " · " + formatDateTimeFromIso(business.verifiedAtIso) : "";
    return '<div class="manager-row manager-row-wrap"><strong>' + escapeHtmlText(business.businessName) + "</strong>" +
      '<span class="manager-chip manager-chip-' + statusKey + '">' + escapeHtmlText(statusInfo.statusLabel + checkedText) + "</span></div>";
  }).join("");
  var meaningRows = Object.keys(VERIFICATION_STATUS_LABELS).map(function (statusKey) {
    return "<dt>" + escapeHtmlText(VERIFICATION_STATUS_LABELS[statusKey].statusLabel) + "</dt><dd>" + escapeHtmlText(VERIFICATION_STATUS_LABELS[statusKey].statusMeaning) + "</dd>";
  }).join("");
  return '<h2 class="section-heading">Perfis por situação</h2><div class="owner-card manager-card">' + rows + "</div>" +
    '<details class="manager-definitions"><summary>O que cada situação quer dizer</summary><dl>' + meaningRows + "</dl></details>";
}

function formatDateTimeFromIso(isoDateText) {
  var parsedDate = parseIsoDateAtNoon(isoDateText);
  return parsedDate ? parsedDate.getDate() + " de " + DUTY_MONTH_NAMES_PT[parsedDate.getMonth()] : "";
}

function buildQueueItemHtml(queueKind, queueItem) {
  var isError = queueKind === "error";
  var titleText = isError
    ? (findDemoBusinessBySlug(queueItem.businessSlug) ? findDemoBusinessBySlug(queueItem.businessSlug).businessName : queueItem.businessSlug) + " — " + describeErrorReason(queueItem.reasonKey)
    : queueItem.storeName;
  var detailParts = isError ? [queueItem.noteText] : [queueItem.categoryText, queueItem.whereText, queueItem.noteText];
  var detailText = detailParts.filter(function (part) { return part; }).join(" · ");
  var statuses = listQueueStatuses(queueKind);
  var currentStatus = statuses.find(function (status) { return status.statusKey === queueItem.statusKey; });
  var actionButtons = statuses.filter(function (status) { return status.statusKey !== queueItem.statusKey; }).map(function (status) {
    return '<button type="button" class="ghost-button manager-action" data-queue-kind="' + queueKind + '" data-queue-key="' + escapeHtmlText(queueItem.itemKey) +
      '" data-queue-status="' + status.statusKey + '" data-queue-summary="' + escapeHtmlText(titleText) + '">' + escapeHtmlText(status.statusLabel) + "</button>";
  }).join("");
  var decidedText = queueItem.statusKey !== "open" ? " · " + escapeHtmlText(queueItem.decidedByName) + ", " + formatManagerDateTime(queueItem.decidedAtMs) : "";
  return '<div class="manager-item"><div class="manager-item-head"><strong>' + escapeHtmlText(titleText) + '</strong>' +
    '<span class="manager-chip manager-chip-' + queueItem.statusKey + '">' + escapeHtmlText(currentStatus.statusLabel) + "</span></div>" +
    (detailText ? '<p class="manager-meta">' + escapeHtmlText(detailText) + "</p>" : "") +
    '<p class="manager-meta">Recebido em ' + formatManagerDateTime(queueItem.atMs) + decidedText + "</p>" +
    '<div class="manager-actions">' + actionButtons + "</div></div>";
}

function buildQueueSectionHtml(headingText, queueKind, queueItems, emptyText) {
  return '<h2 class="section-heading">' + escapeHtmlText(headingText) + "</h2>" +
    (queueItems.length === 0 ? '<div class="empty-state">' + escapeHtmlText(emptyText) + "</div>"
      : '<div class="owner-card manager-card">' + queueItems.map(function (queueItem) { return buildQueueItemHtml(queueKind, queueItem); }).join("") + "</div>");
}

function buildManagerCategoriesHtml(overview) {
  var rows = overview.categoryRows.map(function (row) {
    return '<div class="manager-row"><div><strong>' + row.categoryEmoji + " " + escapeHtmlText(row.categoryName) + "</strong></div>" +
      '<span class="manager-chip manager-chip-' + (row.isThin ? "open" : "fixed") + '">' + row.shopsCount + (row.shopsCount === 1 ? " comércio" : " comércios") +
      (row.isThin ? " · pouca oferta" : "") + "</span></div>";
  }).join("");
  return '<h2 class="section-heading">Oferta por categoria</h2><p class="owner-tiles-note">Pouca oferta: menos de ' + CITY_MANAGER_MIN_SHOPS_PER_CATEGORY +
    " comércios. É onde vale procurar quem cadastrar.</p>" + '<div class="owner-card manager-card">' + rows + "</div>";
}

function buildManagerSearchMissesHtml(overview) {
  var termsHtml = overview.searchMisses.visibleTerms.length === 0
    ? '<p class="manager-meta">Nenhum termo apareceu ' + CITY_MANAGER_MIN_TERM_COUNT + " vezes ainda. Termos soltos não são mostrados, para não expor ninguém.</p>"
    : overview.searchMisses.visibleTerms.map(function (term) {
      return '<div class="manager-row"><strong>' + escapeHtmlText(term.termText) + '</strong><span class="manager-chip manager-chip-open">' + term.searchCount + " buscas</span></div>";
    }).join("");
  return '<h2 class="section-heading">Buscas sem resultado</h2><div class="owner-card manager-card">' + termsHtml + "</div>";
}

function buildManagerLogHtml(decisions) {
  var entries = decisions.log.slice().reverse().slice(0, 8);
  var rows = entries.length === 0 ? '<p class="manager-meta">Nenhuma decisão registrada ainda.</p>' : entries.map(function (entry) {
    var statusLabel = (listQueueStatuses(entry.itemKey.indexOf("suggestion:") === 0 ? "suggestion" : "error").find(function (status) { return status.statusKey === entry.statusKey; }) || {}).statusLabel || entry.statusKey;
    return '<p class="manager-meta"><strong>' + escapeHtmlText(entry.managerName) + "</strong> marcou “" + escapeHtmlText(entry.summaryText) + "” como " +
      escapeHtmlText(statusLabel) + " em " + formatManagerDateTime(entry.atMs) + ".</p>";
  }).join("");
  return '<h2 class="section-heading">Registro das decisões</h2><div class="owner-card manager-card">' + rows + "</div>";
}

function renderCityManagerScreen(screenRootElement) {
  var decisions = loadManagerDecisions();
  var profileClaims = loadProfileClaims();
  var overview = buildCityManagerOverview(getAllDemoBusinesses(), DEMO_CATEGORIES, loadCommunityReports(), decisions,
    function (business) { return resolveProfileStatus(business, profileClaims); });
  screenRootElement.innerHTML = '<div class="screen-header"><h1 class="screen-title">Painel do gestor da cidade</h1></div>' +
    '<p class="owner-tiles-note">Demonstração: mostra só o que foi guardado neste aparelho. Na versão de verdade, vem de todos os moradores da cidade.</p>' +
    buildManagerTilesHtml(overview) +
    buildQueueSectionHtml("Relatos de informação incorreta", "error", overview.errorItems, "Nenhum aviso de erro recebido. Quando um morador tocar em “Informar erro”, ele aparece aqui.") +
    buildQueueSectionHtml("Sugestões de estabelecimentos", "suggestion", overview.suggestionItems, "Nenhuma sugestão recebida. Quando um morador usar “Sugira um estabelecimento”, ela aparece aqui.") +
    buildClaimQueueHtml(profileClaims) + buildManagerCategoriesHtml(overview) + buildManagerSearchMissesHtml(overview) + buildManagerProfilesHtml(getAllDemoBusinesses(), profileClaims) +
    buildManagerLogHtml(decisions) +
    '<div class="demo-footer-note">O gestor decide o que fazer com cada aviso. Nada muda no perfil do comércio sozinho, e cada decisão fica registrada com nome e hora.</div>';
  screenRootElement.querySelectorAll("[data-claim-id]").forEach(function (claimButton) {
    claimButton.addEventListener("click", function () {
      submitProfileClaimDecision(claimButton.getAttribute("data-claim-id"), claimButton.getAttribute("data-claim-status"));
      renderCityManagerScreen(screenRootElement);
    });
  });
  screenRootElement.querySelectorAll("[data-queue-key]").forEach(function (actionButton) {
    actionButton.addEventListener("click", function () {
      submitQueueDecision(actionButton.getAttribute("data-queue-kind"), actionButton.getAttribute("data-queue-key"),
        actionButton.getAttribute("data-queue-status"), actionButton.getAttribute("data-queue-summary"));
      renderCityManagerScreen(screenRootElement);
    });
  });
}
