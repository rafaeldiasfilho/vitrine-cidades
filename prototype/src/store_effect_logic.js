"use strict";
/* Store effects gallery (concept of 07/12; light effects only since the Especificação Mestra v1.1 of 09/12: the sushi belt
   and the orbit carousel are gone). The MERCHANT picks the effects; every effect works for any shop, the gallery only
   suggests the ones that suit its kind; pharmacies never get promotional ones (RDC 44). How many effects each plan unlocks
   is still open and the plan screens are archived, so nothing here looks at the plan.
   effectKind: "cover" = how the cover photos change (one per shop, field storeEffect); "showcase"/"tool" = extras the
   shop turns on (field storeEffects, a list). "cortina" comes from the editorial column showcase prompt in the vault. Pure. */

var STORE_EFFECT_DEFAULT = "suave";

var STORE_EFFECT_CATALOG = {
  suave: { effectKind: "cover", effectLabel: "Troca suave", effectHint: "As fotos da capa trocam com um esmaecido.", isPromotional: false, suitsCategories: [] },
  cortina: { effectKind: "cover", effectLabel: "Cortina", effectHint: "A foto nova sobe de baixo para cima, como uma cortina.", isPromotional: false, suitsCategories: ["lanchonetes", "japonesa", "comida-caseira"] },
  prateleira: { effectKind: "showcase", effectLabel: "Prateleira de destaques", effectHint: "Os produtos em destaque numa prateleira de vitrine.", isPromotional: true, suitsCategories: ["lanchonetes", "comida-caseira", "sorveterias", "japonesa"] },
  video: { effectKind: "tool", effectLabel: "Vídeo do prato", effectHint: "Um vídeo curto do prato, com capítulos.", isPromotional: true, suitsCategories: ["japonesa", "comida-caseira"] },
  story: { effectKind: "tool", effectLabel: "Imagem para story", effectHint: "Uma imagem pronta do produto para postar no story.", isPromotional: true, suitsCategories: ["lanchonetes", "comida-caseira", "sorveterias", "japonesa"] }
};

/* The extras a shop turned on (storeEffects list): known names only, no repeats, and no promotional one for a pharmacy. */
function resolveStoreExtraEffects(business) {
  var pickedNames = business && Array.isArray(business.storeEffects) ? business.storeEffects : [];
  var extraNames = [];
  pickedNames.forEach(function (effectName) {
    var effect = STORE_EFFECT_CATALOG[effectName];
    if (!effect || effect.effectKind === "cover" || extraNames.indexOf(effectName) !== -1) { return; }
    if (effect.isPromotional && business.categorySlug === "farmacias") { return; }
    extraNames.push(effectName);
  });
  return extraNames;
}

function isStoreExtraEffectOn(business, effectName) {
  return resolveStoreExtraEffects(business).indexOf(effectName) !== -1;
}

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
    return { effectName: effectName, effectKind: effect.effectKind, effectLabel: effect.effectLabel, effectHint: effect.effectHint, isSuggested: effect.suitsCategories.indexOf(categorySlug) !== -1, catalogOrder: catalogOrder };
  }).sort(function (left, right) { return Number(right.isSuggested) - Number(left.isSuggested) || left.catalogOrder - right.catalogOrder; });
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { STORE_EFFECT_DEFAULT: STORE_EFFECT_DEFAULT, STORE_EFFECT_CATALOG: STORE_EFFECT_CATALOG, resolveStoreEffect: resolveStoreEffect, resolveStoreExtraEffects: resolveStoreExtraEffects, isStoreExtraEffectOn: isStoreExtraEffectOn, listStoreEffectsForCategory: listStoreEffectsForCategory };
}
