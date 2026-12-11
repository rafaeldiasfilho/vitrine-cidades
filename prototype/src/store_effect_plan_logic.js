"use strict";
/* Which store effects each plan unlocks (ROADMAP-TELAS item 5; the owner's choice of 10/12): Grátis = only the soft cover
   ("suave"), the same for every shop; Plus = up to 3 extras of its pick; Pro = every effect. A date effect (Natal...) is NOT one
   of the Plus 3: it is an extra on top, for Plus and Pro, never for Grátis. Changing the pick is free. The cover with the photo
   wipe ("cortina") is Pro because the photo cover itself is Pro (store_hero_logic.js). Pure.
   Rules apply only when the shop has a known plan; the demo shops all have one, a shop without it (plain test objects)
   is not limited. Uses STORE_EFFECT_CATALOG from store_effect_logic.js. */

var STORE_EFFECT_PLAN_ORDER = ["free", "plus", "pro"];
var STORE_EFFECT_PLAN_LABELS = { free: "Grátis", plus: "Plus", pro: "Pro" };
var STORE_EFFECT_PLAN_RULES = {
  free: { coverNames: ["suave"], extrasLimit: 0, allowsSeasonal: false },
  plus: { coverNames: ["suave"], extrasLimit: 3, allowsSeasonal: true },
  pro: { coverNames: null, extrasLimit: null, allowsSeasonal: true }
};

function readStoreEffectPlanName(business) {
  var planName = business ? business.merchantPlan : undefined;
  return STORE_EFFECT_PLAN_ORDER.indexOf(planName) === -1 ? null : planName;
}

/* The cheapest plan that unlocks one effect ("free" when it is open to everyone). */
function findMinimumPlanForEffect(effectName) {
  var effect = STORE_EFFECT_CATALOG[effectName];
  if (!effect) { return null; }
  var found = STORE_EFFECT_PLAN_ORDER.filter(function (planName) {
    var rules = STORE_EFFECT_PLAN_RULES[planName];
    if (effect.effectKind === "cover") { return rules.coverNames === null || rules.coverNames.indexOf(effectName) !== -1; }
    if (effect.effectKind === "seasonal") { return rules.allowsSeasonal; }
    return rules.extrasLimit === null || rules.extrasLimit > 0;
  });
  return found.length > 0 ? found[0] : null;
}

function isPlanCountedExtra(effectName) {
  var effect = STORE_EFFECT_CATALOG[effectName];
  return Boolean(effect) && effect.effectKind !== "cover" && effect.effectKind !== "seasonal";
}

function isStoreCoverAllowedByPlan(business, effectName) {
  var planName = readStoreEffectPlanName(business);
  if (planName === null) { return true; }
  var coverNames = STORE_EFFECT_PLAN_RULES[planName].coverNames;
  return coverNames === null || coverNames.indexOf(effectName) !== -1;
}

/* From the names a shop turned on (already valid and in season), the ones its plan lets it draw: dates when the plan allows
   them, and the counted extras up to the plan limit, in the order the shop turned them on. */
function filterStoreExtrasByPlan(business, extraNames) {
  var planName = readStoreEffectPlanName(business);
  if (planName === null) { return extraNames.slice(); }
  var rules = STORE_EFFECT_PLAN_RULES[planName];
  var countedSoFar = 0;
  return extraNames.filter(function (effectName) {
    if (!isPlanCountedExtra(effectName)) { return rules.allowsSeasonal; }
    if (rules.extrasLimit !== null && countedSoFar >= rules.extrasLimit) { return false; }
    countedSoFar += 1;
    return true;
  });
}

/* Why an effect cannot be turned on now, or null when the plan lets it. extraNames = what the shop has on today. */
function checkStoreEffectAllowedByPlan(business, effectName, extraNames) {
  var effect = STORE_EFFECT_CATALOG[effectName];
  var planName = readStoreEffectPlanName(business);
  if (!effect) { return { code: "ERROR_UNKNOWN_EFFECT" }; }
  if (planName === null) { return { code: "SUCCESS_ALLOWED_BY_PLAN" }; }
  var rules = STORE_EFFECT_PLAN_RULES[planName];
  if (effect.effectKind === "cover") {
    return isStoreCoverAllowedByPlan(business, effectName) ? { code: "SUCCESS_ALLOWED_BY_PLAN" } : { code: "ERROR_PLAN_LOCKED", neededPlan: findMinimumPlanForEffect(effectName) };
  }
  if (effect.effectKind === "seasonal") {
    return rules.allowsSeasonal ? { code: "SUCCESS_ALLOWED_BY_PLAN" } : { code: "ERROR_PLAN_LOCKED", neededPlan: findMinimumPlanForEffect(effectName) };
  }
  if (rules.extrasLimit === 0) { return { code: "ERROR_PLAN_LOCKED", neededPlan: findMinimumPlanForEffect(effectName) }; }
  var otherCounted = (extraNames || []).filter(function (name) { return name !== effectName && isPlanCountedExtra(name); }).length;
  if (rules.extrasLimit !== null && otherCounted >= rules.extrasLimit) { return { code: "ERROR_PLAN_LIMIT_REACHED", extrasLimit: rules.extrasLimit, neededPlan: "pro" }; }
  return { code: "SUCCESS_ALLOWED_BY_PLAN" };
}

/* "2 de 3 extras no Plus" for the counter of the gallery; null when the plan has no number to show. */
function buildStoreEffectPlanCounter(business, extraNames) {
  var planName = readStoreEffectPlanName(business);
  if (planName === null) { return null; }
  var rules = STORE_EFFECT_PLAN_RULES[planName];
  var counted = (extraNames || []).filter(isPlanCountedExtra).length;
  return { planName: planName, planLabel: STORE_EFFECT_PLAN_LABELS[planName], countedOn: counted, extrasLimit: rules.extrasLimit };
}

/* What the "Planos" screen says each plan gives in the effects gallery, in plain words. */
function listStoreEffectPlanSummaryLines(planName) {
  var rules = STORE_EFFECT_PLAN_RULES[planName];
  if (!rules) { return []; }
  var lines = [];
  lines.push(rules.coverNames === null ? "Todas as capas, inclusive a cortina com as fotos dos produtos" : "Capa com troca suave das fotos (a mesma em todas as lojas)");
  if (rules.extrasLimit === 0) { lines.push("Sem extras: prateleira, vídeo e story vêm no Plus"); }
  else if (rules.extrasLimit === null) { lines.push("Todos os extras ligados ao mesmo tempo: prateleira de destaques, vídeo do prato e imagem para story"); }
  else { lines.push("Até " + rules.extrasLimit + " extras à sua escolha: prateleira de destaques, vídeo do prato, imagem para story"); }
  /* Dona Lurdes 10/12: "(não entram na conta)" left the shop owner asking "que conta?"; say which limit, and only where one exists. */
  if (!rules.allowsSeasonal) { lines.push("Datas comemorativas vêm no Plus"); }
  else if (rules.extrasLimit === null) { lines.push("Datas comemorativas, como o enfeite de Natal"); }
  else { lines.push("Datas comemorativas, como o enfeite de Natal, à parte: não contam nos " + rules.extrasLimit + " extras"); }
  lines.push(rules.extrasLimit === null ? "Troque os efeitos quando quiser" : "Troque os efeitos quando quiser, sem pagar a mais");
  return lines;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    STORE_EFFECT_PLAN_ORDER: STORE_EFFECT_PLAN_ORDER, STORE_EFFECT_PLAN_LABELS: STORE_EFFECT_PLAN_LABELS, STORE_EFFECT_PLAN_RULES: STORE_EFFECT_PLAN_RULES,
    findMinimumPlanForEffect: findMinimumPlanForEffect, isStoreCoverAllowedByPlan: isStoreCoverAllowedByPlan,
    filterStoreExtrasByPlan: filterStoreExtrasByPlan, checkStoreEffectAllowedByPlan: checkStoreEffectAllowedByPlan,
    buildStoreEffectPlanCounter: buildStoreEffectPlanCounter, listStoreEffectPlanSummaryLines: listStoreEffectPlanSummaryLines
  };
}
