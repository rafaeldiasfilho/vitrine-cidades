"use strict";
/* City manager panel (Especificação Mestra v1.1, seções 3.3, 17.3 e 17.4): indicators with their definitions, the queues
   of wrong-information reports and of store suggestions, categories with little offer, searches without result.
   Everything is counted from what this device holds; nothing here identifies a resident. Pure functions. */

var CITY_MANAGER_MIN_SHOPS_PER_CATEGORY = 2;
var CITY_MANAGER_MIN_TERM_COUNT = 2; /* a missed search term is shown only when it was typed at least this many times */
var CITY_MANAGER_LOG_MAX_ITEMS = 40;
var CITY_MANAGER_DECISION_RETENTION_DAYS = 90;

/* What each profile state means, in words that say exactly what was checked (spec 6.5). */
var VERIFICATION_STATUS_LABELS = {
  not_claimed: { statusLabel: "Não reivindicado", statusMeaning: "Perfil criado pela Vitrine a partir de fontes públicas. O comerciante ainda não assumiu a vitrine." },
  claimed: { statusLabel: "Reivindicado", statusMeaning: "O comerciante assumiu a vitrine e a administra. Os dados dele não foram conferidos por documento." },
  documents_checked: { statusLabel: "Dados conferidos", statusMeaning: "Os dados definidos pelo processo de verificação foram revisados em uma data registrada. Não é garantia de qualidade, preço ou segurança." }
};

/* Every number has a name, a definition, the event that creates it and its limit (spec 17.4). */
var CITY_MANAGER_METRIC_DEFINITIONS = [
  { metricKey: "registered", metricName: "Estabelecimentos cadastrados", definition: "Quantidade de perfis de comércio publicados na cidade.", originEvent: "Perfil criado pelo gestor ou pelo comerciante.", limitation: "Não diz se o comércio ainda existe nem se a informação está certa." },
  { metricKey: "checked", metricName: "Com dados conferidos", definition: "Perfis cujo processo de verificação marcou os dados como revisados.", originEvent: "Gestor registra a conferência, com data.", limitation: "Descreve só o que foi conferido; não é selo de qualidade ou recomendação." },
  { metricKey: "withHours", metricName: "Com horário informado", definition: "Perfis que têm ao menos um dia com horário de funcionamento cadastrado.", originEvent: "Horário cadastrado no perfil.", limitation: "Ter horário não quer dizer que ele esteja atualizado hoje." },
  { metricKey: "openErrors", metricName: "Relatos de erro em aberto", definition: "Avisos de moradores sobre informação errada que ainda não foram conferidos.", originEvent: "Morador toca em \"Informar erro\" e envia.", limitation: "Um aviso é só um aviso: pode estar errado e não muda o perfil sozinho." },
  { metricKey: "openSuggestions", metricName: "Sugestões em aberto", definition: "Estabelecimentos sugeridos por moradores que ainda não foram analisados.", originEvent: "Morador envia \"Sugira um estabelecimento\".", limitation: "Sem nome ou telefone de quem sugeriu; sugestões repetidas aparecem como linhas separadas." },
  { metricKey: "searchMisses", metricName: "Buscas sem resultado", definition: "Buscas em que nada foi encontrado e a pessoa parou de digitar.", originEvent: "Busca vazia seguida de pausa de 1,5 segundo.", limitation: "Termos só aparecem a partir de 2 buscas iguais, para não expor uma pessoa." },
  { metricKey: "interest", metricName: "Interesses em produto esgotado", definition: "Toques em \"Tenho interesse\" nos produtos esgotados, no máximo um por produto por dia em cada aparelho.", originEvent: "Morador toca em \"Tenho interesse\".", limitation: "Mostra desejo de compra, não venda nem pedido." }
];

var ERROR_QUEUE_STATUSES = [
  { statusKey: "open", statusLabel: "Em aberto" },
  { statusKey: "fixed", statusLabel: "Conferido e corrigido" },
  { statusKey: "dismissed", statusLabel: "Descartado" }
];
var SUGGESTION_QUEUE_STATUSES = [
  { statusKey: "open", statusLabel: "Em aberto" },
  { statusKey: "reviewing", statusLabel: "Em análise" },
  { statusKey: "to_register", statusLabel: "Cadastrar" },
  { statusKey: "dismissed", statusLabel: "Descartado" }
];

function createEmptyManagerDecisions() { return { decisions: {}, log: [] }; }

function cleanManagerText(anyText, maxLength) {
  return String(anyText == null ? "" : anyText).replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function listQueueStatuses(queueKind) { return queueKind === "suggestion" ? SUGGESTION_QUEUE_STATUSES : ERROR_QUEUE_STATUSES; }

/* The key of one report: kind, minute it was sent and what it is about. Reports carry no id of their own. */
function buildQueueItemKey(queueKind, reportItem) {
  var aboutText = queueKind === "suggestion" ? reportItem.storeName : reportItem.businessSlug + "/" + reportItem.reasonKey;
  return queueKind + ":" + reportItem.atMs + ":" + cleanManagerText(aboutText, 60);
}

function pruneManagerDecisions(storedDecisions, nowMs) {
  var base = createEmptyManagerDecisions();
  var limitMs = nowMs - CITY_MANAGER_DECISION_RETENTION_DAYS * 86400000;
  var source = storedDecisions && typeof storedDecisions === "object" ? storedDecisions : {};
  Object.keys(source.decisions && typeof source.decisions === "object" ? source.decisions : {}).forEach(function (itemKey) {
    var decision = source.decisions[itemKey];
    if (decision && Number.isFinite(decision.atMs) && decision.atMs >= limitMs) { base.decisions[itemKey] = decision; }
  });
  base.log = (Array.isArray(source.log) ? source.log : []).filter(function (entry) {
    return entry && Number.isFinite(entry.atMs) && entry.atMs >= limitMs;
  }).slice(-CITY_MANAGER_LOG_MAX_ITEMS);
  return base;
}

/* Records who decided what and when (spec 3.3: the system registers who created, approved and changed). */
function applyQueueDecision(storedDecisions, decisionInput, nowMs) {
  var input = decisionInput || {};
  if (input.queueKind !== "error" && input.queueKind !== "suggestion") { return { code: "ERROR_QUEUE_KIND_INVALID", decisions: storedDecisions }; }
  if (typeof input.itemKey !== "string" || input.itemKey.indexOf(input.queueKind + ":") !== 0) { return { code: "ERROR_QUEUE_ITEM_MISSING", decisions: storedDecisions }; }
  var chosenStatus = listQueueStatuses(input.queueKind).find(function (status) { return status.statusKey === input.statusKey; });
  if (!chosenStatus) { return { code: "ERROR_QUEUE_STATUS_INVALID", decisions: storedDecisions }; }
  var managerName = cleanManagerText(input.managerName, 60);
  if (managerName === "") { return { code: "ERROR_MANAGER_NAME_MISSING", decisions: storedDecisions }; }
  var decisions = pruneManagerDecisions(storedDecisions, nowMs);
  decisions.decisions[input.itemKey] = { statusKey: chosenStatus.statusKey, atMs: nowMs, managerName: managerName };
  decisions.log.push({ atMs: nowMs, managerName: managerName, itemKey: input.itemKey, statusKey: chosenStatus.statusKey,
    summaryText: cleanManagerText(input.summaryText, 100) });
  decisions.log = decisions.log.slice(-CITY_MANAGER_LOG_MAX_ITEMS);
  return { code: "SUCCESS_QUEUE_DECISION_SAVED", decisions: decisions };
}

/* Newest first, each with the status the manager gave it (open when none). */
function listQueueItems(queueKind, storedReports, storedDecisions) {
  var sourceList = storedReports && Array.isArray(storedReports[queueKind === "suggestion" ? "suggestions" : "errors"])
    ? storedReports[queueKind === "suggestion" ? "suggestions" : "errors"] : [];
  var decisions = storedDecisions && storedDecisions.decisions ? storedDecisions.decisions : {};
  return sourceList.map(function (reportItem) {
    var itemKey = buildQueueItemKey(queueKind, reportItem);
    var decision = decisions[itemKey];
    return Object.assign({}, reportItem, { itemKey: itemKey, statusKey: decision ? decision.statusKey : "open", decidedByName: decision ? decision.managerName : "", decidedAtMs: decision ? decision.atMs : 0 });
  }).sort(function (firstItem, secondItem) { return secondItem.atMs - firstItem.atMs; });
}

function countBusinessesWithHours(business) {
  var weeklyHours = business && business.weeklyHours;
  if (!weeklyHours || typeof weeklyHours !== "object") { return false; }
  return Object.keys(weeklyHours).some(function (dayKey) { return Array.isArray(weeklyHours[dayKey]) && weeklyHours[dayKey].length > 0; });
}

function readVerificationStatus(business) {
  return business && VERIFICATION_STATUS_LABELS[business.verificationStatus] ? business.verificationStatus : "not_claimed";
}

/* Terms typed at least CITY_MANAGER_MIN_TERM_COUNT times, most frequent first. */
function summarizeSearchMisses(storedReports) {
  var misses = storedReports && Array.isArray(storedReports.searchMisses) ? storedReports.searchMisses : [];
  var countsByTerm = {};
  misses.forEach(function (miss) { countsByTerm[miss.termText] = (countsByTerm[miss.termText] || 0) + 1; });
  var visibleTerms = Object.keys(countsByTerm).filter(function (termText) { return countsByTerm[termText] >= CITY_MANAGER_MIN_TERM_COUNT; })
    .map(function (termText) { return { termText: termText, searchCount: countsByTerm[termText] }; })
    .sort(function (first, second) { return second.searchCount - first.searchCount || first.termText.localeCompare(second.termText); });
  return { totalMisses: misses.length, visibleTerms: visibleTerms };
}

/* resolveStatus (optional) lets approved claim requests count; without it only the profile's own state is read. */
function buildCityManagerOverview(businesses, categories, storedReports, storedDecisions, resolveStatus) {
  var statusOf = typeof resolveStatus === "function" ? resolveStatus : readVerificationStatus;
  var businessList = Array.isArray(businesses) ? businesses : [];
  var statusCounts = { not_claimed: 0, claimed: 0, documents_checked: 0 };
  businessList.forEach(function (business) { statusCounts[statusOf(business)] += 1; });
  var categoryRows = (Array.isArray(categories) ? categories : []).map(function (category) {
    var shopsCount = businessList.filter(function (business) { return business.categorySlug === category.categorySlug; }).length;
    return { categorySlug: category.categorySlug, categoryName: category.categoryName, categoryEmoji: category.categoryEmoji,
      shopsCount: shopsCount, isThin: shopsCount < CITY_MANAGER_MIN_SHOPS_PER_CATEGORY };
  });
  var errorItems = listQueueItems("error", storedReports, storedDecisions);
  var suggestionItems = listQueueItems("suggestion", storedReports, storedDecisions);
  var interests = storedReports && Array.isArray(storedReports.interests) ? storedReports.interests : [];
  return {
    registeredCount: businessList.length,
    checkedCount: statusCounts.documents_checked,
    statusCounts: statusCounts,
    withHoursCount: businessList.filter(countBusinessesWithHours).length,
    categoryRows: categoryRows,
    thinCategories: categoryRows.filter(function (row) { return row.isThin; }),
    errorItems: errorItems,
    suggestionItems: suggestionItems,
    openErrorsCount: errorItems.filter(function (item) { return item.statusKey === "open"; }).length,
    openSuggestionsCount: suggestionItems.filter(function (item) { return item.statusKey === "open"; }).length,
    searchMisses: summarizeSearchMisses(storedReports),
    interestCount: interests.length
  };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    CITY_MANAGER_MIN_SHOPS_PER_CATEGORY: CITY_MANAGER_MIN_SHOPS_PER_CATEGORY, CITY_MANAGER_MIN_TERM_COUNT: CITY_MANAGER_MIN_TERM_COUNT,
    VERIFICATION_STATUS_LABELS: VERIFICATION_STATUS_LABELS, CITY_MANAGER_METRIC_DEFINITIONS: CITY_MANAGER_METRIC_DEFINITIONS,
    ERROR_QUEUE_STATUSES: ERROR_QUEUE_STATUSES, SUGGESTION_QUEUE_STATUSES: SUGGESTION_QUEUE_STATUSES,
    createEmptyManagerDecisions: createEmptyManagerDecisions, pruneManagerDecisions: pruneManagerDecisions,
    buildQueueItemKey: buildQueueItemKey, applyQueueDecision: applyQueueDecision, listQueueItems: listQueueItems,
    readVerificationStatus: readVerificationStatus, summarizeSearchMisses: summarizeSearchMisses,
    buildCityManagerOverview: buildCityManagerOverview, listQueueStatuses: listQueueStatuses
  };
}
