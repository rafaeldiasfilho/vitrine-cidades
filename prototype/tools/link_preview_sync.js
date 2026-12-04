"use strict";
/* Escreve as tags de prévia do link (WhatsApp, Facebook, Telegram, X) a partir de link_preview_config.json.
   Uso, dentro de prototype/:
     node tools/link_preview_sync.js          -> atualiza index.html (raiz) e prototype/index.html
     node tools/link_preview_sync.js --image  -> também refaz assets/link-preview.png e os ícones PNG (precisa do Playwright)
   Para trocar o nome do produto: edite link_preview_config.json e rode com --image. */
const fs = require("node:fs");
const path = require("node:path");
const { buildLinkPreviewHeadBlock, applyLinkPreviewHeadBlock, escapeHtmlAttribute,
  LINK_PREVIEW_IMAGE_WIDTH, LINK_PREVIEW_IMAGE_HEIGHT } = require("./link_preview_logic.js");

const prototypeFolder = path.join(__dirname, "..");
const repositoryRoot = path.join(prototypeFolder, "..");
const config = JSON.parse(fs.readFileSync(path.join(prototypeFolder, "link_preview_config.json"), "utf8"));
const targetPages = [
  { filePath: path.join(repositoryRoot, "index.html"), assetPrefix: "prototype/" },
  { filePath: path.join(prototypeFolder, "index.html"), assetPrefix: "" }
];

targetPages.forEach((page) => {
  const before = fs.readFileSync(page.filePath, "utf8");
  const after = applyLinkPreviewHeadBlock(before, buildLinkPreviewHeadBlock(config, page.assetPrefix));
  fs.writeFileSync(page.filePath, after);
  console.log((before === after ? "sem mudança: " : "atualizado: ") + path.relative(repositoryRoot, page.filePath));
});

async function renderImages() {
  const { chromium } = require("playwright");
  const templatePath = path.join(__dirname, "link_preview_image.html");
  const filledPath = path.join(__dirname, ".link_preview_image.filled.html");
  const filled = fs.readFileSync(templatePath, "utf8").replace(/\{\{(\w+)\}\}/g, (all, key) => escapeHtmlAttribute(config[key]));
  fs.writeFileSync(filledPath, filled);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: LINK_PREVIEW_IMAGE_WIDTH, height: LINK_PREVIEW_IMAGE_HEIGHT }, deviceScaleFactor: 1 });
    await page.goto("file://" + filledPath);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(prototypeFolder, "assets", "link-preview.png") });
    const iconUrl = "file://" + path.join(prototypeFolder, "assets", "icon.svg");
    /* The 180 px Apple icon is square and opaque: iOS rounds the corners itself and paints transparency black. */
    for (const [size, fileName, background] of [[32, "icon-32.png", "transparent"], [180, "apple-touch-icon.png", config.themeColor]]) {
      await page.setViewportSize({ width: size, height: size });
      await page.setContent('<style>html,body{margin:0;background:' + background + '}</style><img src="' + iconUrl + '" width="' + size + '" height="' + size + '">');
      await page.waitForFunction(() => document.images[0].complete);
      await page.screenshot({ path: path.join(prototypeFolder, "assets", fileName), omitBackground: background === "transparent" });
    }
  } finally {
    await browser.close();
    fs.rmSync(filledPath, { force: true });
  }
  console.log("imagens refeitas em prototype/assets/");
}

if (process.argv.includes("--image")) {
  renderImages().catch((error) => { console.error(error); process.exit(1); });
}
