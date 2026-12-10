"use strict";
/* Browser storage for the city manager's decisions (this device only). */

var CITY_MANAGER_STORAGE_KEY = "vitrine-demo-city-manager-v1";
var CITY_MANAGER_DEMO_NAME = "Gestor da cidade (demonstração)";

function loadManagerDecisions() {
  try {
    var storedText = window.localStorage.getItem(CITY_MANAGER_STORAGE_KEY);
    return pruneManagerDecisions(storedText ? JSON.parse(storedText) : null, Date.now());
  } catch (storageError) { return createEmptyManagerDecisions(); }
}

function saveManagerDecisions(decisions) {
  try { window.localStorage.setItem(CITY_MANAGER_STORAGE_KEY, JSON.stringify(decisions)); } catch (storageError) { /* private mode: the demo goes on */ }
}

function submitQueueDecision(queueKind, itemKey, statusKey, summaryText) {
  var result = applyQueueDecision(loadManagerDecisions(), { queueKind: queueKind, itemKey: itemKey, statusKey: statusKey,
    managerName: CITY_MANAGER_DEMO_NAME, summaryText: summaryText }, Date.now());
  if (result.code === "SUCCESS_QUEUE_DECISION_SAVED") { saveManagerDecisions(result.decisions); }
  return result.code;
}
