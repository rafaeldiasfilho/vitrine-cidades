"use strict";
/* "Aparência da loja" in the owner panel (item 3 of ROADMAP-TELAS): the merchant picks the cover effect and turns extras on
   or off; the store page then draws only what is on (store_effect_logic.js). Pure and immutable like the other panel
   switches: each change returns a copy of the shop. In the prototype a change lasts until the page reloads (no server).
   No plan limit here yet: the plan screens are archived (merchant_plan_logic.js), item 5 brings the limits back.
   Uses STORE_EFFECT_CATALOG, isStoreEffectInSeason and isStoreEffectBlockedForCategory from store_effect_logic.js. */

var STORE_EFFECT_GALLERY_GROUPS = [
  { groupName: "cover", groupTitle: "Capa com fotos", groupNote: "Como as fotos da capa trocam. Escolha uma." },
  { groupName: "extras", groupTitle: "Extras da loja", groupNote: "Ligue os que quiser. Dá para trocar quando quiser." },
  { groupName: "seasonal", groupTitle: "Datas comemorativas", groupNote: "Só aparecem no mês da data e somem sozinhos depois." }
];

var STORE_CATEGORY_PLURAL_LABELS = { lanchonetes: "lanchonetes", "comida-caseira": "comida caseira", sorveterias: "sorveterias", japonesa: "comida japonesa", farmacias: "farmácias", beleza: "salões" };

function pickStoreEffectGroupName(effectKind) {
  if (effectKind === "cover") { return "cover"; }
  return effectKind === "seasonal" ? "seasonal" : "extras";
}

function listStoreExtraNamesAsStored(business) {
  return business && Array.isArray(business.storeEffects) ? business.storeEffects.slice() : [];
}

function setStoreCoverEffectInBusiness(business, effectName) {
  if (!business) { return { code: "ERROR_MISSING_BUSINESS" }; }
  var effect = STORE_EFFECT_CATALOG[effectName];
  if (!effect) { return { code: "ERROR_UNKNOWN_EFFECT" }; }
  if (effect.effectKind !== "cover") { return { code: "ERROR_NOT_A_COVER_EFFECT" }; }
  if (isStoreEffectBlockedForCategory(effectName, business.categorySlug)) { return { code: "ERROR_EFFECT_NOT_ALLOWED" }; }
  return { code: "SUCCESS_EFFECT_UPDATED", business: Object.assign({}, business, { storeEffect: effectName }) };
}

/* Turning on keeps the list order the merchant built; an off-season date effect cannot be turned on, only off. */
function setStoreExtraEffectInBusiness(business, effectName, isOn, referenceDate) {
  if (!business) { return { code: "ERROR_MISSING_BUSINESS" }; }
  var effect = STORE_EFFECT_CATALOG[effectName];
  if (!effect) { return { code: "ERROR_UNKNOWN_EFFECT" }; }
  if (effect.effectKind === "cover") { return { code: "ERROR_COVER_IS_NOT_AN_EXTRA" }; }
  var keptNames = listStoreExtraNamesAsStored(business).filter(function (storedName) { return storedName !== effectName; });
  if (isOn === true) {
    if (isStoreEffectBlockedForCategory(effectName, business.categorySlug)) { return { code: "ERROR_EFFECT_NOT_ALLOWED" }; }
    if (!isStoreEffectInSeason(effectName, referenceDate)) { return { code: "ERROR_EFFECT_OUT_OF_SEASON" }; }
    keptNames.push(effectName);
  }
  return { code: "SUCCESS_EFFECT_UPDATED", business: Object.assign({}, business, { storeEffects: keptNames }) };
}

/* Whether the store page can actually draw the effect with what the shop has today, and what is missing if not.
   shopFacts comes from the screen: { heroPhotoCount, heroPlanAllows, showcaseCount, hasVideo }. */
function checkStoreEffectReadiness(effectName, shopFacts) {
  var facts = shopFacts || {};
  var effect = STORE_EFFECT_CATALOG[effectName];
  if (!effect) { return { code: "ERROR_UNKNOWN_EFFECT", isReady: false, missingNote: "" }; }
  if (effect.effectKind === "cover") {
    if (!facts.heroPlanAllows) { return { code: "ERROR_NOT_READY", isReady: false, missingNote: "A capa com fotos é do plano Pro; a loja mostra a fachada pintada." }; }
    if (!(facts.heroPhotoCount >= 2)) { return { code: "ERROR_NOT_READY", isReady: false, missingNote: "Precisa de pelo menos 2 produtos com foto." }; }
    return { code: "SUCCESS_READY", isReady: true, missingNote: "Aparece no computador." };
  }
  if (effectName === "prateleira" && !(facts.showcaseCount >= 2)) { return { code: "ERROR_NOT_READY", isReady: false, missingNote: "Marque pelo menos 2 produtos como destaque." }; }
  if (effectName === "story" && !(facts.showcaseCount >= 1)) { return { code: "ERROR_NOT_READY", isReady: false, missingNote: "Marque pelo menos 1 produto como destaque." }; }
  if (effectName === "video" && !facts.hasVideo) { return { code: "ERROR_NOT_READY", isReady: false, missingNote: "Precisa de um vídeo do prato. Na demonstração, só o Sushi Hana tem." }; }
  return { code: "SUCCESS_READY", isReady: true, missingNote: "" };
}

function buildStoreEffectSuggestionLabel(effect, categorySlug) {
  if (effect.suitsCategories.indexOf(categorySlug) === -1) { return ""; }
  return "Recomendado para " + (STORE_CATEGORY_PLURAL_LABELS[categorySlug] || "o seu tipo de loja");
}

/* The whole gallery for one shop on one day: groups in a fixed order, suggested effects first inside each group. */
function buildStoreEffectGallery(business, referenceDate, shopFacts) {
  if (!business) { return { code: "ERROR_MISSING_BUSINESS", groups: [], onCount: 0 }; }
  var coverName = resolveStoreEffect(business).effectName;
  var extrasOn = resolveStoreExtraEffects(business, referenceDate);
  var galleryItems = listStoreEffectsForCategory(business.categorySlug, referenceDate).map(function (listedEffect) {
    var effect = STORE_EFFECT_CATALOG[listedEffect.effectName];
    var isCover = effect.effectKind === "cover";
    return {
      effectName: listedEffect.effectName, effectLabel: effect.effectLabel, effectHint: effect.effectHint,
      groupName: pickStoreEffectGroupName(effect.effectKind), isCover: isCover,
      isOn: isCover ? listedEffect.effectName === coverName : extrasOn.indexOf(listedEffect.effectName) !== -1,
      suggestionLabel: buildStoreEffectSuggestionLabel(effect, business.categorySlug),
      seasonLabel: effect.seasonLabel || "",
      readiness: checkStoreEffectReadiness(listedEffect.effectName, shopFacts)
    };
  });
  var groups = STORE_EFFECT_GALLERY_GROUPS.map(function (group) {
    return Object.assign({}, group, { items: galleryItems.filter(function (item) { return item.groupName === group.groupName; }) });
  }).filter(function (group) { return group.items.length > 0; });
  return { code: "SUCCESS_GALLERY_BUILT", groups: groups, onCount: extrasOn.length };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    STORE_EFFECT_GALLERY_GROUPS: STORE_EFFECT_GALLERY_GROUPS, setStoreCoverEffectInBusiness: setStoreCoverEffectInBusiness,
    setStoreExtraEffectInBusiness: setStoreExtraEffectInBusiness, checkStoreEffectReadiness: checkStoreEffectReadiness,
    buildStoreEffectGallery: buildStoreEffectGallery
  };
}
