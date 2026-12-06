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
  await page.evaluate(() => { location.hash = "#/carrinho"; });
  await page.waitForSelector("#checkout-name-input");
  await page.fill("#checkout-name-input", "Ana");
  await page.fill("#checkout-address-input", "Rua A, 10");
  await page.selectOption("#checkout-payment-select", { index: 1 });
  await page.fill("#checkout-when-input", "agora");
  await page.click("#generate-order-button");
  await page.waitForFunction(() => location.hash === "#/pedido-gerado", null, { timeout: 3000 }).catch(() => {});
  const messageText = await page.evaluate(() => location.hash + "\n" + (typeof LAST_GENERATED_ORDER === "object" && LAST_GENERATED_ORDER ? LAST_GENERATED_ORDER.messageText : ""));
  check("pedido gerado com nome, item e 'para quando'", /^#\/pedido-gerado\n/.test(messageText) && /Nome: Ana/.test(messageText) && /X-salada/.test(messageText) && /Para quando: agora/.test(messageText));

  await page.goto(indexUrl + "#/dono/lanchonete-do-trevo-demo");
  await page.waitForSelector(".cash-tape");
  check("painel do dono mostra o pedido de teste na fita de hoje", await page.locator(".cash-tape .test-tag").count() >= 1);
  check("painel do dono (Pro) tem gráfico, produtos e horário de movimento",
    await page.locator(".owner-chart-svg .chart-bar").count() === 7 && await page.locator(".product-rank-row").count() > 0 && await page.locator(".heat-table").count() === 1);
  await page.click('[data-period-days="30"]');
  check("trocar para 30 dias redesenha o gráfico", await page.locator(".owner-chart-svg .chart-bar").count() === 30);
  await page.fill("#history-search-input", "x-salada");
  check("busca no histórico filtra os pedidos", await page.locator(".history-row").count() > 0 &&
    (await page.locator(".history-items").allTextContents()).every((itemText) => /X-salada/i.test(itemText)));
  await page.goto(indexUrl + "#/administrador");
  check("#/administrador abre o mesmo painel", await page.locator(".owner-dashboard").count() === 1);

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
  check("computador: carrinho em duas colunas com o total ao lado", await desktopPage.evaluate(() =>
    document.querySelector(".checkout-side").getBoundingClientRect().left > document.querySelector(".checkout-main").getBoundingClientRect().right));
  await desktopContext.close();

  check("nenhum erro de página", pageErrors.length === 0);
  await browser.close();
  checks.forEach((item) => console.log((item.ok ? "ok   " : "FALHOU ") + item.label));
  if (pageErrors.length) { console.log(pageErrors.join("\n")); }
  process.exit(checks.every((item) => item.ok) ? 0 : 1);
})().catch((runError) => { console.error(runError); process.exit(1); });
