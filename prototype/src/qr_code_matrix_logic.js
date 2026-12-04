"use strict";
/* QR code matrix: function patterns, codeword placement, masking and SVG output. Pure.
   Uses the codeword helpers from qr_code_logic.js (global in the browser, required in tests). */

var qrCodewordApi = (typeof module !== "undefined" && module.exports) ? require("./qr_code_logic.js") : {
  computeFormatBits: computeFormatBits, computeVersionBits: computeVersionBits, listAlignmentPositions: listAlignmentPositions,
  countDataCodewords: countDataCodewords, encodeTextAsUtf8Bytes: encodeTextAsUtf8Bytes, buildDataCodewords: buildDataCodewords,
  addErrorCorrectionAndInterleave: addErrorCorrectionAndInterleave, QR_MAX_VERSION: QR_MAX_VERSION
};

function createQrGrid(versionNumber) {
  var size = versionNumber * 4 + 17;
  var modules = [];
  var isFunction = [];
  for (var rowIndex = 0; rowIndex < size; rowIndex += 1) {
    modules.push(new Array(size).fill(false));
    isFunction.push(new Array(size).fill(false));
  }
  return { versionNumber: versionNumber, size: size, modules: modules, isFunction: isFunction };
}

function setFunctionModule(grid, columnX, rowY, isDark) {
  grid.modules[rowY][columnX] = isDark;
  grid.isFunction[rowY][columnX] = true;
}

function drawFormatBits(grid, maskNumber) {
  var formatBits = qrCodewordApi.computeFormatBits(maskNumber);
  function formatBit(bitIndex) { return ((formatBits >>> bitIndex) & 1) !== 0; }
  var size = grid.size;
  for (var lowIndex = 0; lowIndex <= 5; lowIndex += 1) { setFunctionModule(grid, 8, lowIndex, formatBit(lowIndex)); }
  setFunctionModule(grid, 8, 7, formatBit(6));
  setFunctionModule(grid, 8, 8, formatBit(7));
  setFunctionModule(grid, 7, 8, formatBit(8));
  for (var highIndex = 9; highIndex < 15; highIndex += 1) { setFunctionModule(grid, 14 - highIndex, 8, formatBit(highIndex)); }
  for (var copyLow = 0; copyLow < 8; copyLow += 1) { setFunctionModule(grid, size - 1 - copyLow, 8, formatBit(copyLow)); }
  for (var copyHigh = 8; copyHigh < 15; copyHigh += 1) { setFunctionModule(grid, 8, size - 15 + copyHigh, formatBit(copyHigh)); }
  setFunctionModule(grid, 8, size - 8, true);
}

function drawFunctionPatterns(grid) {
  var size = grid.size;
  for (var timingIndex = 0; timingIndex < size; timingIndex += 1) {
    setFunctionModule(grid, 6, timingIndex, timingIndex % 2 === 0);
    setFunctionModule(grid, timingIndex, 6, timingIndex % 2 === 0);
  }
  [[3, 3], [size - 4, 3], [3, size - 4]].forEach(function (finderCenter) {
    for (var deltaY = -4; deltaY <= 4; deltaY += 1) {
      for (var deltaX = -4; deltaX <= 4; deltaX += 1) {
        var ringDistance = Math.max(Math.abs(deltaX), Math.abs(deltaY));
        var columnX = finderCenter[0] + deltaX;
        var rowY = finderCenter[1] + deltaY;
        if (columnX >= 0 && columnX < size && rowY >= 0 && rowY < size) { setFunctionModule(grid, columnX, rowY, ringDistance !== 2 && ringDistance !== 4); }
      }
    }
  });
  var alignmentPositions = qrCodewordApi.listAlignmentPositions(grid.versionNumber);
  var lastIndex = alignmentPositions.length - 1;
  alignmentPositions.forEach(function (centerX, indexX) {
    alignmentPositions.forEach(function (centerY, indexY) {
      if ((indexX === 0 && indexY === 0) || (indexX === 0 && indexY === lastIndex) || (indexX === lastIndex && indexY === 0)) { return; }
      for (var deltaY = -2; deltaY <= 2; deltaY += 1) {
        for (var deltaX = -2; deltaX <= 2; deltaX += 1) { setFunctionModule(grid, centerX + deltaX, centerY + deltaY, Math.max(Math.abs(deltaX), Math.abs(deltaY)) !== 1); }
      }
    });
  });
  drawFormatBits(grid, 0);
  if (grid.versionNumber >= 7) {
    var versionBits = qrCodewordApi.computeVersionBits(grid.versionNumber);
    for (var bitIndex = 0; bitIndex < 18; bitIndex += 1) {
      var isDark = ((versionBits >>> bitIndex) & 1) !== 0;
      var farCoordinate = size - 11 + bitIndex % 3;
      var nearCoordinate = Math.floor(bitIndex / 3);
      setFunctionModule(grid, farCoordinate, nearCoordinate, isDark);
      setFunctionModule(grid, nearCoordinate, farCoordinate, isDark);
    }
  }
}

function drawCodewords(grid, codewords) {
  var size = grid.size;
  var bitPosition = 0;
  for (var rightColumn = size - 1; rightColumn >= 1; rightColumn -= 2) {
    if (rightColumn === 6) { rightColumn = 5; }
    for (var verticalStep = 0; verticalStep < size; verticalStep += 1) {
      for (var columnOffset = 0; columnOffset < 2; columnOffset += 1) {
        var columnX = rightColumn - columnOffset;
        var isUpward = ((rightColumn + 1) & 2) === 0;
        var rowY = isUpward ? size - 1 - verticalStep : verticalStep;
        if (grid.isFunction[rowY][columnX] || bitPosition >= codewords.length * 8) { continue; }
        grid.modules[rowY][columnX] = ((codewords[bitPosition >>> 3] >>> (7 - (bitPosition & 7))) & 1) !== 0;
        bitPosition += 1;
      }
    }
  }
}

function shouldInvertForMask(maskNumber, columnX, rowY) {
  if (maskNumber === 0) { return (columnX + rowY) % 2 === 0; }
  if (maskNumber === 1) { return rowY % 2 === 0; }
  if (maskNumber === 2) { return columnX % 3 === 0; }
  if (maskNumber === 3) { return (columnX + rowY) % 3 === 0; }
  if (maskNumber === 4) { return (Math.floor(columnX / 3) + Math.floor(rowY / 2)) % 2 === 0; }
  if (maskNumber === 5) { return (columnX * rowY) % 2 + (columnX * rowY) % 3 === 0; }
  if (maskNumber === 6) { return ((columnX * rowY) % 2 + (columnX * rowY) % 3) % 2 === 0; }
  return ((columnX + rowY) % 2 + (columnX * rowY) % 3) % 2 === 0;
}

function applyMask(grid, maskNumber) {
  for (var rowY = 0; rowY < grid.size; rowY += 1) {
    for (var columnX = 0; columnX < grid.size; columnX += 1) {
      if (!grid.isFunction[rowY][columnX] && shouldInvertForMask(maskNumber, columnX, rowY)) { grid.modules[rowY][columnX] = !grid.modules[rowY][columnX]; }
    }
  }
}

/* Penalty only chooses among valid masks; any mask decodes. Runs, 2x2 blocks, finder-like runs, dark balance. */
function scoreMaskPenalty(grid) {
  var size = grid.size;
  var penalty = 0;
  var darkCount = 0;
  function readLine(lineIndex, isRow) {
    var lineModules = [];
    for (var position = 0; position < size; position += 1) { lineModules.push(isRow ? grid.modules[lineIndex][position] : grid.modules[position][lineIndex]); }
    return lineModules;
  }
  for (var lineIndex = 0; lineIndex < size; lineIndex += 1) {
    [true, false].forEach(function (isRow) {
      var lineModules = readLine(lineIndex, isRow);
      var runLength = 1;
      for (var position = 1; position <= size; position += 1) {
        if (position < size && lineModules[position] === lineModules[position - 1]) { runLength += 1; continue; }
        if (runLength >= 5) { penalty += runLength - 2; }
        runLength = 1;
      }
      var lineText = lineModules.map(function (isDark) { return isDark ? "1" : "0"; }).join("");
      penalty += 40 * ((lineText.match(/(?=10111010000)/g) || []).length + (lineText.match(/(?=00001011101)/g) || []).length);
    });
  }
  for (var rowY = 0; rowY < size; rowY += 1) {
    for (var columnX = 0; columnX < size; columnX += 1) {
      if (grid.modules[rowY][columnX]) { darkCount += 1; }
      if (rowY < size - 1 && columnX < size - 1) {
        var cornerColor = grid.modules[rowY][columnX];
        if (cornerColor === grid.modules[rowY][columnX + 1] && cornerColor === grid.modules[rowY + 1][columnX] && cornerColor === grid.modules[rowY + 1][columnX + 1]) { penalty += 3; }
      }
    }
  }
  var totalModules = size * size;
  penalty += Math.max(0, Math.ceil(Math.abs(darkCount * 20 - totalModules * 10) / totalModules) - 1) * 10;
  return penalty;
}

function encodeQrCodeMatrix(text) {
  if (typeof text !== "string" || text === "") { return { code: "ERROR_EMPTY_TEXT" }; }
  var textBytes = qrCodewordApi.encodeTextAsUtf8Bytes(text);
  var versionNumber = 1;
  while (versionNumber <= qrCodewordApi.QR_MAX_VERSION &&
    4 + (versionNumber <= 9 ? 8 : 16) + textBytes.length * 8 > qrCodewordApi.countDataCodewords(versionNumber) * 8) { versionNumber += 1; }
  if (versionNumber > qrCodewordApi.QR_MAX_VERSION) { return { code: "ERROR_TEXT_TOO_LONG" }; }
  var grid = createQrGrid(versionNumber);
  drawFunctionPatterns(grid);
  drawCodewords(grid, qrCodewordApi.addErrorCorrectionAndInterleave(qrCodewordApi.buildDataCodewords(textBytes, versionNumber), versionNumber));
  var bestMask = 0;
  var bestPenalty = Infinity;
  for (var maskNumber = 0; maskNumber < 8; maskNumber += 1) {
    applyMask(grid, maskNumber);
    drawFormatBits(grid, maskNumber);
    var maskPenalty = scoreMaskPenalty(grid);
    if (maskPenalty < bestPenalty) { bestPenalty = maskPenalty; bestMask = maskNumber; }
    applyMask(grid, maskNumber);
  }
  applyMask(grid, bestMask);
  drawFormatBits(grid, bestMask);
  return { code: "SUCCESS_QR_ENCODED", version: versionNumber, mask: bestMask, size: grid.size, modules: grid.modules };
}

function buildQrCodeSvg(qrResult, accessibleLabel) {
  if (!qrResult || qrResult.code !== "SUCCESS_QR_ENCODED") { return ""; }
  var quietZone = 4;
  var viewSize = qrResult.size + quietZone * 2;
  var pathParts = [];
  qrResult.modules.forEach(function (moduleRow, rowY) {
    moduleRow.forEach(function (isDark, columnX) { if (isDark) { pathParts.push("M" + (columnX + quietZone) + "," + (rowY + quietZone) + "h1v1h-1z"); } });
  });
  var safeLabel = String(accessibleLabel || "QR code").replace(/[&<>"]/g, function (character) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[character]; });
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + viewSize + " " + viewSize + '" role="img" aria-label="' + safeLabel + '" shape-rendering="crispEdges">' +
    '<rect width="100%" height="100%" fill="#FFFFFF"/><path d="' + pathParts.join("") + '" fill="#000000"/></svg>';
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    encodeQrCodeMatrix: encodeQrCodeMatrix, buildQrCodeSvg: buildQrCodeSvg, scoreMaskPenalty: scoreMaskPenalty,
    createQrGrid: createQrGrid, drawFunctionPatterns: drawFunctionPatterns, shouldInvertForMask: shouldInvertForMask
  };
}
