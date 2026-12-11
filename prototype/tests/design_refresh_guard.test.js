"use strict";
/* Design refresh (2026-12-04): regression guards for the visual bugs found in the 390px/320px audit,
   plus a WCAG contrast check of the colour tokens, so a later palette change cannot silently break AA. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

function readProjectFile(relativePath) { return fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8").replace(/\?v=[0-9a-f]+"/g, '"'); }

test("bug category grid overflowed at 320px: columns may shrink below their content width", () => {
  const screensCss = readProjectFile("styles/styles_screens.css");
  const gridRule = screensCss.match(/\.category-grid\s*\{[^}]*\}/)[0];
  assert.match(gridRule, /repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
});

test("bug toast leaked into the next screen: route changes hide the toast", () => {
  const routerSource = readProjectFile("src/app_router.js");
  const renderBody = routerSource.slice(routerSource.indexOf("function renderCurrentRoute"));
  assert.match(renderBody, /hideToastMessage\(\)/);
  assert.match(routerSource, /function hideToastMessage\(\)/);
});

test("bug nav said Início on merchant screens: merchant routes mark no tab as current", () => {
  const routerSource = readProjectFile("src/app_router.js");
  for (const routeName of ["seu-comercio", "divulgar", "painel"]) {
    const routeLine = routerSource.split("\n").find((line) => line.includes('routeName === "' + routeName + '"'));
    assert.ok(routeLine, routeName);
    assert.match(routeLine, /markActiveNavigationTab\(""\)/, routeName);
  }
});

test("bug press feedback on menu rows never showed: rise-in animation does not keep its last transform", () => {
  const motionCss = readProjectFile("styles/styles_motion.css");
  assert.doesNotMatch(motionCss, /plan-rise-in [^;,]*\bboth\b/);
  assert.doesNotMatch(motionCss, /plan-pop [^;,]*\bboth\b/);
});

test("bug disabled button text was unreadable (1.7:1): disabled state uses tokens, not a fixed grey", () => {
  const baseCss = readProjectFile("styles/styles_base.css");
  const disabledRule = baseCss.match(/\.primary-button:disabled\s*\{[^}]*\}/)[0];
  assert.match(disabledRule, /var\(--disabled-bg\)/);
  assert.match(disabledRule, /var\(--disabled-ink\)/);
});

test("bug store covers stayed bright in dark mode: covers read colours from CSS variables the theme can tone down", () => {
  for (const screenFile of ["src/app_router.js", "src/screen_business_page.js"]) {
    assert.doesNotMatch(readProjectFile(screenFile), /linear-gradient\(135deg, " \+ business\.coverGradient/, screenFile);
  }
  assert.match(readProjectFile("styles/styles_base.css"), /color-mix\(in srgb, var\(--cover-a\)/);
});

/* WCAG 2.x contrast of the text/background pairs the screens actually use, in both themes. */
function parseTokens(blockText) {
  const tokens = {};
  for (const match of blockText.matchAll(/--([a-z0-9-]+)\s*:\s*(#[0-9A-Fa-f]{6})\b/g)) { tokens[match[1]] = match[2]; }
  return tokens;
}
function relativeLuminance(hexColor) {
  const channels = [1, 3, 5].map((start) => parseInt(hexColor.slice(start, start + 2), 16) / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}
function contrastRatio(firstHex, secondHex) {
  const [lighter, darker] = [relativeLuminance(firstHex), relativeLuminance(secondHex)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

const TEXT_PAIRS = [
  ["ink", "paper"], ["ink", "card"], ["ink-soft", "paper"], ["ink-soft", "card"], ["ink-soft", "chip-closed-bg"],
  ["ink-soft", "notice-bg"], ["ink-soft", "page-bg"], ["open-green", "chip-open-bg"], ["open-green", "card"],
  ["tag-ink", "sun-soft"], ["tag-rx-ink", "tag-rx-bg"], ["duty-red", "card"], ["duty-red", "paper"],
  ["accent-text", "card"], ["accent-text", "paper"], ["on-awning", "awning"], ["on-call", "call-bg"],
  ["on-call", "badge-bg"], ["on-awning", "wa-green"], ["disabled-ink", "disabled-bg"], ["toast-ink", "toast-bg"],
  ["ink", "tile-snack-bg"], ["ink", "tile-homemade-bg"], ["ink", "tile-icecream-bg"], ["ink", "tile-pharmacy-bg"],
  ["sign-open-ink", "sign-open-bg"], ["sign-closed-ink", "sign-closed-bg"], ["sign-duty-ink", "sign-open-bg"], ["sign-detail-ink", "sign-open-bg"], ["ink", "nav-active-bg"], ["on-sun", "sun"], ["on-paint", "paint"], ["tag-paper-ink", "tag-paper"],
];
const GRAPHIC_PAIRS = [["field-line", "card"], ["focus-ring", "paper"], ["focus-ring", "card"], ["sun", "awning"]];

test("every text colour pair passes WCAG AA (4.5:1) and graphics pass 3:1, light and dark", () => {
  const baseCss = readProjectFile("styles/styles_base.css");
  const lightTokens = parseTokens(baseCss.match(/:root\s*\{([\s\S]*?)\}/)[1]);
  const darkTokens = Object.assign({}, lightTokens, parseTokens(baseCss.match(/:root\[data-theme="dark"\]\s*\{([\s\S]*?)\}/)[1]));
  const failures = [];
  for (const [themeName, tokens] of [["light", lightTokens], ["dark", darkTokens]]) {
    for (const [pairs, minimum] of [[TEXT_PAIRS, 4.5], [GRAPHIC_PAIRS, 3]]) {
      for (const [foreground, background] of pairs) {
        assert.ok(tokens[foreground] && tokens[background], themeName + ": missing " + foreground + " or " + background);
        const ratio = contrastRatio(tokens[foreground], tokens[background]);
        if (ratio < minimum) { failures.push(themeName + " " + foreground + "/" + background + " " + ratio.toFixed(2)); }
      }
    }
  }
  assert.deepEqual(failures, []);
});

const { buildDoorSignContent } = require("../src/business_hours_logic.js");

test("door sign: open shows Aberto with the closing time", () => {
  assert.deepEqual(buildDoorSignContent({ isOpenNow: true, closesLabel: "fecha às 00:30" }),
    { signVariant: "open", signTitle: "Aberto", signDetail: "fecha às 00:30" });
});

test("door sign: closed shows Fechado with the next opening", () => {
  assert.deepEqual(buildDoorSignContent({ isOpenNow: false, nextOpeningLabel: "abre hoje às 18:00" }),
    { signVariant: "closed", signTitle: "Fechado", signDetail: "abre hoje às 18:00" });
});

test("door sign: duty pharmacy shows Plantão even when the shop hours say closed", () => {
  assert.equal(buildDoorSignContent({ isOpenNow: true, isOnDuty: true }).signVariant, "duty");
});

test("door sign: missing hours never leave the sign blank", () => {
  assert.deepEqual(buildDoorSignContent(null), { signVariant: "closed", signTitle: "Fechado", signDetail: "sem horário informado" });
});

test("store page hangs the door sign built by buildDoorSignContent", () => {
  assert.match(readProjectFile("src/screen_business_page.js"), /buildDoorSignContent\(openStatus\)/);
});

const { FACADE_PAINT_COLORS, pickFacadePaintColor } = require("../src/storefront_logic.js");

test("every facade paint carries white text at AA (awning stripes and sign boards)", () => {
  const weak = Object.entries(FACADE_PAINT_COLORS).filter(([, hex]) => contrastRatio("#FFFFFF", hex) < 4.5).map(([name]) => name);
  assert.deepEqual(weak, []);
});

test("facade paint: own paint first, then the category's, then the town green", () => {
  assert.equal(pickFacadePaintColor({ facadePaint: "anil", categorySlug: "farmacias" }), FACADE_PAINT_COLORS.anil);
  assert.equal(pickFacadePaintColor({ facadePaint: "neon", categorySlug: "sorveterias" }), FACADE_PAINT_COLORS.turquesa);
  assert.equal(pickFacadePaintColor(null), FACADE_PAINT_COLORS.bandeira);
});

test("every demo shop names a facade paint that exists", () => {
  const sources = ["data/demo_food_businesses_data.js", "data/demo_pharmacy_data.js"].map(readProjectFile).join("\n");
  const paints = [...sources.matchAll(/facadePaint: "([a-z]+)"/g)].map((match) => match[1]);
  assert.ok(paints.length >= 6);
  paints.forEach((paintName) => assert.ok(FACADE_PAINT_COLORS[paintName], paintName));
});

test("index.html loads storefront_logic.js before the screens", () => {
  const indexSource = readProjectFile("index.html");
  const logicAt = indexSource.indexOf('src="src/storefront_logic.js"');
  assert.ok(logicAt > 0 && logicAt < indexSource.indexOf('src="src/screen_'));
});

test("rolling total keeps a plain-text copy for screen readers", () => {
  assert.match(readProjectFile("src/app_router.js"), /visually-hidden rolling-number-text/);
});

test("bug toast from the add button showed on the next screen: the delayed confirm skips it once the sheet is gone", () => {
  const pageSource = readProjectFile("src/screen_business_page.js");
  const confirmCall = pageSource.slice(pageSource.indexOf("confirmButtonThenRun(addButtonElement"));
  assert.match(confirmCall.slice(0, 200), /if \(!sheetOverlayElement\.isConnected\) \{ return; \}/);
});

test("escuro neutro (11/12): sem tom azulado e todos os pares de texto passam no AA", () => {
  const neutralCss = readProjectFile("styles/styles_neutral_look.css");
  const darkBlock = neutralCss.match(/:root\[data-theme="dark"\]\s*\{([\s\S]*?)\}/)[1];
  const baseCss = readProjectFile("styles/styles_base.css");
  const baseDark = parseTokens(baseCss.match(/:root\[data-theme="dark"\]\s*\{([\s\S]*?)\}/)[1]);
  const tokens = Object.assign({}, parseTokens(baseCss.match(/:root\s*\{([\s\S]*?)\}/)[1]), baseDark, parseTokens(darkBlock));
  for (const name of ["ink", "ink-soft", "paper", "card", "line", "page-bg", "notice-bg", "chip-closed-bg", "nav-active-bg"]) {
    const hex = tokens[name];
    const [red, green, blue] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
    assert.ok(blue - red <= 6 && blue - green <= 6, name + " " + hex + " puxa para o azul");
  }
  const failures = [];
  for (const [pairs, minimum] of [[TEXT_PAIRS, 4.5], [GRAPHIC_PAIRS, 3]]) {
    for (const [foreground, background] of pairs) {
      if (foreground === "sun" && background === "awning") { continue; } /* o babado amarelo no toldo some no visual neutro */
      const ratio = contrastRatio(tokens[foreground], tokens[background]);
      if (ratio < minimum) { failures.push(foreground + "/" + background + " " + ratio.toFixed(2)); }
    }
  }
  assert.deepEqual(failures, []);
  assert.ok(contrastRatio(tokens["on-awning"], tokens["awning"]) >= 4.5);
});
