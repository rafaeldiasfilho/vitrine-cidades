"use strict";
/* Revisor de telas: abre todas as telas do protótipo no celular e no computador, nos temas claro e escuro, toca em cada
   botão e link, e anota erros, telas em branco, coisas fora da tela, botões cobertos e textos quebrados. Salva uma captura
   de cada tela e um relatório curto em pt-BR. Não corrige nada.
   Uso, dentro de prototype/:  node tools/screen_patrol.js [--saida revisor-saida] [--estrito] [--sem-toques] [--so celular-claro]
   Precisa do Playwright (no CI ele é instalado antes). Sai com 1 só no modo --estrito e se houver achado grave. */
const fs = require("node:fs");
const path = require("node:path");
const { chromium, devices } = require("playwright");
const patrolLogic = require("./screen_patrol_logic.js");

const commandArgs = process.argv.slice(2);
function readArgValue(flagName, fallbackValue) {
  const flagIndex = commandArgs.indexOf(flagName);
  return flagIndex !== -1 && commandArgs[flagIndex + 1] ? commandArgs[flagIndex + 1] : fallbackValue;
}
const outputDirectory = path.resolve(readArgValue("--saida", path.join(__dirname, "..", "revisor-saida")));
const isStrict = commandArgs.includes("--estrito");
const skipClicks = commandArgs.includes("--sem-toques");
const onlyVariantId = readArgValue("--so", "");
const indexUrl = "file://" + path.join(__dirname, "..", "index.html");
const FIXED_TIME = new Date("2026-12-02T20:00:00-03:00"); /* quarta, 20h: a lanchonete está aberta (o mesmo do smoke_flow) */
const SETTLE_MS = 350;

/* Receitas que rodam dentro da página antes de desenhar a tela. Usam as funções do próprio app. */
const PATROL_SETUP_SCRIPTS = {
  cartWithItems: function () {
    var trevo = findDemoBusinessBySlug("lanchonete-do-trevo-demo");
    var products = trevo.menuSections[0].products;
    addProductToCurrentCart(trevo.businessSlug, products[0], 2, [products[0].addons[0]], "sem cebola");
    addProductToCurrentCart(trevo.businessSlug, products[2], 1, [], "");
  },
  cartWithTwoStores: function () {
    var trevo = findDemoBusinessBySlug("lanchonete-do-trevo-demo");
    var geladinho = findDemoBusinessBySlug("sorveteria-geladinho-demo");
    var donaCida = findDemoBusinessBySlug("doces-da-dona-cida-demo"); /* fechada às 20h: fica guardada na sacola */
    addProductToCurrentCart(trevo.businessSlug, trevo.menuSections[0].products[0], 1, [], "");
    addProductToCurrentCart(geladinho.businessSlug, geladinho.menuSections[0].products[0], 2, [], "");
    addProductToCurrentCart(donaCida.businessSlug, donaCida.menuSections[0].products[0], 1, [], "");
  },
  sendBatch: function () {
    /* Farmácia é vitrine (sem itens na sacola); o envio da farmácia só por WhatsApp está nos testes. */
    var trevo = findDemoBusinessBySlug("lanchonete-do-trevo-demo");
    var geladinho = findDemoBusinessBySlug("sorveteria-geladinho-demo");
    addProductToCurrentCart(trevo.businessSlug, trevo.menuSections[0].products[0], 1, [], "");
    addProductToCurrentCart(geladinho.businessSlug, geladinho.menuSections[0].products[0], 1, [], "");
    var choices = {};
    choices[trevo.businessSlug] = { deliveryMode: "delivery", paymentMethodName: trevo.paymentMethods[0] };
    choices[geladinho.businessSlug] = { deliveryMode: "pickup", paymentMethodName: geladinho.paymentMethods[0] };
    var accepts = {};
    accepts[trevo.businessSlug] = { accepts: true };
    accepts[geladinho.businessSlug] = { accepts: true };
    var customer = { customerName: "Ana", deliveryAddressLine: "Rua A, 10", orderWhenText: "", orderNoteText: "" };
    var batchResult = buildOrderSendBatch({ cartState: CURRENT_CART_STATE, businesses: [trevo, geladinho], acceptsNowBySlug: accepts, customer: customer, storeChoices: choices, cityName: DEMO_CITY.cityName });
    startOrderSendBatch(batchResult.batch, customer);
  },
  appOrders: function () {
    /* Três pedidos pelo app no Trevo: um novo, um em preparação e um entregue (a caixa do dono, "Meus pedidos" e a tela do pedido). */
    var trevo = findDemoBusinessBySlug("lanchonete-do-trevo-demo");
    var customer = { customerName: "Ana", deliveryAddressLine: "Rua A, 10", deliveryReferenceText: "perto da praça" };
    ["ANAA", "ANAB", "ANAC"].forEach(function (orderCode, orderIndex) {
      var cartState = addItemToCartState(createEmptyCartState(), trevo.businessSlug, trevo.menuSections[0].products[orderIndex], 1, [], "").cartState;
      var choices = {};
      choices[trevo.businessSlug] = { deliveryMode: "delivery", paymentMethodName: trevo.paymentMethods[0], orderWhenText: "agora", orderNoteText: "sem cebola" };
      var accepts = {};
      accepts[trevo.businessSlug] = { accepts: true };
      var sendStep = buildOrderSendBatch({ cartState: cartState, businesses: [trevo], acceptsNowBySlug: accepts, customer: customer, storeChoices: choices, cityName: DEMO_CITY.cityName }).batch.steps[0];
      var appOrder = buildAppOrderFromStep(sendStep, customer, Date.now() - orderIndex * 60000, orderCode).appOrder;
      var actionNames = [[], ["receive", "prepare"], ["receive", "prepare", "dispatch", "finish"]][orderIndex];
      actionNames.forEach(function (actionName) { appOrder = applyAppOrderAction(appOrder, actionName, Date.now()).appOrder; });
      saveAppOrder(appOrder);
    });
  },
  generatedOrder: function () {
    LAST_GENERATED_ORDER = { messageText: "Olá! Pedido de teste do revisor.\nNome: Ana\n1x X-salada", businessName: "Lanchonete do Trevo", whatsappNumber: "5517990000001" };
  }
};

/* Roda dentro da página: lê o estado da tela e devolve os problemas de layout e de texto. */
function auditCurrentScreen(auditOptions) {
  var findings = [];
  var viewportWidth = window.innerWidth;
  function describeElement(element) {
    if (!element || !element.tagName) { return ""; }
    var label = element.tagName.toLowerCase();
    if (element.id) { return label + "#" + element.id; }
    var classNames = Array.prototype.slice.call(element.classList, 0, 2);
    if (classNames.length) { label += "." + classNames.join("."); }
    var shortText = (element.getAttribute("aria-label") || element.textContent || "").replace(/\s+/g, " ").trim().slice(0, 30);
    return shortText ? label + " \"" + shortText + "\"" : label;
  }
  function isVisible(element) {
    var box = element.getBoundingClientRect();
    if (box.width < 1 || box.height < 1) { return false; }
    if (typeof element.checkVisibility === "function" && !element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) { return false; } /* <details> fechado etc. */
    var style = getComputedStyle(element);
    return style.visibility !== "hidden" && style.display !== "none" && Number(style.opacity) > 0.05;
  }
  function hasScrollingAncestor(element) {
    for (var ancestor = element.parentElement; ancestor && ancestor !== document.body; ancestor = ancestor.parentElement) {
      var overflowX = getComputedStyle(ancestor).overflowX;
      if (overflowX === "auto" || overflowX === "scroll" || overflowX === "hidden" || overflowX === "clip") { return true; }
    }
    return false;
  }
  function isInsideVisuallyHidden(element) {
    return Boolean(element.closest(".visually-hidden, [aria-hidden='true']"));
  }

  var screenRoot = document.getElementById("screen-root");
  var screenText = screenRoot ? screenRoot.innerText.trim() : "";
  if (screenText.length < 15 && !(screenRoot && screenRoot.querySelector("img, svg, canvas, video"))) {
    findings.push({ kind: "blank_screen", detail: "a tela mostrou só \"" + screenText.slice(0, 40) + "\"" });
  }
  if (/Algo deu errado nesta tela/.test(screenText)) { findings.push({ kind: "error_fallback" }); }

  var pageText = document.body.innerText;
  var brokenMatch = pageText.match(/[^\n]{0,30}(\bundefined\b|\bNaN\b|\bnull\b|\[object Object\]|R\$\s*-?\s*NaN|Infinity)[^\n]{0,30}/);
  if (brokenMatch) { findings.push({ kind: "broken_text", detail: "\"" + brokenMatch[0].trim() + "\"" }); }

  var pageWidth = document.documentElement.scrollWidth;
  if (pageWidth > viewportWidth + 1) { findings.push({ kind: "page_overflow", detail: pageWidth + " px numa tela de " + viewportWidth + " px" }); }

  var allElements = Array.prototype.slice.call(document.body.querySelectorAll("*"));
  var offScreenCount = 0;
  allElements.forEach(function (element) {
    if (offScreenCount >= 5 || !isVisible(element) || isInsideVisuallyHidden(element)) { return; }
    var box = element.getBoundingClientRect();
    if ((box.right > viewportWidth + 2 || box.left < -2) && !hasScrollingAncestor(element)) {
      var parentBox = element.parentElement ? element.parentElement.getBoundingClientRect() : null;
      if (parentBox && (parentBox.right > viewportWidth + 2 || parentBox.left < -2) && element.parentElement !== document.body) { return; } /* só o de fora mais alto */
      offScreenCount += 1;
      findings.push({ kind: "off_screen", target: describeElement(element), detail: "vai de " + Math.round(box.left) + " a " + Math.round(box.right) + " px (tela de " + viewportWidth + ")" });
    }
  });

  Array.prototype.forEach.call(document.images, function (image) {
    if (image.complete && image.naturalWidth === 0 && image.getAttribute("src")) {
      findings.push({ kind: "broken_image", target: image.getAttribute("src") });
    }
  });

  allElements.forEach(function (element) {
    if (!isVisible(element) || isInsideVisuallyHidden(element) || !element.childNodes.length) { return; }
    var hasOwnText = Array.prototype.some.call(element.childNodes, function (childNode) { return childNode.nodeType === 3 && childNode.textContent.trim().length > 1; });
    if (!hasOwnText) { return; }
    var style = getComputedStyle(element);
    var clipsX = (style.overflowX === "hidden" || style.overflowX === "clip") && style.textOverflow !== "ellipsis" && element.scrollWidth > element.clientWidth + 2;
    var clipsY = (style.overflowY === "hidden" || style.overflowY === "clip") && !/-webkit-box/.test(style.display) && element.scrollHeight > element.clientHeight + 4;
    if (clipsX || clipsY) { findings.push({ kind: "clipped_text", target: describeElement(element) }); }
  });

  var seenIds = {};
  Array.prototype.forEach.call(document.querySelectorAll("[id]"), function (element) {
    if (seenIds[element.id]) { if (seenIds[element.id] === 1) { findings.push({ kind: "duplicate_id", target: "#" + element.id }); } seenIds[element.id] += 1; }
    else { seenIds[element.id] = 1; }
  });

  var interactiveSelector = "a[href], button, select, textarea, input:not([type=hidden]), summary, [role=button], [role=tab], [role=link]";
  var interactiveElements = Array.prototype.slice.call(document.querySelectorAll(interactiveSelector)).filter(function (element) {
    return isVisible(element) && !isInsideVisuallyHidden(element) && !element.disabled;
  });
  var savedScrollY = window.scrollY;
  interactiveElements.forEach(function (element) {
    var accessibleName = (element.getAttribute("aria-label") || element.getAttribute("title") || element.innerText || element.value || element.getAttribute("placeholder") || element.getAttribute("alt") || "").trim();
    var labelledBy = element.getAttribute("aria-labelledby");
    var hasLabel = labelledBy || (element.id && document.querySelector("label[for='" + element.id + "']")) || element.closest("label") || element.querySelector("img[alt]:not([alt=''])");
    if (!accessibleName && !hasLabel) { findings.push({ kind: "unnamed_control", target: describeElement(element) }); }
    var box = element.getBoundingClientRect();
    var isInlineTextLink = element.tagName === "A" && getComputedStyle(element).display === "inline";
    if (auditOptions.isPhone && !isInlineTextLink && (box.width < 24 || box.height < 24) && element.type !== "checkbox" && element.type !== "radio") {
      findings.push({ kind: "small_target", target: describeElement(element), detail: Math.round(box.width) + "×" + Math.round(box.height) + " px" });
    }
    /* Coberto: rola até o meio da tela e pergunta ao navegador quem está no centro do botão. */
    element.scrollIntoView({ block: "center", inline: "center" });
    var centerBox = element.getBoundingClientRect();
    var centerX = Math.min(Math.max(centerBox.left + centerBox.width / 2, 1), window.innerWidth - 1);
    var centerY = Math.min(Math.max(centerBox.top + centerBox.height / 2, 1), window.innerHeight - 1);
    var topElement = document.elementFromPoint(centerX, centerY);
    if (topElement && topElement !== element && !element.contains(topElement) && !topElement.contains(element) && !(element.labels && Array.prototype.some.call(element.labels, function (label) { return label.contains(topElement); }))) {
      findings.push({ kind: "covered_target", target: describeElement(element), detail: "por cima: " + describeElement(topElement) });
    }
  });
  window.scrollTo(0, savedScrollY);
  return findings;
}

/* Roda dentro da página: lista o que dá para tocar, com dados para achar o mesmo elemento depois de recarregar. */
function listClickTargets() {
  var selector = "a[href], button, summary, [role=button], [role=tab], select, input[type=checkbox], input[type=radio], label[for]";
  return Array.prototype.slice.call(document.querySelectorAll(selector)).map(function (element, elementIndex) {
    var box = element.getBoundingClientRect();
    var style = getComputedStyle(element);
    var isShown = box.width >= 1 && box.height >= 1 && style.visibility !== "hidden" && style.display !== "none" && !element.closest("[aria-hidden='true']") &&
      (typeof element.checkVisibility !== "function" || element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }));
    var dataAttributes = Array.prototype.filter.call(element.attributes, function (attribute) { return /^data-/.test(attribute.name); })
      .map(function (attribute) { return attribute.name + "=" + attribute.value; }).join(",");
    return {
      domIndex: elementIndex, isShown: isShown && !element.disabled && element.getAttribute("aria-disabled") !== "true" && !element.closest(".visually-hidden"), tag: element.tagName.toLowerCase(), id: element.id,
      classes: Array.prototype.slice.call(element.classList), dataAttributes: dataAttributes, href: element.getAttribute("href") || "",
      text: (element.getAttribute("aria-label") || element.innerText || element.value || "").trim()
    };
  });
}

function describeTarget(targetInfo) {
  const textPart = targetInfo.text.replace(/\s+/g, " ").slice(0, 30);
  const namePart = targetInfo.id ? "#" + targetInfo.id : (targetInfo.classes[0] ? "." + targetInfo.classes[0] : "");
  return targetInfo.tag + namePart + (textPart ? " \"" + textPart + "\"" : "");
}

function makeSafeFileName(text) { return text.replace(/[^a-z0-9-]+/gi, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").toLowerCase().slice(0, 80); }

async function createVariantContext(browser, variant) {
  const contextOptions = variant.device ? { ...devices[variant.device] } : { viewport: variant.viewport };
  contextOptions.colorScheme = variant.colorScheme;
  contextOptions.locale = "pt-BR"; /* como o cliente de verdade: horário 24 h, vírgula no preço */
  contextOptions.timezoneId = "America/Sao_Paulo";
  contextOptions.reducedMotion = "reduce"; /* capturas estáveis; o movimento tem testes próprios */
  const context = await browser.newContext(contextOptions);
  /* Nada sai para a internet: WhatsApp, compartilhar e janelas novas viram registros. */
  await context.addInitScript(() => {
    window.__patrolOpenedUrls = [];
    window.open = function (openedUrl) { window.__patrolOpenedUrls.push(String(openedUrl)); return null; };
    try { navigator.share = function () { window.__patrolOpenedUrls.push("share"); return Promise.resolve(); }; } catch (shareError) { /* read-only: deixa */ }
    try { Object.defineProperty(navigator, "clipboard", { value: { writeText: function () { return Promise.resolve(); }, readText: function () { return Promise.resolve(""); } } }); } catch (clipboardError) { /* deixa */ }
  });
  return context;
}

async function preparePage(context, pageEvents) {
  const page = await context.newPage();
  await page.clock.install({ time: FIXED_TIME });
  page.on("pageerror", (pageError) => pageEvents.push({ kind: "page_error", detail: pageError.message.split("\n")[0] }));
  page.on("console", (consoleMessage) => {
    const sourceUrl = (consoleMessage.location() || {}).url || "";
    if (/^https?:/.test(sourceUrl) && /Failed to load resource/.test(consoleMessage.text())) { return; } /* bloqueado de propósito pelo revisor */
    if (consoleMessage.type() === "error") { pageEvents.push({ kind: "console_error", detail: consoleMessage.text().split("\n")[0].slice(0, 200) }); } });
  page.on("requestfailed", (failedRequest) => {
    const requestUrl = failedRequest.url();
    if (requestUrl.startsWith("file:")) { pageEvents.push({ kind: "failed_request", target: requestUrl.replace(/^.*\/prototype\//, "") }); }
  });
  page.on("dialog", async (browserDialog) => { pageEvents.push({ kind: "dialog_opened", detail: browserDialog.type() + ": " + browserDialog.message().slice(0, 80) }); await browserDialog.dismiss().catch(() => {}); });
  /* Só as fontes do Google passam (o app de verdade as usa); o resto da internet fica bloqueado. */
  await page.route((routeUrl) => /^https?:$/.test(routeUrl.protocol) && !/^fonts\.(googleapis|gstatic)\.com$/.test(routeUrl.hostname), (route) => route.abort());
  page.on("popup", (popupPage) => popupPage.close().catch(() => {}));
  return page;
}

/* Abre a tela do zero: página limpa, armazenamento limpo, receita do cenário, e espera assentar. */
async function openScenarioFresh(page, scenario) {
  await page.goto("about:blank");
  await page.goto(indexUrl + "#/");
  /* Limpa e recarrega: o app lê o carrinho do armazenamento ao abrir, então a limpeza tem de vir antes. */
  await page.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch (storageError) { /* ok */ } });
  await page.reload();
  if (scenario.setup) { await page.evaluate("(" + PATROL_SETUP_SCRIPTS[scenario.setup].toString() + ")()"); }
  await page.evaluate((targetHash) => {
    if (location.hash === targetHash) { window.dispatchEvent(new HashChangeEvent("hashchange")); } else { location.hash = targetHash; }
  }, scenario.hash);
  await page.waitForTimeout(SETTLE_MS);
}

async function readScreenSignature(page) {
  return page.evaluate(() => {
    const root = document.getElementById("screen-root");
    return { hash: location.hash, scrollY: Math.round(scrollY), openedCount: (window.__patrolOpenedUrls || []).length,
      domSize: document.body.innerHTML.length, focused: document.activeElement ? document.activeElement.outerHTML.slice(0, 80) : "",
      rootText: root ? root.innerText.length : 0 };
  });
}

async function patrolVariant(browser, variant, scenarios, allFindings, runStats) {
  const context = await createVariantContext(browser, variant);
  const pageEvents = [];
  const page = await preparePage(context, pageEvents);
  const shotsDirectory = path.join(outputDirectory, "capturas", variant.variantId);
  fs.mkdirSync(shotsDirectory, { recursive: true });
  const clickedKeys = new Set();
  const isPhone = Boolean(variant.device);

  function recordFindings(foundItems, scenario, extra) {
    foundItems.forEach((foundItem) => allFindings.push({ ...foundItem, variantLabel: variant.label, scenarioTitle: scenario.title, ...extra }));
  }

  for (const scenario of scenarios) {
    pageEvents.length = 0;
    await openScenarioFresh(page, scenario);
    const screenshotPath = path.join("capturas", variant.variantId, makeSafeFileName(scenario.scenarioId) + ".png");
    await page.screenshot({ path: path.join(outputDirectory, screenshotPath), fullPage: true });
    runStats.screenshotCount += 1;
    const layoutFindings = await page.evaluate(auditCurrentScreen, { isPhone });
    recordFindings(pageEvents.concat(layoutFindings), scenario, { screenshot: screenshotPath });
    if (!variant.clickEverything || skipClicks) { continue; }

    const targets = (await page.evaluate(listClickTargets)).filter((targetInfo) => targetInfo.isShown);
    for (const targetInfo of targets) {
      const targetKey = patrolLogic.buildClickTargetKey(targetInfo);
      if (clickedKeys.has(targetKey)) { continue; }
      clickedKeys.add(targetKey);
      pageEvents.length = 0;
      await openScenarioFresh(page, scenario);
      pageEvents.length = 0;
      const freshTargets = await page.evaluate(listClickTargets);
      const sameTarget = freshTargets.find((candidate) => patrolLogic.buildClickTargetKey(candidate) === targetKey && candidate.isShown);
      const actionText = describeTarget(targetInfo);
      if (!sameTarget) { continue; } /* sumiu sozinho (relógio, sorteio): não é um toque */
      const targetHandle = (await page.$$("a[href], button, summary, [role=button], [role=tab], select, input[type=checkbox], input[type=radio], label[for]"))[sameTarget.domIndex];
      if (!targetHandle) { continue; }
      await page.evaluate(() => {
        window.__patrolMutations = 0;
        if (window.__patrolObserver) { window.__patrolObserver.disconnect(); }
        window.__patrolObserver = new MutationObserver((mutationList) => { window.__patrolMutations += mutationList.length; });
        window.__patrolObserver.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
      });
      const before = await readScreenSignature(page);
      runStats.clickCount += 1;
      try {
        if (sameTarget.tag === "select") {
          const optionCount = await targetHandle.evaluate((selectElement) => selectElement.options.length);
          await targetHandle.selectOption({ index: Math.max(optionCount - 1, 0) }, { timeout: 2000 });
        } else {
          await targetHandle.click({ timeout: 2000 });
        }
      } catch (clickError) {
        const reasonText = /intercepts pointer events/.test(clickError.message) ? "outro elemento fica por cima" :
          /not visible|outside of the viewport/.test(clickError.message) ? "não fica visível para tocar" : clickError.message.split("\n")[0].slice(0, 120);
        recordFindings([{ kind: "click_failed", target: actionText, detail: reasonText }], scenario, {});
        continue;
      }
      await page.waitForTimeout(SETTLE_MS);
      const after = await readScreenSignature(page).catch(() => before);
      const mutationCount = await page.evaluate(() => window.__patrolMutations || 0).catch(() => 1);
      const somethingChanged = mutationCount > 0 || after.hash !== before.hash || after.openedCount !== before.openedCount || after.scrollY !== before.scrollY || after.focused !== before.focused;
      if (!somethingChanged && sameTarget.tag !== "select" && sameTarget.tag !== "label") {
        recordFindings([{ kind: "dead_click", target: actionText }], scenario, {});
      }
      const afterFindings = (await page.evaluate(auditCurrentScreen, { isPhone }).catch(() => []))
        .filter((foundItem) => ["blank_screen", "error_fallback", "broken_text", "page_overflow"].includes(foundItem.kind));
      let afterShot = "";
      /* Janela, folha ou tela nova que abriu com o toque: guarda a captura para a revisão com olho de cliente. */
      const openedSomething = after.hash !== before.hash || await page.evaluate(() => Boolean(document.querySelector("[role=dialog], dialog[open], .product-sheet"))).catch(() => false);
      if (pageEvents.length || afterFindings.length || openedSomething) {
        afterShot = path.join("capturas", variant.variantId, makeSafeFileName(scenario.scenarioId + "-toque-" + actionText) + ".png");
        await page.screenshot({ path: path.join(outputDirectory, afterShot), fullPage: !openedSomething }).catch(() => {});
        runStats.screenshotCount += 1;
      }
      recordFindings(pageEvents.concat(afterFindings), scenario, { action: actionText, screenshot: afterShot });
    }

    /* Campos de texto: digita algo comum e algo estranho em cada um. */
    const textInputs = await page.$$("input[type=search], input[type=text], input:not([type]), input[type=tel], textarea");
    for (let inputIndex = 0; inputIndex < textInputs.length; inputIndex += 1) {
      for (const typedText of ["x-salada", "<b>ç%ã'\"</b>"]) {
        pageEvents.length = 0;
        await openScenarioFresh(page, scenario);
        pageEvents.length = 0;
        const inputHandle = (await page.$$("input[type=search], input[type=text], input:not([type]), input[type=tel], textarea"))[inputIndex];
        if (!inputHandle || !(await inputHandle.isVisible())) { continue; }
        const inputName = await inputHandle.evaluate((inputElement) => inputElement.id || inputElement.name || inputElement.placeholder || "campo");
        const inputKey = "input|" + inputName + "|" + typedText;
        if (clickedKeys.has(inputKey)) { continue; }
        clickedKeys.add(inputKey);
        await inputHandle.fill(typedText, { timeout: 2000 }).catch(() => {});
        await inputHandle.press("Enter").catch(() => {});
        await page.waitForTimeout(SETTLE_MS);
        const typedFindings = (await page.evaluate(auditCurrentScreen, { isPhone }).catch(() => []))
          .filter((foundItem) => ["blank_screen", "error_fallback", "broken_text", "page_overflow"].includes(foundItem.kind));
        recordFindings(pageEvents.concat(typedFindings), scenario, { action: "digitar " + JSON.stringify(typedText) + " em #" + inputName });
      }
    }
  }
  await context.close();
}

(async () => {
  fs.rmSync(outputDirectory, { recursive: true, force: true });
  fs.mkdirSync(outputDirectory, { recursive: true });
  const launchOptions = { args: ["--lang=pt-BR"] }; /* campos de hora em 24 h, como no celular de um cliente daqui */
  if (process.env.CHROMIUM_PATH) { launchOptions.executablePath = process.env.CHROMIUM_PATH; }
  const browser = await chromium.launch(launchOptions);
  const probeContext = await browser.newContext({ locale: "pt-BR", timezoneId: "America/Sao_Paulo" });
  const probePage = await probeContext.newPage();
  await probePage.goto(indexUrl);
  const demoData = await probePage.evaluate(() => ({
    categories: DEMO_CATEGORIES.map((category) => ({ categorySlug: category.categorySlug, categoryName: category.categoryName })),
    businesses: getAllDemoBusinesses().map((business) => ({ businessSlug: business.businessSlug, businessName: business.businessName }))
  }));
  await probeContext.close();

  const scenarios = patrolLogic.buildPatrolScenarios(demoData);
  const variants = patrolLogic.PATROL_VARIANTS.filter((variant) => !onlyVariantId || variant.variantId === onlyVariantId);
  const allFindings = [];
  const runStats = { clickCount: 0, screenshotCount: 0 };
  await Promise.all(variants.map((variant) => patrolVariant(browser, variant, scenarios, allFindings, runStats)));
  await browser.close();

  const groupedFindings = patrolLogic.groupPatrolFindings(allFindings);
  const reportMarkdown = patrolLogic.buildPatrolReportMarkdown({
    finishedAtText: new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) + " (horário de Brasília)",
    screenCount: scenarios.length, variantCount: variants.length, clickCount: runStats.clickCount, screenshotCount: runStats.screenshotCount
  }, groupedFindings);
  fs.writeFileSync(path.join(outputDirectory, "relatorio.md"), reportMarkdown);
  fs.writeFileSync(path.join(outputDirectory, "achados.json"), JSON.stringify({ groupedFindings, allFindings }, null, 2));
  if (process.env.GITHUB_STEP_SUMMARY) { fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, reportMarkdown); }
  console.log(reportMarkdown);
  console.log("Capturas e relatório em " + outputDirectory);
  process.exit(patrolLogic.decidePatrolExitCode(groupedFindings, isStrict));
})().catch((runError) => { console.error(runError); process.exit(1); });
