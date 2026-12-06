"use strict";
/* Store brand cover (logic in store_brand_logic.js). Replaces the striped facade on every shop: one drawing per theme,
   the shop's letters, its logo mark and a small open/closed tag. Pieces marked brand-art-rich are the extras of the full
   cover (Plus/Pro); the light cover (Grátis) keeps only the theme's colours and its one signature element.
   The cover is decoration: the real name stays in the h1 below, so screen readers hear it once. */

var STORE_BRAND_ICONS = {
  clover: '<svg viewBox="0 0 48 48" aria-hidden="true"><g fill="currentColor" stroke="#C8281E" stroke-width="2.4">' +
    '<path d="M24 23C19 23 13 19 13 14a5 5 0 0 1 11-1 5 5 0 0 1 0 0Z"/><path d="M24 23c0-5 4-11 9-11a5 5 0 0 1 1 11 5 5 0 0 1-10 0Z"/>' +
    '<path d="M24 23c5 0 11 4 11 9a5 5 0 0 1-11 1Z"/><path d="M24 23c0 5-4 11-9 11a5 5 0 0 1-1-11Z"/></g>' +
    '<path d="M25 25c3 5 4 10 8 15" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>',
  heart: '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="currentColor" d="M24 41S7 30.5 7 18.5A9.5 9.5 0 0 1 24 13a9.5 9.5 0 0 1 17 5.5C41 30.5 24 41 24 41Z"/></svg>',
  petal: '<svg viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M10 1c3 3 5 6 5 9a5 5 0 0 1-10 0c0-3 2-6 5-9Z"/></svg>',
  cone: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M15 22h18L24 44Z" fill="#E7B36A" stroke="#9A6A2C" stroke-width="2" stroke-linejoin="round"/>' +
    '<path d="M18 27l9 6M21 24l9 6M26 24l-8 7" stroke="#9A6A2C" stroke-width="1.4"/>' +
    '<circle cx="24" cy="15" r="9" fill="#F7A8C4"/><circle cx="17" cy="20" r="5.5" fill="#F7A8C4"/><circle cx="31" cy="20" r="5.5" fill="#F7A8C4"/></svg>',
  cross: '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="currentColor" d="M19 8h10v11h11v10H29v11H19V29H8V19h11Z"/></svg>',
  capsule: '<svg viewBox="0 0 48 48" aria-hidden="true"><g transform="rotate(-40 24 24)"><rect x="8" y="16" width="32" height="16" rx="8" fill="#FFFFFF"/>' +
    '<path d="M24 16h8a8 8 0 0 1 0 16h-8Z" fill="#7FB0F0"/></g></svg>',
  blossom: '<svg viewBox="0 0 40 40" aria-hidden="true"><g fill="currentColor"><circle cx="20" cy="10" r="7"/><circle cx="29.5" cy="17" r="7"/>' +
    '<circle cx="26" cy="28" r="7"/><circle cx="14" cy="28" r="7"/><circle cx="10.5" cy="17" r="7"/></g><circle cx="20" cy="20" r="4" fill="#F6D36B"/></svg>'
};

function buildStoreBrandStatusHtml(openStatus) {
  var signContent = buildDoorSignContent(openStatus);
  return '<p class="brand-status brand-status-' + signContent.signVariant + '"><span class="brand-status-title">' + escapeHtmlText(signContent.signTitle) + "</span>" +
    (signContent.signDetail ? '<span class="brand-status-detail">' + escapeHtmlText(signContent.signDetail) + "</span>" : "") + "</p>";
}

/* Photo on the cover only on the full cover, when the plan lets the shop show photos and the file is one of its own. */
function pickStoreBrandPhotoSrc(business, brandView) {
  var photoSrc = business.storeBrand && business.storeBrand.coverPhoto;
  if (brandView.coverLevel !== "full") { return ""; }
  if (typeof photoSrc !== "string" || !/^assets\/products\/[a-z0-9-]+\.(jpg|png|webp)$/.test(photoSrc)) { return ""; }
  if (typeof isMerchantFeatureEnabled === "function" && !isMerchantFeatureEnabled(business, "product_photos")) { return ""; }
  return photoSrc;
}

function repeatBrandPieces(pieceCount, buildPiece) {
  var piecesHtml = "";
  for (var pieceIndex = 0; pieceIndex < pieceCount; pieceIndex += 1) { piecesHtml += buildPiece(pieceIndex); }
  return piecesHtml;
}

function buildStoreBrandArtHtml(business, brandView) {
  var themeName = brandView.theme;
  if (themeName === "chapa") {
    var photoSrc = pickStoreBrandPhotoSrc(business, brandView);
    return '<span class="brand-chapa-glow brand-art-rich"></span>' +
      (photoSrc ? '<span class="brand-chapa-photo"><img src="' + escapeHtmlText(photoSrc) + '" alt="" decoding="async"></span>' +
        (brandView.hasMotion ? '<span class="brand-chapa-steam"><i></i><i></i><i></i></span>' : "") : "") +
      '<span class="brand-chapa-checks"></span>';
  }
  if (themeName === "noren") {
    return '<span class="brand-noren-curtain"><i></i><i></i><i><b>' + escapeHtmlText(brandView.mark) + "</b></i><i></i></span>" +
      '<span class="brand-noren-petals brand-art-rich">' + repeatBrandPieces(6, function (petalIndex) {
        return '<i class="brand-noren-petal brand-noren-petal-' + petalIndex + '">' + STORE_BRAND_ICONS.petal + "</i>";
      }) + "</span>" + '<span class="brand-noren-waves brand-art-rich"></span>';
  }
  if (themeName === "doceria") { return '<span class="brand-doceria-sprinkles brand-art-rich"></span><span class="brand-doceria-lace"></span>'; }
  if (themeName === "gelato") { return '<span class="brand-gelato-sprinkles brand-art-rich"></span><span class="brand-gelato-drip"></span>'; }
  if (themeName === "botica") { return '<span class="brand-botica-frame"><i class="brand-art-rich"></i><i class="brand-art-rich"></i><i class="brand-art-rich"></i><i class="brand-art-rich"></i></span>'; }
  if (themeName === "clinica") { return '<span class="brand-clinica-circles brand-art-rich"><i></i><i></i><i></i></span><span class="brand-clinica-line"></span>'; }
  if (themeName === "praca") {
    return '<span class="brand-praca-blossoms brand-art-rich">' + repeatBrandPieces(7, function (blossomIndex) {
      return '<i class="brand-praca-blossom brand-praca-blossom-' + blossomIndex + '">' + STORE_BRAND_ICONS.blossom + "</i>";
    }) + '</span><span class="brand-praca-ground"></span>';
  }
  return "";
}

function buildStoreBrandLogoHtml(brandView) {
  var iconByTheme = { chapa: "clover", doceria: "heart", gelato: "cone", botica: "cross", clinica: "capsule", praca: "blossom" };
  var iconName = iconByTheme[brandView.theme];
  var logoContent = iconName ? STORE_BRAND_ICONS[iconName] : escapeHtmlText(brandView.mark);
  return '<span class="brand-logo brand-logo-' + brandView.theme + '">' + logoContent + "</span>";
}

function buildStoreBrandCoverHtml(business, openStatus, brandView) {
  var coverClassNames = "brand-cover brand-cover-" + brandView.theme + " brand-cover-" + brandView.coverLevel + (brandView.hasMotion ? " brand-cover-motion" : "");
  /* "simples" paints the shop's own two colours; every other theme has fixed colours of its own. */
  var coverStyle = brandView.theme === "simples" ? ' style="' + buildStoreColorStyle(business) + '"' : "";
  return '<div class="' + coverClassNames + '"' + coverStyle + ">" +
    '<div class="brand-cover-art" aria-hidden="true">' + buildStoreBrandArtHtml(business, brandView) + "</div>" +
    '<a class="back-button brand-cover-back" href="#/categoria/' + business.categorySlug + '" aria-label="Voltar">←</a>' +
    buildStoreBrandStatusHtml(openStatus) +
    '<div class="brand-cover-sign" aria-hidden="true">' + buildStoreBrandLogoHtml(brandView) +
    '<span class="brand-cover-words">' +
    (brandView.kicker ? '<span class="brand-kicker">' + escapeHtmlText(brandView.kicker) + "</span>" : "") +
    '<span class="brand-wordmark">' + escapeHtmlText(brandView.wordmark) + "</span>" +
    (brandView.tagline ? '<span class="brand-tagline">' + escapeHtmlText(brandView.tagline) + "</span>" : "") +
    "</span></div></div>";
}

/* Store cards on the home and category lists: a thin strip in the brand's colours where the awning used to be. */
function buildStoreBrandStripHtml(business) {
  var brandView = resolveStoreBrand(business);
  var themeName = brandView.code === "SUCCESS_BRAND_RESOLVED" ? brandView.theme : "simples";
  return '<span class="brand-strip brand-strip-' + themeName + '" aria-hidden="true"></span>';
}
