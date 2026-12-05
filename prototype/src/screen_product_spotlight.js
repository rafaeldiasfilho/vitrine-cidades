"use strict";
/* Product spotlight: tapping a product's picture (menu row, Trevo's lanche do dia, Dona Cida's shelf) opens it big.
   Unlike the sushi plate that flies out, here the screen goes dark in a circle from where you tapped, a light beam
   falls on the product, it rises onto a lit floor in the store's paint and flashes as the light hits it; drag to turn it.
   Back button, Esc, ✕ and the backdrop close it. With reduced motion it simply appears. */

var SPOTLIGHT_OPEN_GUARD_SELECTOR = ".product-spotlight, .dish-dialog, .sheet-overlay";

/* With a photo (Plus and Pro) the product rises as the shop dressed it; otherwise the big emoji, as before. */
function buildSpotlightPictureHtml(business, menuProduct) {
  var adView = resolveProductAd(business, menuProduct);
  if (!adView.photoSrc) { return '<span class="spotlight-emoji">' + (menuProduct.productEmoji || "🍽️") + "</span>"; }
  return '<span class="spotlight-emoji spotlight-photo ad-frame-' + adView.frame + '">' + buildProductAdPictureHtml(adView, "stage") + "</span>";
}

function openProductSpotlight(business, menuProduct, originElement, onOrder) {
  if (!menuProduct || document.querySelector(SPOTLIGHT_OPEN_GUARD_SELECTOR)) { return; } /* a double tap opens one view */
  var prefersReducedMotion = readPrefersReducedMotion();
  var originBox = originElement && originElement.isConnected ? originElement.getBoundingClientRect() : null;
  var revealOrigin = buildSpotlightRevealOrigin(originBox, window.innerWidth, window.innerHeight);
  var orderButton = describeSpotlightOrderButton(menuProduct);
  var spotlightElement = document.createElement("div");
  spotlightElement.className = "product-spotlight";
  spotlightElement.setAttribute("role", "dialog");
  spotlightElement.setAttribute("aria-modal", "true");
  spotlightElement.setAttribute("aria-labelledby", "spotlight-title");
  spotlightElement.setAttribute("style", buildStoreColorStyle(business) + ";--spot-x:" + revealOrigin.xPercent + "%;--spot-y:" + revealOrigin.yPercent + "%");
  spotlightElement.innerHTML = '<div class="spotlight-backdrop"></div>' +
    '<div class="spotlight-beam" aria-hidden="true"></div>' +
    '<button type="button" class="spotlight-close">Fechar <span aria-hidden="true">✕</span></button>' +
    '<div class="spotlight-stage" aria-hidden="true"><span class="spotlight-floor"></span>' +
    '<span class="spotlight-item">' + buildSpotlightPictureHtml(business, menuProduct) + "</span></div>" +
    '<p class="spotlight-hint" aria-hidden="true">Arraste para girar</p>' +
    '<div class="spotlight-card">' +
    '<h2 class="spotlight-title" id="spotlight-title">' + escapeHtmlText(menuProduct.productName) + "</h2>" +
    (menuProduct.productDescription ? '<p class="spotlight-description">' + escapeHtmlText(menuProduct.productDescription) + "</p>" : "") +
    '<div class="spotlight-buy"><span class="price-tag">' + formatPriceCentsAsBRL(menuProduct.priceCents) + "</span>" +
    '<button type="button" class="primary-button spotlight-order"' + (orderButton.isDisabled ? " disabled" : "") + ">" + orderButton.buttonLabel + "</button></div></div>";
  var previouslyFocusedElement = document.activeElement;
  document.body.appendChild(spotlightElement);
  document.body.classList.add("sheet-open");
  var isClosing = false;
  var openedAtMs = Date.now();
  var historyEntry = attachModalHistoryEntry(function () { isClosing = true; removeSpotlight(); });
  window.requestAnimationFrame(function () { spotlightElement.classList.add("is-shown"); });

  /* Drag to turn: the product follows the finger and springs back when let go. */
  var stageElement = spotlightElement.querySelector(".spotlight-stage");
  var itemElement = spotlightElement.querySelector(".spotlight-item");
  var dragStart = null;
  function setTilt(rotateX, rotateY) {
    itemElement.style.setProperty("--tilt-x", rotateX + "deg");
    itemElement.style.setProperty("--tilt-y", rotateY + "deg");
    /* The light stays put while the product turns, so its shadow and the beam slide the other way. */
    spotlightElement.style.setProperty("--light-shift", (-rotateY * 2.4).toFixed(1) + "px");
  }
  if (!prefersReducedMotion) {
    stageElement.addEventListener("pointerdown", function (pointerEvent) {
      dragStart = { x: pointerEvent.clientX, y: pointerEvent.clientY, size: stageElement.getBoundingClientRect().width };
      spotlightElement.classList.add("is-turning");
      if (stageElement.setPointerCapture) { try { stageElement.setPointerCapture(pointerEvent.pointerId); } catch (captureError) { /* not captured: still works */ } }
    });
    stageElement.addEventListener("pointermove", function (pointerEvent) {
      if (!dragStart) { return; }
      var tilt = computeSpotlightTilt(pointerEvent.clientX - dragStart.x, pointerEvent.clientY - dragStart.y, dragStart.size);
      setTilt(tilt.rotateX, tilt.rotateY);
    });
    function endDrag() {
      if (!dragStart) { return; }
      dragStart = null;
      spotlightElement.classList.remove("is-turning");
      setTilt(0, 0);
    }
    stageElement.addEventListener("pointerup", endDrag);
    stageElement.addEventListener("pointercancel", endDrag);
  }

  function removeSpotlight() {
    document.removeEventListener("keydown", handleKeydown);
    window.removeEventListener("hashchange", closeAtOnce);
    spotlightElement.remove();
    if (!document.querySelector(SPOTLIGHT_OPEN_GUARD_SELECTOR)) { document.body.classList.remove("sheet-open"); }
  }
  function dismissSpotlight(afterClose) {
    if (isClosing) { return; }
    isClosing = true;
    function finishClose() {
      removeSpotlight();
      if (typeof afterClose === "function") { historyEntry.release(afterClose); return; }
      historyEntry.release();
      if (previouslyFocusedElement && typeof previouslyFocusedElement.focus === "function" && document.body.contains(previouslyFocusedElement)) { previouslyFocusedElement.focus({ preventScroll: true }); }
    }
    if (prefersReducedMotion || afterClose) { finishClose(); return; }
    spotlightElement.classList.remove("is-shown");
    spotlightElement.classList.add("is-closing");
    window.setTimeout(finishClose, 320);
  }
  function closeAtOnce() { isClosing = true; historyEntry.drop(); removeSpotlight(); }
  function handleKeydown(keyEvent) {
    if (keyEvent.key === "Escape") { keyEvent.preventDefault(); dismissSpotlight(); return; }
    if (keyEvent.key !== "Tab") { return; }
    var focusableElements = Array.prototype.slice.call(spotlightElement.querySelectorAll("button:not([disabled])"));
    var targetIndex = pickFocusTrapTargetIndex(focusableElements.length, focusableElements.indexOf(document.activeElement), keyEvent.shiftKey);
    if (targetIndex < 0) { return; }
    keyEvent.preventDefault();
    focusableElements[targetIndex].focus();
  }
  document.addEventListener("keydown", handleKeydown);
  window.addEventListener("hashchange", closeAtOnce);
  spotlightElement.querySelector(".spotlight-backdrop").addEventListener("click", function () {
    if (!isBackdropTapTooSoon(openedAtMs, Date.now())) { dismissSpotlight(); }
  });
  spotlightElement.querySelector(".spotlight-close").addEventListener("click", function () { dismissSpotlight(); });
  spotlightElement.querySelector(".spotlight-close").focus({ preventScroll: true });
  spotlightElement.querySelector(".spotlight-order").addEventListener("click", function () {
    if (isClosing || orderButton.isDisabled) { return; }
    dismissSpotlight(function () {
      if (typeof onOrder === "function") { onOrder(); return; }
      openProductSheet(business, menuProduct);
    });
  });
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { openProductSpotlight: openProductSpotlight, SPOTLIGHT_OPEN_GUARD_SELECTOR: SPOTLIGHT_OPEN_GUARD_SELECTOR };
}
