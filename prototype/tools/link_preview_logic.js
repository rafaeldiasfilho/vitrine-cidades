"use strict";
/* Builds the link-preview <head> block (Open Graph, Twitter card, icons) from link_preview_config.json.
   WhatsApp, Facebook and Telegram read these tags without running JavaScript, so they must be written into the HTML.
   The block sits between the two markers below in index.html (site root) and prototype/index.html. */

var LINK_PREVIEW_START_MARKER = "<!-- link-preview:start (gerado por tools/link_preview_sync.js, não editar à mão) -->";
var LINK_PREVIEW_END_MARKER = "<!-- link-preview:end -->";
var LINK_PREVIEW_IMAGE_WIDTH = 1200;
var LINK_PREVIEW_IMAGE_HEIGHT = 630;

function escapeHtmlAttribute(text) {
  return String(text).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/* assetPrefix is the path from the HTML file to the prototype folder: "prototype/" at the root, "" inside prototype/. */
function buildLinkPreviewHeadBlock(config, assetPrefix) {
  var imageUrl = config.pageUrl + config.imagePath;
  var metaLines = [
    ["title", null, config.title],
    ["meta", 'name="description"', config.description],
    ["meta", 'name="theme-color"', config.themeColor],
    ["meta", 'property="og:type"', "website"],
    ["meta", 'property="og:locale"', "pt_BR"],
    ["meta", 'property="og:site_name"', config.siteName],
    ["meta", 'property="og:title"', config.title],
    ["meta", 'property="og:description"', config.description],
    ["meta", 'property="og:url"', config.pageUrl],
    ["meta", 'property="og:image"', imageUrl],
    ["meta", 'property="og:image:secure_url"', imageUrl],
    ["meta", 'property="og:image:type"', "image/png"],
    ["meta", 'property="og:image:width"', String(LINK_PREVIEW_IMAGE_WIDTH)],
    ["meta", 'property="og:image:height"', String(LINK_PREVIEW_IMAGE_HEIGHT)],
    ["meta", 'property="og:image:alt"', config.imageAlt],
    ["meta", 'name="twitter:card"', "summary_large_image"],
    ["meta", 'name="twitter:title"', config.title],
    ["meta", 'name="twitter:description"', config.description],
    ["meta", 'name="twitter:image"', imageUrl],
    ["meta", 'name="twitter:image:alt"', config.imageAlt]
  ].map(function (entry) {
    if (entry[0] === "title") { return "<title>" + escapeHtmlAttribute(entry[2]) + "</title>"; }
    return "<meta " + entry[1] + ' content="' + escapeHtmlAttribute(entry[2]) + '">';
  });
  var iconLines = [
    '<link rel="canonical" href="' + escapeHtmlAttribute(config.pageUrl) + '">',
    '<link rel="icon" type="image/svg+xml" href="' + assetPrefix + 'assets/icon.svg">',
    '<link rel="icon" type="image/png" sizes="32x32" href="' + assetPrefix + 'assets/icon-32.png">',
    '<link rel="apple-touch-icon" href="' + assetPrefix + 'assets/apple-touch-icon.png">'
  ];
  return [LINK_PREVIEW_START_MARKER].concat(metaLines, iconLines, [LINK_PREVIEW_END_MARKER]).join("\n");
}

/* Replaces the marked block; if there is none yet, replaces the existing <title> line with the block. */
function applyLinkPreviewHeadBlock(htmlSource, headBlock) {
  var startIndex = htmlSource.indexOf(LINK_PREVIEW_START_MARKER);
  var endIndex = htmlSource.indexOf(LINK_PREVIEW_END_MARKER);
  if (startIndex !== -1 && endIndex > startIndex) {
    return htmlSource.slice(0, startIndex) + headBlock + htmlSource.slice(endIndex + LINK_PREVIEW_END_MARKER.length);
  }
  var titleMatch = htmlSource.match(/<title>[^<]*<\/title>/);
  if (!titleMatch) { throw new Error("ERROR_NO_TITLE_OR_MARKERS"); }
  return htmlSource.replace(titleMatch[0], headBlock);
}

module.exports = {
  LINK_PREVIEW_START_MARKER: LINK_PREVIEW_START_MARKER,
  LINK_PREVIEW_END_MARKER: LINK_PREVIEW_END_MARKER,
  LINK_PREVIEW_IMAGE_WIDTH: LINK_PREVIEW_IMAGE_WIDTH,
  LINK_PREVIEW_IMAGE_HEIGHT: LINK_PREVIEW_IMAGE_HEIGHT,
  escapeHtmlAttribute: escapeHtmlAttribute,
  buildLinkPreviewHeadBlock: buildLinkPreviewHeadBlock,
  applyLinkPreviewHeadBlock: applyLinkPreviewHeadBlock
};
