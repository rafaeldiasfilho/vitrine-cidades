"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  KAITEN_PLATE_TIERS, pickKaitenPlateTier, listKaitenBeltDishes, buildKaitenLegend, walkKaitenLoop,
  computeKaitenBeltGeometry, poseKaitenPlate, buildKaitenOffsetForPlate, pickKaitenFrontPlateIndex, buildKaitenEdgePath
} = require("../src/kaiten_belt_logic.js");
const { DEMO_FOOD_BUSINESSES } = require("../data/demo_food_businesses_data.js");

const SUSHI_HANA = DEMO_FOOD_BUSINESSES.find((business) => business.businessSlug === "sushi-hana-demo");

test("plate tier follows the price, with exclusive upper bounds", () => {
  assert.equal(pickKaitenPlateTier(1499).plateTier.plateTier, 1);
  assert.equal(pickKaitenPlateTier(1500).plateTier.plateTier, 2);
  assert.equal(pickKaitenPlateTier(3499).plateTier.plateTier, 3);
  assert.equal(pickKaitenPlateTier(4999).plateTier.plateTier, 4);
  assert.equal(pickKaitenPlateTier(5000).plateTier.plateTier, 5);
  assert.equal(pickKaitenPlateTier(999999).plateTier.plateTier, 5);
  assert.equal(pickKaitenPlateTier(-1).code, "ERROR_INVALID_PRICE");
  assert.equal(pickKaitenPlateTier("12").code, "ERROR_INVALID_PRICE");
});

test("only inShowcase products that are not sold out go on the belt", () => {
  const business = { menuSections: [{ products: [
    { productSlug: "a", inShowcase: true, priceCents: 1000 },
    { productSlug: "b", inShowcase: true, priceCents: 1000, soldOut: true },
    { productSlug: "c", priceCents: 1000 }
  ] }] };
  assert.deepEqual(listKaitenBeltDishes(business).map((beltDish) => beltDish.menuProduct.productSlug), ["a"]);
  assert.deepEqual(listKaitenBeltDishes(null), []);
});

test("legend lists only the tiers that are on the belt, in order, with ranges", () => {
  const legend = buildKaitenLegend(listKaitenBeltDishes({ menuSections: [{ products: [
    { inShowcase: true, priceCents: 6900 }, { inShowcase: true, priceCents: 1200 }
  ] }] }));
  assert.deepEqual(legend.map((entry) => entry.plateTier), [1, 5]);
  assert.equal(legend[0].minPriceCents, 0);
  assert.equal(legend[1].maxPriceCents, null);
  assert.equal(legend[1].minPriceCents, KAITEN_PLATE_TIERS[3].maxPriceCents);
});

test("the demo sushi store has a full belt with several plate colours", () => {
  const beltDishes = listKaitenBeltDishes(SUSHI_HANA);
  assert.ok(beltDishes.length >= 6, "at least six plates");
  assert.ok(buildKaitenLegend(beltDishes).length >= 4, "at least four plate colours");
});

test("geometry rejects empty belts and bad widths", () => {
  assert.equal(computeKaitenBeltGeometry(0, 5).code, "ERROR_INVALID_BELT_SIZE");
  assert.equal(computeKaitenBeltGeometry(340, 0).code, "ERROR_INVALID_BELT_SIZE");
  assert.equal(computeKaitenBeltGeometry(340, 2.5).code, "ERROR_INVALID_BELT_SIZE");
});

test("every plate stays inside the stage at phone widths, front plates bigger than back ones", () => {
  [288, 340, 380].forEach((stageWidth) => {
    const geometry = computeKaitenBeltGeometry(stageWidth, 8).geometry;
    assert.ok(geometry.height > 0 && geometry.plateDiameter > 20, "usable size at " + stageWidth);
    for (let step = 0; step < 40; step++) {
      for (let plateIndex = 0; plateIndex < 8; plateIndex++) {
        const platePose = poseKaitenPlate(geometry, step * 13.7, plateIndex);
        const halfWidth = platePose.scale * geometry.plateDiameter / 2;
        assert.ok(platePose.x - halfWidth >= 0 && platePose.x + halfWidth <= stageWidth, "x inside at " + stageWidth);
        assert.ok(platePose.y > 0 && platePose.y < geometry.height, "y inside at " + stageWidth);
      }
    }
    const frontPose = poseKaitenPlate(geometry, buildKaitenOffsetForPlate(geometry, 0), 0);
    const backPose = poseKaitenPlate(geometry, buildKaitenOffsetForPlate(geometry, 0), 4);
    assert.ok(frontPose.scale > backPose.scale);
  });
});

test("seeking a plate puts it at the front centre and the caption follows it", () => {
  const geometry = computeKaitenBeltGeometry(340, 8).geometry;
  for (let plateIndex = 0; plateIndex < 8; plateIndex++) {
    const beltOffset = buildKaitenOffsetForPlate(geometry, plateIndex);
    const platePose = poseKaitenPlate(geometry, beltOffset, plateIndex);
    assert.ok(Math.abs(platePose.x - geometry.centerX) < 0.01);
    assert.equal(platePose.depth, 1);
    assert.equal(pickKaitenFrontPlateIndex(geometry, beltOffset), plateIndex);
    assert.equal(pickKaitenFrontPlateIndex(geometry, beltOffset + geometry.loopLength * 3), plateIndex, "wraps after full turns");
    assert.equal(pickKaitenFrontPlateIndex(geometry, beltOffset - geometry.loopLength * 2), plateIndex, "wraps backwards");
  }
});

test("the loop is continuous: no jump between neighbouring points, also across the wrap", () => {
  const geometry = computeKaitenBeltGeometry(340, 8).geometry;
  const sampleStep = geometry.loopLength / 400;
  for (let sampleIndex = -5; sampleIndex < 405; sampleIndex++) {
    const here = walkKaitenLoop(geometry, sampleIndex * sampleStep);
    const next = walkKaitenLoop(geometry, (sampleIndex + 1) * sampleStep);
    assert.ok(Math.hypot(next.x - here.x, next.z - here.z) <= sampleStep * 1.01);
  }
});

test("edge path is a closed SVG path of numbers only", () => {
  const geometry = computeKaitenBeltGeometry(340, 8).geometry;
  const pathText = buildKaitenEdgePath(geometry, 10);
  assert.match(pathText, /^M[\d. LM-]+Z$/);
});

/* Bug 05/12 (Revisor de telas): com "reduzir movimento" a esteira fica parada e o quadrado do prato da frente cobria o
   centro do prato de trás (Lámen shoyu, Oniguiri de atum): o toque abria o prato errado. A área de toque agora é só a
   elipse do prato com a comida, e nenhum prato parado pode ter o centro coberto por outro. */
const kaitenLogic = require("../src/kaiten_belt_logic.js");
test("regressão: com a esteira parada, todo prato pode ser tocado no meio", () => {
  for (const stageWidth of [300, 340, 358, 420, 600, 900]) {
    for (const plateCount of [4, 6, 8, 10, 12]) {
      const geometry = kaitenLogic.computeKaitenBeltGeometry(stageWidth, plateCount).geometry;
      const restOffset = kaitenLogic.buildKaitenOffsetForPlate(geometry, 0);
      const poses = Array.from({ length: plateCount }, (unused, plateIndex) => kaitenLogic.poseKaitenPlate(geometry, restOffset, plateIndex));
      poses.forEach((pose, plateIndex) => {
        const center = kaitenLogic.findKaitenPlateTapPoint(geometry, pose);
        assert.ok(kaitenLogic.isPointInKaitenPlateHitArea(geometry, pose, center.x, center.y), "o meio do prato é dele mesmo");
        poses.forEach((otherPose, otherIndex) => {
          if (otherIndex === plateIndex || otherPose.depth <= pose.depth) { return; }
          assert.ok(!kaitenLogic.isPointInKaitenPlateHitArea(geometry, otherPose, center.x, center.y),
            "prato " + plateIndex + " coberto pelo " + otherIndex + " (largura " + stageWidth + ", " + plateCount + " pratos)");
        });
      });
    }
  }
});

test("regressão: a área de toque do CSS é a mesma elipse da lógica", () => {
  const cssText = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "styles", "styles_showcases.css"), "utf8");
  const hitArea = kaitenLogic.KAITEN_PLATE_HIT_AREA;
  assert.match(cssText, /\.kaiten-plate \{[^}]*pointer-events: none;/, "o quadrado do botão não recebe toque");
  const hitRule = cssText.match(/\.kaiten-plate-lift::after \{([^}]*)\}/);
  assert.ok(hitRule, "existe a elipse de toque");
  ["left", "right", "top", "bottom"].forEach((side) => assert.match(hitRule[1], new RegExp(side + ": " + hitArea[side] + "%")));
  assert.match(hitRule[1], /pointer-events: auto;/);
  assert.match(cssText, /\.kaiten-plate-dish,\s*\.kaiten-plate-food \{ pointer-events: none; \}/);
});
