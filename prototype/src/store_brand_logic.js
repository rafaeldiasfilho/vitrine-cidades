"use strict";
/* Store brand (2026-12-05/06): each shop opens with its own identity instead of the town's striped awning, like a real
   app where every restaurant has its banner, logo, letters and colours. A brand is a theme (the drawing of the cover)
   plus the shop's own words. Every plan has one (owner, 06/12: "deixar único de cada estabelecimento"):
   Grátis = light cover (theme colours, letters and mark, no pattern, photo or motion), Plus = the full drawing
   (custom_accent_theme), Pro = drawing + motion (rich_motion). A shop with no brand gets the "simples" theme. Pure, no DOM. */

var STORE_BRAND_THEMES = {
  /* Burger joint at night: chalkboard dark, mustard letters with a ketchup shadow, diner checks along the bottom. */
  chapa: { themeLabel: "Chapa", fontFamily: "Anton", wordmarkCase: "upper" },
  /* Japanese counter: rice-paper white, a noren curtain at the top, thin serif letters and a red stamp. */
  noren: { themeLabel: "Noren", fontFamily: "Shippori Mincho", wordmarkCase: "as-is" },
  /* Home bakery: pink gingham tablecloth, a lace doily in the middle, handwritten letters. */
  doceria: { themeLabel: "Doceria", fontFamily: "Pacifico", wordmarkCase: "as-is" },
  /* Ice cream parlour: mint, a melting drip along the bottom, round soft letters and sprinkles. */
  gelato: { themeLabel: "Sorveteria", fontFamily: "Fredoka", wordmarkCase: "as-is" },
  /* Old town pharmacy: deep green, a gold frame, classic serif letters, the cross as mark. */
  botica: { themeLabel: "Botica", fontFamily: "DM Serif Display", wordmarkCase: "as-is" },
  /* Modern drugstore: light blue, soft circles, clean geometric letters, a capsule as mark. */
  clinica: { themeLabel: "Clínica", fontFamily: "Outfit", wordmarkCase: "as-is" },
  /* Shop on the square: lilac with quaresmeira blossoms, italic serif letters. */
  praca: { themeLabel: "Praça", fontFamily: "Fraunces", wordmarkCase: "as-is" },
  /* Fallback for a shop that did not choose: its own colour, name and emoji, nothing else. */
  simples: { themeLabel: "Simples", fontFamily: "Bricolage Grotesque", wordmarkCase: "as-is" }
};

var STORE_BRAND_TAGLINE_MAX_CHARS = 48;
var STORE_BRAND_WORDMARK_MAX_CHARS = 28;
var STORE_BRAND_MARK_MAX_CHARS = 3;

function trimBrandText(rawText, maxChars) {
  var cleanText = String(rawText === undefined || rawText === null ? "" : rawText).replace(/\s+/g, " ").trim();
  return cleanText.length > maxChars ? cleanText.slice(0, maxChars - 1).trim() + "…" : cleanText;
}

function isBrandFeatureOn(business, featureName) {
  return typeof isMerchantFeatureEnabled === "function" && isMerchantFeatureEnabled(business, featureName);
}

/* What the cover shows: theme, the big name (the shop may shorten it), a short line, the logo mark and how rich the
   cover is for the plan. A shop with no brand or an unknown theme gets "simples"; only a missing shop is an error. */
function resolveStoreBrand(business) {
  if (!business) { return { code: "ERROR_NO_BUSINESS" }; }
  var storeBrand = business.storeBrand || {};
  var themeName = STORE_BRAND_THEMES[storeBrand.theme] ? storeBrand.theme : "simples";
  var themeSettings = STORE_BRAND_THEMES[themeName];
  var wordmark = trimBrandText(storeBrand.wordmark || business.businessName, STORE_BRAND_WORDMARK_MAX_CHARS);
  if (!wordmark) { return { code: "ERROR_NO_BUSINESS" }; }
  var isFullCover = isBrandFeatureOn(business, "custom_accent_theme");
  return {
    code: "SUCCESS_BRAND_RESOLVED",
    theme: themeName,
    themeLabel: themeSettings.themeLabel,
    coverLevel: isFullCover ? "full" : "light",
    wordmark: themeSettings.wordmarkCase === "upper" ? wordmark.toLocaleUpperCase("pt-BR") : wordmark,
    kicker: trimBrandText(storeBrand.kicker, STORE_BRAND_TAGLINE_MAX_CHARS),
    tagline: trimBrandText(storeBrand.tagline || business.shortDescription, STORE_BRAND_TAGLINE_MAX_CHARS),
    mark: trimBrandText(storeBrand.mark || business.coverEmoji, STORE_BRAND_MARK_MAX_CHARS),
    hasMotion: isFullCover && isBrandFeatureOn(business, "rich_motion")
  };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    STORE_BRAND_THEMES: STORE_BRAND_THEMES, STORE_BRAND_TAGLINE_MAX_CHARS: STORE_BRAND_TAGLINE_MAX_CHARS,
    STORE_BRAND_WORDMARK_MAX_CHARS: STORE_BRAND_WORDMARK_MAX_CHARS, resolveStoreBrand: resolveStoreBrand
  };
}
