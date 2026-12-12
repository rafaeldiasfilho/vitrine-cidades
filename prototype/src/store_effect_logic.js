"use strict";
/* Store effects gallery (concept of 07/12; light effects only since the Especificação Mestra v1.1 of 09/12: the sushi belt
   and the orbit carousel are gone). The MERCHANT picks the effects; every effect works for any shop, the gallery only
   suggests the ones that suit its kind; pharmacies never get promotional ones (RDC 44). How many effects each plan unlocks
   is still open and the plan screens are archived, so nothing here looks at the plan.
   effectKind: "cover" = how the cover photos change (one per shop, field storeEffect); "showcase"/"tool" = extras the
   shop turns on (field storeEffects, a list); "seasonal" = a date effect (item 4 of ROADMAP-TELAS), also in storeEffects, that
   only exists in the months of its date (seasonMonths, 1 = January). "cortina" comes from the editorial column showcase prompt
   in the vault. Pure: anything that depends on the day takes the date as a parameter. */

var STORE_EFFECT_DEFAULT = "suave";

var STORE_EFFECT_CATALOG = {
  suave: { effectKind: "cover", effectLabel: "Troca suave", effectHint: "As fotos da capa trocam com um esmaecido.", isPromotional: false, suitsCategories: [] },
  cortina: { effectKind: "cover", effectLabel: "Cortina", effectHint: "A foto nova sobe de baixo para cima, como uma cortina.", isPromotional: false, suitsCategories: ["lanchonetes", "japonesa", "comida-caseira"] },
  prateleira: { effectKind: "showcase", effectLabel: "Destaques da casa", effectHint: "Até 3 produtos em destaque, em cartões simples, antes do cardápio.", isPromotional: true, suitsCategories: ["lanchonetes", "comida-caseira", "sorveterias", "japonesa"] },
  video: { effectKind: "tool", effectLabel: "Vídeo do prato", effectHint: "Um vídeo curto do prato, com capítulos.", isPromotional: true, suitsCategories: ["japonesa", "comida-caseira"] },
  story: { effectKind: "tool", effectLabel: "Imagem para story", effectHint: "Uma imagem pronta do produto para postar no story.", isPromotional: true, suitsCategories: ["lanchonetes", "comida-caseira", "sorveterias", "japonesa"] },
  /* A decoration, not a promotion: no price, no product. First date effect because December is now; Páscoa, festa junina
     and Dia das Mães come in the same shape. */
  natal: { effectKind: "seasonal", effectLabel: "Enfeite de Natal", effectHint: "Um varal de luzinhas no alto da loja e um \"Boas festas\".", isPromotional: false, suitsCategories: ["lanchonetes", "comida-caseira", "sorveterias", "japonesa"], seasonMonths: [12], seasonLabel: "dezembro" }
};

/* A date effect only exists in its months; without a valid date it is treated as out of season. Other kinds always exist. */
function isStoreEffectInSeason(effectName, referenceDate) {
  var effect = STORE_EFFECT_CATALOG[effectName];
  if (!effect) { return false; }
  if (!Array.isArray(effect.seasonMonths)) { return true; }
  if (!(referenceDate instanceof Date) || isNaN(referenceDate.getTime())) { return false; }
  return effect.seasonMonths.indexOf(referenceDate.getMonth() + 1) !== -1;
}

/* Pharmacies stay a plain directory until the legal opinion: no promotional effect (RDC 44) and no date decoration either. */
function isStoreEffectBlockedForCategory(effectName, categorySlug) {
  var effect = STORE_EFFECT_CATALOG[effectName];
  if (!effect || categorySlug !== "farmacias") { return false; }
  return effect.isPromotional === true || effect.effectKind === "seasonal";
}

/* The extras a shop turned on (storeEffects list): known names only, no repeats, no promotional one for a pharmacy, and a
   date effect only in its season (referenceDate). */
function resolveStoreExtraEffects(business, referenceDate) {
  var pickedNames = business && Array.isArray(business.storeEffects) ? business.storeEffects : [];
  var extraNames = [];
  pickedNames.forEach(function (effectName) {
    var effect = STORE_EFFECT_CATALOG[effectName];
    if (!effect || effect.effectKind === "cover" || extraNames.indexOf(effectName) !== -1) { return; }
    if (isStoreEffectBlockedForCategory(effectName, business.categorySlug)) { return; }
    if (!isStoreEffectInSeason(effectName, referenceDate)) { return; }
    extraNames.push(effectName);
  });
  return typeof filterStoreExtrasByPlan === "function" ? filterStoreExtrasByPlan(business, extraNames) : extraNames;
}

function isStoreExtraEffectOn(business, effectName, referenceDate) {
  return resolveStoreExtraEffects(business, referenceDate).indexOf(effectName) !== -1;
}

/* The effect a shop shows: the one it picked when known and allowed, otherwise the default. */
function resolveStoreEffect(business) {
  if (!business) { return { code: "ERROR_NO_BUSINESS", effectName: STORE_EFFECT_DEFAULT }; }
  var pickedName = business.storeEffect;
  var pickedEffect = STORE_EFFECT_CATALOG[pickedName];
  if (!pickedEffect) { return { code: "SUCCESS_DEFAULT_EFFECT", effectName: STORE_EFFECT_DEFAULT }; }
  if (pickedEffect.isPromotional && business.categorySlug === "farmacias") { return { code: "ERROR_EFFECT_NOT_ALLOWED", effectName: STORE_EFFECT_DEFAULT }; }
  if (typeof isStoreCoverAllowedByPlan === "function" && !isStoreCoverAllowedByPlan(business, pickedName)) { return { code: "ERROR_EFFECT_NOT_IN_PLAN", effectName: STORE_EFFECT_DEFAULT }; }
  return { code: "SUCCESS_EFFECT_PICKED", effectName: pickedName };
}

/* Gallery order for one kind of shop: effects that suit it first, then the rest; promotional ones hidden for pharmacies and
   date effects only in their season. */
function listStoreEffectsForCategory(categorySlug, referenceDate) {
  var effectNames = Object.keys(STORE_EFFECT_CATALOG).filter(function (effectName) {
    if (isStoreEffectBlockedForCategory(effectName, categorySlug)) { return false; }
    return isStoreEffectInSeason(effectName, referenceDate);
  });
  return effectNames.map(function (effectName, catalogOrder) {
    var effect = STORE_EFFECT_CATALOG[effectName];
    return { effectName: effectName, effectKind: effect.effectKind, effectLabel: effect.effectLabel, effectHint: effect.effectHint, isSuggested: effect.suitsCategories.indexOf(categorySlug) !== -1, catalogOrder: catalogOrder };
  }).sort(function (left, right) { return Number(right.isSuggested) - Number(left.isSuggested) || left.catalogOrder - right.catalogOrder; });
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { STORE_EFFECT_DEFAULT: STORE_EFFECT_DEFAULT, STORE_EFFECT_CATALOG: STORE_EFFECT_CATALOG, resolveStoreEffect: resolveStoreEffect, resolveStoreExtraEffects: resolveStoreExtraEffects, isStoreExtraEffectOn: isStoreExtraEffectOn, isStoreEffectInSeason: isStoreEffectInSeason, isStoreEffectBlockedForCategory: isStoreEffectBlockedForCategory, listStoreEffectsForCategory: listStoreEffectsForCategory };
}
