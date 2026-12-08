"use strict";
/* Store hero on a computer (logic in store_hero_logic.js). The big photo cross-fades every few seconds and holds
   still under the mouse, with keyboard focus inside, in a hidden tab or with reduced motion. "Pedir" opens the same
   order sheet as the menu (it carries data-product-slug); a thumbnail only picks the photo. On a phone CSS hides it. */

function buildStoreHeroMediaHtml(business, openStatus, slides) {
  var slidesHtml = slides.map(function (slide, slideIndex) {
    var isCurrent = slideIndex === 0;
    var badgeHtml = slide.badgeLabel ? '<span class="store-hero-badge">' + escapeHtmlText(slide.badgeLabel) + "</span>" : "";
    var soldOutHtml = slide.soldOut ? '<span class="store-hero-badge store-hero-badge-soldout">esgotado hoje</span>' : "";
    return '<figure class="store-hero-slide' + (isCurrent ? " is-current" : "") + '" data-hero-slide="' + slideIndex + '"' + (isCurrent ? "" : ' aria-hidden="true"') + ">" +
      '<img src="' + escapeHtmlText(slide.photoSrc) + '" alt="' + escapeHtmlText(slide.productName) + '"' + (isCurrent ? "" : ' loading="lazy"') + ' decoding="async">' +
      '<figcaption class="store-hero-caption"><span class="store-hero-caption-text">' + badgeHtml + soldOutHtml +
      '<span class="store-hero-product">' + escapeHtmlText(slide.productName) + "</span>" +
      '<span class="store-hero-price">' + formatPriceCentsAsBRL(slide.priceCents) + "</span></span>" +
      '<button type="button" class="store-hero-order" data-product-slug="' + escapeHtmlText(slide.productSlug) + '"' + (isCurrent ? "" : ' tabindex="-1"') +
      (slide.soldOut ? ' aria-disabled="true"' : "") + ">Pedir</button></figcaption></figure>";
  }).join("");
  var thumbsHtml = slides.map(function (slide, slideIndex) {
    return '<button type="button" class="store-hero-thumb" data-hero-thumb="' + slideIndex + '" aria-pressed="' + (slideIndex === 0) + '" aria-label="Mostrar ' + escapeHtmlText(slide.productName) + '">' +
      '<img src="' + escapeHtmlText(slide.photoSrc) + '" alt="" loading="lazy" decoding="async"></button>';
  }).join("");
  return '<div class="store-hero-media" style="' + buildStoreColorStyle(business) + '" role="region" aria-roledescription="carrossel" aria-label="Fotos de ' + escapeHtmlText(business.businessName) + '">' +
    '<div class="store-hero-stage">' + slidesHtml +
    '<a class="back-button store-hero-back" href="#/categoria/' + business.categorySlug + '" aria-label="Voltar">←</a>' + buildDoorSignHtml(openStatus) + "</div>" +
    '<div class="store-hero-thumbs" role="group" aria-label="Escolher foto">' + thumbsHtml + "</div></div>";
}

/* Wraps the facade and the store head; with enough photos the computer layout swaps the facade for the photos. */
function buildStoreHeroHtml(business, openStatus, headHtml) {
  var slides = Array.isArray(business.menuSections) && isStoreHeroPlan(resolveMerchantPlan(business).planName) ? listStoreHeroSlides(business) : [];
  if (!shouldShowStoreHero(slides)) { return '<div class="store-hero">' + headHtml + "</div>"; }
  /* The effect is the merchant's pick from the gallery (store_effect_logic.js); "suave" is the cross-fade. */
  var effectName = typeof resolveStoreEffect === "function" ? resolveStoreEffect(business).effectName : "suave";
  return '<div class="store-hero store-hero-has-photos" data-store-effect="' + escapeHtmlText(effectName) + '">' + headHtml + buildStoreHeroMediaHtml(business, openStatus, slides) + "</div>";
}

function wireStoreHero(screenRootElement) {
  var mediaElement = screenRootElement.querySelector(".store-hero-media");
  if (!mediaElement) { return; }
  var slideElements = Array.prototype.slice.call(mediaElement.querySelectorAll("[data-hero-slide]"));
  var thumbButtons = Array.prototype.slice.call(mediaElement.querySelectorAll("[data-hero-thumb]"));
  var heroState = { slideCount: slideElements.length, currentIndex: 0, isPointerOver: false, hasFocusInside: false, isPageHidden: document.hidden, prefersReducedMotion: readPrefersReducedMotion() };
  var autoplayTimerId = null;

  function showSlide(targetIndex) {
    var leavingIndex = heroState.currentIndex;
    heroState.currentIndex = pickStoreHeroSlideIndex(targetIndex, heroState.slideCount, 0);
    /* Only the photo that just left stays under the next wipe (bug 07/12: quick clicks showed an older photo). */
    slideElements.forEach(function (slideElement, slideIndex) { slideElement.classList.toggle("is-leaving", slideIndex === leavingIndex && leavingIndex !== heroState.currentIndex); });
    slideElements.forEach(function (slideElement, slideIndex) {
      var isCurrent = slideIndex === heroState.currentIndex;
      slideElement.classList.toggle("is-current", isCurrent);
      if (isCurrent) { slideElement.removeAttribute("aria-hidden"); } else { slideElement.setAttribute("aria-hidden", "true"); }
      var orderButton = slideElement.querySelector(".store-hero-order");
      if (orderButton) { if (isCurrent) { orderButton.removeAttribute("tabindex"); } else { orderButton.setAttribute("tabindex", "-1"); } }
    });
    thumbButtons.forEach(function (thumbButton, thumbIndex) { thumbButton.setAttribute("aria-pressed", String(thumbIndex === heroState.currentIndex)); });
  }
  function refreshAutoplay() {
    window.clearTimeout(autoplayTimerId);
    autoplayTimerId = null;
    if (!shouldStoreHeroAutoplay(heroState) || !mediaElement.isConnected) { return; }
    autoplayTimerId = window.setTimeout(function () {
      /* In the phone layout the photos are hidden: keep the timer, change nothing until the window is wide again. */
      if (mediaElement.offsetParent !== null) { showSlide(pickStoreHeroSlideIndex(heroState.currentIndex, heroState.slideCount, 1)); }
      refreshAutoplay();
    }, STORE_HERO_AUTOPLAY_MS);
  }
  function setFlag(flagName, flagValue) { heroState[flagName] = flagValue; refreshAutoplay(); }
  function handleVisibilityChange() { setFlag("isPageHidden", document.hidden); }

  thumbButtons.forEach(function (thumbButton) {
    thumbButton.addEventListener("click", function () { showSlide(Number(thumbButton.getAttribute("data-hero-thumb"))); refreshAutoplay(); });
  });
  mediaElement.addEventListener("pointerenter", function () { setFlag("isPointerOver", true); });
  mediaElement.addEventListener("pointerleave", function () { setFlag("isPointerOver", false); });
  mediaElement.addEventListener("focusin", function () { setFlag("hasFocusInside", true); });
  mediaElement.addEventListener("focusout", function (focusEvent) { setFlag("hasFocusInside", mediaElement.contains(focusEvent.relatedTarget)); });
  mediaElement.addEventListener("keydown", function (keyEvent) {
    if (keyEvent.key !== "ArrowLeft" && keyEvent.key !== "ArrowRight") { return; }
    keyEvent.preventDefault();
    showSlide(pickStoreHeroSlideIndex(heroState.currentIndex, heroState.slideCount, keyEvent.key === "ArrowRight" ? 1 : -1));
  });
  document.addEventListener("visibilitychange", handleVisibilityChange);
  registerRouteCleanup(function () {
    window.clearTimeout(autoplayTimerId);
    document.removeEventListener("visibilitychange", handleVisibilityChange);
  });
  refreshAutoplay();
}
