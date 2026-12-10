"use strict";
/* "Aparência da loja" (ROADMAP-TELAS items 3 and 4): the merchant picks the effects in the panel, the Natal decoration only
   exists in December, and the store page draws what is on. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const effectLogic = require("../src/store_effect_logic.js");
Object.assign(globalThis, effectLogic);
const picker = require("../src/store_effect_picker_logic.js");
const { DEMO_FOOD_BUSINESSES } = require("../data/demo_food_businesses_data.js");

const readFile = (relativePath) => fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8");
const DECEMBER_DAY = new Date(2026, 11, 10, 12); /* Thursday, 10 Dec 2026 */
const JULY_DAY = new Date(2026, 6, 15, 12); /* Wednesday, 15 Jul 2026 */
const trevo = DEMO_FOOD_BUSINESSES.find((shop) => shop.businessSlug === "lanchonete-do-trevo-demo");
const pharmacy = { businessSlug: "farmacia-x", categorySlug: "farmacias", storeEffects: [] };

test("Natal exists only in December, and never without a date", () => {
  assert.equal(effectLogic.isStoreEffectInSeason("natal", DECEMBER_DAY), true);
  assert.equal(effectLogic.isStoreEffectInSeason("natal", JULY_DAY), false);
  assert.equal(effectLogic.isStoreEffectInSeason("natal", undefined), false);
  assert.equal(effectLogic.isStoreEffectInSeason("natal", new Date("nada")), false);
  assert.equal(effectLogic.isStoreEffectInSeason("prateleira", undefined), true, "other kinds always exist");
  assert.equal(effectLogic.isStoreEffectInSeason("fogos", DECEMBER_DAY), false);
});

test("a shop with Natal on shows it in December and hides it in July", () => {
  const shop = { categorySlug: "lanchonetes", storeEffects: ["prateleira", "natal"] };
  assert.deepEqual(effectLogic.resolveStoreExtraEffects(shop, DECEMBER_DAY), ["prateleira", "natal"]);
  assert.deepEqual(effectLogic.resolveStoreExtraEffects(shop, JULY_DAY), ["prateleira"]);
  assert.equal(effectLogic.isStoreExtraEffectOn(shop, "natal", DECEMBER_DAY), true);
});

test("pharmacies get neither promotional effects nor the date decoration", () => {
  assert.deepEqual(effectLogic.resolveStoreExtraEffects({ categorySlug: "farmacias", storeEffects: ["natal"] }, DECEMBER_DAY), []);
  assert.ok(effectLogic.listStoreEffectsForCategory("farmacias", DECEMBER_DAY).every((effect) => effect.effectKind === "cover"));
  assert.equal(picker.setStoreExtraEffectInBusiness(pharmacy, "natal", true, DECEMBER_DAY).code, "ERROR_EFFECT_NOT_ALLOWED");
  assert.equal(picker.setStoreExtraEffectInBusiness(pharmacy, "prateleira", true, DECEMBER_DAY).code, "ERROR_EFFECT_NOT_ALLOWED");
});

test("turning an extra on and off returns a copy and leaves the original alone", () => {
  const before = trevo.storeEffects.slice();
  const turnedOn = picker.setStoreExtraEffectInBusiness(trevo, "natal", true, DECEMBER_DAY);
  assert.equal(turnedOn.code, "SUCCESS_EFFECT_UPDATED");
  assert.deepEqual(turnedOn.business.storeEffects, before.concat("natal"));
  assert.deepEqual(trevo.storeEffects, before, "the demo data is not mutated");
  const turnedOnTwice = picker.setStoreExtraEffectInBusiness(turnedOn.business, "natal", true, DECEMBER_DAY);
  assert.deepEqual(turnedOnTwice.business.storeEffects, before.concat("natal"), "no repeats");
  const turnedOff = picker.setStoreExtraEffectInBusiness(turnedOn.business, "prateleira", false, DECEMBER_DAY);
  assert.deepEqual(turnedOff.business.storeEffects, before.filter((name) => name !== "prateleira").concat("natal"));
});

test("an off-season date effect can be turned off but not on", () => {
  const shop = { categorySlug: "lanchonetes", storeEffects: ["natal"] };
  assert.equal(picker.setStoreExtraEffectInBusiness(shop, "natal", true, JULY_DAY).code, "ERROR_EFFECT_OUT_OF_SEASON");
  assert.deepEqual(picker.setStoreExtraEffectInBusiness(shop, "natal", false, JULY_DAY).business.storeEffects, []);
});

test("bad picks are refused with a code", () => {
  assert.equal(picker.setStoreExtraEffectInBusiness(null, "natal", true, DECEMBER_DAY).code, "ERROR_MISSING_BUSINESS");
  assert.equal(picker.setStoreExtraEffectInBusiness(trevo, "fogos", true, DECEMBER_DAY).code, "ERROR_UNKNOWN_EFFECT");
  assert.equal(picker.setStoreExtraEffectInBusiness(trevo, "cortina", true, DECEMBER_DAY).code, "ERROR_COVER_IS_NOT_AN_EXTRA");
  assert.equal(picker.setStoreCoverEffectInBusiness(trevo, "prateleira").code, "ERROR_NOT_A_COVER_EFFECT");
  assert.equal(picker.setStoreCoverEffectInBusiness(trevo, "fogos").code, "ERROR_UNKNOWN_EFFECT");
  const suave = picker.setStoreCoverEffectInBusiness(trevo, "suave");
  assert.equal(suave.business.storeEffect, "suave");
  assert.equal(trevo.storeEffect, "cortina");
});

test("readiness says what is missing instead of promising an effect that will not show", () => {
  assert.equal(picker.checkStoreEffectReadiness("video", { hasVideo: false }).isReady, false);
  assert.match(picker.checkStoreEffectReadiness("video", { hasVideo: false }).missingNote, /vídeo/);
  assert.equal(picker.checkStoreEffectReadiness("prateleira", { showcaseCount: 1 }).isReady, false);
  assert.equal(picker.checkStoreEffectReadiness("prateleira", { showcaseCount: 2 }).isReady, true);
  assert.equal(picker.checkStoreEffectReadiness("story", { showcaseCount: 1 }).isReady, true);
  assert.equal(picker.checkStoreEffectReadiness("cortina", { heroPlanAllows: false, heroPhotoCount: 5 }).isReady, false);
  assert.equal(picker.checkStoreEffectReadiness("cortina", { heroPlanAllows: true, heroPhotoCount: 1 }).isReady, false);
  assert.equal(picker.checkStoreEffectReadiness("cortina", { heroPlanAllows: true, heroPhotoCount: 4 }).isReady, true);
  assert.equal(picker.checkStoreEffectReadiness("natal", {}).isReady, true);
});

test("the gallery groups cover, extras and dates, marks what is on and what suits the shop", () => {
  const gallery = picker.buildStoreEffectGallery(trevo, DECEMBER_DAY, { heroPlanAllows: true, heroPhotoCount: 4, showcaseCount: 4, hasVideo: false });
  assert.equal(gallery.code, "SUCCESS_GALLERY_BUILT");
  assert.deepEqual(gallery.groups.map((group) => group.groupName), ["cover", "extras", "seasonal"]);
  const cover = gallery.groups[0].items;
  assert.equal(cover.filter((item) => item.isOn).length, 1);
  assert.equal(cover.find((item) => item.isOn).effectName, "cortina");
  const shelf = gallery.groups[1].items.find((item) => item.effectName === "prateleira");
  assert.equal(shelf.isOn, true);
  assert.equal(shelf.suggestionLabel, "Recomendado para lanchonetes");
  assert.equal(gallery.groups[2].items[0].effectName, "natal");
  assert.equal(gallery.onCount, trevo.storeEffects.length);
});

test("in July the gallery has no date group", () => {
  const gallery = picker.buildStoreEffectGallery(trevo, JULY_DAY, {});
  assert.ok(gallery.groups.every((group) => group.groupName !== "seasonal"));
});

test("the screen is wired: own route, owner tab, store page draws the decoration with today's date", () => {
  assert.match(readFile("src/app_router.js"), /routeName === "aparencia"/);
  assert.match(readFile("src/screen_owner_dashboard.js"), /tabName: "look"/);
  assert.match(readFile("src/screen_plan_showcases.js"), /isStoreExtraEffectOn\(business, "natal", new Date\(\)\)/);
  assert.match(readFile("index.html"), /src\/store_effect_picker_logic\.js/);
  assert.match(readFile("index.html"), /src\/screen_store_look\.js/);
  assert.match(readFile("tools/screen_patrol_logic.js"), /#\/aparencia/);
});

test("the garland and the previews stop with reduced motion", () => {
  const css = readFile("styles/styles_store_look.css");
  assert.match(css, /prefers-reduced-motion: reduce\)[\s\S]*animation: none/);
  assert.match(css, /\.season-garland/);
});
