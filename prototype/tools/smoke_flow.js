"use strict";
/* Teste de fumaça no navegador (iPhone simulado no Chromium): o fluxo principal do cliente, sem erros de página.
   Uso, dentro de prototype/:  node tools/smoke_flow.js   (precisa do Playwright; no CI ele é instalado antes)
   Sai com código 1 e diz o passo que falhou. */
const path = require("node:path");
const { chromium, devices } = require("playwright");

const indexUrl = "file://" + path.join(__dirname, "..", "index.html");
const checks = [];
function check(label, condition) { checks.push({ label, ok: Boolean(condition) }); }

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const context = await browser.newContext({ ...devices["iPhone 13"] });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (pageError) => pageErrors.push(pageError.message));
  await page.clock.install({ time: new Date("2026-12-02T20:00:00-03:00") }); /* quarta, 20h: a lanchonete está aberta */

  await page.goto(indexUrl);
  await page.waitForSelector(".storefront");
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

  await page.goto(indexUrl + "#/buscar");
  await page.fill("#search-query-input", "trevo");
  check("buscar pelo nome mostra a loja uma vez", await page.locator("#search-results-area .storefront").count() === 1);
  check("busca fica no endereço", (await page.evaluate(() => location.hash)) === "#/buscar/trevo");
  await page.goto(indexUrl + "#/buscar/trevo");
  check("voltar para a busca mostra os mesmos resultados", (await page.inputValue("#search-query-input")) === "trevo");

  check("nenhum erro de página", pageErrors.length === 0);
  await browser.close();
  checks.forEach((item) => console.log((item.ok ? "ok   " : "FALHOU ") + item.label));
  if (pageErrors.length) { console.log(pageErrors.join("\n")); }
  process.exit(checks.every((item) => item.ok) ? 0 : 1);
})().catch((runError) => { console.error(runError); process.exit(1); });
