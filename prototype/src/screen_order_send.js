"use strict";
/* Send screen (#/enviar): one order per store, one store at a time ("2 de 2"). The app inbox is the way the app
   suggests; WhatsApp stays as the other way (and the only one for pharmacies). A store leaves the bag once its order
   went. Also the customer's "Meus pedidos" (#/meus-pedidos), which follows the status of orders placed by the app. */

/* In memory only: the batch holds name and address, so a reload drops it (the bag itself stays). */
var ORDER_SEND_BATCH = null;
var ORDER_SEND_CUSTOMER = null;

function startOrderSendBatch(sendBatch, customer) {
  ORDER_SEND_BATCH = sendBatch;
  ORDER_SEND_CUSTOMER = customer;
}

function findSendStep(businessSlug) {
  if (!ORDER_SEND_BATCH) { return null; }
  return ORDER_SEND_BATCH.steps.find(function (sendStep) { return sendStep.businessSlug === businessSlug; }) || null;
}

/* The owner dashboard shows each order as "seu teste": products, total, delivery and payment only (no name or address). */
function recordGeneratedOrderActivity(business, sendStep) {
  var eventResult = buildOrderActivityEvent(business, sendStep.items.map(function (cartItem) {
    return { productSlug: cartItem.productSlug, productName: cartItem.productName, quantity: cartItem.quantity,
      unitPriceCents: Math.round(calculateItemTotalCents(cartItem) / cartItem.quantity) };
  }), sendStep.deliveryMode, sendStep.paymentMethodName, sendStep.totalCents, new Date());
  if (eventResult.code === "SUCCESS_EVENT_BUILT") { recordMerchantActivityEvent(eventResult.activityEvent); }
}

/* Marks the store as sent, takes its items out of the bag and records the test order (first send only). */
function completeSendStep(businessSlug, channel, appOrderCode) {
  var markResult = markBatchStepSent(ORDER_SEND_BATCH, businessSlug, channel, Date.now(), appOrderCode);
  if (markResult.code !== "SUCCESS_STEP_SENT" && markResult.code !== "SUCCESS_STEP_RESENT") { return markResult.code; }
  ORDER_SEND_BATCH = markResult.batch;
  if (markResult.code === "SUCCESS_STEP_SENT") {
    var business = findDemoBusinessBySlug(businessSlug);
    if (business) { recordGeneratedOrderActivity(business, findSendStep(businessSlug)); }
    var removeResult = removeBusinessFromCartState(CURRENT_CART_STATE, businessSlug);
    if (removeResult.code === "SUCCESS_BUSINESS_REMOVED") { replaceCurrentCartState(removeResult.cartState); }
  }
  return markResult.code;
}

/* Step 1 of "Pedir pelo app": locks the step ("Enviando…"). Two quick taps never place two orders. */
function beginSendStepByApp(businessSlug) {
  var sendStep = findSendStep(businessSlug);
  if (!sendStep || !sendStep.canUseApp) { return { code: "ERROR_STEP_NOT_SENDABLE" }; }
  var lockResult = beginBatchStepSending(ORDER_SEND_BATCH, businessSlug);
  if (lockResult.code !== "SUCCESS_STEP_SENDING") { return lockResult; }
  ORDER_SEND_BATCH = lockResult.batch;
  return lockResult;
}

/* Step 2: places the order in the store's inbox and marks the step; on failure the lock is undone. */
function finishSendStepByApp(businessSlug) {
  var sendStep = findSendStep(businessSlug);
  var orderResult = sendStep && sendStep.status === "sending"
    ? buildAppOrderFromStep(sendStep, ORDER_SEND_CUSTOMER, Date.now(), createUniqueAppOrderCode()) : { code: "ERROR_STEP_NOT_SENDING" };
  if (orderResult.code === "SUCCESS_APP_ORDER_BUILT" && saveAppOrder(orderResult.appOrder) !== "SUCCESS_ORDER_SAVED") { orderResult = { code: "ERROR_ORDER_NOT_SAVED" }; }
  if (orderResult.code !== "SUCCESS_APP_ORDER_BUILT") {
    var cancelResult = cancelBatchStepSending(ORDER_SEND_BATCH, businessSlug);
    if (cancelResult.code === "SUCCESS_SENDING_CANCELLED") { ORDER_SEND_BATCH = cancelResult.batch; }
    return orderResult;
  }
  completeSendStep(businessSlug, "app", orderResult.appOrder.orderCode);
  return { code: "SUCCESS_SENT_BY_APP", appOrder: orderResult.appOrder };
}

function formatSendClock(timeMs) {
  var timeDate = new Date(timeMs);
  return String(timeDate.getHours()).padStart(2, "0") + ":" + String(timeDate.getMinutes()).padStart(2, "0");
}

function buildSendStepTotalText(sendStep) {
  return formatPriceCentsAsBRL(sendStep.totalCents) + (sendStep.isFeeToAgree ? " + entrega a combinar" : "") +
    " · " + (sendStep.deliveryMode === "delivery" ? "entrega" : "retirada") + " · " + sendStep.paymentMethodName;
}

/* Each store's order is a comanda that comes out of the printer at the top of the list ("Comanda 1 de 2"), with a
   torn bottom edge (from the vault prompt "receipt coming out of the printer"). No paid stamp: the app takes no
   payment; each store charges its own part. */
function buildReceiptBodyHtml(sendStep, stepNumber, totalCount) {
  var itemLines = sendStep.items.map(function (cartItem) {
    var addonNames = (cartItem.selectedAddons || []).map(function (addon) { return addon.addonName; });
    return '<li class="receipt-line"><span class="receipt-line-name">' + escapeHtmlText(cartItem.quantity + "× " + cartItem.productName) +
      (addonNames.length ? '<span class="receipt-line-detail">com ' + escapeHtmlText(addonNames.join(", ")) + "</span>" : "") + "</span>" +
      '<span class="receipt-leader" aria-hidden="true"></span><span class="receipt-line-price">' + formatPriceCentsAsBRL(calculateItemTotalCents(cartItem)) + "</span></li>";
  }).join("");
  var feeText = sendStep.deliveryMode !== "delivery" ? "retirada" : (sendStep.isFeeToAgree ? "a combinar" : (sendStep.deliveryFeeCents > 0 ? formatPriceCentsAsBRL(sendStep.deliveryFeeCents) : "grátis"));
  return '<p class="receipt-number">Comanda ' + stepNumber + " de " + totalCount + "</p>" +
    '<h2 class="send-step-title">' + escapeHtmlText(sendStep.businessName) + "</h2>" +
    '<ul class="receipt-lines">' + itemLines + "</ul>" +
    '<p class="receipt-row"><span>' + (sendStep.deliveryMode === "delivery" ? "Entrega" : "Retirada no balcão") + "</span><span>" + escapeHtmlText(feeText) + "</span></p>" +
    '<p class="receipt-row"><span>Pagamento na loja</span><span>' + escapeHtmlText(sendStep.paymentMethodName) + "</span></p>" +
    '<p class="receipt-row receipt-total"><span>Total</span><span>' + formatPriceCentsAsBRL(sendStep.totalCents) + (sendStep.isFeeToAgree ? " + entrega" : "") + "</span></p>";
}

function buildSentStepHtml(sendStep, stepNumber, totalCount) {
  var businessSlug = escapeHtmlText(sendStep.businessSlug);
  var footerHtml;
  if (sendStep.sentChannel === "app") {
    var appOrder = findAppOrderByCode(sendStep.appOrderId);
    var customerStatus = describeAppOrderForCustomer(appOrder);
    footerHtml = '<div class="send-step-head"><span class="send-chip send-chip-done">✓ Enviado pelo app</span><span class="receipt-code">Pedido ' + escapeHtmlText(sendStep.appOrderId) + "</span></div>" +
      (appOrder ? '<p class="send-step-status" data-status-kind="' + customerStatus.statusKind + '"><strong>' + escapeHtmlText(customerStatus.statusText) + "</strong> " + escapeHtmlText(customerStatus.detailText) + "</p>" : "");
  } else {
    footerHtml = '<div class="send-step-head"><span class="send-chip send-chip-done">✓ Enviado no WhatsApp</span><span class="receipt-code">às ' + formatSendClock(sendStep.sentAtMs) + "</span></div>" +
      '<a class="ghost-button send-step-again" href="#/pedido-gerado/' + businessSlug + '">Ver a mensagem ou enviar de novo</a>';
  }
  return '<li class="send-step receipt is-sent" data-step-slug="' + businessSlug + '">' + buildReceiptBodyHtml(sendStep, stepNumber, totalCount) +
    '<div class="receipt-footer">' + footerHtml + "</div></li>";
}

function buildPendingStepHtml(sendStep, stepNumber, totalCount, isNextStep) {
  var businessSlug = escapeHtmlText(sendStep.businessSlug);
  var countText = totalCount > 1 ? " (" + stepNumber + " de " + totalCount + ")" : "";
  var isSending = sendStep.status === "sending";
  var actionsHtml = sendStep.canUseApp
    ? '<button type="button" class="' + (isNextStep || isSending ? "primary-button" : "ghost-button") + ' send-step-button" data-send-app="' + businessSlug + '"' +
      (isSending ? ' disabled aria-busy="true"' : "") + ">" + (isSending ? "Enviando…" : "Pedir pelo app" + countText) + "</button>" +
      '<p class="send-step-alt">ou <a href="#/pedido-gerado/' + businessSlug + '">mandar pelo WhatsApp</a></p>'
    : '<a class="' + (isNextStep ? "primary-button" : "ghost-button") + ' send-step-button whatsapp-send-button" href="#/pedido-gerado/' + businessSlug + '">Enviar no WhatsApp' + countText + "</a>" +
      '<p class="send-step-alt">Farmácias recebem pedido só pelo WhatsApp.</p>';
  return '<li class="send-step receipt' + (isNextStep ? " is-next" : "") + (isSending ? " is-sending" : "") + '" data-step-slug="' + businessSlug + '">' +
    (isNextStep ? '<span class="send-chip send-chip-next receipt-flag">' + (totalCount > 1 ? "próxima" : "falta enviar") + "</span>" : "") +
    buildReceiptBodyHtml(sendStep, stepNumber, totalCount) + '<div class="receipt-footer">' + actionsHtml + "</div></li>";
}

function buildHeldStoresHtml(heldStores) {
  if (!heldStores || heldStores.length === 0) { return ""; }
  return '<div class="closed-notice send-held">' + heldStores.map(function (heldStore) {
    return escapeHtmlText(heldStore.businessName) + " está fechado" + (heldStore.nextOpeningLabel ? " (" + escapeHtmlText(heldStore.nextOpeningLabel) + ")" : "") +
      ": o pedido dessa loja continua guardado na sacola.";
  }).join("<br>") + "</div>";
}

/* "Pedir pelo app": Enviando… (locked) → Enviado ✓ → the comanda shows as sent and the next one is up. */
var SEND_FEEDBACK_DELAY_MS = 650;

function handleSendByAppClick(screenRootElement, sendButton) {
  var businessSlug = sendButton.getAttribute("data-send-app");
  var lockResult = beginSendStepByApp(businessSlug);
  if (lockResult.code !== "SUCCESS_STEP_SENDING") { return; } /* already sending or sent: the second tap does nothing */
  var stepElement = sendButton.closest(".send-step");
  sendButton.disabled = true;
  sendButton.setAttribute("aria-busy", "true");
  sendButton.textContent = "Enviando…";
  if (stepElement) { stepElement.classList.add("is-sending"); }
  var feedbackDelayMs = readPrefersReducedMotion() ? 150 : SEND_FEEDBACK_DELAY_MS;
  window.setTimeout(function () {
    var sendResult = finishSendStepByApp(businessSlug);
    var isOnScreen = document.body.contains(sendButton);
    if (sendResult.code !== "SUCCESS_SENT_BY_APP") {
      if (isOnScreen) { renderOrderSendScreen(screenRootElement); }
      showToastMessage("Não deu para enviar pelo app. Tente de novo ou pelo WhatsApp.");
      return;
    }
    if (!isOnScreen) { return; }
    sendButton.removeAttribute("aria-busy");
    sendButton.textContent = "Enviado ✓";
    sendButton.classList.add("is-sent");
    showToastMessage("Pedido " + sendResult.appOrder.orderCode + " enviado para " + sendResult.appOrder.businessName + ".");
    window.setTimeout(function () {
      if (!document.body.contains(screenRootElement) || window.location.hash !== "#/enviar") { return; }
      renderOrderSendScreen(screenRootElement);
      var nextButton = screenRootElement.querySelector(".send-step.is-next .send-step-button") || screenRootElement.querySelector(".send-actions a");
      if (nextButton) { nextButton.focus(); }
    }, feedbackDelayMs);
  }, feedbackDelayMs);
}

function resetCheckoutAfterSending() {
  ORDER_SEND_BATCH = null;
  ORDER_SEND_CUSTOMER = null;
  LAST_GENERATED_ORDER = null;
  CHECKOUT_DRAFT = createCheckoutDraftFromDevice();
  CHECKOUT_STORE_CHOICES = {};
  storeDemoWhatsappNumber("");
}

/* The comandas print once when the screen opens; redraws after a send do not print them all again. */
var ORDER_SEND_PRINTED_BATCH = null;

/* A batch that no longer matches the bag is dropped (name, address and choices stay in the bag's form), so the
   customer reviews the bag again instead of sending an old order. */
function dropStaleOrderSendBatch() {
  if (!ORDER_SEND_BATCH || isBatchInSyncWithCart(ORDER_SEND_BATCH, CURRENT_CART_STATE)) { return false; }
  var wasStarted = ORDER_SEND_BATCH.steps.some(function (sendStep) { return sendStep.status === "sent"; });
  ORDER_SEND_BATCH = null;
  ORDER_SEND_CUSTOMER = null;
  LAST_GENERATED_ORDER = null;
  showToastMessage(wasStarted ? "A sacola mudou. Confira as lojas que faltam e envie de novo." : "A sacola mudou. Confira e envie de novo.");
  return true;
}

function renderOrderSendScreen(screenRootElement) {
  dropStaleOrderSendBatch();
  if (!ORDER_SEND_BATCH) { window.location.hash = "#/carrinho"; return; }
  var isFirstPrint = ORDER_SEND_PRINTED_BATCH !== ORDER_SEND_BATCH.steps[0].messageText;
  ORDER_SEND_PRINTED_BATCH = ORDER_SEND_BATCH.steps[0].messageText;
  var progress = summarizeBatchProgress(ORDER_SEND_BATCH);
  var sendSteps = ORDER_SEND_BATCH.steps;
  var hasAppOrders = sendSteps.some(function (sendStep) { return sendStep.sentChannel === "app"; });
  var stepsHtml = sendSteps.map(function (sendStep, stepIndex) {
    if (sendStep.status === "sent") { return buildSentStepHtml(sendStep, stepIndex + 1, sendSteps.length); }
    return buildPendingStepHtml(sendStep, stepIndex + 1, sendSteps.length, progress.nextStep === sendStep);
  }).join("");
  var doneHtml = progress.isComplete
    ? '<div class="send-done" role="status"><p class="send-done-title">Pronto! ' + (progress.totalCount > 1 ? "Os " + progress.totalCount + " pedidos foram enviados." : "Pedido enviado.") + "</p>" +
      "<p>Cada loja recebeu o próprio pedido e cobra a parte dela.</p></div>"
    : "";
  screenRootElement.innerHTML = '<div class="screen-header"><a class="back-button" href="#/carrinho" aria-label="Voltar para a sacola">←</a>' +
    '<h1 class="screen-title">Enviar pedidos</h1></div>' +
    '<div class="send-progress"><p class="send-progress-text">' + progress.sentCount + " de " + progress.totalCount + (progress.totalCount === 1 ? " enviado" : " enviados") + "</p>" +
    '<div class="send-progress-bar" role="progressbar" aria-label="Pedidos enviados" aria-valuemin="0" aria-valuemax="' + progress.totalCount + '" aria-valuenow="' + progress.sentCount + '">' +
    '<span style="width:' + Math.round(100 * progress.sentCount / Math.max(1, progress.totalCount)) + '%"></span></div></div>' +
    doneHtml + '<div class="receipt-printer" aria-hidden="true"><span class="receipt-printer-slot"></span></div>' +
    '<ol class="send-steps receipt-stack' + (isFirstPrint ? " is-printing" : "") + '">' + stepsHtml + "</ol>" + buildHeldStoresHtml(ORDER_SEND_BATCH.heldStores) +
    (progress.isComplete ? "" : '<p class="send-hint">Pelo app, você acompanha aqui se a loja aceitou e quando sai. Pelo WhatsApp, a conversa segue lá. A sacola só esvazia das lojas que já receberam.</p>') +
    '<div class="send-actions">' + (hasAppOrders ? '<a class="' + (progress.isComplete ? "primary-button" : "ghost-button") + '" href="#/meus-pedidos">Acompanhar meus pedidos</a>' : "") +
    (progress.isComplete ? '<a class="ghost-button" href="#/" id="send-new-order-link">Começar outro pedido</a>' : "") + "</div>" +
    '<div class="demo-footer-note">Demonstração: o pedido pelo app chega no Painel do dono de cada loja, neste mesmo aparelho. Abra em outra aba para aceitar e ver o status mudar aqui.</div>';

  screenRootElement.querySelectorAll("[data-send-app]").forEach(function (sendButton) {
    sendButton.addEventListener("click", function () { handleSendByAppClick(screenRootElement, sendButton); });
  });
  var newOrderLink = document.getElementById("send-new-order-link");
  if (newOrderLink) { newOrderLink.addEventListener("click", resetCheckoutAfterSending); }
  watchAppOrdersFromOtherTabs(function () { if (document.body.contains(screenRootElement)) { renderOrderSendScreen(screenRootElement); } });
}

/* ---------- Meus pedidos ---------- */

var APP_ORDER_TRACK_STEPS = [
  { stepKey: "received", stepLabel: "Enviado" }, { stepKey: "accepted", stepLabel: "Aceito" },
  { stepKey: "moving", stepLabel: "A caminho / pronto" }, { stepKey: "delivered", stepLabel: "Entregue" }
];

function readTrackStepIndex(appOrder) {
  var indexByStatus = { received: 0, accepted: 1, on_the_way: 2, ready_for_pickup: 2, delivered: 3 };
  return appOrder.status in indexByStatus ? indexByStatus[appOrder.status] : -1;
}

function buildAppOrderTrackHtml(appOrder) {
  var currentIndex = readTrackStepIndex(appOrder);
  if (currentIndex < 0) { return ""; }
  return '<ol class="order-track" aria-label="Andamento">' + APP_ORDER_TRACK_STEPS.map(function (trackStep, stepIndex) {
    var stepLabel = stepIndex === 2 ? (appOrder.deliveryMode === "delivery" ? "A caminho" : "Pronto") : (stepIndex === 3 && appOrder.deliveryMode !== "delivery" ? "Retirado" : trackStep.stepLabel);
    return '<li class="order-track-step' + (stepIndex <= currentIndex ? " is-reached" : "") + '"' + (stepIndex === currentIndex ? ' aria-current="step"' : "") + ">" + escapeHtmlText(stepLabel) + "</li>";
  }).join("") + "</ol>";
}

function buildCustomerOrderCardHtml(appOrder) {
  var customerStatus = describeAppOrderForCustomer(appOrder);
  var itemsText = appOrder.items.map(function (orderItem) { return orderItem.quantity + "× " + orderItem.productName; }).join(", ");
  return '<li class="my-order" data-status-kind="' + customerStatus.statusKind + '"><div class="send-step-head"><h2 class="send-step-title">' + escapeHtmlText(appOrder.businessName) + "</h2>" +
    '<span class="send-chip my-order-chip">' + escapeHtmlText(customerStatus.statusText) + "</span></div>" +
    '<p class="send-step-meta">Pedido ' + escapeHtmlText(appOrder.orderCode) + " · " + formatSendClock(appOrder.placedAtMs) + " · " +
    formatPriceCentsAsBRL(appOrder.totalCents) + (appOrder.isFeeToAgree ? " + entrega" : "") + "</p>" +
    '<p class="my-order-items">' + escapeHtmlText(itemsText) + "</p>" + buildAppOrderTrackHtml(appOrder) +
    '<p class="send-step-status" data-status-kind="' + customerStatus.statusKind + '">' + escapeHtmlText(customerStatus.detailText) + "</p>" +
    '<a class="link-button my-order-owner-link" href="#/dono/' + escapeHtmlText(appOrder.businessSlug) + '">Ver como a loja recebe (demonstração)</a></li>';
}

function renderMyOrdersScreen(screenRootElement) {
  var appOrders = loadAppOrders().slice().sort(function (firstOrder, secondOrder) { return secondOrder.placedAtMs - firstOrder.placedAtMs; });
  var headerHtml = '<div class="screen-header"><a class="back-button" href="#/" aria-label="Voltar">←</a><h1 class="screen-title">Meus pedidos</h1></div>';
  if (appOrders.length === 0) {
    screenRootElement.innerHTML = headerHtml + '<div class="empty-state"><div class="empty-state-emoji" aria-hidden="true">🧾</div>Nenhum pedido pelo app ainda.<br>Pedidos pelo WhatsApp seguem na conversa com a loja.</div>' +
      '<a class="primary-button empty-state-action" href="#/">Ver comércios</a>';
  } else {
    screenRootElement.innerHTML = headerHtml + '<p class="muted-text my-orders-lead">Pedidos feitos pelo app nos últimos 2 dias, neste aparelho.</p>' +
      '<ol class="send-steps">' + appOrders.map(buildCustomerOrderCardHtml).join("") + "</ol>" +
      '<div class="demo-footer-note">Demonstração: quem aceita é o Painel do dono de cada loja, neste mesmo aparelho. Com duas abas abertas, o status muda aqui sozinho.</div>';
  }
  watchAppOrdersFromOtherTabs(function () { if (document.body.contains(screenRootElement)) { renderMyOrdersScreen(screenRootElement); } });
}
