"use strict";
/* One brand colour per shop, on its main button only (reference reels, 07/12: "two quiet colours make the background,
   the third makes the brand; put the third on the button and everyone presses it"). The shop's paint goes on the
   button that adds to the bag; everything else stays in the app's calm colours. A colour that cannot carry readable
   text (AA, 4.5:1) is refused and the app's own button stays. Same for every plan. Pure, no DOM. */

var STORE_ACCENT_MIN_CONTRAST = 4.5;
var STORE_ACCENT_LIGHT_INK = "#FFFFFF";
var STORE_ACCENT_DARK_INK = "#1B1838";

function readHexChannelLuminance(hexPair) {
  var channel = parseInt(hexPair, 16) / 255;
  return channel <= 0.03928 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
}

function calculateRelativeLuminance(hexColor) {
  if (!/^#[0-9A-Fa-f]{6}$/.test(String(hexColor))) { return null; }
  return 0.2126 * readHexChannelLuminance(hexColor.slice(1, 3)) + 0.7152 * readHexChannelLuminance(hexColor.slice(3, 5)) +
    0.0722 * readHexChannelLuminance(hexColor.slice(5, 7));
}

/* WCAG contrast ratio between two #RRGGBB colours, rounded to 2 decimals; null for a bad colour. */
function calculateContrastRatio(firstHex, secondHex) {
  var firstLuminance = calculateRelativeLuminance(firstHex);
  var secondLuminance = calculateRelativeLuminance(secondHex);
  if (firstLuminance === null || secondLuminance === null) { return null; }
  var lighter = Math.max(firstLuminance, secondLuminance);
  var darker = Math.min(firstLuminance, secondLuminance);
  return Math.round(((lighter + 0.05) / (darker + 0.05)) * 100) / 100;
}

/* The shop's button colours: its paint (or a colour it chose, storeAccent) with the ink that reads best on it. */
function resolveStoreAccentButton(business, paintPicker) {
  if (!business) { return { code: "ERROR_NO_BUSINESS" }; }
  var pickPaint = typeof paintPicker === "function" ? paintPicker : (typeof pickFacadePaintColor === "function" ? pickFacadePaintColor : null);
  var accentColor = business.storeAccent || (pickPaint ? pickPaint(business) : "");
  var lightContrast = calculateContrastRatio(accentColor, STORE_ACCENT_LIGHT_INK);
  var darkContrast = calculateContrastRatio(accentColor, STORE_ACCENT_DARK_INK);
  if (lightContrast === null) { return { code: "ERROR_INVALID_ACCENT_COLOR" }; }
  var useLightInk = lightContrast >= darkContrast;
  var bestContrast = useLightInk ? lightContrast : darkContrast;
  if (bestContrast < STORE_ACCENT_MIN_CONTRAST) { return { code: "ERROR_ACCENT_UNREADABLE", contrastRatio: bestContrast }; }
  return { code: "SUCCESS_ACCENT_RESOLVED", accentColor: accentColor, inkColor: useLightInk ? STORE_ACCENT_LIGHT_INK : STORE_ACCENT_DARK_INK, contrastRatio: bestContrast };
}

/* Inline style for the button; empty when the shop's colour is refused, so the app's own button shows. */
function buildStoreAccentStyle(business) {
  var accentView = resolveStoreAccentButton(business);
  if (accentView.code !== "SUCCESS_ACCENT_RESOLVED") { return ""; }
  return "--store-accent:" + accentView.accentColor + ";--on-store-accent:" + accentView.inkColor;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    STORE_ACCENT_MIN_CONTRAST: STORE_ACCENT_MIN_CONTRAST, calculateContrastRatio: calculateContrastRatio,
    resolveStoreAccentButton: resolveStoreAccentButton, buildStoreAccentStyle: buildStoreAccentStyle
  };
}
