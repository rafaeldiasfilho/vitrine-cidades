"use strict";
/* Business page: cover, info, menu (food) or price list (pharmacy), product sheet. */

function buildTodayHoursText(business) {
  return buildTodayHoursLabel(business.weeklyHours, new Date());
}

var STORE_FACT_ICONS = {
  hours: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  delivery: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-1.2 11.2a1.8 1.8 0 0 1-1.8 1.6H8a1.8 1.8 0 0 1-1.8-1.6Z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/></svg>',
  address: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.3"/></svg>',
  area: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3"/></svg>',
  phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5h3l1.5 4-2 1.2a11 11 0 0 0 6.3 6.3l1.2-2 4 1.5v3a2 2 0 0 1-2 2A16.5 16.5 0 0 1 4.5 5.5a2 2 0 0 1 2-2Z"/></svg>'
};

function buildDoorSignHtml(openStatus) {
  var signContent = buildDoorSignContent(openStatus);
  /* A small light pulses beside "Aberto" (adapted from the 21st diceui status reference); the word stays, colour is extra. */
  var openLightHtml = signContent.signVariant === "open" ? '<span class="door-sign-light" aria-hidden="true"></span>' : "";
  return '<div class="door-sign door-sign-' + signContent.signVariant + (signContent.isClosingSoon ? " door-sign-closing-soon" : "") + '">' +
    '<svg class="door-sign-cord" viewBox="0 0 64 26" aria-hidden="true"><path d="M8 26 32 4 56 26"/><circle cx="32" cy="4" r="3"/></svg>' +
    '<p class="door-sign-board"><span class="door-sign-title">' + openLightHtml + escapeHtmlText(signContent.signTitle) + "</span>" +
    '<span class="door-sign-detail">' + escapeHtmlText(signContent.signDetail) + "</span></p></div>";
}

function buildBusinessHeadHtml(business, openStatus) {
  var coverStyle = buildStoreColorStyle(business);
  var deliveryText = business.deliveryAvailable
    ? "Entrega " + describeDeliveryFee(business.deliveryFeeCents).feeLongText + (business.pickupAvailable ? " ou retirada" : "")
    : "Somente retirada no balcão";
  if (business.avgPrepMinutes > 0) { deliveryText += ". Fica pronto em ~" + business.avgPrepMinutes + " min"; }
  /* Pharmacy = directory (spec v1.1, 09/12): phone instead of pickup or prep time, which would suggest an order. */
  var serviceRow = Array.isArray(business.pharmacyProducts) ? ["phone", business.phoneLine] : ["delivery", deliveryText];
  /* Service shop (spec v1.1, 4.5): where it serves, not delivery or pickup. */
  if (Array.isArray(business.serviceSections)) { serviceRow = ["area", business.serviceArea]; }
  /* Retail (spec v1.1, 4.5): how to buy (at the counter, ask first), never a delivery promise. */
  if (Array.isArray(business.catalogSections)) { serviceRow = ["area", business.shoppingNote]; }
  var factRows = [["hours", buildTodayHoursText(business)], serviceRow, ["address", business.addressLine]];
  /* The facade, head, chips and share button sit in .store-hero: on a computer a shop with photos shows them instead of the facade. */
  /* Every shop opens with its own brand cover (light on Grátis, full on Plus/Pro); the painted facade is only a safety net. */
  var brandView = typeof resolveStoreBrand === "function" ? resolveStoreBrand(business) : { code: "ERROR_NO_BUSINESS" };
  var coverHtml = brandView.code === "SUCCESS_BRAND_RESOLVED" ? buildStoreBrandCoverHtml(business, openStatus, brandView)
    : '<div class="business-cover store-color-fill" style="' + coverStyle + '"><span class="facade-awning" aria-hidden="true"></span>' +
    '<a class="back-button" href="#/categoria/' + business.categorySlug + '" aria-label="Voltar">←</a>' +
    '<span class="facade-signboard" aria-hidden="true">' + escapeHtmlText(business.businessName) + "</span>" +
    '<span class="facade-window" aria-hidden="true">' + business.coverEmoji + "</span>" + buildDoorSignHtml(openStatus) + "</div>";
  return buildStoreHeroHtml(business, openStatus, coverHtml +
    '<div class="business-head"><h1 class="screen-title">' + escapeHtmlText(business.businessName) + "</h1>" +
    '<ul class="store-facts">' + factRows.map(function (factRow) {
      return '<li class="store-fact">' + STORE_FACT_ICONS[factRow[0]] + "<span>" + escapeHtmlText(factRow[1]) + "</span></li>";
    }).join("") + "</ul></div>" +
    '<div class="payment-chip-row">' + business.paymentMethods.map(function (paymentMethod) {
      return '<span class="payment-chip">' + escapeHtmlText(paymentMethod) + "</span>";
    }).join("") + "</div>") +
    buildOperatingNoticeHtml(openStatus, business);
}

/* Simpler store page (Rafael 12/12, "sem se perder"): the top only helps to order (cover, hours, delivery, payment, then the menu).
   Everything else about the shop (price promise, seal, who runs it, share, QR, plan note) waits in "Sobre a loja", after the menu. */
function buildStoreAboutHtml(business) {
  /* A pharmacy already has "Sobre esta farmácia" above: its fold is about the business data instead (no two "Sobre" in a row). */
  var aboutTitle = Array.isArray(business.pharmacyProducts) ? "Mais dados da farmácia" : "Sobre a loja";
  return '<details class="store-about"><summary class="store-about-summary">' + aboutTitle + '</summary><div class="store-about-body">' +
    buildStorePromiseSealHtml(business) + buildProfileBadgeHtml(business) + buildStoreTrustHtml(business) +
    buildStoreShareButtonHtml(business) + buildPlanDemoBandHtml(business) + buildPlanToolsHtml(business) + "</div></details>";
}

/* Spec v1.1, seção 6: the page always says whether the hours were confirmed today, or are just the usual ones. */
function closedNoticeTail(business) {
  if (business && Array.isArray(business.serviceSections)) { return describeServiceRequestKind(business).closedTail; }
  if (business && Array.isArray(business.catalogSections)) { return "Dá para ver o catálogo e preparar a pergunta; a loja responde quando abrir."; }
  if (business && Array.isArray(business.pharmacyProducts)) { return "Para falar com a farmácia, use o telefone quando ela abrir."; }
  return "Dá para ver o cardápio e montar o pedido, mas ele só é enviado quando o comércio abrir.";
}

function buildOperatingNoticeHtml(openStatus, business) {
  var operating = openStatus.operating;
  if (!operating) { return openStatus.isOpenNow ? "" : '<div class="closed-notice">Fechado agora. ' + escapeHtmlText(closedNoticeTail(business)) + "</div>"; }
  if (operating.stateKind === "on_duty") { return ""; }
  if (operating.stateKind === "closed_exceptional" || operating.stateKind === "closed_by_hours") {
    return '<div class="closed-notice">' + escapeHtmlText(operating.noticeText) +
      escapeHtmlText(closedNoticeTail(business)) + "</div>";
  }
  return '<div class="operating-notice operating-' + operating.stateKind + '" role="status">' + escapeHtmlText(operating.noticeText) + "</div>";
}

/* "Compartilhar loja": the phone's share menu where there is one, otherwise WhatsApp with the store link. */
function buildStoreShareButtonHtml(business) {
  var linkResult = buildStoreLinkUrl(PUBLIC_STORE_BASE_URL, business.businessSlug);
  var shareText = linkResult.code === "SUCCESS_LINK_BUILT" ? buildStoreShareMessage(business.businessName, linkResult.linkUrl) : "";
  var whatsappLink = buildWhatsappShareLinkWithoutNumber(shareText);
  if (whatsappLink.code !== "SUCCESS_LINK_BUILT") { return ""; }
  return '<div class="store-share-row"><a class="ghost-button store-share-button" id="store-share-button" href="' + escapeHtmlText(whatsappLink.linkUrl) +
    '" target="_blank" rel="noopener" data-share-url="' + escapeHtmlText(linkResult.linkUrl) + '">' +
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4"/></svg>' +
    "Compartilhar loja</a></div>";
}

function wireStoreShareButton(screenRootElement, business) {
  var shareButton = screenRootElement.querySelector("#store-share-button");
  if (!shareButton || typeof navigator.share !== "function") { return; }
  shareButton.addEventListener("click", function (clickEvent) {
    clickEvent.preventDefault();
    var shareUrl = shareButton.getAttribute("data-share-url");
    navigator.share({ title: business.businessName, text: business.businessName + ": cardápio e pedido pelo WhatsApp", url: shareUrl })
      .catch(function () { /* closed the share menu: nothing to do */ });
  });
}

/* A share link (product or category): the phone's share menu where there is one, otherwise WhatsApp with the link. */
function buildShareLinkHtml(shareText, shareUrl, shareTitle, labelText) {
  var whatsappLink = buildWhatsappShareLinkWithoutNumber(shareText);
  if (whatsappLink.code !== "SUCCESS_LINK_BUILT") { return ""; }
  return '<a class="ghost-button share-link-button" href="' + escapeHtmlText(whatsappLink.linkUrl) + '" target="_blank" rel="noopener" data-share-link-url="' +
    escapeHtmlText(shareUrl) + '" data-share-link-title="' + escapeHtmlText(shareTitle) + '" data-share-link-text="' + escapeHtmlText(shareText) + '">' + escapeHtmlText(labelText) + "</a>";
}

function wireShareLinks(rootElement) {
  if (typeof navigator.share !== "function") { return; }
  rootElement.querySelectorAll("[data-share-link-url]").forEach(function (shareLink) {
    shareLink.addEventListener("click", function (clickEvent) {
      clickEvent.preventDefault();
      navigator.share({ title: shareLink.getAttribute("data-share-link-title"), text: shareLink.getAttribute("data-share-link-text").split("\n")[0], url: shareLink.getAttribute("data-share-link-url") })
        .catch(function () { /* closed the share menu: nothing to do */ });
    });
  });
}

function buildProductShareLinkHtml(business, menuProduct) {
  var linkResult = buildProductLinkUrl(PUBLIC_STORE_BASE_URL, business.businessSlug, menuProduct.productSlug);
  if (linkResult.code !== "SUCCESS_LINK_BUILT") { return ""; }
  return buildShareLinkHtml(buildProductShareMessage(menuProduct.productName, business.businessName, linkResult.linkUrl), linkResult.linkUrl, menuProduct.productName, "Compartilhar este produto");
}

function buildMenuSectionsHtml(business) {
  var sectionsHtml = business.menuSections.map(function (menuSection, sectionIndex) {
    var productRows = menuSection.products.map(function (menuProduct) {
      var productTags = "";
      if (menuProduct.orderOnlyMinDays) { productTags += ' <span class="info-tag">sob encomenda, ' + menuProduct.orderOnlyMinDays + " dias</span>"; }
      if (menuProduct.soldOut) { productTags += ' <span class="info-tag tag-soldout">esgotado hoje</span>'; }
      productTags += buildOwnerTagsHtml(business, menuProduct); /* "feito hoje", serve N, allergens (screen_store_trust.js) */
      /* The picture is its own button: it opens the product big (spotlight); the rest of the row opens the order sheet. */
      return '<div class="menu-product-item' + (menuProduct.soldOut ? " product-sold-out" : "") + '">' +
        '<button type="button" class="menu-product-emoji menu-product-zoom menu-product-ad" data-zoom-product-slug="' + menuProduct.productSlug + '" aria-label="Ver ' + escapeHtmlText(menuProduct.productName) + ' em tamanho grande" style="' + buildStoreColorStyle(business) + '">' +
        buildProductAdPictureHtml(resolveProductAd(business, menuProduct), "thumb") +
        '<span class="menu-product-zoom-badge" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="10" cy="10" r="6"/><path d="M15 15l5 5"/></svg></span></button>' +
        '<button class="menu-product-row' + (menuProduct.soldOut ? " product-sold-out" : "") + '" data-product-slug="' + menuProduct.productSlug + '"' + (menuProduct.soldOut ? ' aria-disabled="true"' : "") + ">" +
        /* Name and price share one line joined by a dotted leader, like a printed menu (21st menu-1 reference). */
        '<span class="menu-product-text"><span class="menu-product-line"><span class="menu-product-name">' + escapeHtmlText(menuProduct.productName) + "</span>" +
        '<span class="menu-leader" aria-hidden="true"></span>' +
        '<span class="menu-product-price"><span class="price-tag">' + formatPriceCentsAsBRL(menuProduct.priceCents) + "</span></span></span>" + productTags +
        '<span class="menu-product-description">' + escapeHtmlText(menuProduct.productDescription) + "</span></span></button></div>" +
        (menuProduct.soldOut ? buildInterestButtonHtml(business, menuProduct) : "");
    }).join("");
    return '<section class="menu-section ad-frame-' + resolveSectionAdFrame(business, menuSection) + '" id="menu-section-' + sectionIndex + '"><h2 class="section-heading">' + escapeHtmlText(menuSection.sectionName) + '</h2><div class="business-list">' + productRows + "</div></section>";
  }).join("");
  return buildMenuSectionTabsHtml(business.menuSections) + sectionsHtml;
}

/* Sticky row of section names over the menu; only when there is more than one section. */
function buildMenuSectionTabsHtml(menuSections) {
  if (!Array.isArray(menuSections) || menuSections.length < 2) { return ""; }
  return '<nav class="menu-section-tabs" aria-label="Seções do cardápio"><span class="menu-section-tabs-pill" aria-hidden="true"></span>' +
    menuSections.map(function (menuSection, sectionIndex) {
      return '<button type="button" class="menu-section-tab" data-section-index="' + sectionIndex + '"' + (sectionIndex === 0 ? ' aria-current="true"' : "") + ">" +
        escapeHtmlText(menuSection.sectionName) + "</button>";
    }).join("") + "</nav>";
}

/* Marks the tab of the section in view and slides the pill under it; tapping a tab scrolls to its section. */
function wireMenuSectionTabs(screenRootElement) {
  var tabsElement = screenRootElement.querySelector(".menu-section-tabs");
  if (!tabsElement) { return; }
  var pillElement = tabsElement.querySelector(".menu-section-tabs-pill");
  var tabButtons = Array.prototype.slice.call(tabsElement.querySelectorAll(".menu-section-tab"));
  function markActiveTab(activeIndex) {
    tabButtons.forEach(function (tabButton, tabIndex) {
      if (tabIndex === activeIndex) { tabButton.setAttribute("aria-current", "true"); }
      if (tabIndex !== activeIndex) { tabButton.removeAttribute("aria-current"); }
    });
    var activeButton = tabButtons[activeIndex];
    if (!activeButton || !pillElement) { return; }
    pillElement.style.width = activeButton.offsetWidth + "px";
    pillElement.style.transform = "translateX(" + activeButton.offsetLeft + "px)";
    var targetScrollLeft = activeButton.offsetLeft - (tabsElement.clientWidth - activeButton.offsetWidth) / 2;
    tabsElement.scrollLeft = Math.max(0, targetScrollLeft);
  }
  tabButtons.forEach(function (tabButton, tabIndex) {
    tabButton.addEventListener("click", function () {
      var sectionElement = document.getElementById("menu-section-" + tabIndex);
      if (!sectionElement) { return; }
      markActiveTab(tabIndex);
      sectionElement.scrollIntoView({ behavior: readPrefersReducedMotion() ? "auto" : "smooth", block: "start" });
    });
  });
  markActiveTab(0);
  if (typeof IntersectionObserver !== "function") { return; }
  var sectionObserver = new IntersectionObserver(function (observedEntries) {
    observedEntries.forEach(function (observedEntry) {
      if (!observedEntry.isIntersecting) { return; }
      markActiveTab(Number(observedEntry.target.id.replace("menu-section-", "")));
    });
  }, { root: readAppScrollRoot(), rootMargin: "-90px 0px -65% 0px" });
  screenRootElement.querySelectorAll(".menu-section").forEach(function (sectionElement) { sectionObserver.observe(sectionElement); });
}

/* Especificação Mestra v1.1 (09/12), gate regulatório: a farmácia é só diretório (endereço, telefone, horário,
   plantão). Nenhum remédio aparece como produto, sem preço e sem comparação, até haver parecer jurídico e sanitário. */
function buildPharmacyDirectoryNoteHtml(business) {
  return '<h2 class="section-heading">Sobre esta farmácia</h2>' +
    '<div class="demo-footer-note pharmacy-directory-note">Aqui aparecem só endereço, telefone, horário e plantão de ' + escapeHtmlText(business.businessName) +
    '. Para saber de remédios, preços ou entrega, fale direto com a farmácia. O Vitrine não vende nem indica remédios.</div>';
}

function findMenuProductBySlug(business, productSlug) {
  var foundProduct = null;
  (business.menuSections || []).forEach(function (menuSection) {
    menuSection.products.forEach(function (menuProduct) {
      if (menuProduct.productSlug === productSlug) { foundProduct = menuProduct; }
    });
  });
  return foundProduct;
}

/* " store-brand-<theme>" lets the whole store page (titles, tabs, price tags) wear the brand's letters and colours. */
function buildStoreBrandScopeClassName(business) {
  if (typeof resolveStoreBrand !== "function") { return ""; }
  var brandView = resolveStoreBrand(business);
  return brandView.code === "SUCCESS_BRAND_RESOLVED" ? " store-brand store-brand-" + brandView.theme : "";
}

function renderBusinessScreen(screenRootElement, businessSlug, sharedProductSlug) {
  var business = findDemoBusinessBySlug(businessSlug);
  if (!business) {
    screenRootElement.innerHTML = '<div class="empty-state"><div class="empty-state-emoji" aria-hidden="true">🏪</div><h1 class="screen-title">Comércio não encontrado</h1>' +
      "<p>O link pode estar errado ou o comércio saiu da vitrine.</p></div>" +
      '<a class="primary-button empty-state-action" href="#/">Voltar ao início</a>';
    return;
  }
  var openStatus = getBusinessOpenStatusNow(business);
  var isPharmacyBusiness = Array.isArray(business.pharmacyProducts);
  var isServiceBusiness = Array.isArray(business.serviceSections);
  var isRetailBusiness = Array.isArray(business.catalogSections);
  var planClassNames = buildMerchantPlanClassNames(business, readPrefersReducedMotion());
  /* On a computer the order slip sits beside the menu (screen_desktop_cart_panel.js); on a phone CSS hides it. */
  screenRootElement.innerHTML = '<div class="business-layout"><div class="business-plan-scope ' + planClassNames + buildStoreBrandScopeClassName(business) + '">' + buildBusinessHeadHtml(business, openStatus) + buildPlanShowcasesHtml(business) +
    buildLeftoverCardHtml(business) +
    (isServiceBusiness ? buildServiceListHtml(business) + buildStoreAboutHtml(business) : isRetailBusiness ? buildRetailCatalogHtml(business) + buildStoreAboutHtml(business)
      : isPharmacyBusiness ? buildPharmacyDirectoryNoteHtml(business) + buildStoreAboutHtml(business) : buildMenuSectionsHtml(business) + buildStoreAboutHtml(business) + buildOwnerTagsFootnoteHtml(business) +
      buildPhotoCreditsHtml(business)) + buildReportErrorButtonHtml(business) + "</div>" +
    (isPharmacyBusiness || isServiceBusiness || isRetailBusiness ? "" : buildDesktopCartPanelHtml(business)) + "</div>";
  wireDesktopCartPanel(screenRootElement);

  wireMenuSectionTabs(screenRootElement);
  wireStoreHero(screenRootElement);
  wireStoreShareButton(screenRootElement, business);
  wireStoreTrust(screenRootElement, business);
  wireCommunityReports(screenRootElement, business);
  wireProfileClaim(screenRootElement, business);
  if (isServiceBusiness) { wireServicePage(screenRootElement, business); }
  if (isRetailBusiness) { wireRetailPage(screenRootElement, business); }
  wirePlanShowcases(screenRootElement, business);
  /* A shared product link opens the shop and the product itself; a sold-out or missing product just shows the shop. */
  if (sharedProductSlug && !isPharmacyBusiness && !isServiceBusiness) {
    var sharedProduct = findMenuProductBySlug(business, sharedProductSlug);
    if (sharedProduct && sharedProduct.soldOut) { showToastMessage("Esse produto está esgotado hoje."); }
    else if (sharedProduct) { openProductSheet(business, sharedProduct); }
  }
  screenRootElement.querySelectorAll("[data-product-slug]").forEach(function (productButton) {
    productButton.addEventListener("click", function () {
      var menuProduct = findMenuProductBySlug(business, productButton.getAttribute("data-product-slug"));
      if (!menuProduct) { return; }
      if (menuProduct.soldOut) { showToastMessage("Esse produto está esgotado hoje."); return; }
      openProductSheet(business, menuProduct);
    });
  });
  screenRootElement.querySelectorAll("[data-zoom-product-slug]").forEach(function (zoomButton) {
    zoomButton.addEventListener("click", function () {
      openProductSpotlight(business, findMenuProductBySlug(business, zoomButton.getAttribute("data-zoom-product-slug")), zoomButton);
    });
  });
}

/* The add button fills with the awning yellow and its label slides to "Adicionado ✓" before the sheet closes
   (adapted from the button prompts 01 and 04). With reduced motion it runs at once. */
function confirmButtonThenRun(buttonElement, afterConfirm) {
  if (readPrefersReducedMotion()) { afterConfirm(); return; }
  buttonElement.classList.add("is-confirmed");
  buttonElement.setAttribute("aria-disabled", "true");
  window.setTimeout(afterConfirm, 560);
}

function openProductSheet(business, menuProduct, sheetOptions) {
  recordProductClickActivity(business, menuProduct); /* the owner dashboard counts it (this device only) */
  /* Pro's product view can send the extras already ticked there. */
  var preselectedAddonIndexes = sheetOptions && Array.isArray(sheetOptions.preselectedAddonIndexes) ? sheetOptions.preselectedAddonIndexes : [];
  var sheetOverlayElement = document.createElement("div");
  sheetOverlayElement.className = "sheet-overlay";
  var addonsHtml = (menuProduct.addons || []).map(function (addon, addonIndex) {
    return '<label class="addon-option"><input type="checkbox" data-addon-index="' + addonIndex + '"' + (preselectedAddonIndexes.indexOf(addonIndex) !== -1 ? " checked" : "") + "> " +
      escapeHtmlText(addon.addonName) + " <span class=\"muted-text\">+" + formatPriceCentsAsBRL(addon.priceCents) + "</span></label>";
  }).join("");
  sheetOverlayElement.innerHTML = '<div class="product-sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title-text">' +
    '<div class="sheet-head"><h2 class="sheet-title" id="sheet-title-text" tabindex="-1">' + escapeHtmlText(menuProduct.productName) + "</h2>" +
    '<button type="button" class="sheet-close-button" id="sheet-close-button" aria-label="Fechar">✕</button></div>' +
    '<p class="muted-text">' + escapeHtmlText(menuProduct.productDescription) + "</p>" +
    (menuProduct.orderOnlyMinDays ? '<p class="muted-text"><span class="info-tag">sob encomenda</span> pedir com ' + menuProduct.orderOnlyMinDays + " dias de antecedência.</p>" : "") +
    (addonsHtml ? '<h3 class="section-heading" style="margin-left:0">Adicionais</h3>' + addonsHtml : "") +
    (Array.isArray(business.pharmacyProducts) ? "" : '<div class="product-share-row">' + buildProductShareLinkHtml(business, menuProduct) + "</div>") +
    '<div class="field-group" style="margin:14px 0"><label class="field-label" for="sheet-note-input">Alguma observação?</label>' +
    '<input id="sheet-note-input" class="field-input" placeholder="Ex.: sem cebola"></div>' +
    '<div style="display:flex; align-items:center; justify-content:space-between; gap:12px">' +
    '<span class="quantity-stepper"><button type="button" data-step="-1" aria-label="Menos um">−</button>' +
    '<strong id="sheet-quantity-value" aria-live="polite">1</strong><button type="button" data-step="1" aria-label="Mais um">+</button></span>' +
    '<button class="primary-button confirm-button store-accent-button" id="sheet-add-button" style="flex:1; margin:0;' + buildStoreAccentStyle(business) + '">' +
    '<span class="confirm-button-track"><span class="confirm-button-label">Adicionar — <span id="sheet-add-price"></span></span>' +
    '<span class="confirm-button-done" aria-hidden="true">Adicionado ✓</span></span></button></div></div>';
  var previouslyFocusedElement = document.activeElement;
  document.body.appendChild(sheetOverlayElement);
  wireShareLinks(sheetOverlayElement);
  document.body.classList.add("sheet-open");
  /* The phone's back button closes the sheet and stays on the store: the sheet gets its own history entry. */
  var hasSheetHistoryEntry = false;
  try { window.history.pushState({ productSheetOpen: true }, ""); hasSheetHistoryEntry = true; } catch (historyError) { /* file:// on some browsers */ }
  window.addEventListener("popstate", handleSheetHistoryBack);
  window.addEventListener("hashchange", handleSheetHistoryBack);

  function handleSheetHistoryBack() {
    hasSheetHistoryEntry = false;
    closeProductSheet();
  }
  function closeProductSheet() {
    if (!sheetOverlayElement.isConnected) { return; }
    window.removeEventListener("popstate", handleSheetHistoryBack);
    window.removeEventListener("hashchange", handleSheetHistoryBack);
    document.removeEventListener("keydown", handleSheetKeydown);
    document.body.classList.remove("sheet-open");
    sheetOverlayElement.remove();
    /* Only step back over our own entry: a double tap or a route change in the same moment must not leave the store. */
    if (hasSheetHistoryEntry && isHistoryEntryMarked("productSheetOpen")) { window.history.back(); }
    hasSheetHistoryEntry = false;
    if (previouslyFocusedElement && typeof previouslyFocusedElement.focus === "function" && document.body.contains(previouslyFocusedElement)) { previouslyFocusedElement.focus(); }
  }
  function handleSheetKeydown(keyEvent) {
    if (keyEvent.key === "Escape") { closeProductSheet(); return; }
    if (keyEvent.key !== "Tab") { return; }
    var focusableElements = Array.prototype.slice.call(sheetOverlayElement.querySelectorAll("button, input, [href]"));
    var targetIndex = pickFocusTrapTargetIndex(focusableElements.length, focusableElements.indexOf(document.activeElement), keyEvent.shiftKey);
    if (targetIndex < 0) { return; }
    keyEvent.preventDefault();
    focusableElements[targetIndex].focus();
  }
  document.addEventListener("keydown", handleSheetKeydown);
  document.getElementById("sheet-close-button").addEventListener("click", closeProductSheet);
  document.getElementById("sheet-title-text").focus();

  var selectedQuantity = 1;
  function readSelectedAddons() {
    var selectedAddons = [];
    sheetOverlayElement.querySelectorAll("[data-addon-index]:checked").forEach(function (addonCheckbox) {
      selectedAddons.push(menuProduct.addons[Number(addonCheckbox.getAttribute("data-addon-index"))]);
    });
    return selectedAddons;
  }
  function refreshAddButtonLabel() {
    var previewTotalCents = calculateItemTotalCents({ unitPriceCents: menuProduct.priceCents, quantity: selectedQuantity, selectedAddons: readSelectedAddons() });
    updateRollingNumber(document.getElementById("sheet-add-price"), formatPriceCentsAsBRL(previewTotalCents));
  }
  refreshAddButtonLabel();

  var sheetOpenedAtMs = Date.now();
  sheetOverlayElement.addEventListener("click", function (clickEvent) {
    if (clickEvent.target === sheetOverlayElement && !isBackdropTapTooSoon(sheetOpenedAtMs, Date.now())) { closeProductSheet(); }
  });
  sheetOverlayElement.querySelectorAll("[data-step]").forEach(function (stepButton) {
    stepButton.addEventListener("click", function () {
      selectedQuantity = Math.max(1, selectedQuantity + Number(stepButton.getAttribute("data-step")));
      document.getElementById("sheet-quantity-value").textContent = String(selectedQuantity);
      refreshAddButtonLabel();
    });
  });
  sheetOverlayElement.querySelectorAll("[data-addon-index]").forEach(function (addonCheckbox) {
    addonCheckbox.addEventListener("change", refreshAddButtonLabel);
  });
  document.getElementById("sheet-add-button").addEventListener("click", function () {
    var addButtonElement = document.getElementById("sheet-add-button");
    if (addButtonElement.classList.contains("is-confirmed")) { return; }
    var noteText = document.getElementById("sheet-note-input").value.trim();
    var addResult = addProductToCurrentCart(business.businessSlug, menuProduct, selectedQuantity, readSelectedAddons(), noteText);
    if (addResult.code !== "SUCCESS_ITEM_ADDED") { showToastMessage("Não deu para adicionar esse item."); return; }
    updateCartBadgeCount();
    confirmButtonThenRun(addButtonElement, function () {
      if (!sheetOverlayElement.isConnected) { return; } /* the person left the store while the button confirmed */
      closeProductSheet();
      bumpCartTab();
      var addedToastText = buildItemAddedToastText(readIsDesktopLayout());
      if (addedToastText) { showToastMessage(addedToastText); } else { popCartBar(); }
    });
  });
}
