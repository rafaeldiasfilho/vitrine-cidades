"use strict";
/* Regression tests for the bugs Rafael and the page sweep found on 2026-12-04 (after PR 10). */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { planOrbitDishSwap } = require("../src/plan_showcase_logic.js");
const { isBackdropTapTooSoon } = require("../src/device_actions_logic.js");

const readProjectFile = (relativePath) => fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8").replace(/\?v=[0-9a-f]+"/g, '"');

test("regression: fast taps on the dish of the day never pile dishes up", () => {
  /* Bug: the code picked the first .orbit-dish in the DOM, an already-leaving one, so the dish on show never left. */
  assert.deepEqual(planOrbitDishSwap([{ dishKey: 0, isLeaving: false }]), { retireKey: 0, removeNowKeys: [] });
  assert.deepEqual(planOrbitDishSwap([{ dishKey: 0, isLeaving: true }, { dishKey: 1, isLeaving: false }]), { retireKey: 1, removeNowKeys: [0] });
  assert.deepEqual(planOrbitDishSwap([{ dishKey: 0, isLeaving: true }, { dishKey: 1, isLeaving: true }, { dishKey: 2, isLeaving: false }]), { retireKey: 2, removeNowKeys: [0, 1] });
  assert.deepEqual(planOrbitDishSwap([]), { retireKey: null, removeNowKeys: [] });
  assert.deepEqual(planOrbitDishSwap(null), { retireKey: null, removeNowKeys: [] });
  const showcaseSource = readProjectFile("src/screen_plan_showcases.js");
  assert.match(showcaseSource, /planOrbitDishSwap\(/, "orbit uses the swap plan");
  assert.doesNotMatch(showcaseSource, /var oldDish = slotElement\.querySelector\("\.orbit-dish"\)/, "old first-match lookup is gone");
});

test("regression: the second tap of a double tap does not close the modal it just opened", () => {
  assert.equal(isBackdropTapTooSoon(1000, 1150), true);
  assert.equal(isBackdropTapTooSoon(1000, 1399), true);
  assert.equal(isBackdropTapTooSoon(1000, 1400), false);
  assert.equal(isBackdropTapTooSoon(undefined, 1400), false, "unknown open time never blocks closing");
  assert.match(readProjectFile("src/screen_business_page.js"), /isBackdropTapTooSoon\(sheetOpenedAtMs/);
  assert.match(readProjectFile("src/screen_plan_showcases.js"), /isBackdropTapTooSoon\(openedAtMs/);
  assert.match(readProjectFile("src/screen_kaiten_showcase.js"), /isBackdropTapTooSoon\(openedAtMs/);
});

test("regression: sushi plate opens one big dish card, and the phone's back button closes it on the same page", () => {
  const kaitenSource = readProjectFile("src/screen_kaiten_showcase.js");
  assert.match(kaitenSource, /function openKaitenDishDialog\(/);
  assert.match(kaitenSource, /if \(document\.querySelector\("\.dish-dialog, \.sheet-overlay(, \.product-spotlight)?"\)\) \{ return; \}/, "double tap opens one card");
  assert.match(kaitenSource, /attachModalHistoryEntry\(/, "dish card has its own history entry");
  assert.match(readProjectFile("src/screen_plan_showcases.js"), /openKaitenDishDialog\(business, beltDish/, "plates open the dish card, not the plain sheet");
  assert.match(readProjectFile("src/screen_plan_showcases.js"), /var historyEntry = attachModalHistoryEntry\(/, "video and story sheets too");
});

test("regression: closed-status chip wraps inside the storefront row on 320 px screens", () => {
  assert.match(readProjectFile("styles/styles_screens.css"), /\.business-row-meta \.status-chip \{ white-space: normal; max-width: 100%; \}/);
});

test("regression: unknown category page has a heading for screen readers", () => {
  assert.match(readProjectFile("src/screen_category_and_search.js"), /<h1 class="screen-title">Categoria não encontrada<\/h1>/);
});
