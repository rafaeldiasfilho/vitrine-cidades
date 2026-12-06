"use strict";
/* Store hero on a computer (2026-12-05): a shop with photos opens with its own pictures instead of the painted facade.
   Name, facts and buttons on the left, one big photo on the right that changes by itself, a strip of thumbnails below
   that picks the photo (structure adapted from the shadcn-studio hero 41 prompt in the vault: one timer, synced pieces;
   no customer quotes, the app has no real reviews). Only photos the plan lets the shop show. Pure, no DOM. */

var STORE_HERO_MIN_PHOTOS = 2; /* one photo is not a carousel: the facade stays */
var STORE_HERO_MAX_SLIDES = 6;
var STORE_HERO_AUTOPLAY_MS = 4500;

/* Products whose photo the shop may show, "mais pedido" first, then the menu order; sold out ones go last. */
function listStoreHeroSlides(business) {
  if (!business || !Array.isArray(business.menuSections) || typeof resolveProductAd !== "function") { return []; }
  var candidates = [];
  business.menuSections.forEach(function (menuSection) {
    (Array.isArray(menuSection.products) ? menuSection.products : []).forEach(function (menuProduct) {
      var adView = resolveProductAd(business, menuProduct);
      if (adView.code !== "SUCCESS_AD_RESOLVED" || !adView.photoSrc) { return; }
      candidates.push({
        productSlug: menuProduct.productSlug,
        productName: String(menuProduct.productName || ""),
        priceCents: menuProduct.priceCents,
        photoSrc: adView.photoSrc,
        badgeLabel: adView.badgeLabel,
        soldOut: Boolean(menuProduct.soldOut),
        rank: (menuProduct.soldOut ? 2 : 0) + (adView.badge === "mais-pedido" ? 0 : 1),
        order: candidates.length
      });
    });
  });
  candidates.sort(function (left, right) { return left.rank - right.rank || left.order - right.order; });
  return candidates.slice(0, STORE_HERO_MAX_SLIDES).map(function (slide) {
    return { productSlug: slide.productSlug, productName: slide.productName, priceCents: slide.priceCents, photoSrc: slide.photoSrc, badgeLabel: slide.badgeLabel, soldOut: slide.soldOut };
  });
}

function shouldShowStoreHero(slides) {
  return Array.isArray(slides) && slides.length >= STORE_HERO_MIN_PHOTOS;
}

/* The photo cover is a Pro thing (Rafael, 2026-12-05: the plans must look clearly apart). Plus keeps the painted facade. */
function isStoreHeroPlan(planName) {
  return planName === "pro";
}

/* Next slide on a ring: step +1 or -1 from the current one; bad input lands on the first slide. */
function pickStoreHeroSlideIndex(currentIndex, slideCount, step) {
  if (!(slideCount > 0) || !Number.isInteger(slideCount)) { return 0; }
  var safeCurrent = Number.isInteger(currentIndex) ? currentIndex : 0;
  var safeStep = Number.isInteger(step) ? step : 0;
  return ((safeCurrent + safeStep) % slideCount + slideCount) % slideCount;
}

/* The photo changes by itself only when nothing asks it to hold still. */
function shouldStoreHeroAutoplay(state) {
  if (!state) { return false; }
  return state.slideCount >= STORE_HERO_MIN_PHOTOS && !state.prefersReducedMotion && !state.isPointerOver && !state.hasFocusInside && !state.isPageHidden;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    STORE_HERO_MIN_PHOTOS: STORE_HERO_MIN_PHOTOS, STORE_HERO_MAX_SLIDES: STORE_HERO_MAX_SLIDES, STORE_HERO_AUTOPLAY_MS: STORE_HERO_AUTOPLAY_MS,
    listStoreHeroSlides: listStoreHeroSlides, shouldShowStoreHero: shouldShowStoreHero, isStoreHeroPlan: isStoreHeroPlan,
    pickStoreHeroSlideIndex: pickStoreHeroSlideIndex, shouldStoreHeroAutoplay: shouldStoreHeroAutoplay
  };
}
