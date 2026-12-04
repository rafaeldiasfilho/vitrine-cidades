"use strict";
/* 2026-12-04: GitHub Pages caches files for ~10 min and nothing had a version, so right after a deploy a phone
   could run new and old scripts together. Every local CSS/JS link must carry the current ?v= hash. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { listLocalAssetPaths, computeAssetVersion, stampAssetVersion } = require("../tools/asset_version_logic.js");

const prototypeFolder = path.join(__dirname, "..");

test("stamping adds or replaces ?v= on local assets only", () => {
  const html = '<link rel="stylesheet" href="styles/a.css"><script src="src/b.js?v=0123abcd"></script><link href="https://fonts.googleapis.com/x.css" rel="stylesheet">';
  const stamped = stampAssetVersion(html, "ffff000011");
  assert.match(stamped, /href="styles\/a\.css\?v=ffff000011"/);
  assert.match(stamped, /src="src\/b\.js\?v=ffff000011"/);
  assert.match(stamped, /href="https:\/\/fonts\.googleapis\.com\/x\.css"/);
  assert.deepEqual(listLocalAssetPaths(stamped), ["styles/a.css", "src/b.js"]);
});

test("bug old and new files mixed after a deploy: index.html carries the current asset version", () => {
  const indexHtml = fs.readFileSync(path.join(prototypeFolder, "index.html"), "utf8");
  const assetPaths = listLocalAssetPaths(indexHtml);
  assert.ok(assetPaths.length > 30, "all scripts and stylesheets are listed");
  const expectedVersion = computeAssetVersion(assetPaths.map((assetPath) => fs.readFileSync(path.join(prototypeFolder, assetPath), "utf8")));
  const unstamped = Array.from(indexHtml.matchAll(/(?:src|href)="((?:src|styles|data)\/[^"]+)"/g), (match) => match[1])
    .filter((assetUrl) => !assetUrl.endsWith("?v=" + expectedVersion));
  assert.deepEqual(unstamped, [], "rode: node tools/asset_version_stamp.js");
});
