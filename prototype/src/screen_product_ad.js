"use strict";
/* Draws a product's picture the way its shop dressed it (product_ad_logic.js): backdrop, colour, seal, caption,
   and the photo (framed on the backdrop, or filling it with "Minha foto inteira") or the emoji. */

function buildProductAdPictureHtml(adView, pictureSize) {
  if (!adView || adView.code !== "SUCCESS_AD_RESOLVED") { return '<span class="ad-picture ad-bg-store"><span class="ad-emoji" aria-hidden="true">🍽️</span></span>'; }
  var sizeName = pictureSize || "thumb";
  var classNames = "ad-picture ad-size-" + sizeName + " ad-bg-" + adView.backdrop + (adView.isDarkTone ? " ad-tone-dark" : "") +
    (adView.photoSrc ? " ad-has-photo ad-photo-" + adView.photoFit : "");
  var contentHtml = adView.photoSrc
    ? '<img class="ad-photo" src="' + escapeHtmlText(adView.photoSrc) + '" alt="" loading="lazy" decoding="async">'
    : '<span class="ad-emoji" aria-hidden="true">' + adView.productEmoji + "</span>";
  var badgeHtml = adView.badgeLabel ? '<span class="ad-badge">' + escapeHtmlText(adView.badgeLabel) + "</span>" : "";
  var captionHtml = adView.caption ? '<span class="ad-caption">' + escapeHtmlText(adView.caption) + "</span>" : "";
  return '<span class="' + classNames + '" style="--ad-tone:' + adView.toneHex + '">' + contentHtml + badgeHtml + captionHtml + "</span>";
}

/* Credit line under a page that shows photos (CC BY / BY-SA ask for the author's name). */
function buildPhotoCreditsHtml(business) {
  var credits = listShownPhotoCredits(business);
  if (credits.length === 0) { return ""; }
  return '<p class="photo-credits">Fotos de exemplo do Wikimedia Commons: ' + escapeHtmlText(credits.join(", ")) + ".</p>";
}
