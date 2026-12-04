"use strict";
/* Product spotlight ("holofote"): the big view a product opens in. The stage goes dark from the spot the person
   tapped, a light falls on the product and they can drag to turn it. Pure, no DOM. */

var SPOTLIGHT_MAX_TILT_DEGREES = 22;

/* Where the dark reveal starts: the centre of the tapped element, in percent of the screen (centre if unknown). */
function buildSpotlightRevealOrigin(tapBox, viewportWidth, viewportHeight) {
  if (!tapBox || !(viewportWidth > 0) || !(viewportHeight > 0) || !(tapBox.width >= 0) || !(tapBox.height >= 0)) {
    return { xPercent: 50, yPercent: 50 };
  }
  var centerX = tapBox.left + tapBox.width / 2;
  var centerY = tapBox.top + tapBox.height / 2;
  function toPercent(value, total) { return Math.round(Math.max(0, Math.min(100, (value / total) * 100))); }
  return { xPercent: toPercent(centerX, viewportWidth), yPercent: toPercent(centerY, viewportHeight) };
}

/* How far the product turns while a finger drags: dragX/dragY in px from where the drag began, stageSize in px.
   A drag across half the stage turns it all the way; it never passes maxDegrees. */
function computeSpotlightTilt(dragX, dragY, stageSize, maxDegrees) {
  var limit = maxDegrees > 0 ? maxDegrees : SPOTLIGHT_MAX_TILT_DEGREES;
  if (!(stageSize > 0)) { return { rotateX: 0, rotateY: 0 }; }
  function clamp(value) { return Math.max(-limit, Math.min(limit, value)); }
  var reach = stageSize / 2;
  var rotateY = clamp(((Number(dragX) || 0) / reach) * limit);
  var rotateX = clamp((-(Number(dragY) || 0) / reach) * limit);
  return { rotateX: Math.round(rotateX * 10) / 10 || 0, rotateY: Math.round(rotateY * 10) / 10 || 0 };
}

/* The button under the product: sold-out products can be looked at but not ordered. */
function describeSpotlightOrderButton(menuProduct) {
  if (!menuProduct) { return { buttonLabel: "Indisponível", isDisabled: true }; }
  if (menuProduct.soldOut === true) { return { buttonLabel: "Esgotado hoje", isDisabled: true }; }
  return { buttonLabel: "Pedir este", isDisabled: false };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    SPOTLIGHT_MAX_TILT_DEGREES: SPOTLIGHT_MAX_TILT_DEGREES, buildSpotlightRevealOrigin: buildSpotlightRevealOrigin,
    computeSpotlightTilt: computeSpotlightTilt, describeSpotlightOrderButton: describeSpotlightOrderButton
  };
}
