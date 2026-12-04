"use strict";
/* Link preview (WhatsApp, Facebook, Telegram, X): these crawlers do not run JavaScript, so the tags must be in the
   HTML of both pages a person can share: the site root (redirect page) and prototype/. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { buildLinkPreviewHeadBlock, applyLinkPreviewHeadBlock, escapeHtmlAttribute,
  LINK_PREVIEW_START_MARKER, LINK_PREVIEW_END_MARKER } = require("../tools/link_preview_logic.js");

const prototypeFolder = path.join(__dirname, "..");
const repositoryRoot = path.join(prototypeFolder, "..");
const config = JSON.parse(fs.readFileSync(path.join(prototypeFolder, "link_preview_config.json"), "utf8"));
const sharedPages = [
  { label: "raiz", filePath: path.join(repositoryRoot, "index.html"), assetPrefix: "prototype/" },
  { label: "prototype", filePath: path.join(prototypeFolder, "index.html"), assetPrefix: "" }
];

function readMetaContent(htmlSource, attributeName, attributeValue) {
  const pattern = new RegExp("<meta " + attributeName + '="' + attributeValue.replace(/[.:]/g, "\\$&") + '" content="([^"]*)">');
  const match = htmlSource.match(pattern);
  return match ? match[1] : null;
}

function readPngSize(filePath) {
  const bytes = fs.readFileSync(filePath);
  assert.equal(bytes.toString("latin1", 1, 4), "PNG", filePath + " is not a PNG");
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), byteLength: bytes.length };
}

sharedPages.forEach((page) => {
  const htmlSource = fs.readFileSync(page.filePath, "utf8");

  test("link preview (" + page.label + "): Open Graph and Twitter tags carry the configured name, text and image", () => {
    const imageUrl = config.pageUrl + config.imagePath;
    assert.equal(readMetaContent(htmlSource, "property", "og:title"), escapeHtmlAttribute(config.title));
    assert.equal(readMetaContent(htmlSource, "property", "og:site_name"), escapeHtmlAttribute(config.siteName));
    assert.equal(readMetaContent(htmlSource, "property", "og:description"), escapeHtmlAttribute(config.description));
    assert.equal(readMetaContent(htmlSource, "property", "og:url"), config.pageUrl);
    assert.equal(readMetaContent(htmlSource, "property", "og:type"), "website");
    assert.equal(readMetaContent(htmlSource, "property", "og:locale"), "pt_BR");
    assert.equal(readMetaContent(htmlSource, "property", "og:image"), imageUrl);
    assert.equal(readMetaContent(htmlSource, "property", "og:image:width"), "1200");
    assert.equal(readMetaContent(htmlSource, "property", "og:image:height"), "630");
    assert.ok(readMetaContent(htmlSource, "property", "og:image:alt"));
    assert.equal(readMetaContent(htmlSource, "name", "twitter:card"), "summary_large_image");
    assert.equal(readMetaContent(htmlSource, "name", "twitter:image"), imageUrl);
    assert.equal(readMetaContent(htmlSource, "name", "description"), escapeHtmlAttribute(config.description));
    assert.ok(htmlSource.includes("<title>" + escapeHtmlAttribute(config.title) + "</title>"));
    assert.equal(htmlSource.split("<title>").length, 2, "exactly one <title>");
  });

  test("link preview (" + page.label + "): the block is exactly what tools/link_preview_sync.js writes from the config", () => {
    const expectedBlock = buildLinkPreviewHeadBlock(config, page.assetPrefix);
    assert.ok(htmlSource.includes(expectedBlock), "run: node tools/link_preview_sync.js (inside prototype/)");
    assert.equal(applyLinkPreviewHeadBlock(htmlSource, expectedBlock), htmlSource);
  });

  test("link preview (" + page.label + "): every icon the page links to exists", () => {
    const iconHrefs = [...htmlSource.matchAll(/<link rel="(?:icon|apple-touch-icon)"[^>]*href="([^"]+)"/g)].map((match) => match[1]);
    assert.equal(iconHrefs.length, 3);
    iconHrefs.forEach((href) => assert.ok(fs.existsSync(path.join(path.dirname(page.filePath), href)), href + " is missing"));
  });
});

test("link preview: the meta tags sit in <head>, before the root page's redirect", () => {
  sharedPages.forEach((page) => {
    const htmlSource = fs.readFileSync(page.filePath, "utf8");
    assert.ok(htmlSource.indexOf(LINK_PREVIEW_END_MARKER) < htmlSource.indexOf("</head>"));
  });
  const rootSource = fs.readFileSync(sharedPages[0].filePath, "utf8");
  assert.ok(rootSource.indexOf(LINK_PREVIEW_END_MARKER) < rootSource.indexOf('http-equiv="refresh"'));
});

test("link preview: the image is a 1200x630 PNG under 300 KB (WhatsApp skips heavy images) and the URL is absolute https", () => {
  assert.match(config.pageUrl, /^https:\/\/.+\/$/);
  const size = readPngSize(path.join(repositoryRoot, config.imagePath));
  assert.deepEqual([size.width, size.height], [1200, 630]);
  assert.ok(size.byteLength < 300 * 1024, "image has " + size.byteLength + " bytes");
  assert.deepEqual([readPngSize(path.join(prototypeFolder, "assets", "apple-touch-icon.png")).width,
    readPngSize(path.join(prototypeFolder, "assets", "icon-32.png")).width], [180, 32]);
});

test("link preview: the text fits the card and says it is a demo with made-up businesses", () => {
  assert.ok(config.title.length <= 60, "title has " + config.title.length + " characters");
  assert.ok(config.description.length <= 160, "description has " + config.description.length + " characters");
  assert.match(config.description, /inventad/);
  assert.ok(config.title.includes(config.siteName), "title starts from the product name, so renaming changes both");
});

test("link preview: changing the name in the config changes every tag that shows it", () => {
  const renamedConfig = Object.assign({}, config, { siteName: "Nome Novo", title: "Nome Novo: teste & \"aspas\"" });
  const block = buildLinkPreviewHeadBlock(renamedConfig, "");
  assert.ok(block.includes('<meta property="og:site_name" content="Nome Novo">'));
  assert.ok(block.includes('<meta property="og:title" content="Nome Novo: teste &amp; &quot;aspas&quot;">'));
  assert.ok(block.includes("<title>Nome Novo: teste &amp; &quot;aspas&quot;</title>"));
  assert.ok(!block.includes(config.siteName + ":"));
});

test("link preview: applying the block to a page without markers replaces its <title>, and a second run changes nothing", () => {
  const plainPage = "<html><head><meta charset=\"utf-8\">\n<title>Velho</title>\n</head><body></body></html>";
  const block = buildLinkPreviewHeadBlock(config, "");
  const firstRun = applyLinkPreviewHeadBlock(plainPage, block);
  assert.ok(firstRun.startsWith("<html><head><meta charset=\"utf-8\">\n" + LINK_PREVIEW_START_MARKER));
  assert.ok(!firstRun.includes("Velho"));
  assert.equal(applyLinkPreviewHeadBlock(firstRun, block), firstRun);
  assert.throws(() => applyLinkPreviewHeadBlock("<html><head></head></html>", block), /ERROR_NO_TITLE_OR_MARKERS/);
});
