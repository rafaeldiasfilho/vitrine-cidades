"use strict";
/* Regression tests for the bugs Rafael and the page sweep found on 2026-12-04 (after PR 10). */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { isBackdropTapTooSoon } = require("../src/device_actions_logic.js");

const readProjectFile = (relativePath) => fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8").replace(/\?v=[0-9a-f]+"/g, '"');

test("regression: the second tap of a double tap does not close the modal it just opened", () => {
  assert.equal(isBackdropTapTooSoon(1000, 1150), true);
  assert.equal(isBackdropTapTooSoon(1000, 1399), true);
  assert.equal(isBackdropTapTooSoon(1000, 1400), false);
  assert.equal(isBackdropTapTooSoon(undefined, 1400), false, "unknown open time never blocks closing");
  assert.match(readProjectFile("src/screen_business_page.js"), /isBackdropTapTooSoon\(sheetOpenedAtMs/);
  assert.match(readProjectFile("src/screen_plan_showcases.js"), /isBackdropTapTooSoon\(openedAtMs/);
});

test("regression: the video and story sheets keep their own history entry (back button closes them on the same page)", () => {
  assert.match(readProjectFile("src/screen_plan_showcases.js"), /var historyEntry = attachModalHistoryEntry\(/);
  /* Since spec v1.1 the sushi belt and the orbit carousel are gone: nothing of them may come back. */
  ["src/screen_kaiten_showcase.js", "src/kaiten_belt_logic.js"].forEach((removedFile) => assert.equal(fs.existsSync(path.join(__dirname, "..", removedFile)), false, removedFile));
  assert.doesNotMatch(readProjectFile("src/screen_plan_showcases.js"), /kaiten|orbit/i);
});

test("regression: closed-status chip wraps inside the storefront row on 320 px screens", () => {
  assert.match(readProjectFile("styles/styles_screens.css"), /\.business-row-meta \.status-chip \{ white-space: normal; max-width: 100%; \}/);
});

test("regression: unknown category page has a heading for screen readers", () => {
  assert.match(readProjectFile("src/screen_category_and_search.js"), /<h1 class="screen-title">Categoria não encontrada<\/h1>/);
});
