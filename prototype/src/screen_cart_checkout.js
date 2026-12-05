"use strict";
/* Cart with checkout form. The generated message screen is in screen_order_message.js. */

var SELECTED_DELIVERY_MODE = "delivery";
/* In memory only (gone on reload): what was typed survives quantity changes and leaving the cart. */
var CHECKOUT_DRAFT = createEmptyCheckoutDraft();
var CHECKOUT_DRAFT_KEYS_BY_FIELD_ID = {
  "checkout-name-input": "customerName", "checkout-address-input": "deliveryAddressLine",
  "checkout-payment-select": "paymentMethodName", "checkout-when-input": "orderWhenText", "checkout-note-input": "orderNoteText"
};
var ORDER_AVAILABILITY_TIMER_ID = null;

function buildClosedNoticeText(cartBusiness, orderAcceptance) {
  return cartBusiness.businessName + " está fechado agora" +
    (orderAcceptance.nextOpeningLabel ? " (" + orderAcceptance.nextOpeningLabel + ")" : "") +
    ". Você pode deixar o pedido montado e gerar a mensagem quando o comércio abrir.";
}

/* Re-checks open/closed while the cart stays on screen, without redrawing the form. */
function applyOrderAvailability(cartBusiness) {
  var generateButton = document.getElementById("generate-order-button");
  var closedNotice = document.getElementById("checkout-closed-notice");
  if (!generateButton || !closedNotice) { window.clearInterval(ORDER_AVAILABILITY_TIMER_ID); return; }
  var orderAcceptance = checkBusinessAcceptsOrderNow(cartBusiness.weeklyHours, new Date());
  var isOrderBlocked = orderAcceptance.code !== "SUCCESS_BUSINESS_ACCEPTS_ORDER";
  generateButton.disabled = isOrderBlocked;
  closedNotice.hidden = !isOrderBlocked;
  closedNotice.textContent = isOrderBlocked ? buildClosedNoticeText(cartBusiness, orderAcceptance) : "";
}

var CHECKOUT_ERROR_MESSAGES_BY_CODE = {
  ERROR_MISSING_CUSTOMER_NAME: "Escreva seu nome para o comércio saber de quem é o pedido.",
  ERROR_MISSING_DELIVERY_ADDRESS: "Para entrega, precisamos do endereço.",
  ERROR_MISSING_PAYMENT_METHOD: "Escolha como vai pagar.",
  ERROR_EMPTY_CART: "Seu carrinho está vazio.",
  ERROR_BUSINESS_CLOSED: "Este comércio está fechado agora. O pedido fica liberado quando ele abrir."
};

function buildCartItemsHtml(cartBusiness) {
  var itemRows = CURRENT_CART_STATE.items.map(function (cartItem, itemIndex) {
    var addonsText = (cartItem.selectedAddons || []).map(function (addon) { return "com " + addon.addonName; }).join(", ");
    return '<div class="cart-item-row"><div class="cart-item-top"><span><strong>' + escapeHtmlText(cartItem.productName) + "</strong>" +
      (addonsText ? '<span class="muted-text block-text">' + escapeHtmlText(addonsText) + "</span>" : "") +
      (cartItem.noteText ? '<span class="muted-text block-text">obs: ' + escapeHtmlText(cartItem.noteText) + "</span>" : "") +
      "</span><strong>" + formatPriceCentsAsBRL(calculateItemTotalCents(cartItem)) + "</strong></div>" +
      '<div style="margin-top:8px"><span class="quantity-stepper">' +
      '<button type="button" data-cart-step="-1" data-item-index="' + itemIndex + '" aria-label="Menos um">−</button>' +
      "<strong>" + escapeHtmlText(String(cartItem.quantity)) + "</strong>" +
      '<button type="button" data-cart-step="1" data-item-index="' + itemIndex + '" aria-label="Mais um">+</button></span></div></div>';
  }).join("");
  return '<h2 class="section-heading" style="margin-top:14px">Pedido em ' + escapeHtmlText(cartBusiness.businessName) + "</h2>" +
    '<div class="business-list" style="margin-bottom:14px">' + itemRows + "</div>";
}

/* Made-to-order items (bolos etc.) need a date: the placeholder asks for one. */
function cartHasOrderOnlyItem() {
  return CURRENT_CART_STATE.items.some(function (cartItem) { return Boolean(cartItem.orderOnlyMinDays); });
}

function buildCheckoutFormHtml(cartBusiness) {
  var deliveryModeButtons = "";
  if (cartBusiness.deliveryAvailable) { deliveryModeButtons += '<button type="button" data-delivery-mode="delivery" aria-pressed="false">Entrega</button>'; }
  if (cartBusiness.pickupAvailable) { deliveryModeButtons += '<button type="button" data-delivery-mode="pickup" aria-pressed="false">Retirada</button>'; }
  var draftPaymentMethod = pickDraftPaymentMethod(CHECKOUT_DRAFT, cartBusiness.paymentMethods);
  var earliestOrder = buildEarliestOrderDateText(CURRENT_CART_STATE.items, new Date(), cartBusiness.weeklyHours);
  var paymentOptions = buildPaymentOptionList(cartBusiness.paymentMethods).options.map(function (paymentOption) {
    return '<option value="' + escapeHtmlText(paymentOption.optionValue) + '"' + (paymentOption.optionValue === draftPaymentMethod ? " selected" : "") + ">" +
      escapeHtmlText(paymentOption.optionLabel) + "</option>";
  }).join("");
  return '<div class="segmented-control">' + deliveryModeButtons + "</div>" +
    '<div class="field-group"><label class="field-label" for="checkout-name-input">Seu nome</label>' +
    '<input id="checkout-name-input" class="field-input" autocomplete="name" autocapitalize="words" enterkeyhint="next" aria-describedby="error-customer-name" value="' + escapeHtmlText(CHECKOUT_DRAFT.customerName) + '">' +
    '<div class="field-error-text" id="error-customer-name" role="alert"></div></div>' +
    '<div class="field-group" id="address-field-group"><label class="field-label" for="checkout-address-input">Endereço de entrega</label>' +
    '<input id="checkout-address-input" class="field-input" placeholder="Rua, número e referência" autocomplete="street-address" enterkeyhint="next" aria-describedby="error-delivery-address" value="' + escapeHtmlText(CHECKOUT_DRAFT.deliveryAddressLine) + '">' +
    '<div class="field-error-text" id="error-delivery-address" role="alert"></div></div>' +
    '<div class="field-group"><label class="field-label" for="checkout-payment-select">Pagamento</label>' +
    '<select id="checkout-payment-select" class="field-select" aria-describedby="error-payment-method">' + paymentOptions + "</select>" +
    '<div class="field-error-text" id="error-payment-method" role="alert"></div></div>' +
    '<div class="field-group"><label class="field-label" for="checkout-when-input">Para quando?</label>' +
    '<input id="checkout-when-input" class="field-input" placeholder="' + (cartHasOrderOnlyItem() ? "Ex.: sábado às 15h" : "Opcional: o quanto antes") + '" autocomplete="off" enterkeyhint="next"' +
    (earliestOrder.earliestDateText ? ' aria-describedby="checkout-when-hint"' : "") + ' value="' + escapeHtmlText(CHECKOUT_DRAFT.orderWhenText) + '">' +
    (earliestOrder.earliestDateText ? '<span class="field-hint-text" id="checkout-when-hint">Encomenda: fica pronta a partir de ' + escapeHtmlText(earliestOrder.earliestDateText) +
      " (" + earliestOrder.noticeDays + " dias de antecedência).</span>" : "") + "</div>" +
    '<div class="field-group"><label class="field-label" for="checkout-note-input">Observações do pedido</label>' +
    '<input id="checkout-note-input" class="field-input" placeholder="Opcional" autocomplete="off" enterkeyhint="done" value="' + escapeHtmlText(CHECKOUT_DRAFT.orderNoteText) + '"></div>' +
    '<p class="privacy-notice-text">' + escapeHtmlText(buildOrderPrivacyNoticeText(cartBusiness.businessName)) + "</p>";
}

function isDeliveryFeeToAgree(cartBusiness) {
  return SELECTED_DELIVERY_MODE === "delivery" && describeDeliveryFee(cartBusiness.deliveryFeeCents).feeKind === "to-agree";
}

function buildCartTotalsHtml(cartBusiness) {
  var subtotalCents = calculateCartSubtotalCents(CURRENT_CART_STATE);
  var feeDescription = describeDeliveryFee(cartBusiness.deliveryFeeCents);
  return '<div class="totals-box"><div class="totals-line"><span>Itens</span><span>' + formatPriceCentsAsBRL(subtotalCents) + "</span></div>" +
    (SELECTED_DELIVERY_MODE === "delivery" ? '<div class="totals-line"><span>Taxa de entrega</span><span>' + escapeHtmlText(feeDescription.feeLongText) + "</span></div>" : "") +
    '<div class="totals-line totals-grand"><span>Total</span><span>' + formatPriceCentsAsBRL(calculateCheckoutGrandTotalCents(cartBusiness)) +
    (isDeliveryFeeToAgree(cartBusiness) ? " + entrega" : "") + "</span></div></div>";
}

function calculateCheckoutGrandTotalCents(cartBusiness) {
  return calculateCartTotalCents(CURRENT_CART_STATE, SELECTED_DELIVERY_MODE, cartBusiness.deliveryFeeCents);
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

function renderCartScreen(screenRootElement) {
  var cartBusiness = CURRENT_CART_STATE.businessSlug ? findDemoBusinessBySlug(CURRENT_CART_STATE.businessSlug) : null;
  if (!cartBusiness || CURRENT_CART_STATE.items.length === 0) {
    screenRootElement.innerHTML = '<div class="screen-header"><h1 class="screen-title">Carrinho</h1></div>' +
      '<div class="empty-state"><div class="empty-state-emoji" aria-hidden="true">🛒</div>Seu carrinho está vazio.<br>Escolha um comércio no início e monte seu pedido.</div>' +
      '<a class="primary-button empty-state-action" href="#/">Ver comércios</a>';
    return;
  }
  SELECTED_DELIVERY_MODE = resolveDeliveryModeForBusiness(SELECTED_DELIVERY_MODE, cartBusiness).deliveryMode || "pickup";
  var orderAcceptance = checkBusinessAcceptsOrderNow(cartBusiness.weeklyHours, new Date());
  var isOrderBlocked = orderAcceptance.code !== "SUCCESS_BUSINESS_ACCEPTS_ORDER";
  var closedNoticeHtml = '<div class="closed-notice" id="checkout-closed-notice" role="status"' + (isOrderBlocked ? "" : " hidden") + ">" +
    (isOrderBlocked ? escapeHtmlText(buildClosedNoticeText(cartBusiness, orderAcceptance)) : "") + "</div>";
  /* checkout-main / checkout-side are two columns on a computer; on a phone they are display: contents, so the
     footer still sticks above the bottom bar. */
  screenRootElement.innerHTML = '<div class="screen-header"><h1 class="screen-title">Carrinho</h1></div>' + closedNoticeHtml +
    '<div class="checkout-layout"><div class="checkout-main">' + buildCartItemsHtml(cartBusiness) + buildCheckoutFormHtml(cartBusiness) + "</div>" +
    '<div class="checkout-side">' + buildCartTotalsHtml(cartBusiness) +
    '<div class="demo-footer-note">Na demonstração, a mensagem pode ir para um número de teste seu. No app real, ela abre direto no WhatsApp do comércio.</div>' +
    '<div class="checkout-footer" id="checkout-footer"><div class="checkout-footer-total"><span>Total</span>' +
    '<strong id="checkout-footer-total-value">' + buildRollingNumberHtml(formatPriceCentsAsBRL(calculateCheckoutGrandTotalCents(cartBusiness))) + "</strong></div>" +
    '<p class="checkout-footer-fee-note" id="checkout-footer-fee-note" hidden>+ entrega a combinar no WhatsApp</p>' +
    '<button class="primary-button" id="generate-order-button"' + (isOrderBlocked ? " disabled" : "") + ">Gerar mensagem do pedido</button></div></div></div>";
  placeCheckoutFooterAboveNavigation();

  function refreshDeliveryModeView() {
    screenRootElement.querySelectorAll("[data-delivery-mode]").forEach(function (modeButton) {
      var isSelectedMode = modeButton.getAttribute("data-delivery-mode") === SELECTED_DELIVERY_MODE;
      modeButton.classList.toggle("segment-active", isSelectedMode);
      modeButton.setAttribute("aria-pressed", isSelectedMode ? "true" : "false");
    });
    document.getElementById("address-field-group").style.display = SELECTED_DELIVERY_MODE === "delivery" ? "" : "none";
    var totalsBoxElement = screenRootElement.querySelector(".totals-box");
    totalsBoxElement.outerHTML = buildCartTotalsHtml(cartBusiness);
    updateRollingNumber(document.getElementById("checkout-footer-total-value"), formatPriceCentsAsBRL(calculateCheckoutGrandTotalCents(cartBusiness)));
    document.getElementById("checkout-footer-fee-note").hidden = !isDeliveryFeeToAgree(cartBusiness);
    placeCheckoutFooterAboveNavigation();
  }
  refreshDeliveryModeView();
  window.clearInterval(ORDER_AVAILABILITY_TIMER_ID);
  ORDER_AVAILABILITY_TIMER_ID = window.setInterval(function () { applyOrderAvailability(cartBusiness); }, 30000);
  registerRouteCleanup(function () { window.clearInterval(ORDER_AVAILABILITY_TIMER_ID); ORDER_AVAILABILITY_TIMER_ID = null; });

  Object.keys(CHECKOUT_DRAFT_KEYS_BY_FIELD_ID).forEach(function (fieldId) {
    var fieldElement = document.getElementById(fieldId);
    fieldElement.addEventListener(fieldElement.tagName === "SELECT" ? "change" : "input", function () {
      CHECKOUT_DRAFT = updateCheckoutDraft(CHECKOUT_DRAFT, CHECKOUT_DRAFT_KEYS_BY_FIELD_ID[fieldId], fieldElement.value).checkoutDraft;
    });
  });
  screenRootElement.querySelectorAll("[data-delivery-mode]").forEach(function (modeButton) {
    modeButton.addEventListener("click", function () {
      SELECTED_DELIVERY_MODE = modeButton.getAttribute("data-delivery-mode");
      refreshDeliveryModeView();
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
  document.getElementById("generate-order-button").addEventListener("click", function () {
    handleGenerateOrderClick(cartBusiness);
  });
}

function handleGenerateOrderClick(cartBusiness) {
  document.querySelectorAll(".field-error-text").forEach(function (errorElement) { errorElement.classList.remove("error-visible"); errorElement.textContent = ""; });
  document.querySelectorAll("[aria-invalid]").forEach(function (fieldElement) { fieldElement.removeAttribute("aria-invalid"); });
  var orderAcceptance = checkBusinessAcceptsOrderNow(cartBusiness.weeklyHours, new Date());
  if (orderAcceptance.code !== "SUCCESS_BUSINESS_ACCEPTS_ORDER") { showToastMessage(CHECKOUT_ERROR_MESSAGES_BY_CODE.ERROR_BUSINESS_CLOSED); return; }
  var messageResult = buildOrderWhatsappMessage({
    cityName: DEMO_CITY.cityName,
    businessName: cartBusiness.businessName,
    deliveryMode: SELECTED_DELIVERY_MODE,
    deliveryAddressLine: document.getElementById("checkout-address-input").value,
    paymentMethodName: document.getElementById("checkout-payment-select").value,
    customerName: document.getElementById("checkout-name-input").value,
    deliveryFeeCents: cartBusiness.deliveryFeeCents,
    orderWhenText: document.getElementById("checkout-when-input").value.trim(),
    orderNoteText: document.getElementById("checkout-note-input").value.trim(),
    items: CURRENT_CART_STATE.items
  });
  if (messageResult.code !== "SUCCESS_MESSAGE_BUILT") {
    var errorElementIdsByCode = { ERROR_MISSING_CUSTOMER_NAME: "error-customer-name", ERROR_MISSING_DELIVERY_ADDRESS: "error-delivery-address",
      ERROR_MISSING_PAYMENT_METHOD: "error-payment-method" };
    var errorElement = document.getElementById(errorElementIdsByCode[messageResult.code] || "");
    if (errorElement) {
      errorElement.textContent = CHECKOUT_ERROR_MESSAGES_BY_CODE[messageResult.code];
      errorElement.classList.add("error-visible");
      var invalidField = document.querySelector('[aria-describedby="' + errorElement.id + '"]');
      if (invalidField) { invalidField.setAttribute("aria-invalid", "true"); invalidField.focus(); }
      errorElement.scrollIntoView({ block: "center" });
    }
    if (!errorElement) { showToastMessage(CHECKOUT_ERROR_MESSAGES_BY_CODE[messageResult.code] || "Confira os dados do pedido."); }
    return;
  }
  recordGeneratedOrderActivity(cartBusiness);
  LAST_GENERATED_ORDER = { messageText: messageResult.messageText, businessName: cartBusiness.businessName, whatsappNumber: cartBusiness.whatsappNumber };
  window.location.hash = "#/pedido-gerado";
}

/* The owner dashboard shows this order as "seu teste": products, total, delivery and payment only (no name or address). */
function recordGeneratedOrderActivity(cartBusiness) {
  var eventResult = buildOrderActivityEvent(cartBusiness, CURRENT_CART_STATE.items.map(function (cartItem) {
    return { productSlug: cartItem.productSlug, productName: cartItem.productName, quantity: cartItem.quantity,
      unitPriceCents: Math.round(calculateItemTotalCents(cartItem) / cartItem.quantity) };
  }), SELECTED_DELIVERY_MODE, document.getElementById("checkout-payment-select").value, calculateCheckoutGrandTotalCents(cartBusiness), new Date());
  if (eventResult.code === "SUCCESS_EVENT_BUILT") { recordMerchantActivityEvent(eventResult.activityEvent); }
}
