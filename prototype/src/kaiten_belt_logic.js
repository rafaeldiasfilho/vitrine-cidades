"use strict";
/* Sushi belt (kaiten) for the Pro showcase: plate tiers by price and the belt geometry. Pure, no DOM.
   Adapted from the owner's "sushi conveyor menu" UI prompt (vault 04-References/prompts/carousels):
   a stadium-shaped loop, front lane running right to left, back lane shrunk and foreshortened. */

/* Kaiten plates are colour-coded by price. Upper bounds in cents (exclusive); the last tier has no bound. */
var KAITEN_PLATE_TIERS = [
  { plateTier: 1, maxPriceCents: 1500, plateColor: "#2E7D4F", plateName: "verde" },
  { plateTier: 2, maxPriceCents: 2500, plateColor: "#2B4A96", plateName: "azul" },
  { plateTier: 3, maxPriceCents: 3500, plateColor: "#B23A1D", plateName: "vermelho" },
  { plateTier: 4, maxPriceCents: 5000, plateColor: "#9A6B12", plateName: "dourado" },
  { plateTier: 5, maxPriceCents: null, plateColor: "#1F1F1F", plateName: "preto" }
];
var KAITEN_TILT = 0.48;          /* how much the depth axis is squashed on screen */
var KAITEN_BACK_SCALE = 0.7;     /* plates on the back lane are this size */
var KAITEN_PLATE_SPACING = 1.32; /* belt length per plate, in plate diameters */
var KAITEN_CURVE = 0.95;         /* curve radius, in plate diameters */
var KAITEN_BAND = 1.18;          /* belt width, in plate diameters */

function pickKaitenPlateTier(priceCents) {
  if (!Number.isInteger(priceCents) || priceCents < 0) { return { code: "ERROR_INVALID_PRICE", plateTier: KAITEN_PLATE_TIERS[0] }; }
  var foundTier = KAITEN_PLATE_TIERS.filter(function (plateTier) {
    return plateTier.maxPriceCents === null || priceCents < plateTier.maxPriceCents;
  })[0];
  return { code: "SUCCESS_TIER_PICKED", plateTier: foundTier };
}

/* Products marked inShowcase go round on the belt; sold-out ones stay in the kitchen. */
function listKaitenBeltDishes(business) {
  var beltDishes = [];
  ((business && business.menuSections) || []).forEach(function (menuSection) {
    (menuSection.products || []).forEach(function (menuProduct) {
      if (menuProduct.inShowcase !== true || menuProduct.soldOut === true) { return; }
      beltDishes.push({ menuProduct: menuProduct, plateTier: pickKaitenPlateTier(menuProduct.priceCents).plateTier });
    });
  });
  return beltDishes;
}

/* One legend entry per tier that appears on the belt, with its price range ("até R$ 14,99" style left to the screen). */
function buildKaitenLegend(beltDishes) {
  var usedTiers = {};
  (beltDishes || []).forEach(function (beltDish) { usedTiers[beltDish.plateTier.plateTier] = true; });
  return KAITEN_PLATE_TIERS.filter(function (plateTier) { return usedTiers[plateTier.plateTier]; }).map(function (plateTier) {
    var tierIndex = KAITEN_PLATE_TIERS.indexOf(plateTier);
    var minPriceCents = tierIndex === 0 ? 0 : KAITEN_PLATE_TIERS[tierIndex - 1].maxPriceCents;
    return { plateTier: plateTier.plateTier, plateColor: plateTier.plateColor, plateName: plateTier.plateName,
      minPriceCents: minPriceCents, maxPriceCents: plateTier.maxPriceCents };
  });
}

/* Point on the loop at arc length u: front lane (z = +r) right to left, then the left curve, back lane, right curve. */
function walkKaitenLoop(geometry, arcLength) {
  var straight = geometry.straightLength;
  var radius = geometry.curveRadius;
  var position = ((arcLength % geometry.loopLength) + geometry.loopLength) % geometry.loopLength;
  if (position < straight) { return { x: straight / 2 - position, z: radius, nx: 0, nz: 1 }; }
  position -= straight;
  var curveLength = Math.PI * radius;
  if (position < curveLength) {
    var leftAngle = position / radius;
    return { x: -straight / 2 - radius * Math.sin(leftAngle), z: radius * Math.cos(leftAngle), nx: -Math.sin(leftAngle), nz: Math.cos(leftAngle) };
  }
  position -= curveLength;
  if (position < straight) { return { x: -straight / 2 + position, z: -radius, nx: 0, nz: -1 }; }
  position -= straight;
  var rightAngle = Math.min(Math.PI, position / radius);
  return { x: straight / 2 + radius * Math.sin(rightAngle), z: -radius * Math.cos(rightAngle), nx: Math.sin(rightAngle), nz: -Math.cos(rightAngle) };
}

/* Perspective-ish projection: the back lane shrinks to KAITEN_BACK_SCALE, depth is squashed by KAITEN_TILT. */
function projectKaitenPoint(geometry, x, z) {
  var depthScale = geometry.scaleA + geometry.scaleB * z;
  return { x: geometry.centerX + x * depthScale, y: geometry.middleY + KAITEN_TILT * (geometry.scaleA * z + (geometry.scaleB * z * z) / 2), scale: depthScale };
}

function buildRawKaitenGeometry(plateCount, plateDiameter) {
  var safeCount = Math.max(1, plateCount);
  var loopLength = safeCount * KAITEN_PLATE_SPACING * plateDiameter;
  var curveRadius = Math.min(KAITEN_CURVE * plateDiameter, loopLength / (2 * Math.PI));
  return {
    plateCount: safeCount, plateDiameter: plateDiameter, loopLength: loopLength, curveRadius: curveRadius,
    straightLength: Math.max(0, (loopLength - 2 * Math.PI * curveRadius) / 2), platePitch: loopLength / safeCount,
    beltBand: KAITEN_BAND * plateDiameter, scaleA: (1 + KAITEN_BACK_SCALE) / 2, scaleB: (1 - KAITEN_BACK_SCALE) / (2 * curveRadius),
    centerX: 0, middleY: 0, width: 0, height: 0
  };
}

/* Fits the belt to the stage width: picks the plate size so the loop and its rim span the width, then sets the height. */
function computeKaitenBeltGeometry(stageWidth, plateCount) {
  if (!(stageWidth > 0) || !Number.isInteger(plateCount) || plateCount < 1) { return { code: "ERROR_INVALID_BELT_SIZE" }; }
  var unitGeometry = buildRawKaitenGeometry(plateCount, 1);
  var halfSpanUnits = unitGeometry.straightLength / 2 + unitGeometry.curveRadius + unitGeometry.beltBand / 2;
  var plateDiameter = Math.min(84, (stageWidth - 12) / (2 * halfSpanUnits));
  var geometry = buildRawKaitenGeometry(plateCount, plateDiameter);
  geometry.width = stageWidth;
  geometry.centerX = stageWidth / 2;
  var topY = Infinity;
  var bottomY = -Infinity;
  for (var sampleIndex = 0; sampleIndex < 120; sampleIndex++) {
    var loopPoint = walkKaitenLoop(geometry, (sampleIndex / 120) * geometry.loopLength);
    var outerRim = projectKaitenPoint(geometry, loopPoint.x + loopPoint.nx * geometry.beltBand / 2, loopPoint.z + loopPoint.nz * geometry.beltBand / 2);
    var platePoint = projectKaitenPoint(geometry, loopPoint.x, loopPoint.z);
    topY = Math.min(topY, outerRim.y, platePoint.y - platePoint.scale * plateDiameter * 0.95);
    bottomY = Math.max(bottomY, outerRim.y + plateDiameter * 0.12, platePoint.y + platePoint.scale * plateDiameter * 0.3);
  }
  geometry.middleY = Math.ceil(-topY) + 4;
  geometry.height = Math.ceil(bottomY - topY) + 8;
  return { code: "SUCCESS_GEOMETRY_BUILT", geometry: geometry };
}

/* Where plate i sits when the belt has moved by beltOffset (arc length). depth 1 = front lane, 0 = back. */
function poseKaitenPlate(geometry, beltOffset, plateIndex) {
  var loopPoint = walkKaitenLoop(geometry, beltOffset - plateIndex * geometry.platePitch);
  var screenPoint = projectKaitenPoint(geometry, loopPoint.x, loopPoint.z);
  return { x: screenPoint.x, y: screenPoint.y, scale: screenPoint.scale, depth: (loopPoint.z + geometry.curveRadius) / (2 * geometry.curveRadius) };
}

/* Belt offset that puts plate i at the front-centre (x = 0 on the front lane). */
function buildKaitenOffsetForPlate(geometry, plateIndex) {
  return geometry.straightLength / 2 + plateIndex * geometry.platePitch;
}

/* Index of the plate nearest to the front-centre. */
function pickKaitenFrontPlateIndex(geometry, beltOffset) {
  var stepCount = Math.round((beltOffset - geometry.straightLength / 2) / geometry.platePitch);
  return ((stepCount % geometry.plateCount) + geometry.plateCount) % geometry.plateCount;
}

/* SVG path of the loop pushed sideways by edgeOffset (positive = outer rim). */
function buildKaitenEdgePath(geometry, edgeOffset) {
  var pathText = "";
  var stepCount = 144;
  for (var stepIndex = 0; stepIndex < stepCount; stepIndex++) {
    var loopPoint = walkKaitenLoop(geometry, (stepIndex / stepCount) * geometry.loopLength);
    var screenPoint = projectKaitenPoint(geometry, loopPoint.x + loopPoint.nx * edgeOffset, loopPoint.z + loopPoint.nz * edgeOffset);
    pathText += (stepIndex ? "L" : "M") + screenPoint.x.toFixed(1) + " " + screenPoint.y.toFixed(1);
  }
  return pathText + "Z";
}

/* Tap area of a plate, in % of its square box (same numbers as .kaiten-plate-lift::after in styles_showcases.css):
   the plate and the food on it, not the square corners, which used to cover the plate behind on a stopped belt. */
var KAITEN_PLATE_HIT_AREA = { left: 12, right: 12, top: 20, bottom: 10 };
var KAITEN_PLATE_TRANSFORM_ORIGIN_Y = 0.72; /* transform-origin 50% 72% and the translate in placePlates */

function readKaitenPlateBox(geometry, platePose) {
  var boxSize = geometry.plateDiameter * platePose.scale;
  return { left: platePose.x - boxSize / 2, top: platePose.y - KAITEN_PLATE_TRANSFORM_ORIGIN_Y * boxSize, size: boxSize };
}

/* Where a finger (or a test) taps a plate: the middle of its box. */
function findKaitenPlateTapPoint(geometry, platePose) {
  var plateBox = readKaitenPlateBox(geometry, platePose);
  return { x: plateBox.left + plateBox.size / 2, y: plateBox.top + plateBox.size / 2 };
}

function isPointInKaitenPlateHitArea(geometry, platePose, pointX, pointY) {
  var plateBox = readKaitenPlateBox(geometry, platePose);
  var leftEdge = plateBox.left + plateBox.size * KAITEN_PLATE_HIT_AREA.left / 100;
  var rightEdge = plateBox.left + plateBox.size * (1 - KAITEN_PLATE_HIT_AREA.right / 100);
  var topEdge = plateBox.top + plateBox.size * KAITEN_PLATE_HIT_AREA.top / 100;
  var bottomEdge = plateBox.top + plateBox.size * (1 - KAITEN_PLATE_HIT_AREA.bottom / 100);
  var radiusX = (rightEdge - leftEdge) / 2;
  var radiusY = (bottomEdge - topEdge) / 2;
  var normalizedX = (pointX - (leftEdge + radiusX)) / radiusX;
  var normalizedY = (pointY - (topEdge + radiusY)) / radiusY;
  return normalizedX * normalizedX + normalizedY * normalizedY <= 1;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    KAITEN_PLATE_TIERS: KAITEN_PLATE_TIERS, pickKaitenPlateTier: pickKaitenPlateTier, listKaitenBeltDishes: listKaitenBeltDishes,
    buildKaitenLegend: buildKaitenLegend, walkKaitenLoop: walkKaitenLoop, computeKaitenBeltGeometry: computeKaitenBeltGeometry,
    poseKaitenPlate: poseKaitenPlate, buildKaitenOffsetForPlate: buildKaitenOffsetForPlate,
    pickKaitenFrontPlateIndex: pickKaitenFrontPlateIndex, buildKaitenEdgePath: buildKaitenEdgePath,
    KAITEN_PLATE_HIT_AREA: KAITEN_PLATE_HIT_AREA, findKaitenPlateTapPoint: findKaitenPlateTapPoint, isPointInKaitenPlateHitArea: isPointInKaitenPlateHitArea
  };
}
