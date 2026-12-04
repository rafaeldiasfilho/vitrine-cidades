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
      window.setTimeout(function () { onDishPicked(beltDishes[plateIndex], plateIndex, beltDishes.length, plateElement); }, prefersReducedMotion ? 0 : 220);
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

  var visibilityObserver = null;
  if (typeof IntersectionObserver === "function") {
    visibilityObserver = new IntersectionObserver(function (observedEntries) {
      beltState.isVisible = observedEntries[observedEntries.length - 1].isIntersecting;
      if (beltState.isVisible) { requestBeltFrame(); }
    });
    visibilityObserver.observe(stageElement);
  }
  function handleVisibilityChange() { if (!document.hidden) { requestBeltFrame(); } }
  document.addEventListener("visibilitychange", handleVisibilityChange);
  /* Leaving the store stops the belt: without this, every visit left an observer and a listener behind. */
  registerRouteCleanup(function () {
    if (visibilityObserver) { visibilityObserver.disconnect(); }
    document.removeEventListener("visibilitychange", handleVisibilityChange);
    beltState.isVisible = false;
  });
  placePlates();
  requestBeltFrame();
}

/* Tapping a plate lifts it off the belt and it flies, on an arc, into a big centred dish card
   (the "dish dialog" of the owner's sushi conveyor prompt). Closing flies it back to its plate.
   Add puts one portion in the cart; dishes with add-ons go to the usual product sheet. */
function openKaitenDishDialog(business, beltDish, plateIndex, plateTotal, plateElement) {
  if (document.querySelector(".dish-dialog, .sheet-overlay, .product-spotlight")) { return; } /* a double tap must not open two cards */
  var menuProduct = beltDish.menuProduct;
  var prefersReducedMotion = readPrefersReducedMotion();
  var hasAddons = Array.isArray(menuProduct.addons) && menuProduct.addons.length > 0;
  var dialogElement = document.createElement("div");
  dialogElement.className = "dish-dialog";
  dialogElement.setAttribute("role", "dialog");
  dialogElement.setAttribute("aria-modal", "true");
  dialogElement.setAttribute("aria-labelledby", "dish-dialog-title");
  dialogElement.innerHTML = '<div class="dish-dialog-backdrop"></div>' +
    '<div class="dish-dialog-card" style="--plate-color:' + beltDish.plateTier.plateColor + '">' +
    '<button type="button" class="dish-dialog-close">Fechar <span aria-hidden="true">✕</span></button>' +
    '<div class="dish-dialog-figure" aria-hidden="true"><span class="dish-dialog-shadow"></span><span class="dish-dialog-plate"></span>' +
    '<span class="dish-dialog-food">' + (menuProduct.productEmoji || "🍣") + "</span></div>" +
    '<div class="dish-dialog-text">' +
    '<p class="dish-dialog-count"><span class="kaiten-legend-dot" aria-hidden="true"></span>' + String(plateIndex + 1).padStart(2, "0") + " / " + String(plateTotal).padStart(2, "0") +
    " · prato " + escapeHtmlText(beltDish.plateTier.plateName) + "</p>" +
    '<h2 class="dish-dialog-title" id="dish-dialog-title">' + escapeHtmlText(menuProduct.productName) + "</h2>" +
    '<p class="dish-dialog-description">' + escapeHtmlText(menuProduct.productDescription) + "</p>" +
    '<div class="dish-dialog-buy"><span class="price-tag">' + formatPriceCentsAsBRL(menuProduct.priceCents) + "</span>" +
    '<button type="button" class="primary-button confirm-button dish-dialog-add"><span class="confirm-button-track">' +
    '<span class="confirm-button-label">' + (hasAddons ? "Escolher e adicionar" : "Adicionar") + "</span>" +
    '<span class="confirm-button-done" aria-hidden="true">Adicionado ✓</span></span></button></div></div></div>';
  var previouslyFocusedElement = document.activeElement;
  document.body.appendChild(dialogElement);
  document.body.classList.add("sheet-open");
  var figureElement = dialogElement.querySelector(".dish-dialog-figure");
  var isClosing = false;
  var openedAtMs = Date.now();
  var historyEntry = attachModalHistoryEntry(function () { isClosing = true; removeDialog(); });

  function flightFrames(fromBox, toBox, isReturn) {
    var scaleX = fromBox.width / toBox.width;
    var scaleY = fromBox.height / toBox.height;
    var deltaX = fromBox.left + fromBox.width / 2 - (toBox.left + toBox.width / 2);
    var deltaY = fromBox.top + fromBox.height / 2 - (toBox.top + toBox.height / 2);
    var rise = Math.min(120, Math.abs(deltaY) * 0.3 + 40);
    var middle = "translate(" + (deltaX * 0.42).toFixed(1) + "px," + (deltaY * 0.42 - rise).toFixed(1) + "px) scale(" + (((scaleX + 1) / 2) * 1.05).toFixed(3) + ") rotate(" + (deltaX > 0 ? -6 : 6) + "deg)";
    var plateEnd = "translate(" + deltaX.toFixed(1) + "px," + deltaY.toFixed(1) + "px) scale(" + scaleX.toFixed(3) + "," + scaleY.toFixed(3) + ")";
    return isReturn ? [{ transform: "none" }, { transform: middle, offset: 0.55 }, { transform: plateEnd }] : [{ transform: plateEnd }, { transform: middle, offset: 0.5 }, { transform: "none" }];
  }
  function plateBox() {
    if (!plateElement || !plateElement.isConnected) { return null; }
    var box = plateElement.getBoundingClientRect();
    return box.width > 0 ? box : null;
  }
  var startBox = plateBox();
  if (!prefersReducedMotion && startBox && typeof figureElement.animate === "function") {
    figureElement.animate(flightFrames(startBox, figureElement.getBoundingClientRect(), false), { duration: 680, easing: "cubic-bezier(.22,.85,.3,1)" });
  }
  window.requestAnimationFrame(function () { dialogElement.classList.add("is-shown"); });

  function removeDialog() {
    document.removeEventListener("keydown", handleKeydown);
    window.removeEventListener("hashchange", closeAtOnce);
    dialogElement.remove();
    if (!document.querySelector(".sheet-overlay, .dish-dialog, .product-spotlight")) { document.body.classList.remove("sheet-open"); }
  }
  function dismissDialog(afterClose) {
    if (isClosing) { return; }
    isClosing = true;
    dialogElement.classList.remove("is-shown");
    var endBox = plateBox();
    function finishClose() {
      removeDialog();
      if (typeof afterClose === "function") { historyEntry.release(afterClose); return; }
      historyEntry.release();
      if (previouslyFocusedElement && typeof previouslyFocusedElement.focus === "function" && document.body.contains(previouslyFocusedElement)) { previouslyFocusedElement.focus({ preventScroll: true }); }
    }
    if (prefersReducedMotion || !endBox || typeof figureElement.animate !== "function" || afterClose) { finishClose(); return; }
    figureElement.animate(flightFrames(endBox, figureElement.getBoundingClientRect(), true), { duration: 540, easing: "cubic-bezier(.45,0,.55,1)", fill: "forwards" }).onfinish = finishClose;
  }
  function closeAtOnce() { isClosing = true; historyEntry.drop(); removeDialog(); }
  function handleKeydown(keyEvent) {
    if (keyEvent.key === "Escape") { keyEvent.preventDefault(); dismissDialog(); return; }
    if (keyEvent.key !== "Tab") { return; }
    var focusableElements = Array.prototype.slice.call(dialogElement.querySelectorAll("button:not([disabled])"));
    var targetIndex = pickFocusTrapTargetIndex(focusableElements.length, focusableElements.indexOf(document.activeElement), keyEvent.shiftKey);
    if (targetIndex < 0) { return; }
    keyEvent.preventDefault();
    focusableElements[targetIndex].focus();
  }
  document.addEventListener("keydown", handleKeydown);
  window.addEventListener("hashchange", closeAtOnce);
  dialogElement.querySelector(".dish-dialog-backdrop").addEventListener("click", function () {
    if (!isBackdropTapTooSoon(openedAtMs, Date.now())) { dismissDialog(); }
  });
  dialogElement.querySelector(".dish-dialog-close").addEventListener("click", function () { dismissDialog(); });
  dialogElement.querySelector(".dish-dialog-close").focus({ preventScroll: true });

  var addButton = dialogElement.querySelector(".dish-dialog-add");
  addButton.addEventListener("click", function () {
    if (isClosing || addButton.classList.contains("is-confirmed")) { return; }
    if (hasAddons) { dismissDialog(function () { openProductSheet(business, menuProduct); }); return; }
    var addResult = addProductToCurrentCart(business.businessSlug, menuProduct, 1, [], "");
    if (addResult.code === "ERROR_CART_HAS_OTHER_BUSINESS") {
      if (!window.confirm("Seu carrinho tem itens de outro comércio. Esvaziar e começar um pedido aqui?")) { return; }
      clearCurrentCartState();
      addResult = addProductToCurrentCart(business.businessSlug, menuProduct, 1, [], "");
    }
    if (addResult.code !== "SUCCESS_ITEM_ADDED") { showToastMessage("Não deu para adicionar esse item."); return; }
    updateCartBadgeCount();
    confirmButtonThenRun(addButton, function () {
      if (!dialogElement.isConnected) { return; }
      dismissDialog();
      bumpCartTab();
      showToastMessage(buildItemAddedToastText(readIsDesktopLayout()));
    });
  });
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { buildKaitenShowcaseHtml: buildKaitenShowcaseHtml };
}
