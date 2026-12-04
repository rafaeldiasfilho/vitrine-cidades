"use strict";
/* QR code encoder (byte mode, error correction level M, versions 1-10), no dependencies. Pure.
   Follows the QR model 2 standard; structure after Project Nayuki's public QR generator design. */

var QR_ECC_CODEWORDS_PER_BLOCK_LEVEL_M = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
var QR_ECC_BLOCKS_LEVEL_M = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
var QR_MAX_VERSION = 10;

function multiplyInGaloisField(leftValue, rightValue) {
  var product = 0;
  for (var bitIndex = 7; bitIndex >= 0; bitIndex -= 1) {
    product = (product << 1) ^ ((product >>> 7) * 0x11D);
    product ^= ((rightValue >>> bitIndex) & 1) * leftValue;
  }
  return product & 0xFF;
}

function buildReedSolomonDivisor(degree) {
  var divisor = [];
  for (var fillIndex = 0; fillIndex < degree - 1; fillIndex += 1) { divisor.push(0); }
  divisor.push(1);
  var root = 1;
  for (var rootIndex = 0; rootIndex < degree; rootIndex += 1) {
    for (var termIndex = 0; termIndex < divisor.length; termIndex += 1) {
      divisor[termIndex] = multiplyInGaloisField(divisor[termIndex], root);
      if (termIndex + 1 < divisor.length) { divisor[termIndex] ^= divisor[termIndex + 1]; }
    }
    root = multiplyInGaloisField(root, 0x02);
  }
  return divisor;
}

function computeReedSolomonRemainder(dataCodewords, divisor) {
  var remainder = divisor.map(function () { return 0; });
  dataCodewords.forEach(function (codeword) {
    var factor = codeword ^ remainder.shift();
    remainder.push(0);
    divisor.forEach(function (coefficient, termIndex) { remainder[termIndex] ^= multiplyInGaloisField(coefficient, factor); });
  });
  return remainder;
}

/* Level M has format value 0, so the 5 data bits are just the mask number. */
function computeFormatBits(maskNumber) {
  var formatData = maskNumber;
  var remainder = formatData;
  for (var step = 0; step < 10; step += 1) { remainder = (remainder << 1) ^ ((remainder >>> 9) * 0x537); }
  return ((formatData << 10) | remainder) ^ 0x5412;
}

function computeVersionBits(versionNumber) {
  var remainder = versionNumber;
  for (var step = 0; step < 12; step += 1) { remainder = (remainder << 1) ^ ((remainder >>> 11) * 0x1F25); }
  return (versionNumber << 12) | remainder;
}

function listAlignmentPositions(versionNumber) {
  if (versionNumber === 1) { return []; }
  var alignmentCount = Math.floor(versionNumber / 7) + 2;
  var step = Math.floor((versionNumber * 8 + alignmentCount * 3 + 5) / (alignmentCount * 4 - 4)) * 2;
  var positions = [6];
  for (var position = versionNumber * 4 + 17 - 7; positions.length < alignmentCount; position -= step) { positions.splice(1, 0, position); }
  return positions;
}

function countRawDataModules(versionNumber) {
  var moduleCount = (16 * versionNumber + 128) * versionNumber + 64;
  if (versionNumber >= 2) {
    var alignmentCount = Math.floor(versionNumber / 7) + 2;
    moduleCount -= (25 * alignmentCount - 10) * alignmentCount - 55;
    if (versionNumber >= 7) { moduleCount -= 36; }
  }
  return moduleCount;
}

function countDataCodewords(versionNumber) {
  return Math.floor(countRawDataModules(versionNumber) / 8) -
    QR_ECC_CODEWORDS_PER_BLOCK_LEVEL_M[versionNumber] * QR_ECC_BLOCKS_LEVEL_M[versionNumber];
}

function encodeTextAsUtf8Bytes(text) {
  var utf8Text = unescape(encodeURIComponent(text));
  var textBytes = [];
  for (var charIndex = 0; charIndex < utf8Text.length; charIndex += 1) { textBytes.push(utf8Text.charCodeAt(charIndex)); }
  return textBytes;
}

function buildDataCodewords(textBytes, versionNumber) {
  var bitList = [];
  function appendBits(value, bitCount) { for (var bitIndex = bitCount - 1; bitIndex >= 0; bitIndex -= 1) { bitList.push((value >>> bitIndex) & 1); } }
  appendBits(0x4, 4);
  appendBits(textBytes.length, versionNumber <= 9 ? 8 : 16);
  textBytes.forEach(function (textByte) { appendBits(textByte, 8); });
  var capacityBits = countDataCodewords(versionNumber) * 8;
  appendBits(0, Math.min(4, capacityBits - bitList.length));
  appendBits(0, (8 - bitList.length % 8) % 8);
  for (var padByte = 0xEC; bitList.length < capacityBits; padByte ^= 0xEC ^ 0x11) { appendBits(padByte, 8); }
  var codewords = [];
  for (var byteStart = 0; byteStart < bitList.length; byteStart += 8) {
    var codewordValue = 0;
    for (var bitOffset = 0; bitOffset < 8; bitOffset += 1) { codewordValue = (codewordValue << 1) | bitList[byteStart + bitOffset]; }
    codewords.push(codewordValue);
  }
  return codewords;
}

function addErrorCorrectionAndInterleave(dataCodewords, versionNumber) {
  var blockCount = QR_ECC_BLOCKS_LEVEL_M[versionNumber];
  var blockEccLength = QR_ECC_CODEWORDS_PER_BLOCK_LEVEL_M[versionNumber];
  var rawCodewords = Math.floor(countRawDataModules(versionNumber) / 8);
  var shortBlockCount = blockCount - rawCodewords % blockCount;
  var shortBlockLength = Math.floor(rawCodewords / blockCount);
  var divisor = buildReedSolomonDivisor(blockEccLength);
  var blocks = [];
  for (var blockIndex = 0, dataOffset = 0; blockIndex < blockCount; blockIndex += 1) {
    var blockData = dataCodewords.slice(dataOffset, dataOffset + shortBlockLength - blockEccLength + (blockIndex < shortBlockCount ? 0 : 1));
    dataOffset += blockData.length;
    var blockEcc = computeReedSolomonRemainder(blockData, divisor);
    if (blockIndex < shortBlockCount) { blockData.push(0); }
    blocks.push(blockData.concat(blockEcc));
  }
  var interleaved = [];
  for (var columnIndex = 0; columnIndex < blocks[0].length; columnIndex += 1) {
    blocks.forEach(function (block, rowIndex) {
      if (columnIndex !== shortBlockLength - blockEccLength || rowIndex >= shortBlockCount) { interleaved.push(block[columnIndex]); }
    });
  }
  return interleaved;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    multiplyInGaloisField: multiplyInGaloisField,
    buildReedSolomonDivisor: buildReedSolomonDivisor,
    computeReedSolomonRemainder: computeReedSolomonRemainder,
    computeFormatBits: computeFormatBits,
    computeVersionBits: computeVersionBits,
    listAlignmentPositions: listAlignmentPositions,
    countDataCodewords: countDataCodewords,
    encodeTextAsUtf8Bytes: encodeTextAsUtf8Bytes,
    buildDataCodewords: buildDataCodewords,
    addErrorCorrectionAndInterleave: addErrorCorrectionAndInterleave,
    QR_MAX_VERSION: QR_MAX_VERSION
  };
}
