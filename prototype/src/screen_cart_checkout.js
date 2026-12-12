"use strict";
/* The bag (sacola): items from several stores, split by store. Name and address are typed once; delivery and payment
   are chosen per store, because each store has its own. "Revisar e enviar" builds one order per store
   (order_send_batch_logic.js) and opens the send screen (screen_order_send.js). */

/* In memory only (gone on reload): what was typed survives quantity changes and leaving the bag. */
var CHECKOUT_DRAFT = createCheckoutDraftFromDevice(); /* filled only if the customer chose to keep their data on this device */
/* { businessSlug: { deliveryMode, paymentMethodName, changeForText, orderWhenText, orderNoteText } }: "Para quando?" and the
   note are per store (bug 10/12: one note for the whole bag went to every store). */
var CHECKOUT_STORE_CHOICES = {};
var CHECKOUT_DRAFT_KEYS_BY_FIELD_ID = {
  "checkout-name-input": "customerName", "checkout-address-input": "deliveryAddressLine", "checkout-reference-input": "deliveryReferenceText"
};
var ORDER_AVAILABILITY_TIMER_ID = null;

function buildClosedNoticeText(cartBusiness, orderAcceptance) {
  return cartBusiness.businessName + " está fechado agora" +
    (orderAcceptance.nextOpeningLabel ? " (" + orderAcceptance.nextOpeningLabel + ")" : "") +
    ". O pedido dessa loja fica guardado na sacola para você enviar quando ela abrir; as outras seguem.";
}

var CHECKOUT_ERROR_MESSAGES_BY_CODE = {
  ERROR_MISSING_CUSTOMER_NAME: "Escreva seu nome para as lojas saberem de quem é o pedido.",
  ERROR_MISSING_DELIVERY_ADDRESS: "Para entrega, precisamos do endereço.",
  ERROR_MISSING_PAYMENT_METHOD: "Escolha como vai pagar nesta loja.",
  ERROR_INVALID_CHANGE_AMOUNT: "Escreva o valor em reais, por exemplo 50,00.",
  ERROR_CHANGE_BELOW_TOTAL: "O valor do troco precisa ser maior que o total do pedido.",
  ERROR_EMPTY_CART: "Sua sacola está vazia.",
  ERROR_ALL_STORES_CLOSED: "As lojas da sacola estão fechadas agora. O pedido fica liberado quando elas abrirem."
};

function readCartBusinesses() {
  return groupCartItemsByBusiness(CURRENT_CART_STATE).map(function (cartGroup) {
    return { cartGroup: cartGroup, business: findDemoBusinessBySlug(cartGroup.businessSlug) };
  }).filter(function (cartEntry) { return Boolean(cartEntry.business); });
}

function readOrderAcceptance(business) {
  return checkBusinessAcceptsOrderNow(business.weeklyHours, new Date());
}

function readStoreChoice(business) {
  var savedChoice = CHECKOUT_STORE_CHOICES[business.businessSlug] || {};
  var resolvedMode = resolveDeliveryModeForBusiness(savedChoice.deliveryMode || "delivery", business).deliveryMode || "pickup";
  var savedPayment = pickDraftPaymentMethod({ paymentMethodName: savedChoice.paymentMethodName || "" }, business.paymentMethods);
  var readText = function (choiceKey) { return typeof savedChoice[choiceKey] === "string" ? savedChoice[choiceKey] : ""; };
  return { deliveryMode: resolvedMode, paymentMethodName: savedPayment, changeForText: readText("changeForText"),
    orderWhenText: readText("orderWhenText").trim(), orderNoteText: readText("orderNoteText").trim() };
}

function updateStoreChoice(businessSlug, choiceKey, choiceValue) {
  var nextChoice = Object.assign({}, CHECKOUT_STORE_CHOICES[businessSlug] || {});
  nextChoice[choiceKey] = choiceValue;
  CHECKOUT_STORE_CHOICES[businessSlug] = nextChoice;
}

function calculateStoreTotalCents(cartEntry) {
  return calculateCartTotalCents(cartEntry.cartGroup, readStoreChoice(cartEntry.business).deliveryMode, cartEntry.business.deliveryFeeCents);
}

function isStoreFeeToAgree(cartEntry) {
  return readStoreChoice(cartEntry.business).deliveryMode === "delivery" && describeDeliveryFee(cartEntry.business.deliveryFeeCents).feeKind === "to-agree";
}

function buildCartItemRowsHtml(cartGroup) {
  return cartGroup.items.map(function (cartItem, positionInGroup) {
    var itemIndex = cartGroup.itemIndexes[positionInGroup];
    var addonsText = (cartItem.selectedAddons || []).map(function (addon) { return "com " + addon.addonName; }).join(", ");
    return '<div class="cart-item-row"><div class="cart-item-top"><span><strong>' + escapeHtmlText(cartItem.productName) + "</strong>" +
      (addonsText ? '<span class="muted-text block-text">' + escapeHtmlText(addonsText) + "</span>" : "") +
      (cartItem.noteText ? '<span class="muted-text block-text">obs: ' + escapeHtmlText(cartItem.noteText) + "</span>" : "") +
      "</span><strong>" + formatPriceCentsAsBRL(calculateItemTotalCents(cartItem)) + "</strong></div>" +
      '<div style="margin-top:8px"><span class="quantity-stepper">' +
      '<button type="button" data-cart-step="-1" data-item-index="' + itemIndex + '" aria-label="Menos um ' + escapeHtmlText(cartItem.productName) + '">−</button>' +
      "<strong>" + escapeHtmlText(String(cartItem.quantity)) + "</strong>" +
      '<button type="button" data-cart-step="1" data-item-index="' + itemIndex + '" aria-label="Mais um ' + escapeHtmlText(cartItem.productName) + '">+</button></span></div></div>';
  }).join("");
}

/* Troco (cash only) and the store's own Pix key (only if the store registered and confirmed it). Spec v1.1, seção 7. */
function buildStorePaymentExtrasHtml(business, storeChoice) {
  var slug = escapeHtmlText(business.businessSlug);
  var isCash = isCashPaymentMethod(storeChoice.paymentMethodName);
  var pixOffer = buildPixCopyOffer(business, storeChoice.paymentMethodName);
  return '<div class="field-group" data-store-change-group="' + slug + '"' + (isCash ? "" : " hidden") + '><label class="field-label" for="checkout-change-input-' + slug + '">Troco para quanto?</label>' +
    '<input id="checkout-change-input-' + slug + '" class="field-input" inputmode="decimal" placeholder="Opcional: R$ 50,00" autocomplete="off" data-store-change="' + slug + '" aria-describedby="error-change-' + slug + '" value="' + escapeHtmlText(storeChoice.changeForText) + '">' +
    '<div class="field-error-text" id="error-change-' + slug + '" role="alert"></div></div>' +
    '<div class="pix-offer" data-store-pix="' + slug + '"' + (pixOffer.code === "SUCCESS_PIX_OFFER" ? "" : " hidden") + ">" + buildPixOfferInnerHtml(pixOffer) + "</div>";
}

function buildPixOfferInnerHtml(pixOffer) {
  if (pixOffer.code !== "SUCCESS_PIX_OFFER") { return ""; }
  return '<p class="pix-offer-key"><span class="muted-text">Chave Pix da loja</span><strong>' + escapeHtmlText(pixOffer.pixKey) + "</strong></p>" +
    '<button type="button" class="ghost-button" data-copy-pix="' + escapeHtmlText(pixOffer.pixKey) + '">Copiar chave Pix</button>' +
    '<p class="field-hint-text">' + escapeHtmlText(pixOffer.noteText) + "</p>";
}

function refreshStorePaymentExtras(screenRootElement, business) {
  var storeChoice = readStoreChoice(business);
  var changeGroup = screenRootElement.querySelector('[data-store-change-group="' + business.businessSlug + '"]');
  if (changeGroup) { changeGroup.hidden = !isCashPaymentMethod(storeChoice.paymentMethodName); }
  var pixOffer = buildPixCopyOffer(business, storeChoice.paymentMethodName);
  var pixContainer = screenRootElement.querySelector('[data-store-pix="' + business.businessSlug + '"]');
  if (pixContainer) { pixContainer.hidden = pixOffer.code !== "SUCCESS_PIX_OFFER"; pixContainer.innerHTML = buildPixOfferInnerHtml(pixOffer); }
}

/* Delivery/pickup and payment of one store, plus its own closed notice and made-to-order hint. */
function buildStoreOptionsHtml(cartEntry) {
  var business = cartEntry.business;
  var businessSlug = escapeHtmlText(business.businessSlug);
  var storeChoice = readStoreChoice(business);
  var modeButtons = "";
  if (business.deliveryAvailable) { modeButtons += '<button type="button" data-store-mode="delivery" data-business-slug="' + businessSlug + '" aria-pressed="' + (storeChoice.deliveryMode === "delivery") + '"' + (storeChoice.deliveryMode === "delivery" ? ' class="segment-active"' : "") + ">Entrega</button>"; }
  if (business.pickupAvailable) { modeButtons += '<button type="button" data-store-mode="pickup" data-business-slug="' + businessSlug + '" aria-pressed="' + (storeChoice.deliveryMode === "pickup") + '"' + (storeChoice.deliveryMode === "pickup" ? ' class="segment-active"' : "") + ">Retirada</button>"; }
  var paymentOptions = buildPaymentOptionList(business.paymentMethods).options.map(function (paymentOption) {
    return '<option value="' + escapeHtmlText(paymentOption.optionValue) + '"' + (paymentOption.optionValue === storeChoice.paymentMethodName ? " selected" : "") + ">" +
      escapeHtmlText(paymentOption.optionLabel) + "</option>";
  }).join("");
  var earliestOrder = buildEarliestOrderDateText(cartEntry.cartGroup.items, new Date(), business.weeklyHours);
  var paymentFieldId = "checkout-payment-select-" + businessSlug;
  return '<div class="cart-store-options"><div class="segmented-control" role="group" aria-label="Entrega ou retirada em ' + escapeHtmlText(business.businessName) + '">' + modeButtons + "</div>" +
    '<div class="field-group"><label class="field-label" for="' + paymentFieldId + '">Pagamento nesta loja</label>' +
    '<select id="' + paymentFieldId + '" class="field-select" data-store-payment="' + businessSlug + '" aria-describedby="error-payment-' + businessSlug + '">' + paymentOptions + "</select>" +
    '<div class="field-error-text" id="error-payment-' + businessSlug + '" role="alert"></div></div>' +
    buildStorePaymentExtrasHtml(business, storeChoice) +
    (earliestOrder.earliestDateText ? '<p class="field-hint-text">Encomenda: fica pronta a partir de ' + escapeHtmlText(earliestOrder.earliestDateText) +
      " (" + earliestOrder.noticeDays + " dias de antecedência). Diga o dia em “Para quando?”.</p>" : "") +
    buildStoreWhenAndNoteHtml(cartEntry, storeChoice) + "</div>";
}

/* Only this store reads these two: the sorveteria never gets the lanchonete's "sem cebola". */
function buildStoreWhenAndNoteHtml(cartEntry, storeChoice) {
  var slug = escapeHtmlText(cartEntry.business.businessSlug);
  var hasOrderOnlyItem = cartEntry.cartGroup.items.some(function (cartItem) { return Boolean(cartItem.orderOnlyMinDays); });
  return '<div class="field-group"><label class="field-label" for="checkout-when-input-' + slug + '">Para quando?</label>' +
    '<input id="checkout-when-input-' + slug + '" class="field-input" data-store-when="' + slug + '" placeholder="' + (hasOrderOnlyItem ? "Ex.: sábado às 15h" : "Opcional: o quanto antes") +
    '" autocomplete="off" enterkeyhint="next" maxlength="80" value="' + escapeHtmlText(storeChoice.orderWhenText) + '"></div>' +
    '<div class="field-group"><label class="field-label" for="checkout-note-input-' + slug + '">Observação para ' + escapeHtmlText(cartEntry.business.businessName) + "</label>" +
    '<input id="checkout-note-input-' + slug + '" class="field-input" data-store-note="' + slug + '" placeholder="Opcional" autocomplete="off" enterkeyhint="done" maxlength="160" value="' +
    escapeHtmlText(storeChoice.orderNoteText) + '"></div>';
}

function buildStoreTotalsHtml(cartEntry) {
  var storeChoice = readStoreChoice(cartEntry.business);
  var feeDescription = describeDeliveryFee(cartEntry.business.deliveryFeeCents);
  return '<div class="cart-store-subtotal" data-store-subtotal="' + escapeHtmlText(cartEntry.business.businessSlug) + '"><span>' +
    (storeChoice.deliveryMode === "delivery" ? "Entrega " + escapeHtmlText(feeDescription.feeText) : "Retirada no balcão") + "</span><strong>" +
    formatPriceCentsAsBRL(calculateStoreTotalCents(cartEntry)) + (isStoreFeeToAgree(cartEntry) ? " + entrega" : "") + "</strong></div>";
}

function buildCartStoreCardHtml(cartEntry) {
  var business = cartEntry.business;
  var orderAcceptance = readOrderAcceptance(business);
  var isOrderBlocked = orderAcceptance.code !== "SUCCESS_BUSINESS_ACCEPTS_ORDER";
  return '<section class="cart-store" style="' + buildStoreColorStyle(business) + '" aria-labelledby="cart-store-title-' + escapeHtmlText(business.businessSlug) + '">' +
    '<div class="cart-store-head store-color-fill"><h2 class="cart-store-title" id="cart-store-title-' + escapeHtmlText(business.businessSlug) + '">' +
    '<a href="#/loja/' + escapeHtmlText(business.businessSlug) + '">' + escapeHtmlText(business.businessName) + "</a></h2>" + buildOpenStatusChipHtml(business) + "</div>" +
    '<div class="closed-notice cart-store-closed" data-closed-notice="' + escapeHtmlText(business.businessSlug) + '" role="status"' + (isOrderBlocked ? "" : " hidden") + ">" +
    (isOrderBlocked ? escapeHtmlText(buildClosedNoticeText(business, orderAcceptance)) : "") + "</div>" +
    '<div class="cart-store-items">' + buildCartItemRowsHtml(cartEntry.cartGroup) + "</div>" +
    buildStoreOptionsHtml(cartEntry) + buildStoreTotalsHtml(cartEntry) + "</section>";
}

function anyStoreUsesDelivery(cartEntries) {
  return cartEntries.some(function (cartEntry) { return readStoreChoice(cartEntry.business).deliveryMode === "delivery"; });
}

function buildCustomerFieldsHtml(cartEntries) {
  var receiverNames = cartEntries.map(function (cartEntry) { return cartEntry.business.businessName; });
  var appStoresCount = cartEntries.filter(function (cartEntry) { return canBusinessReceiveAppOrders(cartEntry.business); }).length;
  return '<h2 class="section-heading cart-customer-heading">Seus dados <span class="muted-text">(uma vez só, para todas as lojas)</span></h2>' +
    '<div class="field-group"><label class="field-label" for="checkout-name-input">Seu nome</label>' +
    '<input id="checkout-name-input" class="field-input" autocomplete="name" autocapitalize="words" enterkeyhint="next" aria-describedby="error-customer-name" value="' + escapeHtmlText(CHECKOUT_DRAFT.customerName) + '">' +
    '<div class="field-error-text" id="error-customer-name" role="alert"></div></div>' +
    '<div class="field-group" id="address-field-group"' + (anyStoreUsesDelivery(cartEntries) ? "" : ' style="display:none"') + '><label class="field-label" for="checkout-address-input">Endereço de entrega</label>' +
    '<input id="checkout-address-input" class="field-input" placeholder="Rua e número" autocomplete="street-address" enterkeyhint="next" aria-describedby="error-delivery-address" value="' + escapeHtmlText(CHECKOUT_DRAFT.deliveryAddressLine) + '">' +
    '<div class="field-error-text" id="error-delivery-address" role="alert"></div>' +
    '<label class="field-label" for="checkout-reference-input">Ponto de referência <span class="muted-text">(sem CEP, para o entregador achar)</span></label>' +
    '<input id="checkout-reference-input" class="field-input" placeholder="Ex.: perto da praça, casa de muro verde" autocomplete="off" enterkeyhint="next" maxlength="120" value="' + escapeHtmlText(CHECKOUT_DRAFT.deliveryReferenceText) + '"></div>' +
    /* 12/12, sacola enxuta: one line says where the data goes; the full LGPD notice opens with "Saiba mais". */
    '<details class="privacy-notice-text"><summary>Seus dados vão só para a loja, para este pedido. <span class="privacy-more">Saiba mais</span></summary>' +
    "<p>" + escapeHtmlText(buildOrderPrivacyNoticeText(joinNamesInPortuguese(receiverNames), appStoresCount > 0)) + "</p></details>" +
    buildRememberDataHtml();
}

/* Optional, off by default: name, address and reference stay only on this device, for 90 days, until erased. */
function buildRememberDataHtml() {
  var hasSavedData = readSavedCheckoutCustomer() !== null;
  return '<div class="remember-data"><label class="owner-daily-switch"><input type="checkbox" id="checkout-remember-input"' + (hasSavedData ? " checked" : "") + ">" +
    '<span><strong>Lembrar meus dados neste aparelho</strong><span class="muted-text block-text">Para o próximo pedido. Não vão para servidor nenhum; somem em ' + SAVED_CHECKOUT_RETENTION_DAYS + " dias.</span></span></label>" +
    (hasSavedData ? '<button type="button" class="ghost-button" id="checkout-forget-button">Apagar dados salvos</button>' : "") + "</div>";
}

/* Only stores open now count: a closed store stays in the bag and is not sent with this batch. */
/* "A", "A e B", "A, B e C". */
function joinNamesInPortuguese(names) {
  if (names.length <= 1) { return names.join(""); }
  return names.slice(0, -1).join(", ") + " e " + names[names.length - 1];
}

/* Bug 12/12 (Dona Lurdes): the footer said "Total das 3 lojas" and the summary "Total das 2 lojas" for the same R$ 55.
   Both count only the open shops, the ones the total adds up. */
function buildBagTotalLabel(cartEntries) {
  var openStoresCount = countOpenCartStores(cartEntries);
  return openStoresCount > 1 ? "Total das " + openStoresCount + " lojas" : "Total";
}

function calculateBagGrandTotalCents(cartEntries) {
  return cartEntries.reduce(function (sum, cartEntry) {
    return readOrderAcceptance(cartEntry.business).code === "SUCCESS_BUSINESS_ACCEPTS_ORDER" ? sum + calculateStoreTotalCents(cartEntry) : sum;
  }, 0);
}

function buildCartTotalsHtml(cartEntries) {
  var storeLines = cartEntries.map(function (cartEntry) {
    var isClosedNow = readOrderAcceptance(cartEntry.business).code !== "SUCCESS_BUSINESS_ACCEPTS_ORDER";
    return '<div class="totals-line"><span>' + escapeHtmlText(cartEntry.business.businessName) + (isClosedNow ? " (fica guardado)" : "") + "</span><span>" + formatPriceCentsAsBRL(calculateStoreTotalCents(cartEntry)) +
      (isStoreFeeToAgree(cartEntry) ? " + entrega" : "") + "</span></div>";
  }).join("");
  return '<div class="totals-box">' + storeLines +
    '<div class="totals-line totals-grand"><span>' + buildBagTotalLabel(cartEntries) + "</span><span>" +
    formatPriceCentsAsBRL(calculateBagGrandTotalCents(cartEntries)) + "</span></div>" +
    (cartEntries.length > 1 ? '<p class="totals-split-note">Cada loja cobra a parte dela, na entrega ou no Pix dela.</p>' : "") + "</div>";
}

/* The footer sits just above the bottom navigation while the form scrolls, so the total and the button are always in
   reach. The real heights go to CSS variables: the footer and the toast use them (iPhones with a home bar have a taller nav). */
function placeCheckoutFooterAboveNavigation() {
  var footerElement = document.getElementById("checkout-footer");
  var navigationElement = document.querySelector(".bottom-navigation");
  var rootStyle = document.documentElement.style;
  if (navigationElement) { rootStyle.setProperty("--nav-height", navigationElement.offsetHeight + "px"); }
  rootStyle.setProperty("--checkout-footer-height", footerElement ? footerElement.offsetHeight + "px" : "0px");
}

window.addEventListener("resize", placeCheckoutFooterAboveNavigation);

function countOpenCartStores(cartEntries) {
  return cartEntries.filter(function (cartEntry) { return readOrderAcceptance(cartEntry.business).code === "SUCCESS_BUSINESS_ACCEPTS_ORDER"; }).length;
}

function buildSendButtonLabel(cartEntries) {
  var openCount = countOpenCartStores(cartEntries);
  if (openCount === 0) { return "Lojas fechadas agora"; }
  return openCount > 1 ? "Revisar e enviar (" + openCount + " lojas)" : "Revisar e enviar";
}

/* Re-checks open/closed while the bag stays on screen, without redrawing the form. */
function applyOrderAvailability(cartEntries) {
  var generateButton = document.getElementById("generate-order-button");
  if (!generateButton) { window.clearInterval(ORDER_AVAILABILITY_TIMER_ID); return; }
  cartEntries.forEach(function (cartEntry) {
    var noticeElement = document.querySelector('[data-closed-notice="' + cartEntry.business.businessSlug + '"]');
    if (!noticeElement) { return; }
    var orderAcceptance = readOrderAcceptance(cartEntry.business);
    var isOrderBlocked = orderAcceptance.code !== "SUCCESS_BUSINESS_ACCEPTS_ORDER";
    noticeElement.hidden = !isOrderBlocked;
    noticeElement.textContent = isOrderBlocked ? buildClosedNoticeText(cartEntry.business, orderAcceptance) : "";
  });
  generateButton.disabled = countOpenCartStores(cartEntries) === 0;
  generateButton.textContent = buildSendButtonLabel(cartEntries);
}

function buildEmptyBagHtml() {
  var hasAppOrders = loadAppOrders().length > 0;
  return '<div class="screen-header"><h1 class="screen-title">Sacola</h1></div>' +
    '<div class="empty-state"><div class="empty-state-emoji" aria-hidden="true">🛍️</div>Sua sacola está vazia.<br>Escolha um ou mais comércios no início e monte seu pedido.</div>' +
    '<a class="primary-button empty-state-action" href="#/">Ver comércios</a>' +
    (hasAppOrders ? '<a class="ghost-button empty-state-action" href="#/meus-pedidos">Acompanhar meus pedidos</a>' : "");
}

function renderCartScreen(screenRootElement) {
  var cartEntries = readCartBusinesses();
  if (cartEntries.length === 0) { screenRootElement.innerHTML = buildEmptyBagHtml(); return; }
  var openStoresCount = countOpenCartStores(cartEntries);
  /* checkout-main / checkout-side are two columns on a computer; on a phone they are display: contents, so the
     footer still sticks above the bottom bar. */
  screenRootElement.innerHTML = '<div class="screen-header"><h1 class="screen-title">Sacola' +
    (cartEntries.length > 1 ? ' <span class="screen-title-count">· ' + cartEntries.length + " lojas</span>" : "") + "</h1></div>" +
    '<div class="checkout-layout"><div class="checkout-main">' +
    cartEntries.map(buildCartStoreCardHtml).join("") +
    '<a class="cart-add-store" href="#/">+ Pedir em mais uma loja</a>' +
    buildCustomerFieldsHtml(cartEntries) + "</div>" +
    '<div class="checkout-side">' + buildCartTotalsHtml(cartEntries) +
    '<div class="demo-footer-note">Na demonstração, o pedido pelo app fica neste aparelho (veja no Painel do dono) e o de WhatsApp vai para um número de teste seu.</div>' +
    '<div class="checkout-footer" id="checkout-footer"><div class="checkout-footer-total"><span>' + buildBagTotalLabel(cartEntries) + "</span>" +
    '<strong id="checkout-footer-total-value">' + buildRollingNumberHtml(formatPriceCentsAsBRL(calculateBagGrandTotalCents(cartEntries))) + "</strong></div>" +
    '<p class="checkout-footer-fee-note" id="checkout-footer-fee-note"' + (cartEntries.some(isStoreFeeToAgree) ? "" : " hidden") + ">+ entrega a combinar com a loja</p>" +
    '<button class="primary-button" id="generate-order-button"' + (openStoresCount === 0 ? " disabled" : "") + ">" + escapeHtmlText(buildSendButtonLabel(cartEntries)) + "</button></div></div></div>";
  placeCheckoutFooterAboveNavigation();

  function refreshTotalsView() {
    cartEntries.forEach(function (cartEntry) {
      var subtotalElement = screenRootElement.querySelector('[data-store-subtotal="' + cartEntry.business.businessSlug + '"]');
      if (subtotalElement) { subtotalElement.outerHTML = buildStoreTotalsHtml(cartEntry); }
    });
    screenRootElement.querySelector(".totals-box").outerHTML = buildCartTotalsHtml(cartEntries);
    updateRollingNumber(document.getElementById("checkout-footer-total-value"), formatPriceCentsAsBRL(calculateBagGrandTotalCents(cartEntries)));
    document.getElementById("checkout-footer-fee-note").hidden = !cartEntries.some(isStoreFeeToAgree);
    document.getElementById("address-field-group").style.display = anyStoreUsesDelivery(cartEntries) ? "" : "none";
    placeCheckoutFooterAboveNavigation();
  }
  window.clearInterval(ORDER_AVAILABILITY_TIMER_ID);
  ORDER_AVAILABILITY_TIMER_ID = window.setInterval(function () { applyOrderAvailability(cartEntries); }, 30000);
  registerRouteCleanup(function () { window.clearInterval(ORDER_AVAILABILITY_TIMER_ID); ORDER_AVAILABILITY_TIMER_ID = null; });

  Object.keys(CHECKOUT_DRAFT_KEYS_BY_FIELD_ID).forEach(function (fieldId) {
    var fieldElement = document.getElementById(fieldId);
    fieldElement.addEventListener("input", function () {
      CHECKOUT_DRAFT = updateCheckoutDraft(CHECKOUT_DRAFT, CHECKOUT_DRAFT_KEYS_BY_FIELD_ID[fieldId], fieldElement.value).checkoutDraft;
    });
  });
  screenRootElement.querySelectorAll("[data-store-payment]").forEach(function (paymentSelect) {
    paymentSelect.addEventListener("change", function () {
      var businessSlug = paymentSelect.getAttribute("data-store-payment");
      updateStoreChoice(businessSlug, "paymentMethodName", paymentSelect.value);
      refreshStorePaymentExtras(screenRootElement, findDemoBusinessBySlug(businessSlug));
    });
  });
  [["data-store-change", "changeForText"], ["data-store-when", "orderWhenText"], ["data-store-note", "orderNoteText"]].forEach(function (fieldPair) {
    screenRootElement.querySelectorAll("[" + fieldPair[0] + "]").forEach(function (storeInput) {
      storeInput.addEventListener("input", function () { updateStoreChoice(storeInput.getAttribute(fieldPair[0]), fieldPair[1], storeInput.value); });
    });
  });
  screenRootElement.addEventListener("click", function (clickEvent) {
    var copyButton = clickEvent.target.closest ? clickEvent.target.closest("[data-copy-pix]") : null;
    if (!copyButton) { return; }
    copyTextWithClipboardApi(navigator.clipboard, copyButton.getAttribute("data-copy-pix")).then(function (copyResult) {
      showToastMessage(copyResult.code === "SUCCESS_COPIED" ? "Chave Pix copiada. Pague no app do seu banco." : "Não deu para copiar. Toque e segure a chave para copiar.");
    });
  });
  var forgetButton = document.getElementById("checkout-forget-button");
  if (forgetButton) {
    forgetButton.addEventListener("click", function () {
      clearSavedCheckoutCustomer();
      CHECKOUT_DRAFT = createEmptyCheckoutDraft();
      showToastMessage("Pronto: seus dados salvos foram apagados deste aparelho.");
      renderCartScreen(screenRootElement);
    });
  }
  screenRootElement.querySelectorAll("[data-store-mode]").forEach(function (modeButton) {
    modeButton.addEventListener("click", function () {
      var businessSlug = modeButton.getAttribute("data-business-slug");
      updateStoreChoice(businessSlug, "deliveryMode", modeButton.getAttribute("data-store-mode"));
      screenRootElement.querySelectorAll('[data-store-mode][data-business-slug="' + businessSlug + '"]').forEach(function (sameStoreButton) {
        var isSelectedMode = sameStoreButton === modeButton;
        sameStoreButton.classList.toggle("segment-active", isSelectedMode);
        sameStoreButton.setAttribute("aria-pressed", isSelectedMode ? "true" : "false");
      });
      refreshTotalsView();
    });
  });
  screenRootElement.querySelectorAll("[data-cart-step]").forEach(function (stepButton) {
    stepButton.addEventListener("click", function () {
      var itemIndex = Number(stepButton.getAttribute("data-item-index"));
      var currentItem = CURRENT_CART_STATE.items[itemIndex];
      var stepDirection = stepButton.getAttribute("data-cart-step");
      changeCurrentCartItemQuantity(itemIndex, currentItem.quantity + Number(stepDirection));
      renderCartScreen(screenRootElement);
      var sameStepButton = screenRootElement.querySelector('[data-cart-step="' + stepDirection + '"][data-item-index="' + itemIndex + '"]');
      if (sameStepButton) { sameStepButton.focus(); } else { focusScreenHeading(screenRootElement); }
    });
  });
  document.getElementById("generate-order-button").addEventListener("click", function () { handleGenerateOrderClick(cartEntries); });
}

function clearCheckoutErrors() {
  document.querySelectorAll(".field-error-text").forEach(function (errorElement) { errorElement.classList.remove("error-visible"); errorElement.textContent = ""; });
  document.querySelectorAll("[aria-invalid]").forEach(function (fieldElement) { fieldElement.removeAttribute("aria-invalid"); });
}

function showCheckoutFieldError(errorElementId, messageText) {
  var errorElement = document.getElementById(errorElementId);
  if (!errorElement) { showToastMessage(messageText); return; }
  errorElement.textContent = messageText;
  errorElement.classList.add("error-visible");
  var invalidField = document.querySelector('[aria-describedby="' + errorElement.id + '"]');
  if (invalidField) { invalidField.setAttribute("aria-invalid", "true"); invalidField.focus(); }
  errorElement.scrollIntoView({ block: "center" });
}

function readCheckoutCustomer() {
  return {
    customerName: document.getElementById("checkout-name-input").value,
    deliveryAddressLine: document.getElementById("checkout-address-input").value,
    deliveryReferenceText: document.getElementById("checkout-reference-input").value.trim()
  };
}

function handleGenerateOrderClick(cartEntries) {
  clearCheckoutErrors();
  var acceptsNowBySlug = {};
  var storeChoices = {};
  cartEntries.forEach(function (cartEntry) {
    var orderAcceptance = readOrderAcceptance(cartEntry.business);
    acceptsNowBySlug[cartEntry.business.businessSlug] = { accepts: orderAcceptance.code === "SUCCESS_BUSINESS_ACCEPTS_ORDER", nextOpeningLabel: orderAcceptance.nextOpeningLabel };
    storeChoices[cartEntry.business.businessSlug] = readStoreChoice(cartEntry.business);
  });
  var customer = readCheckoutCustomer();
  var batchResult = buildOrderSendBatch({
    cartState: CURRENT_CART_STATE, businesses: cartEntries.map(function (cartEntry) { return cartEntry.business; }),
    acceptsNowBySlug: acceptsNowBySlug, customer: customer, storeChoices: storeChoices, cityName: DEMO_CITY.cityName
  });
  if (batchResult.code === "ERROR_MISSING_CUSTOMER_NAME") { showCheckoutFieldError("error-customer-name", CHECKOUT_ERROR_MESSAGES_BY_CODE[batchResult.code]); return; }
  if (batchResult.code === "ERROR_MISSING_DELIVERY_ADDRESS") { showCheckoutFieldError("error-delivery-address", CHECKOUT_ERROR_MESSAGES_BY_CODE[batchResult.code]); return; }
  if (batchResult.code === "ERROR_INVALID_CHANGE_AMOUNT" || batchResult.code === "ERROR_CHANGE_BELOW_TOTAL") { showCheckoutFieldError("error-change-" + batchResult.businessSlug, CHECKOUT_ERROR_MESSAGES_BY_CODE[batchResult.code]); return; }
  if (batchResult.code === "ERROR_MISSING_PAYMENT_METHOD") { showCheckoutFieldError("error-payment-" + batchResult.businessSlug, CHECKOUT_ERROR_MESSAGES_BY_CODE[batchResult.code]); return; }
  if (batchResult.code !== "SUCCESS_BATCH_BUILT") { showToastMessage(CHECKOUT_ERROR_MESSAGES_BY_CODE[batchResult.code] || "Confira os dados do pedido."); return; }
  /* Spec v1.1, 7.4 e 14.2: keep the customer's data on this device only if they ticked the box; unticked = nothing kept. */
  var rememberBox = document.getElementById("checkout-remember-input");
  if (rememberBox && rememberBox.checked) { saveCheckoutCustomerOnDevice(customer); } else { clearSavedCheckoutCustomer(); }
  startOrderSendBatch(batchResult.batch, customer);
  window.location.hash = "#/enviar";
}
