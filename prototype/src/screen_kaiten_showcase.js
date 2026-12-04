"use strict";
/* Pro showcase "esteira de sushi": plates go round a kaiten belt; tap one to lift it and open the product.
   Adapted to vanilla JS from the owner's "sushi conveyor menu" prompt. Drag spins the belt, the arrow keys
   step plate by plate, it stops off screen. With reduced motion the belt stands still and only moves on request. */

var KAITEN_AUTOPLAY_PLATES_PER_SECOND = 0.32;

function buildKaitenShowcaseHtml(business) {
  var beltDishes = listKaitenBeltDishes(business);
  if (beltDishes.length < 3) { return ""; }
  var legendHtml = buildKaitenLegend(beltDishes).map(function (legendEntry) {
    var rangeText = legendEntry.maxPriceCents === null
      ? formatPriceCentsAsBRL(legendEntry.minPriceCents).replace("R$", "").replace(",00", "").trim() + " ou mais"
      : "até " + formatPriceCentsAsBRL(legendEntry.maxPriceCents - 1).replace("R$", "").trim();
    return '<li class="kaiten-legend-item"><span class="kaiten-legend-dot" style="--plate-color:' + legendEntry.plateColor + '" aria-hidden="true"></span>' +
      escapeHtmlText(legendEntry.plateName) + " " + escapeHtmlText(rangeText) + "</li>";
  }).join("");
  return '<section class="plan-showcase kaiten-showcase" aria-label="Esteira de pratos do ' + escapeHtmlText(business.businessName) + '">' +
    '<div class="showcase-head"><h2 class="section-heading">Na esteira agora</h2>' +
    '<button type="button" class="showcase-chip kaiten-pause-button" aria-pressed="false">Pausar</button></div>' +
    '<div class="kaiten-stage" role="group" aria-roledescription="esteira" aria-label="Pratos girando. Use as setas para trocar de prato e Enter para abrir."></div>' +
    '<p class="kaiten-caption" aria-live="polite"></p>' +
    '<p class="kaiten-legend-title">A cor do prato mostra o preço (R$):</p><ul class="kaiten-legend">' + legendHtml + "</ul></section>";
}

function buildKaitenPlateHtml(beltDish, plateIndex, plateDiameter) {
  var menuProduct = beltDish.menuProduct;
  return '<button type="button" class="kaiten-plate" data-plate-index="' + plateIndex + '" data-belt-product-slug="' + escapeHtmlText(menuProduct.productSlug) + '"' +
    ' style="--plate-color:' + beltDish.plateTier.plateColor + ";width:" + plateDiameter.toFixed(1) + "px;height:" + plateDiameter.toFixed(1) + 'px"' +
    ' aria-label="' + escapeHtmlText(menuProduct.productName + ", " + formatPriceCentsAsBRL(menuProduct.priceCents) + ", prato " + beltDish.plateTier.plateName) + '">' +
    '<span class="kaiten-plate-lift"><span class="kaiten-plate-dish" aria-hidden="true"></span>' +
    '<span class="kaiten-plate-food" aria-hidden="true" style="font-size:' + (plateDiameter * 0.5).toFixed(1) + 'px">' + (menuProduct.productEmoji || "🍣") + "</span></span></button>";
}

function wireKaitenShowcase(screenRootElement, business, onDishPicked) {
  var showcaseElement = screenRootElement.querySelector(".kaiten-showcase");
  if (!showcaseElement) { return; }
  var stageElement = showcaseElement.querySelector(".kaiten-stage");
  var captionElement = showcaseElement.querySelector(".kaiten-caption");
  var pauseButton = showcaseElement.querySelector(".kaiten-pause-button");
  var beltDishes = listKaitenBeltDishes(business);
  var geometryResult = computeKaitenBeltGeometry(stageElement.clientWidth || 340, beltDishes.length);
  if (geometryResult.code !== "SUCCESS_GEOMETRY_BUILT") { return; }
  var geometry = geometryResult.geometry;
  var prefersReducedMotion = readPrefersReducedMotion();
  var band = geometry.beltBand;
  var beltBodyPath = buildKaitenEdgePath(geometry, band / 2 - 1) + buildKaitenEdgePath(geometry, -band / 2);
  stageElement.style.height = geometry.height + "px";
  stageElement.innerHTML = '<svg class="kaiten-belt" viewBox="0 0 ' + geometry.width + " " + geometry.height + '" width="' + geometry.width + '" height="' + geometry.height + '" aria-hidden="true">' +
    '<path class="kaiten-belt-side" d="' + buildKaitenEdgePath(geometry, band / 2 + 2) + '" transform="translate(0 ' + (geometry.plateDiameter * 0.1).toFixed(1) + ')"/>' +
    '<clipPath id="kaiten-belt-clip-' + business.businessSlug + '"><path fill-rule="evenodd" clip-rule="evenodd" d="' + beltBodyPath + '"/></clipPath>' +
    '<path class="kaiten-belt-body" fill-rule="evenodd" d="' + beltBodyPath + '"/>' +
    '<path class="kaiten-belt-seams" clip-path="url(#kaiten-belt-clip-' + business.businessSlug + ')" d="' + buildKaitenEdgePath(geometry, 0) + '" style="stroke-width:' + (band * 0.9).toFixed(1) + 'px"/>' +
    '<path class="kaiten-belt-rail" d="' + buildKaitenEdgePath(geometry, band / 2) + '"/>' +
    '<path class="kaiten-island" d="' + buildKaitenEdgePath(geometry, -band / 2 - 3) + '"/></svg>' +
    beltDishes.map(function (beltDish, plateIndex) { return buildKaitenPlateHtml(beltDish, plateIndex, geometry.plateDiameter); }).join("");
  var plateElements = Array.prototype.slice.call(stageElement.querySelectorAll(".kaiten-plate"));
  var seamsElement = stageElement.querySelector(".kaiten-belt-seams");
  var seamsLength = typeof seamsElement.getTotalLength === "function" ? seamsElement.getTotalLength() : geometry.loopLength;
  var seamPitch = seamsLength / Math.max(10, Math.round(geometry.loopLength / (geometry.plateDiameter * 0.34)));
  seamsElement.style.strokeDasharray = "1.6 " + (seamPitch - 1.6).toFixed(2);

  var beltState = { offset: buildKaitenOffsetForPlate(geometry, 0), velocity: 0, seekTarget: null, isPaused: prefersReducedMotion,
    isVisible: true, frameId: 0, lastFrameTime: 0, liftedIndex: -1, frontIndex: -1, drag: null, suppressClick: false };
  var autoplaySpeed = KAITEN_AUTOPLAY_PLATES_PER_SECOND * geometry.platePitch;
  if (prefersReducedMotion) { pauseButton.hidden = true; }

  function placePlates() {
    plateElements.forEach(function (plateElement, plateIndex) {
      var platePose = poseKaitenPlate(geometry, beltState.offset, plateIndex);
      plateElement.style.transform = "translate3d(" + (platePose.x - geometry.plateDiameter / 2).toFixed(2) + "px," +
        (platePose.y - geometry.plateDiameter * 0.72).toFixed(2) + "px,0) scale(" + platePose.scale.toFixed(4) + ")";
      plateElement.style.zIndex = String(10 + Math.round(platePose.depth * 100));
      plateElement.classList.toggle("is-back-lane", platePose.depth < 0.5);
    });
    seamsElement.style.strokeDashoffset = (-beltState.offset * seamsLength / geometry.loopLength).toFixed(2);
    var frontIndex = pickKaitenFrontPlateIndex(geometry, beltState.offset);
    if (frontIndex !== beltState.frontIndex) {
      beltState.frontIndex = frontIndex;
      var frontProduct = beltDishes[frontIndex].menuProduct;
      captionElement.innerHTML = "Na frente: " + escapeHtmlText(frontProduct.productName) + ' <span class="price-tag">' + formatPriceCentsAsBRL(frontProduct.priceCents) + "</span>";
    }
  }

  function shortestDelta(fromOffset, toOffset) {
    var loopDelta = ((toOffset - fromOffset) % geometry.loopLength + geometry.loopLength * 1.5) % geometry.loopLength - geometry.loopLength / 2;
    return loopDelta;
  }

  function stepBelt(frameTime) {
    beltState.frameId = 0;
    if (!stageElement.isConnected) { return; }
    var elapsedSeconds = beltState.lastFrameTime ? Math.min(0.05, (frameTime - beltState.lastFrameTime) / 1000) : 0;
    beltState.lastFrameTime = frameTime;
    var sheetIsOpen = document.body.classList.contains("sheet-open");
    if (!sheetIsOpen && beltState.liftedIndex !== -1) { setLiftedPlate(-1); }
    if (beltState.seekTarget !== null) {
      var remaining = shortestDelta(beltState.offset, beltState.seekTarget);
      beltState.offset += remaining * Math.min(1, elapsedSeconds * 7);
      if (Math.abs(remaining) < 0.4) { beltState.offset = beltState.seekTarget; beltState.seekTarget = null; }
    } else if (!beltState.drag) {
      var targetVelocity = beltState.isPaused || sheetIsOpen ? 0 : autoplaySpeed;
      beltState.velocity += (targetVelocity - beltState.velocity) * Math.min(1, elapsedSeconds * 2.4);
      beltState.offset += beltState.velocity * elapsedSeconds;
    }
    placePlates();
    var needsMoreFrames = beltState.isVisible && !document.hidden &&
      (beltState.seekTarget !== null || beltState.drag || Math.abs(beltState.velocity) > 0.5 || (!beltState.isPaused && !sheetIsOpen) || beltState.liftedIndex !== -1);
    if (needsMoreFrames) { requestBeltFrame(); }
  }
  function requestBeltFrame() {
    if (beltState.frameId || !stageElement.isConnected) { return; }
    if (beltState.lastFrameTime && performance.now() - beltState.lastFrameTime > 100) { beltState.lastFrameTime = 0; }
    beltState.frameId = window.requestAnimationFrame(stepBelt);
  }

  function seekToPlate(plateIndex) {
    var targetOffset = buildKaitenOffsetForPlate(geometry, plateIndex);
    if (prefersReducedMotion) { beltState.offset = beltState.offset + shortestDelta(beltState.offset, targetOffset); placePlates(); return; }
    beltState.seekTarget = beltState.offset + shortestDelta(beltState.offset, targetOffset);
    beltState.velocity = 0;
    requestBeltFrame();
  }

  function setLiftedPlate(plateIndex) {
    beltState.liftedIndex = plateIndex;
    plateElements.forEach(function (plateElement, elementIndex) { plateElement.classList.toggle("is-lifted", elementIndex === plateIndex); });
  }

  function setPaused(shouldPause) {
    beltState.isPaused = shouldPause;
    pauseButton.setAttribute("aria-pressed", shouldPause ? "true" : "false");
    pauseButton.textContent = shouldPause ? "Girar" : "Pausar";
    requestBeltFrame();
  }
  pauseButton.addEventListener("click", function () { setPaused(!beltState.isPaused); });

  plateElements.forEach(function (plateElement, plateIndex) {
    plateElement.addEventListener("click", function () {
      if (beltState.suppressClick) { beltState.suppressClick = false; return; }
      setLiftedPlate(plateIndex);
      seekToPlate(plateIndex);
      var pickedProduct = beltDishes[plateIndex].menuProduct;
      window.setTimeout(function () { onDishPicked(pickedProduct); }, prefersReducedMotion ? 0 : 260);
    });
    plateElement.addEventListener("focus", function () {
      if (plateElement.matches(":focus-visible")) { seekToPlate(plateIndex); }
    });
  });
  stageElement.addEventListener("keydown", function (keyEvent) {
    if (keyEvent.key !== "ArrowLeft" && keyEvent.key !== "ArrowRight") { return; }
    var currentIndex = plateElements.indexOf(document.activeElement);
    if (currentIndex === -1) { return; }
    keyEvent.preventDefault();
    var nextIndex = (currentIndex + (keyEvent.key === "ArrowRight" ? -1 : 1) + plateElements.length) % plateElements.length;
    plateElements[nextIndex].focus();
    seekToPlate(nextIndex);
  });

  /* Drag spins the belt; a short move still counts as a tap on the plate. */
  stageElement.addEventListener("pointerdown", function (pointerEvent) {
    if (pointerEvent.button !== 0) { return; }
    beltState.drag = { startX: pointerEvent.clientX, startOffset: beltState.offset, lastX: pointerEvent.clientX, lastTime: performance.now(), speed: 0, moved: false };
    beltState.seekTarget = null;
    requestBeltFrame();
  });
  stageElement.addEventListener("pointermove", function (pointerEvent) {
    var drag = beltState.drag;
    if (!drag) { return; }
    var deltaX = pointerEvent.clientX - drag.startX;
    if (!drag.moved && Math.abs(deltaX) > 6) { drag.moved = true; try { stageElement.setPointerCapture(pointerEvent.pointerId); } catch (captureError) { /* old browsers */ } }
    if (!drag.moved) { return; }
    var nowTime = performance.now();
    drag.speed = -(pointerEvent.clientX - drag.lastX) / Math.max(1, nowTime - drag.lastTime) * 1000;
    drag.lastX = pointerEvent.clientX;
    drag.lastTime = nowTime;
    beltState.offset = drag.startOffset - deltaX;
    requestBeltFrame();
  });
  function finishDrag() {
    var drag = beltState.drag;
    if (!drag) { return; }
    beltState.drag = null;
    if (drag.moved) {
      beltState.suppressClick = true;
      window.setTimeout(function () { beltState.suppressClick = false; }, 0);
      beltState.velocity = prefersReducedMotion ? 0 : Math.max(-900, Math.min(900, drag.speed));
    }
    requestBeltFrame();
  }
  stageElement.addEventListener("pointerup", finishDrag);
  stageElement.addEventListener("pointercancel", finishDrag);

  if (typeof IntersectionObserver === "function") {
    new IntersectionObserver(function (observedEntries) {
      beltState.isVisible = observedEntries[observedEntries.length - 1].isIntersecting;
      if (beltState.isVisible) { requestBeltFrame(); }
    }).observe(stageElement);
  }
  document.addEventListener("visibilitychange", function () { if (!document.hidden) { requestBeltFrame(); } });
  placePlates();
  requestBeltFrame();
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { buildKaitenShowcaseHtml: buildKaitenShowcaseHtml };
}
