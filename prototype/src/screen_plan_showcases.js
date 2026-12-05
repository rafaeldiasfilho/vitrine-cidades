"use strict";
/* Plan showcases on the store page: what each plan adds, drawn on the demo stores.
   Pro: animated showcase (sushi belt or orbiting dish of the day), short video, story image.
   Plus: highlights shelf and the store's own QR. Grátis: a quiet note on what Plus would add.
   Pharmacies never get showcase, video or story (PHARMACY_BLOCKED_FEATURES in merchant_plan_logic.js).
   Effects adapted from the owner's UI prompt library (vault 04-References/prompts): sushi conveyor menu,
   dish orbit carousel, skincare product shelf, show QR code, custom video player (media-01). */

var PUBLIC_STORE_BASE_URL = "https://rafaeldiasfilho.github.io/vitrine-cidades/";
var ORBIT_TINTS = ["#FFE2A8", "#FBD3C4", "#D9EBC9", "#F6DFA0", "#E7D6F0"];

function buildPlanDemoBandHtml(business) {
  var planNote = buildPlanDemoNote(business);
  var upsellHtml = planNote.upsellLabels.length === 0 ? "" :
    '<span class="plan-demo-upsell">No ' + escapeHtmlText(planNote.nextPlanLabel) + ": " + escapeHtmlText(planNote.upsellLabels.slice(0, 3).join(", ")) + ".</span>";
  return '<a class="plan-demo-band plan-demo-' + planNote.planName + '" href="#/planos">' +
    '<span class="plan-badge">' + escapeHtmlText(planNote.planLabel) + "</span>" +
    '<span class="plan-demo-text">Loja de exemplo do plano ' + escapeHtmlText(planNote.planLabel) + upsellHtml + "</span>" +
    '<span class="plan-demo-arrow" aria-hidden="true">→</span></a>';
}

function buildPlanToolsHtml(business) {
  var toolButtons = [];
  if (isMerchantFeatureEnabled(business, "store_qr_code")) {
    toolButtons.push('<button type="button" class="showcase-chip" data-plan-tool="qr" aria-expanded="false" aria-controls="store-qr-panel">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2z"/></svg>QR da loja</button>');
  }
  if (isMerchantFeatureEnabled(business, "product_video") && business.productVideo) {
    toolButtons.push('<button type="button" class="showcase-chip" data-plan-tool="video">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>Vídeo do prato</button>');
  }
  if (isMerchantFeatureEnabled(business, "story_image_generator") && listShowcaseProducts(business).length > 0) {
    toolButtons.push('<button type="button" class="showcase-chip" data-plan-tool="story">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M10 15h4"/></svg>Imagem para story</button>');
  }
  if (toolButtons.length === 0) { return ""; }
  return '<div class="plan-tools" role="group" aria-label="Recursos do plano">' + toolButtons.join("") + "</div>" +
    (isMerchantFeatureEnabled(business, "store_qr_code") ? '<div class="store-qr-panel" id="store-qr-panel" hidden></div>' : "");
}

function buildOrbitShowcaseHtml(business) {
  if (listShowcaseProducts(business).length < 2) { return ""; }
  return '<section class="plan-showcase orbit-showcase" aria-roledescription="carrossel" aria-label="Destaques do dia do ' + escapeHtmlText(business.businessName) + '">' +
    '<div class="showcase-head"><h2 class="section-heading">Lanche do dia</h2><span class="orbit-counter" aria-hidden="true"></span></div>' +
    '<div class="orbit-stage" tabindex="0" aria-label="Use as setas para trocar de lanche">' +
    '<svg class="orbit-arc" viewBox="0 0 320 180" preserveAspectRatio="none" aria-hidden="true"><path d="M0 180 Q160 -40 320 180Z"/></svg>' +
    '<div class="orbit-dish-slot"></div>' +
    '<button type="button" class="orbit-step orbit-step-prev" aria-label="Lanche anterior">‹</button>' +
    '<button type="button" class="orbit-step orbit-step-next" aria-label="Próximo lanche">›</button></div>' +
    '<div class="orbit-info" aria-live="polite"></div></section>';
}

/* Shelf and orbit show the product photo (Plus and Pro, as the shop dressed it) or the emoji. */
function buildShelfPictureHtml(business, menuProduct) {
  var adView = resolveProductAd(business, menuProduct);
  return adView.photoSrc ? buildProductAdPictureHtml(adView, "shelf") : (menuProduct.productEmoji || "🍽️");
}

function buildOrbitFoodHtml(business, menuProduct) {
  var adView = resolveProductAd(business, menuProduct);
  return adView.photoSrc ? '<img class="orbit-dish-photo" src="' + escapeHtmlText(adView.photoSrc) + '" alt="" decoding="async">' : (menuProduct.productEmoji || "🍽️");
}

function buildShelfShowcaseHtml(business) {
  var shelfProducts = listShowcaseProducts(business);
  if (shelfProducts.length < 2) { return ""; }
  var shelfRows = [];
  for (var rowStart = 0; rowStart < shelfProducts.length; rowStart += 3) { shelfRows.push(shelfProducts.slice(rowStart, rowStart + 3)); }
  return '<section class="plan-showcase shelf-showcase" aria-label="Destaques da vitrine">' +
    '<div class="showcase-head"><h2 class="section-heading">Destaques da vitrine</h2></div>' +
    '<div class="shelf-case"><span class="shelf-glass-shine" aria-hidden="true"></span>' + shelfRows.map(function (shelfRow) {
      return '<div class="shelf-row">' + shelfRow.map(function (menuProduct, itemIndex) {
        return '<button type="button" class="shelf-item" style="--item-index:' + itemIndex + '" data-shelf-product-slug="' + escapeHtmlText(menuProduct.productSlug) + '">' +
          '<span class="shelf-item-emoji" aria-hidden="true">' + buildShelfPictureHtml(business, menuProduct) + "</span>" +
          '<span class="shelf-item-name">' + escapeHtmlText(menuProduct.productName) + "</span>" +
          '<span class="shelf-item-tag">' + formatPriceCentsAsBRL(menuProduct.priceCents) + "</span></button>";
      }).join("") + '<span class="shelf-plank" aria-hidden="true"></span></div>';
    }).join("") + "</div></section>";
}

function buildPlanShowcasesHtml(business) {
  var showcaseHtml = buildPlanDemoBandHtml(business) + buildPlanToolsHtml(business);
  if (isMerchantFeatureEnabled(business, "featured_product_showcase") && business.showcaseStyle === "kaiten") {
    return showcaseHtml + buildKaitenShowcaseHtml(business);
  }
  if (isMerchantFeatureEnabled(business, "featured_product_showcase") && business.showcaseStyle === "orbit") {
    return showcaseHtml + buildOrbitShowcaseHtml(business);
  }
  if (isMerchantFeatureEnabled(business, "featured_highlights")) { return showcaseHtml + buildShelfShowcaseHtml(business); }
  return showcaseHtml;
}

/* Orbit: the dish swings out over the top on a wide arc and the next one swings in from the other side;
   the arc behind changes tint and the name wipes in. Reduced motion swaps in place. */
function wireOrbitShowcase(screenRootElement, business) {
  var stageElement = screenRootElement.querySelector(".orbit-stage");
  if (!stageElement) { return; }
  var orbitProducts = listShowcaseProducts(business);
  var slotElement = stageElement.querySelector(".orbit-dish-slot");
  var infoElement = screenRootElement.querySelector(".orbit-info");
  var counterElement = screenRootElement.querySelector(".orbit-counter");
  var arcPathElement = stageElement.querySelector(".orbit-arc path");
  var prefersReducedMotion = readPrefersReducedMotion();
  var currentIndex = 0;
  var swipeStartX = null;

  function buildDishElement(menuProduct) {
    var dishButton = document.createElement("button");
    dishButton.type = "button";
    dishButton.className = "orbit-dish";
    dishButton.setAttribute("aria-label", "Abrir " + menuProduct.productName);
    dishButton.innerHTML = '<span class="orbit-dish-plate" aria-hidden="true"></span><span class="orbit-dish-food" aria-hidden="true">' + buildOrbitFoodHtml(business, menuProduct) + "</span>";
    dishButton.addEventListener("click", function () { openProductSpotlight(business, menuProduct, dishButton); });
    return dishButton;
  }
  function showInfo(menuProduct) {
    var nameWords = menuProduct.productName.split(" ");
    infoElement.innerHTML = '<p class="orbit-title"><span class="orbit-title-thin">' + escapeHtmlText(nameWords.slice(0, -1).join(" ")) + "</span> " +
      '<span class="orbit-title-bold">' + escapeHtmlText(nameWords[nameWords.length - 1]) + "</span></p>" +
      '<p class="orbit-description">' + escapeHtmlText(menuProduct.productDescription) + "</p>" +
      '<div class="orbit-buy"><span class="price-tag">' + formatPriceCentsAsBRL(menuProduct.priceCents) + "</span>" +
      '<button type="button" class="primary-button orbit-buy-button">Quero esse</button></div>';
    infoElement.querySelector(".orbit-buy-button").addEventListener("click", function () { openProductSheet(business, menuProduct); });
    counterElement.textContent = (currentIndex + 1) + " de " + orbitProducts.length;
    arcPathElement.style.fill = ORBIT_TINTS[currentIndex % ORBIT_TINTS.length];
    if (!prefersReducedMotion && typeof infoElement.animate === "function") {
      infoElement.querySelector(".orbit-title-thin").animate([{ clipPath: "inset(0 0 0 100%)" }, { clipPath: "inset(0 0 0 0)" }], { duration: 420, easing: "cubic-bezier(0.165, 0.84, 0.44, 1)" });
      infoElement.querySelector(".orbit-title-bold").animate([{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }], { duration: 480, delay: 60, easing: "cubic-bezier(0.165, 0.84, 0.44, 1)", fill: "backwards" });
    }
  }
  function goToStep(stepDelta) {
    var stepResult = stepShowcaseIndex(currentIndex, stepDelta, orbitProducts.length);
    if (stepResult.code !== "SUCCESS_STEPPED") { return; }
    currentIndex = stepResult.nextIndex;
    var dishElements = Array.prototype.slice.call(slotElement.querySelectorAll(".orbit-dish"));
    var swapPlan = planOrbitDishSwap(dishElements.map(function (dishElement, dishIndex) {
      return { dishKey: dishIndex, isLeaving: dishElement.classList.contains("is-leaving") };
    }));
    swapPlan.removeNowKeys.forEach(function (dishKey) { dishElements[dishKey].remove(); });
    var oldDish = swapPlan.retireKey === null ? null : dishElements[swapPlan.retireKey];
    var newDish = buildDishElement(orbitProducts[currentIndex]);
    slotElement.appendChild(newDish);
    showInfo(orbitProducts[currentIndex]);
    if (prefersReducedMotion || typeof newDish.animate !== "function") { if (oldDish) { oldDish.remove(); } return; }
    var exitAngle = stepResult.exitSide === "left" ? -78 : 78;
    if (oldDish) {
      oldDish.classList.add("is-leaving");
      oldDish.disabled = true;
      oldDish.setAttribute("aria-hidden", "true");
      oldDish.getAnimations().forEach(function (runningAnimation) { runningAnimation.cancel(); });
      oldDish.animate([{ transform: "rotate(0deg)", opacity: 1 }, { transform: "rotate(" + exitAngle + "deg)", opacity: 0 }],
        { duration: 560, easing: "cubic-bezier(0.55, 0, 0.45, 1)", fill: "forwards" }).onfinish = function () { oldDish.remove(); };
    }
    newDish.animate([{ transform: "rotate(" + (-exitAngle) + "deg)", opacity: 0 }, { transform: "rotate(0deg)", opacity: 1 }],
      { duration: 620, easing: "cubic-bezier(0.34, 1.3, 0.64, 1)" });
  }
  slotElement.appendChild(buildDishElement(orbitProducts[0]));
  showInfo(orbitProducts[0]);
  stageElement.querySelector(".orbit-step-prev").addEventListener("click", function () { goToStep(-1); });
  stageElement.querySelector(".orbit-step-next").addEventListener("click", function () { goToStep(1); });
  stageElement.addEventListener("keydown", function (keyEvent) {
    if (keyEvent.key === "ArrowLeft") { keyEvent.preventDefault(); goToStep(-1); }
    if (keyEvent.key === "ArrowRight") { keyEvent.preventDefault(); goToStep(1); }
  });
  stageElement.addEventListener("pointerdown", function (pointerEvent) { swipeStartX = pointerEvent.clientX; });
  stageElement.addEventListener("pointerup", function (pointerEvent) {
    if (swipeStartX === null) { return; }
    var swipeDistance = pointerEvent.clientX - swipeStartX;
    swipeStartX = null;
    if (Math.abs(swipeDistance) > 40) { goToStep(swipeDistance < 0 ? 1 : -1); }
  });
}

function wireShelfShowcase(screenRootElement, business) {
  screenRootElement.querySelectorAll("[data-shelf-product-slug]").forEach(function (shelfButton) {
    shelfButton.addEventListener("click", function () {
      var menuProduct = findMenuProductBySlug(business, shelfButton.getAttribute("data-shelf-product-slug"));
      if (menuProduct) { openProductSpotlight(business, menuProduct, shelfButton.querySelector(".shelf-item-emoji") || shelfButton); }
    });
  });
}

/* QR of the store: the button opens a panel with the code and "Copiar link"; the label rolls letter by letter. */
function wireStoreQrPanel(screenRootElement, business) {
  var qrButton = screenRootElement.querySelector('[data-plan-tool="qr"]');
  var panelElement = screenRootElement.querySelector(".store-qr-panel");
  if (!qrButton || !panelElement) { return; }
  var linkResult = buildStoreLinkUrl(PUBLIC_STORE_BASE_URL, business.businessSlug);
  qrButton.addEventListener("click", function () {
    var willOpen = panelElement.hidden;
    if (willOpen && !panelElement.innerHTML) {
      var qrSvg = linkResult.code === "SUCCESS_LINK_BUILT" ? buildQrCodeSvg(encodeQrCodeMatrix(linkResult.linkUrl), "QR code da loja " + business.businessName) : "";
      panelElement.innerHTML = '<div class="store-qr-code">' + (qrSvg || '<p class="muted-text">Não deu para gerar o QR code.</p>') + "</div>" +
        '<div><p class="store-qr-title">Cole no balcão, na sacola ou no cardápio impresso</p>' +
        '<p class="store-qr-url">' + escapeHtmlText(linkResult.linkUrl ? linkResult.linkUrl.replace(/^https:\/\//, "") : "") + "</p>" +
        '<button type="button" class="showcase-chip store-qr-copy"><span class="letter-roll" aria-live="polite">Copiar link</span></button></div>';
      panelElement.querySelector(".store-qr-copy").addEventListener("click", function () {
        copyTextWithClipboardApi(navigator.clipboard, linkResult.linkUrl || "").then(function (copyResult) {
          rollLetters(panelElement.querySelector(".letter-roll"), copyResult.code === "SUCCESS_TEXT_COPIED" ? "Link copiado ✓" : "Copie da barra acima");
        });
      });
    }
    panelElement.hidden = !willOpen;
    qrButton.setAttribute("aria-expanded", willOpen ? "true" : "false");
    if (willOpen && !readPrefersReducedMotion() && typeof panelElement.animate === "function") {
      panelElement.animate([{ opacity: 0, transform: "translateY(-8px) scale(0.98)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: "cubic-bezier(0.34, 1.3, 0.64, 1)" });
    }
  });
}

function rollLetters(hostElement, newText) {
  if (!hostElement) { return; }
  if (readPrefersReducedMotion()) { hostElement.textContent = newText; return; }
  hostElement.innerHTML = newText.split("").map(function (letter, letterIndex) {
    return '<span class="letter-roll-char" style="animation-delay:' + (letterIndex * 22) + 'ms">' + (letter === " " ? "&nbsp;" : escapeHtmlText(letter)) + "</span>";
  }).join("");
}

/* Gives a modal its own history entry, like the product sheet: the phone's back button closes it and stays
   on the page. release() goes back one step when the modal closes by itself; with a callback it waits for
   that step before running it (so a sheet opened next does not get closed by the late popstate). */
function attachModalHistoryEntry(onBack) {
  var historyEntry = { isActive: false };
  try { window.history.pushState({ showcaseModalOpen: true }, ""); historyEntry.isActive = true; } catch (historyError) { /* file:// on some browsers */ }
  function handlePopState() {
    if (!historyEntry.isActive) { return; }
    historyEntry.isActive = false;
    window.removeEventListener("popstate", handlePopState);
    onBack();
  }
  window.addEventListener("popstate", handlePopState);
  historyEntry.drop = function () { historyEntry.isActive = false; window.removeEventListener("popstate", handlePopState); };
  historyEntry.release = function (afterRelease) {
    var wasActive = historyEntry.isActive;
    historyEntry.drop();
    if (!wasActive || !isHistoryEntryMarked("showcaseModalOpen")) { if (afterRelease) { afterRelease(); } return; }
    if (!afterRelease) { window.history.back(); return; }
    var hasFinished = false;
    function finishRelease() {
      if (hasFinished) { return; }
      hasFinished = true;
      window.removeEventListener("popstate", finishRelease);
      afterRelease();
    }
    window.addEventListener("popstate", finishRelease);
    window.setTimeout(finishRelease, 400);
    window.history.back();
  };
  return historyEntry;
}

/* Small modal on the bottom-sheet look: Esc, backdrop and ✕ close it, Tab stays inside, focus returns. */
function openShowcaseSheet(titleText, bodyHtml) {
  var overlayElement = document.createElement("div");
  overlayElement.className = "sheet-overlay";
  overlayElement.innerHTML = '<div class="product-sheet showcase-sheet" role="dialog" aria-modal="true" aria-labelledby="showcase-sheet-title">' +
    '<div class="sheet-head"><h2 class="sheet-title" id="showcase-sheet-title" tabindex="-1">' + escapeHtmlText(titleText) + "</h2>" +
    '<button type="button" class="sheet-close-button" aria-label="Fechar">✕</button></div>' + bodyHtml + "</div>";
  var previouslyFocusedElement = document.activeElement;
  document.body.appendChild(overlayElement);
  document.body.classList.add("sheet-open");
  var openedAtMs = Date.now();
  var historyEntry = attachModalHistoryEntry(function () { removeSheet(); });
  function removeSheet() {
    if (!overlayElement.isConnected) { return; }
    document.removeEventListener("keydown", handleKeydown);
    window.removeEventListener("hashchange", closeOnNavigation);
    overlayElement.querySelectorAll("video").forEach(function (videoElement) { videoElement.pause(); });
    overlayElement.remove();
    if (!document.querySelector(".sheet-overlay, .dish-dialog, .product-spotlight")) { document.body.classList.remove("sheet-open"); }
    if (previouslyFocusedElement && typeof previouslyFocusedElement.focus === "function" && document.body.contains(previouslyFocusedElement)) { previouslyFocusedElement.focus(); }
  }
  function closeSheet() {
    if (!overlayElement.isConnected) { return; }
    removeSheet();
    historyEntry.release();
  }
  function closeOnNavigation() { historyEntry.drop(); removeSheet(); }
  function handleKeydown(keyEvent) {
    if (keyEvent.key === "Escape") { closeSheet(); return; }
    if (keyEvent.key !== "Tab") { return; }
    var focusableElements = Array.prototype.slice.call(overlayElement.querySelectorAll("button:not([disabled]), input, [href], video[controls]"));
    var targetIndex = pickFocusTrapTargetIndex(focusableElements.length, focusableElements.indexOf(document.activeElement), keyEvent.shiftKey);
    if (targetIndex < 0) { return; }
    keyEvent.preventDefault();
    focusableElements[targetIndex].focus();
  }
  document.addEventListener("keydown", handleKeydown);
  window.addEventListener("hashchange", closeOnNavigation);
  overlayElement.addEventListener("click", function (clickEvent) {
    if (clickEvent.target === overlayElement && !isBackdropTapTooSoon(openedAtMs, Date.now())) { closeSheet(); }
  });
  overlayElement.querySelector(".sheet-close-button").addEventListener("click", closeSheet);
  overlayElement.querySelector("#showcase-sheet-title").focus();
  return { overlayElement: overlayElement, closeSheet: closeSheet };
}

/* Short product video: lazy-loaded MP4, chaptered timeline, play/pause, mute, keyboard (space, arrows, M). */
function openProductVideoSheet(business) {
  var productVideo = business.productVideo;
  var sheet = openShowcaseSheet("Vídeo do prato", '<div class="video-frame"><video class="video-element" playsinline preload="none" muted poster="' + escapeHtmlText(productVideo.posterSrc) + '"' +
    ' aria-label="' + escapeHtmlText(productVideo.videoCaption) + '"></video>' +
    '<button type="button" class="video-big-play" aria-label="Tocar vídeo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg></button></div>' +
    '<div class="video-controls"><button type="button" class="video-control video-play-toggle" aria-label="Tocar">▶</button>' +
    '<div class="video-timeline" role="slider" tabindex="0" aria-label="Posição do vídeo" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"></div>' +
    '<span class="video-clock">0:00</span><button type="button" class="video-control video-mute-toggle" aria-pressed="true" aria-label="Som desligado">🔇</button></div>' +
    '<p class="video-chapter-now" aria-live="polite"></p><p class="muted-text">' + escapeHtmlText(productVideo.videoCaption) + "</p>");
  var overlayElement = sheet.overlayElement;
  var videoElement = overlayElement.querySelector("video");
  var timelineElement = overlayElement.querySelector(".video-timeline");
  var playToggle = overlayElement.querySelector(".video-play-toggle");
  var bigPlay = overlayElement.querySelector(".video-big-play");
  var muteToggle = overlayElement.querySelector(".video-mute-toggle");
  var clockElement = overlayElement.querySelector(".video-clock");
  var chapterElement = overlayElement.querySelector(".video-chapter-now");
  var chapterSegments = [];
  function ensureSource() { if (!videoElement.getAttribute("src")) { videoElement.src = productVideo.videoSrc; } }
  function drawTimeline() {
    chapterSegments = buildVideoChapterSegments(productVideo.videoChapters || [], videoElement.duration);
    if (chapterSegments.length === 0) { chapterSegments = [{ chapterTitle: "", startSeconds: 0, endSeconds: videoElement.duration, widthPercent: 100 }]; }
    timelineElement.innerHTML = chapterSegments.map(function (chapterSegment) {
      return '<span class="video-segment" style="width:' + chapterSegment.widthPercent.toFixed(2) + '%" title="' + escapeHtmlText(chapterSegment.chapterTitle) + '"><span class="video-segment-fill"></span></span>';
    }).join("");
  }
  function refreshProgress() {
    var currentSeconds = videoElement.currentTime;
    var fillElements = timelineElement.querySelectorAll(".video-segment-fill");
    chapterSegments.forEach(function (chapterSegment, segmentIndex) {
      var segmentLength = Math.max(0.001, chapterSegment.endSeconds - chapterSegment.startSeconds);
      var fillRatio = Math.max(0, Math.min(1, (currentSeconds - chapterSegment.startSeconds) / segmentLength));
      if (fillElements[segmentIndex]) { fillElements[segmentIndex].style.transform = "scaleX(" + fillRatio.toFixed(3) + ")"; }
    });
    clockElement.textContent = formatVideoClock(currentSeconds) + " / " + formatVideoClock(videoElement.duration || 0);
    timelineElement.setAttribute("aria-valuenow", String(Math.round(videoElement.duration ? currentSeconds / videoElement.duration * 100 : 0)));
    var chapterSegment = chapterSegments[findVideoChapterIndex(chapterSegments, currentSeconds)];
    var chapterText = chapterSegment && chapterSegment.chapterTitle ? "Agora: " + chapterSegment.chapterTitle : "";
    if (chapterElement.textContent !== chapterText) { chapterElement.textContent = chapterText; }
  }
  function togglePlay() {
    ensureSource();
    if (videoElement.paused) { videoElement.play().catch(function () { showToastMessage("Não deu para tocar o vídeo aqui."); }); return; }
    videoElement.pause();
  }
  function seekToRatio(ratio) {
    if (!videoElement.duration) { return; }
    videoElement.currentTime = Math.max(0, Math.min(videoElement.duration, ratio * videoElement.duration));
    refreshProgress();
  }
  videoElement.addEventListener("loadedmetadata", function () { drawTimeline(); refreshProgress(); });
  videoElement.addEventListener("timeupdate", refreshProgress);
  videoElement.addEventListener("play", function () { playToggle.textContent = "❚❚"; playToggle.setAttribute("aria-label", "Pausar"); bigPlay.hidden = true; });
  videoElement.addEventListener("pause", function () { playToggle.textContent = "▶"; playToggle.setAttribute("aria-label", "Tocar"); });
  videoElement.addEventListener("ended", function () { bigPlay.hidden = false; });
  videoElement.addEventListener("click", togglePlay);
  bigPlay.addEventListener("click", togglePlay);
  playToggle.addEventListener("click", togglePlay);
  muteToggle.addEventListener("click", function () {
    videoElement.muted = !videoElement.muted;
    muteToggle.setAttribute("aria-pressed", videoElement.muted ? "true" : "false");
    muteToggle.setAttribute("aria-label", videoElement.muted ? "Som desligado" : "Som ligado");
    muteToggle.textContent = videoElement.muted ? "🔇" : "🔊";
  });
  timelineElement.addEventListener("click", function (clickEvent) {
    ensureSource();
    var timelineBox = timelineElement.getBoundingClientRect();
    seekToRatio((clickEvent.clientX - timelineBox.left) / timelineBox.width);
  });
  overlayElement.addEventListener("keydown", function (keyEvent) {
    if (keyEvent.target.tagName === "BUTTON" && (keyEvent.key === " " || keyEvent.key === "Enter")) { return; }
    if (keyEvent.key === " ") { keyEvent.preventDefault(); togglePlay(); }
    if (keyEvent.key === "ArrowRight") { keyEvent.preventDefault(); videoElement.currentTime = Math.min(videoElement.duration || 0, videoElement.currentTime + 1); }
    if (keyEvent.key === "ArrowLeft") { keyEvent.preventDefault(); videoElement.currentTime = Math.max(0, videoElement.currentTime - 1); }
    if (keyEvent.key === "m" || keyEvent.key === "M") { muteToggle.click(); }
  });
  ensureSource();
}

/* Story image: drawn on a canvas at 1080 × 1920 so the merchant can post it; nothing leaves the phone. */
function drawStoryImage(canvasElement, storyLayout) {
  var drawContext = canvasElement.getContext("2d");
  if (!drawContext) { return false; }
  canvasElement.width = storyLayout.width;
  canvasElement.height = storyLayout.height;
  drawContext.fillStyle = storyLayout.paintColor;
  drawContext.fillRect(0, 0, storyLayout.width, storyLayout.height);
  var stripeWidth = 135;
  for (var stripeX = 0; stripeX < storyLayout.width; stripeX += stripeWidth * 2) {
    drawContext.fillStyle = storyLayout.stripeColor;
    drawContext.fillRect(stripeX + stripeWidth, 0, stripeWidth, 230);
    drawContext.beginPath();
    drawContext.arc(stripeX + stripeWidth * 1.5, 230, stripeWidth / 2, 0, Math.PI);
    drawContext.fill();
  }
  drawContext.fillStyle = "#FFFFFF";
  drawContext.beginPath();
  drawContext.arc(540, 820, 330, 0, Math.PI * 2);
  drawContext.fill();
  drawContext.textAlign = "center";
  drawContext.textBaseline = "middle";
  drawContext.font = "380px 'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif";
  drawContext.fillText(storyLayout.productEmoji, 540, 840);
  drawContext.fillStyle = "#FFFFFF";
  drawContext.font = "700 64px 'Bricolage Grotesque', system-ui, sans-serif";
  drawContext.fillText(storyLayout.storeName.toUpperCase(), 540, 360);
  drawContext.font = "800 92px 'Bricolage Grotesque', system-ui, sans-serif";
  storyLayout.nameLines.forEach(function (nameLine) { drawContext.fillText(nameLine.lineText, 540, nameLine.lineY); });
  drawContext.save();
  drawContext.translate(540, storyLayout.priceY);
  drawContext.rotate(-0.04);
  drawContext.fillStyle = "#FFF4D4";
  drawContext.fillRect(-230, -62, 460, 124);
  drawContext.fillStyle = "#14211A";
  drawContext.font = "800 84px 'Bricolage Grotesque', system-ui, sans-serif";
  drawContext.fillText(storyLayout.priceText, 0, 4);
  drawContext.restore();
  drawContext.fillStyle = "#FFFFFF";
  drawContext.font = "700 50px 'Bricolage Grotesque', system-ui, sans-serif";
  drawContext.fillText(storyLayout.footerText, 540, storyLayout.footerY);
  var urlFontSize = 40;
  do {
    drawContext.font = "500 " + urlFontSize + "px 'Bricolage Grotesque', system-ui, sans-serif";
    urlFontSize -= 2;
  } while (urlFontSize > 18 && drawContext.measureText(storyLayout.footerUrlText).width > 960);
  drawContext.fillText(storyLayout.footerUrlText, 540, storyLayout.footerY + 70);
  return true;
}

function openStoryImageSheet(business) {
  var storyProducts = listShowcaseProducts(business);
  var optionsHtml = storyProducts.map(function (menuProduct, productIndex) {
    return '<option value="' + productIndex + '">' + escapeHtmlText(menuProduct.productName) + "</option>";
  }).join("");
  var sheet = openShowcaseSheet("Imagem para story", '<div class="field-group" style="margin:0 0 12px"><label class="field-label" for="story-product-select">Produto</label>' +
    '<select id="story-product-select" class="field-select">' + optionsHtml + "</select></div>" +
    '<div class="story-preview"><canvas class="story-canvas" role="img" aria-label="Prévia da imagem para story"></canvas></div>' +
    '<div class="story-actions"><a class="primary-button story-download" download="story.png" href="#">Baixar imagem</a></div>' +
    '<p class="muted-text">A imagem é feita aqui no celular, no tamanho do story (1080 × 1920).</p>');
  var overlayElement = sheet.overlayElement;
  var canvasElement = overlayElement.querySelector(".story-canvas");
  var downloadLink = overlayElement.querySelector(".story-download");
  var linkResult = buildStoreLinkUrl(PUBLIC_STORE_BASE_URL, business.businessSlug);
  function redraw() {
    var menuProduct = storyProducts[Number(overlayElement.querySelector("#story-product-select").value)] || storyProducts[0];
    var storyLayout = buildStoryImageLayout({ productName: menuProduct.productName, priceCents: menuProduct.priceCents, productEmoji: menuProduct.productEmoji,
      storeName: business.businessName, paintColor: pickFacadePaintColor(business), storeUrlText: linkResult.linkUrl ? linkResult.linkUrl.replace(/^https:\/\//, "") : "" });
    if (storyLayout.code !== "SUCCESS_LAYOUT_BUILT") { return; }
    storyLayout.priceText = formatPriceCentsAsBRL(menuProduct.priceCents);
    if (!drawStoryImage(canvasElement, storyLayout)) { return; }
    try { downloadLink.href = canvasElement.toDataURL("image/png"); } catch (taintError) { downloadLink.removeAttribute("href"); }
    downloadLink.download = business.businessSlug + "-" + menuProduct.productSlug + "-story.png";
  }
  overlayElement.querySelector("#story-product-select").addEventListener("change", redraw);
  if (document.fonts && document.fonts.ready) { document.fonts.ready.then(redraw); }
  redraw();
}

function wirePlanShowcases(screenRootElement, business) {
  wireKaitenShowcase(screenRootElement, business, function (beltDish, plateIndex, plateTotal, plateElement) {
    openKaitenDishDialog(business, beltDish, plateIndex, plateTotal, plateElement);
  });
  wireOrbitShowcase(screenRootElement, business);
  wireShelfShowcase(screenRootElement, business);
  wireStoreQrPanel(screenRootElement, business);
  var videoButton = screenRootElement.querySelector('[data-plan-tool="video"]');
  if (videoButton) { videoButton.addEventListener("click", function () { openProductVideoSheet(business); }); }
  var storyButton = screenRootElement.querySelector('[data-plan-tool="story"]');
  if (storyButton) { storyButton.addEventListener("click", function () { openStoryImageSheet(business); }); }
}
