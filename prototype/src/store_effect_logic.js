"use strict";
/* Store effects gallery, first entries (concept of 07/12: the MERCHANT picks the effect; every effect works for any
   shop, the gallery only suggests the ones that suit its kind; pharmacies never get promotional ones). How many effects
   each plan unlocks is still open and the plan screens are archived, so nothing here looks at the plan.
   "cortina" comes from the editorial column showcase prompt in the vault (photo wipes up inside its frame). Pure. */

var STORE_EFFECT_DEFAULT = "suave";

var STORE_EFFECT_CATALOG = {
  suave: { effectLabel: "Troca suave", effectHint: "As fotos da capa trocam com um esmaecido.", isPromotional: false, suitsCategories: [] },
  cortina: { effectLabel: "Cortina", effectHint: "A foto nova sobe de baixo para cima, como uma cortina.", isPromotional: false, suitsCategories: ["lanchonetes", "japonesa", "comida-caseira"] }
};

/* The effect a shop shows: the one it picked when known and allowed, otherwise the default. */
function resolveStoreEffect(business) {
  if (!business) { return { code: "ERROR_NO_BUSINESS", effectName: STORE_EFFECT_DEFAULT }; }
  var pickedName = business.storeEffect;
  var pickedEffect = STORE_EFFECT_CATALOG[pickedName];
  if (!pickedEffect) { return { code: "SUCCESS_DEFAULT_EFFECT", effectName: STORE_EFFECT_DEFAULT }; }
  if (pickedEffect.isPromotional && business.categorySlug === "farmacias") { return { code: "ERROR_EFFECT_NOT_ALLOWED", effectName: STORE_EFFECT_DEFAULT }; }
  return { code: "SUCCESS_EFFECT_PICKED", effectName: pickedName };
}

/* Gallery order for one kind of shop: effects that suit it first, then the rest; promotional ones hidden for pharmacies. */
function listStoreEffectsForCategory(categorySlug) {
  var effectNames = Object.keys(STORE_EFFECT_CATALOG).filter(function (effectName) {
    return !(STORE_EFFECT_CATALOG[effectName].isPromotional && categorySlug === "farmacias");
  });
  return effectNames.map(function (effectName, catalogOrder) {
    var effect = STORE_EFFECT_CATALOG[effectName];
    return { effectName: effectName, effectLabel: effect.effectLabel, effectHint: effect.effectHint, isSuggested: effect.suitsCategories.indexOf(categorySlug) !== -1, catalogOrder: catalogOrder };
  }).sort(function (left, right) { return Number(right.isSuggested) - Number(left.isSuggested) || left.catalogOrder - right.catalogOrder; });
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { STORE_EFFECT_DEFAULT: STORE_EFFECT_DEFAULT, STORE_EFFECT_CATALOG: STORE_EFFECT_CATALOG, resolveStoreEffect: resolveStoreEffect, listStoreEffectsForCategory: listStoreEffectsForCategory };
}
