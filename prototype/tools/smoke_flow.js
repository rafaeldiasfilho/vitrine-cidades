"use strict";
/* Teste de fumaça no navegador (iPhone simulado no Chromium): o fluxo principal do cliente, sem erros de página.
   Uso, dentro de prototype/:  node tools/smoke_flow.js   (precisa do Playwright; no CI ele é instalado antes)
   Sai com código 1 e diz o passo que falhou. */
const path = require("node:path");
const { chromium, devices } = require("playwright");

const indexUrl = "file://" + path.join(__dirname, "..", "index.html");
const checks = [];
/* O relógio é fixado em horário de Brasília; o navegador também precisa estar nesse fuso, senão no CI (UTC) a página vê 23h. */
const BRAZIL_CONTEXT = { locale: "pt-BR", timezoneId: "America/Sao_Paulo" };
function check(label, condition) { checks.push({ label, ok: Boolean(condition) }); }

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const context = await browser.newContext({ ...devices["iPhone 13"], ...BRAZIL_CONTEXT });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (pageError) => pageErrors.push(pageError.message));
  await page.clock.install({ time: new Date("2026-12-02T20:00:00-03:00") }); /* quarta, 20h: a lanchonete está aberta */

  await page.goto(indexUrl);
  await page.waitForSelector(".storefront");
  check("o navegador está no horário de Brasília (quarta, 20h)", await page.evaluate(() => new Date().getHours() === 20 && new Date().getDay() === 3));
  check("início mostra as lojas", await page.locator(".storefront").count() > 2);
  check("no celular a página rola, não uma caixa", await page.evaluate(() => document.documentElement.scrollHeight > innerHeight &&
    getComputedStyle(document.querySelector(".phone-screen")).overflowY === "visible"));

  await page.goto(indexUrl + "#/loja/lanchonete-do-trevo-demo");
  await page.waitForSelector(".menu-product-row");
  check("loja tem botão Compartilhar loja", await page.locator("#store-share-button").count() === 1);
  await page.locator('.menu-product-row[data-product-slug="x-salada"]').first().click();
  await page.waitForSelector(".product-sheet");
  await page.locator(".product-sheet .primary-button").click();
  await page.waitForFunction(() => !document.querySelector(".product-sheet"), null, { timeout: 3000 }).catch(() => {});
  check("janela do produto fecha depois de adicionar", await page.locator(".product-sheet").count() === 0);
  check("continua na loja depois de fechar a janela", (await page.evaluate(() => location.hash)).startsWith("#/loja/"));

  await page.waitForTimeout(800); /* the sheet's own history step finishes first, as it does for a person */
  /* Sacola com duas lojas: lanche no Trevo e sorvete na Geladinho, sem esvaziar nada. */
  await page.goto(indexUrl + "#/loja/sorveteria-geladinho-demo");
  await page.waitForSelector(".menu-product-row");
  await page.locator('.menu-product-row[data-product-slug="casquinha-mista"]').first().click();
  await page.waitForSelector(".product-sheet");
  await page.locator(".product-sheet .primary-button").click();
  await page.waitForFunction(() => !document.querySelector(".product-sheet"), null, { timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(800);
  await page.evaluate(() => { location.hash = "#/carrinho"; });
  await page.waitForSelector("#checkout-name-input");
  check("sacola separa as duas lojas", await page.locator(".cart-store").count() === 2 &&
    /Revisar e enviar \(2 lojas\)/.test(await page.locator("#generate-order-button").innerText()));
  await page.fill("#checkout-name-input", "Ana");
  await page.fill("#checkout-address-input", "Rua A, 10");
  await page.fill("#checkout-when-input-sorveteria-geladinho-demo", "agora");
  await page.fill("#checkout-note-input-lanchonete-do-trevo-demo", "sem cebola");
  await page.click("#generate-order-button");
  check("sem pagamento, o erro aparece na loja certa", (await page.evaluate(() => document.activeElement && document.activeElement.id)) === "checkout-payment-select-lanchonete-do-trevo-demo");
  await page.selectOption("#checkout-payment-select-lanchonete-do-trevo-demo", { index: 1 });
  await page.selectOption("#checkout-payment-select-sorveteria-geladinho-demo", { index: 1 });
  await page.click("#generate-order-button");
  await page.waitForFunction(() => location.hash === "#/enviar", null, { timeout: 3000 }).catch(() => {});
  await page.waitForSelector(".send-step");
  check("abre a tela de envio com 2 lojas", await page.locator(".send-step").count() === 2 && /0 de 2/.test(await page.locator(".send-progress-text").innerText()));
  await page.dblclick('[data-send-app="lanchonete-do-trevo-demo"]'); /* dois toques rápidos: só um pedido */
  check("botão mostra 'Enviando…' e trava", /Enviando/.test(await page.locator('[data-send-app="lanchonete-do-trevo-demo"]').innerText()) &&
    await page.locator('[data-send-app="lanchonete-do-trevo-demo"]').isDisabled());
  await page.waitForFunction(() => /1 de 2/.test(document.querySelector(".send-progress-text").textContent), null, { timeout: 5000 }).catch(() => {});
  check("dois toques no 'Pedir pelo app' viram um pedido só", await page.evaluate(() => loadAppOrders().length === 1));
  check("pedido pelo app marca a loja e tira da sacola", /1 de 2/.test(await page.locator(".send-progress-text").innerText()) &&
    await page.evaluate(() => CURRENT_CART_STATE.items.every((cartItem) => cartItem.businessSlug === "sorveteria-geladinho-demo")));
  check("cada loja tem a sua comanda 'N de 2'", (await page.locator(".receipt-number").allTextContents()).join("|") === "Comanda 1 de 2|Comanda 2 de 2");
  await page.click('.send-step.is-next a[href="#/pedido-gerado/sorveteria-geladinho-demo"]');
  await page.waitForFunction(() => location.hash === "#/pedido-gerado/sorveteria-geladinho-demo", null, { timeout: 3000 }).catch(() => {});
  await page.waitForSelector(".whatsapp-bubble");
  const messageText = await page.evaluate(() => (typeof LAST_GENERATED_ORDER === "object" && LAST_GENERATED_ORDER ? LAST_GENERATED_ORDER.messageText : ""));
  check("mensagem de WhatsApp só da sorveteria, com nome e 'para quando'", /Nome: Ana/.test(messageText) && /Casquinha/.test(messageText) &&
    !/X-salada/.test(messageText) && /Para quando: agora/.test(messageText));
  check("observação do Trevo não vai para a sorveteria", !/sem cebola/.test(messageText));
  await page.click("#mark-sent-button");
  await page.waitForFunction(() => location.hash === "#/enviar", null, { timeout: 3000 }).catch(() => {});
  check("as duas lojas enviadas e a sacola vazia", /2 de 2/.test(await page.locator(".send-progress-text").innerText()) && await page.evaluate(() => CURRENT_CART_STATE.items.length === 0));

  await page.goto(indexUrl + "#/dono/lanchonete-do-trevo-demo");
  await page.waitForSelector("#owner-inbox");
  check("painel do dono recebe o pedido pelo app", await page.locator('#owner-inbox .inbox-order[data-status="sent"]').count() === 1);
  check("caixa do dono mostra a observação só do Trevo", /sem cebola/.test(await page.locator("#owner-inbox .inbox-order").first().innerText()));
  check("pedido enviado ainda não conta no painel", await page.locator(".cash-tape .test-tag").count() === 0);
  await page.locator('#owner-inbox [data-inbox-action="receive"]').click();
  check("'Recebi o pedido' muda para recebido", await page.locator('#owner-inbox .inbox-order[data-status="received"]').count() === 1);
  await page.goto(indexUrl + "#/meus-pedidos");
  await page.waitForSelector(".my-order");
  check("cliente vê 'Recebido pela loja' em Meus pedidos", /Recebido pela loja/.test(await page.locator(".my-order").first().innerText()));
  await page.click(".my-order-open");
  await page.waitForSelector(".track-timeline");
  check("tela do pedido mostra os passos com a hora que a loja marcou", await page.locator(".track-step.is-reached").count() === 2 &&
    /ainda não marcado/.test(await page.locator(".track-timeline").innerText()));
  check("tela do pedido não promete prazo", !/\d+\s*min|fica pronto em/i.test(await page.locator("#screen-root").innerText()));

  await page.goto(indexUrl + "#/dono/lanchonete-do-trevo-demo");
  await page.waitForSelector("#owner-inbox");
  for (const actionName of ["prepare", "dispatch", "finish"]) { await page.locator('#owner-inbox [data-inbox-action="' + actionName + '"]').click(); }
  check("dono marca até 'Entregue'", await page.locator('#owner-inbox .inbox-order[data-status="completed"]').count() === 1);
  await page.goto(indexUrl + "#/pedido/" + await page.evaluate(() => loadAppOrders()[0].orderCode));
  await page.waitForSelector("#track-reorder-button");
  await page.click("#track-reorder-button");
  await page.waitForFunction(() => location.hash === "#/carrinho", null, { timeout: 3000 }).catch(() => {});
  check("'Pedir de novo' volta os itens para a sacola sem enviar", await page.evaluate(() => CURRENT_CART_STATE.items.some((cartItem) => cartItem.businessSlug === "lanchonete-do-trevo-demo")) &&
    await page.evaluate(() => loadAppOrders().length === 1));

  await page.goto(indexUrl + "#/dono/lanchonete-do-trevo-demo");
  await page.waitForSelector(".cash-tape");
  check("painel do dono mostra o pedido de teste na fita de hoje", await page.locator(".cash-tape .test-tag").count() >= 1);
  check("painel do dono (Pro) tem gráfico, produtos e horário de movimento",
    await page.locator(".owner-chart-svg .chart-bar").count() === 7 && await page.locator(".product-rank-row").count() > 0 && await page.locator(".heat-table").count() === 1);
  check("painel do dono (Pro) mostra o período anterior atrás das colunas e os 12 meses",
    await page.locator(".owner-chart-svg .chart-bar-previous").count() > 0 && await page.locator(".month-columns .month-column").count() === 12);
  check("meta da semana tem os 7 dias, de segunda a domingo", await page.locator(".week-days .week-day").count() === 7);
  await page.locator(".owner-week-goal .goal-edit summary").click();
  await page.fill("#owner-week-goal-input", "2,5");
  await page.click('#owner-week-goal-form button[type="submit"]');
  check("meta da semana recusa número quebrado", /só o número/.test(await page.locator("#owner-week-goal-error").innerText()));
  await page.fill("#owner-week-goal-input", "45");
  await page.click('#owner-week-goal-form button[type="submit"]');
  check("meta da semana salva vale depois de redesenhar", /de 45 pedidos/.test(await page.locator(".owner-week-goal .goal-numbers").innerText()));
  await page.selectOption("#owner-plan-select", "free");
  check("no Grátis aparecem as colunas de 7 dias e a meta da semana, sem 12 meses",
    await page.locator(".week-columns .week-column").count() === 7 && await page.locator(".owner-week-goal").count() === 1 && await page.locator(".month-columns").count() === 0);
  await page.selectOption("#owner-plan-select", "pro");
  await page.click('[data-period-days="30"]');
  check("trocar para 30 dias redesenha o gráfico", await page.locator(".owner-chart-svg .chart-bar").count() === 30);
  await page.fill("#history-search-input", "x-salada");
  check("busca no histórico filtra os pedidos", await page.locator(".history-row").count() > 0 &&
    (await page.locator(".history-items").allTextContents()).every((itemText) => /X-salada/i.test(itemText)));
  await page.goto(indexUrl + "#/administrador");
  check("#/administrador abre o mesmo painel", await page.locator(".owner-dashboard").count() === 1);

  /* Aparência da loja: the merchant turns the Natal decoration on (December) and the store page shows it. */
  await page.goto(indexUrl + "#/aparencia");
  await page.waitForSelector(".look-card");
  await page.selectOption("#look-business-select", "lanchonete-do-trevo-demo");
  check("aparência mostra capa, extras e datas", await page.locator(".look-group").count() === 3);
  await page.locator('label[for="look-natal"]').click();
  check("ligar o enfeite de Natal marca o cartão", await page.locator('label[for="look-natal"].is-on').count() === 1);
  await page.goto(indexUrl + "#/loja/lanchonete-do-trevo-demo");
  await page.waitForSelector(".menu-product-row");
  check("a loja mostra o enfeite de Natal que o dono ligou", await page.locator(".season-garland").count() === 1);
  await page.goto(indexUrl + "#/aparencia");
  await page.waitForSelector(".look-card");
  await page.locator('label[for="look-prateleira"]').click();
  await page.goto(indexUrl + "#/loja/lanchonete-do-trevo-demo");
  await page.waitForSelector(".menu-product-row");
  check("desligar a prateleira tira a prateleira da loja", await page.locator(".shelf-showcase").count() === 0);
  /* Plans are back: in Grátis the extras are locked, and the loja stops drawing the date decoration. */
  await page.goto(indexUrl + "#/aparencia");
  await page.waitForSelector(".look-card");
  await page.selectOption("#look-business-select", "lanchonete-do-trevo-demo");
  await page.selectOption("#look-plan-select", "free");
  check("Grátis: os extras ficam trancados na Aparência", await page.locator('input[data-look-extra="story"]:disabled').count() === 1);
  await page.goto(indexUrl + "#/loja/lanchonete-do-trevo-demo");
  await page.waitForSelector(".menu-product-row");
  check("Grátis: a loja não mostra mais o enfeite de Natal", await page.locator(".season-garland").count() === 0);
  await page.goto(indexUrl + "#/planos");
  check("a tela Planos fala da aparência da loja", await page.locator(".plan-option-features").first().innerText().then((text) => /capa/i.test(text)));

  await page.goto(indexUrl + "#/buscar");
  await page.fill("#search-query-input", "trevo");
  check("buscar pelo nome mostra a loja uma vez", await page.locator("#search-results-area .storefront").count() === 1);
  check("busca fica no endereço", (await page.evaluate(() => location.hash)) === "#/buscar/trevo");
  await page.goto(indexUrl + "#/buscar/trevo");
  check("voltar para a busca mostra os mesmos resultados", (await page.inputValue("#search-query-input")) === "trevo");

  check("no celular a comanda lateral fica escondida e a barra fica embaixo", await page.evaluate(() => {
    location.hash = "#/loja/lanchonete-do-trevo-demo";
    return true;
  }) && await page.waitForSelector("#desktop-cart-panel", { state: "attached" }).then(() => page.evaluate(() =>
    getComputedStyle(document.getElementById("desktop-cart-panel")).display === "none" &&
    document.querySelector(".bottom-navigation").getBoundingClientRect().bottom >= innerHeight - 2)));

  /* Varejo (spec v1.1, 4.5): catálogo sem estoque em tempo real, pergunta pelo WhatsApp, sem sacola. */
  await page.goto(indexUrl + "#/loja/bazar-da-neide-demo");
  await page.waitForSelector(".retail-row");
  check("varejo: avisa que o catálogo não tem estoque em tempo real", /sem estoque em tempo real/.test(await page.locator(".retail-catalog-note").innerText()));
  check("varejo: sem comanda e sem 'disponível agora'", await page.locator("#desktop-cart-panel").count() === 0 &&
    !/dispon[ií]vel agora/i.test(await page.locator("#screen-root, body").first().innerText()));
  await page.locator('[data-retail-product-slug="camiseta-basica"]').click();
  await page.waitForSelector("#retail-make");
  await page.fill("#retail-name", "Ana");
  await page.click("#retail-make");
  check("varejo: sem tamanho, pede para escolher", /tamanho/i.test(await page.locator("#retail-error").innerText()));
  await page.selectOption("#retail-variation-0", "M");
  await page.selectOption("#retail-variation-1", "Preta");
  await page.click("#retail-make");
  check("varejo: a pergunta fica pronta com tamanho e cor", /Pergunta pela Vitrine[\s\S]*Tamanho: M[\s\S]*Cor: Preta/.test(await page.locator(".service-message-preview").innerText()));
  await page.click("#retail-close");

  /* Computador (1440 px): sem moldura de celular, barra em cima, comanda ao lado do cardápio, carrinho em duas colunas. */
  const desktopContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...BRAZIL_CONTEXT });
  const desktopPage = await desktopContext.newPage();
  desktopPage.on("pageerror", (pageError) => pageErrors.push(pageError.message));
  await desktopPage.clock.install({ time: new Date("2026-12-02T20:00:00-03:00") });
  await desktopPage.goto(indexUrl + "#/loja/lanchonete-do-trevo-demo");
  await desktopPage.waitForSelector(".menu-product-row");
  check("computador: sem moldura e barra de navegação no topo", await desktopPage.evaluate(() =>
    getComputedStyle(document.querySelector(".phone-shell")).borderRadius === "0px" &&
    document.querySelector(".bottom-navigation").getBoundingClientRect().top === 0));
  check("computador: comanda visível ao lado do cardápio", await desktopPage.evaluate(() => {
    const panelBox = document.getElementById("desktop-cart-panel").getBoundingClientRect();
    const menuBox = document.querySelector(".business-plan-scope").getBoundingClientRect();
    return panelBox.width > 200 && panelBox.left > menuBox.right;
  }));
  await desktopPage.locator('.menu-product-row[data-product-slug="x-salada"]').first().click();
  await desktopPage.waitForSelector(".product-sheet");
  check("computador: com a janela aberta, a barra do topo e a comanda continuam na tela", await desktopPage.evaluate(() =>
    document.querySelector(".bottom-navigation").getBoundingClientRect().top === 0 &&
    document.getElementById("desktop-cart-panel").getBoundingClientRect().top >= 0 && scrollY > 200));
  await desktopPage.locator(".product-sheet .primary-button").click();
  await desktopPage.waitForFunction(() => /X-salada/.test(document.getElementById("desktop-cart-panel").textContent), null, { timeout: 3000 }).catch(() => {});
  check("computador: item adicionado aparece na comanda", /X-salada/.test(await desktopPage.locator("#desktop-cart-panel").innerText()));
  await desktopPage.locator('#desktop-cart-panel [data-side-cart-step="1"]').first().click();
  check("computador: + na comanda soma no carrinho", /2/.test(await desktopPage.locator("#desktop-cart-panel .side-cart-stepper strong").first().innerText()));
  await desktopPage.fill("#nav-search-input", "sushi");
  await desktopPage.press("#nav-search-input", "Enter");
  await desktopPage.waitForFunction(() => location.hash === "#/buscar/sushi", null, { timeout: 3000 }).catch(() => {});
  check("computador: busca do topo leva para os resultados", (await desktopPage.evaluate(() => location.hash)) === "#/buscar/sushi");
  await desktopPage.evaluate(() => { location.hash = "#/carrinho"; });
  await desktopPage.waitForSelector("#checkout-footer");
  check("computador: sacola em duas colunas com o total ao lado", await desktopPage.evaluate(() =>
    document.querySelector(".checkout-side").getBoundingClientRect().left > document.querySelector(".checkout-main").getBoundingClientRect().right));
  await desktopContext.close();

  check("nenhum erro de página", pageErrors.length === 0);
  await browser.close();
  checks.forEach((item) => console.log((item.ok ? "ok   " : "FALHOU ") + item.label));
  if (pageErrors.length) { console.log(pageErrors.join("\n")); }
  process.exit(checks.every((item) => item.ok) ? 0 : 1);
})().catch((runError) => { console.error(runError); process.exit(1); });
