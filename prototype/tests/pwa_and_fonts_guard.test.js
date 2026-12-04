"use strict";
/* 2026-12-04 improvements: home-screen app (manifest), offline copy that never serves stale files online,
   and a font that no longer blocks the first paint. Text checks: no browser runner in this stack. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const prototypeFolder = path.join(__dirname, "..");
const readProjectFile = (relativePath) => fs.readFileSync(path.join(prototypeFolder, relativePath), "utf8");

test("manifest uses the product name from link_preview_config.json and icons that exist", () => {
  const manifest = JSON.parse(readProjectFile("manifest.webmanifest"));
  const config = JSON.parse(readProjectFile("link_preview_config.json"));
  assert.equal(manifest.name, config.siteName, "trocou o nome? atualize manifest.webmanifest também");
  assert.equal(manifest.theme_color, config.themeColor);
  manifest.icons.forEach((icon) => assert.ok(fs.existsSync(path.join(prototypeFolder, icon.src)), icon.src));
  assert.match(readProjectFile("index.html"), /<link rel="manifest" href="manifest\.webmanifest">/);
});

test("service worker is network first and registers only on https", () => {
  const workerSource = readProjectFile("sw.js");
  assert.match(workerSource, /respondWith\(fetch\(request\)\.then/, "network first");
  assert.match(workerSource, /\.catch\(function \(\) \{\s*return caches\.match/, "cache only when the network fails");
  assert.match(readProjectFile("src/app_router.js"), /window\.location\.protocol !== "https:"\) \{ return; \}\s*navigator\.serviceWorker\.register\("sw\.js"\)/);
});

test("the web font does not block rendering", () => {
  const indexHtml = readProjectFile("index.html");
  const fontLinks = indexHtml.match(/<link[^>]*fonts\.googleapis\.com\/css2[^>]*>/g);
  const blockingLinks = fontLinks.filter((link) => /rel="stylesheet"/.test(link) && !/media="print" onload=/.test(link));
  assert.equal(blockingLinks.length, 1, "only the <noscript> copy may block");
  assert.match(indexHtml, /<noscript><link href="https:\/\/fonts\.googleapis\.com[^>]*rel="stylesheet"><\/noscript>/);
});
