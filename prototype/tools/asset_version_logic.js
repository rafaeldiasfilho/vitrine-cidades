"use strict";
/* Cache-busting for GitHub Pages: every local CSS/JS link in index.html carries ?v=<hash of all those files>.
   After a deploy a phone then never mixes a new app_router.js with an old screen file from its cache. Pure. */
const crypto = require("node:crypto");

const LOCAL_ASSET_PATTERN = /(<(?:script|link)\b[^>]*?\b(?:src|href)=")((?:src|styles|data)\/[^"?#]+\.(?:js|css))(?:\?v=[0-9a-f]+)?(")/g;

function listLocalAssetPaths(indexHtml) {
  return Array.from(String(indexHtml).matchAll(LOCAL_ASSET_PATTERN), (match) => match[2]);
}

function computeAssetVersion(assetContents) {
  const hash = crypto.createHash("sha256");
  assetContents.forEach((assetContent) => { hash.update(assetContent); hash.update("\0"); });
  return hash.digest("hex").slice(0, 10);
}

function stampAssetVersion(indexHtml, assetVersion) {
  return String(indexHtml).replace(LOCAL_ASSET_PATTERN, (whole, before, assetPath, after) => before + assetPath + "?v=" + assetVersion + after);
}

module.exports = { listLocalAssetPaths, computeAssetVersion, stampAssetVersion };
