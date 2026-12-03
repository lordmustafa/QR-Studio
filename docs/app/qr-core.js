/**
 * QR Studio Web — Self-contained ISO/IEC 18004 QR Code encoder (Versions 1-40),
 * minimal PDF 1.4 wrapper, and uncompressed ZIP archive builder.
 *
 * Zero dependencies, zero network calls, 100% client-side.
 */

(function (global) {
  "use strict";

  // ---------------------------------------------------------------------------
  // 1. ISO/IEC 18004 QR Code Encoder (Byte Mode, UTF-8, Versions 1..40, L/M/Q/H)
  // ---------------------------------------------------------------------------

  const ECC_FORMAT_BITS = { L: 1, M: 0, Q: 3, H: 2 };
  const ECC_INDEX = { L: 0, M: 1, Q: 2, H: 3 };

  // Number of ECC codewords per block for [eccIndex][version] (version 1..40)
  const ECC_CODEWORDS_PER_BLOCK = [
    [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30], // L
    [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28], // M
    [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30], // Q
    [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30], // H
  ];

  // Number of ECC blocks for [eccIndex][version] (version 1..40)
  const NUM_ERROR_CORRECTION_BLOCKS = [
    [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25], // L
    [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49], // M
    [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68], // Q
    [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81], // H
  ];

  function getNumRawDataModules(ver) {
    let result = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
      const numAlign = Math.floor(ver / 7) + 2;
      result -= (25 * numAlign - 10) * numAlign - 55;
      if (ver >= 7) result -= 36;
    }
    return result;
  }

  function getNumDataCodewords(ver, eccIdx) {
    return (
      Math.floor(getNumRawDataModules(ver) / 8) -
      ECC_CODEWORDS_PER_BLOCK[eccIdx][ver] * NUM_ERROR_CORRECTION_BLOCKS[eccIdx][ver]
    );
  }

  function getAlignmentPatternPositions(ver) {
    if (ver === 1) return [];
    const numAlign = Math.floor(ver / 7) + 2;
    const step = ver === 32 ? 26 : Math.ceil((ver * 4 + 4) / (numAlign * 2 - 2)) * 2;
    const result = [6];
    for (let pos = ver * 4 + 10; result.length < numAlign; pos -= step) {
      result.splice(1, 0, pos);
    }
    return result;
  }

  // Galois Field GF(256) multiplication with primitive polynomial 0x11D
  function rsMultiply(x, y) {
    let z = 0;
    for (let i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11d);
      z ^= ((y >>> i) & 1) * x;
    }
    return z;
  }

  function rsComputeDivisor(degree) {
    const result = new Uint8Array(degree);
    result[degree - 1] = 1;
    let root = 1;
    for (let i = 0; i < degree; i++) {
      for (let j = 0; j < degree; j++) {
        result[j] = rsMultiply(result[j], root);
        if (j + 1 < degree) result[j] ^= result[j + 1];
      }
      root = rsMultiply(root, 0x02);
    }
    return result;
  }

  function rsComputeRemainder(data, divisor) {
    const result = new Uint8Array(divisor.length);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ result[0];
      result.copyWithin(0, 1);
      result[result.length - 1] = 0;
      for (let j = 0; j < divisor.length; j++) {
        result[j] ^= rsMultiply(divisor[j], factor);
      }
    }
    return result;
  }

  function appendBits(val, len, bb) {
    for (let i = len - 1; i >= 0; i--) {
      bb.push((val >>> i) & 1);
    }
  }

  function encodeTextToBytes(text) {
    return new TextEncoder().encode(text);
  }

  function addEccAndInterleave(data, ver, eccIdx) {
    const numBlocks = NUM_ERROR_CORRECTION_BLOCKS[eccIdx][ver];
    const blockEccLen = ECC_CODEWORDS_PER_BLOCK[eccIdx][ver];
    const rawCodewords = Math.floor(getNumRawDataModules(ver) / 8);
    const numShortBlocks = numBlocks - (rawCodewords % numBlocks);
    const shortBlockLen = Math.floor(rawCodewords / numBlocks);

    const blocks = [];
    const rsDiv = rsComputeDivisor(blockEccLen);
    let k = 0;
    for (let i = 0; i < numBlocks; i++) {
      const datLen = shortBlockLen - blockEccLen + (i < numShortBlocks ? 0 : 1);
      const dat = data.slice(k, k + datLen);
      k += datLen;
      const ecc = rsComputeRemainder(dat, rsDiv);
      if (i < numShortBlocks) {
        const padded = new Uint8Array(shortBlockLen - blockEccLen + 1 + blockEccLen);
        padded.set(dat, 0);
        padded[datLen] = 0;
        padded.set(ecc, datLen + 1);
        blocks.push({ dat, ecc, short: true });
      } else {
        blocks.push({ dat, ecc, short: false });
      }
    }

    const result = [];
    const maxDatLen = shortBlockLen - blockEccLen + (numShortBlocks < numBlocks ? 1 : 0);
    for (let i = 0; i < maxDatLen; i++) {
      for (let j = 0; j < numBlocks; j++) {
        if (i < blocks[j].dat.length) result.push(blocks[j].dat[i]);
      }
    }
    for (let i = 0; i < blockEccLen; i++) {
      for (let j = 0; j < numBlocks; j++) {
        result.push(blocks[j].ecc[i]);
      }
    }
    return new Uint8Array(result);
  }

  function createGrid(size) {
    const g = [];
    for (let i = 0; i < size; i++) g.push(new Uint8Array(size));
    return g;
  }

  function drawFunctionPatterns(ver, eccIdx, modules, isFunction) {
    const size = ver * 4 + 17;

    function setFunctionModule(x, y, isDark) {
      modules[y][x] = isDark ? 1 : 0;
      isFunction[y][x] = 1;
    }

    // Timing patterns
    for (let i = 0; i < size; i++) {
      setFunctionModule(6, i, i % 2 === 0);
      setFunctionModule(i, 6, i % 2 === 0);
    }

    // Finder patterns + separators
    function drawFinderPattern(cx, cy) {
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const dist = Math.max(Math.abs(dx), Math.abs(dy));
          const xx = cx + dx;
          const yy = cy + dy;
          if (xx >= 0 && xx < size && yy >= 0 && yy < size) {
            setFunctionModule(xx, yy, dist !== 2 && dist !== 4);
          }
        }
      }
    }
    drawFinderPattern(3, 3);
    drawFinderPattern(size - 4, 3);
    drawFinderPattern(3, size - 4);

    // Alignment patterns
    const alignPatPos = getAlignmentPatternPositions(ver);
    const numAlign = alignPatPos.length;
    for (let i = 0; i < numAlign; i++) {
      for (let j = 0; j < numAlign; j++) {
        if (
          !(
            (i === 0 && j === 0) ||
            (i === 0 && j === numAlign - 1) ||
            (i === numAlign - 1 && j === 0)
          )
        ) {
          const cx = alignPatPos[i];
          const cy = alignPatPos[j];
          for (let dy = -2; dy <= 2; dy++) {
            for (let dx = -2; dx <= 2; dx++) {
              setFunctionModule(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
            }
          }
        }
      }
    }

    // Reserve format bits (drawn with actual mask later)
    drawFormatBits(ver, eccIdx, 0, modules, isFunction);

    // Version bits (version >= 7)
    if (ver >= 7) {
      let rem = ver;
      for (let i = 0; i < 12; i++) {
        rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      }
      const bits = (ver << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const bit = ((bits >>> i) & 1) !== 0;
        const a = size - 11 + (i % 3);
        const b = Math.floor(i / 3);
        setFunctionModule(a, b, bit);
        setFunctionModule(b, a, bit);
      }
    }
  }

  function drawFormatBits(ver, eccIdx, mask, modules, isFunction) {
    const size = ver * 4 + 17;
    const eccNames = ["L", "M", "Q", "H"];
    const data = (ECC_FORMAT_BITS[eccNames[eccIdx]] << 3) | mask;
    let rem = data;
    for (let i = 0; i < 10; i++) {
      rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    }
    const bits = ((data << 10) | rem) ^ 0x5412;

    function setFunc(x, y, dark) {
      modules[y][x] = dark ? 1 : 0;
      isFunction[y][x] = 1;
    }

    for (let i = 0; i <= 5; i++) setFunc(8, i, ((bits >>> i) & 1) !== 0);
    setFunc(8, 7, ((bits >>> 6) & 1) !== 0);
    setFunc(8, 8, ((bits >>> 7) & 1) !== 0);
    setFunc(7, 8, ((bits >>> 8) & 1) !== 0);
    for (let i = 9; i < 15; i++) setFunc(14 - i, 8, ((bits >>> i) & 1) !== 0);

    for (let i = 0; i < 8; i++) setFunc(size - 1 - i, 8, ((bits >>> i) & 1) !== 0);
    for (let i = 8; i < 15; i++) setFunc(8, size - 15 + i, ((bits >>> i) & 1) !== 0);
    setFunc(8, size - 8, true); // Dark module
  }

  function drawCodewords(data, modules, isFunction) {
    const size = modules.length;
    let i = 0; // Bit index
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          const upward = ((right + 1) & 2) === 0;
          const y = upward ? size - 1 - vert : vert;
          if (!isFunction[y][x] && i < data.length * 8) {
            modules[y][x] = ((data[i >>> 3] >>> (7 - (i & 7))) & 1) !== 0 ? 1 : 0;
            i++;
          }
        }
      }
    }
  }

  function applyMask(mask, modules, isFunction) {
    const size = modules.length;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (isFunction[y][x]) continue;
        let invert = false;
        switch (mask) {
          case 0: invert = (x + y) % 2 === 0; break;
          case 1: invert = y % 2 === 0; break;
          case 2: invert = x % 3 === 0; break;
          case 3: invert = (x + y) % 3 === 0; break;
          case 4: invert = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break;
          case 5: invert = ((x * y) % 2) + ((x * y) % 3) === 0; break;
          case 6: invert = (((x * y) % 2) + ((x * y) % 3)) % 2 === 0; break;
          case 7: invert = (((x + y) % 2) + ((x * y) % 3)) % 2 === 0; break;
        }
        if (invert) modules[y][x] ^= 1;
      }
    }
  }

  function getPenaltyScore(modules) {
    const size = modules.length;
    let result = 0;

    // Adjacent modules in row having same color
    for (let y = 0; y < size; y++) {
      let runColor = modules[y][0];
      let runLen = 1;
      for (let x = 1; x < size; x++) {
        if (modules[y][x] === runColor) {
          runLen++;
          if (runLen === 5) result += 3;
          else if (runLen > 5) result += 1;
        } else {
          runColor = modules[y][x];
          runLen = 1;
        }
      }
    }

    // Adjacent modules in column having same color
    for (let x = 0; x < size; x++) {
      let runColor = modules[0][x];
      let runLen = 1;
      for (let y = 1; y < size; y++) {
        if (modules[y][x] === runColor) {
          runLen++;
          if (runLen === 5) result += 3;
          else if (runLen > 5) result += 1;
        } else {
          runColor = modules[y][x];
          runLen = 1;
        }
      }
    }

    // 2x2 blocks of same color
    for (let y = 0; y < size - 1; y++) {
      for (let x = 0; x < size - 1; x++) {
        const c = modules[y][x];
        if (c === modules[y][x + 1] && c === modules[y + 1][x] && c === modules[y + 1][x + 1]) {
          result += 3;
        }
      }
    }

    // Finder-like patterns (1:1:3:1:1 with 4 light on either side)
    const pat1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
    const pat2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x <= size - 11; x++) {
        let m1 = true, m2 = true;
        for (let k = 0; k < 11; k++) {
          const v = modules[y][x + k];
          if (v !== pat1[k]) m1 = false;
          if (v !== pat2[k]) m2 = false;
        }
        if (m1 || m2) result += 40;
      }
    }
    for (let x = 0; x < size; x++) {
      for (let y = 0; y <= size - 11; y++) {
        let m1 = true, m2 = true;
        for (let k = 0; k < 11; k++) {
          const v = modules[y + k][x];
          if (v !== pat1[k]) m1 = false;
          if (v !== pat2[k]) m2 = false;
        }
        if (m1 || m2) result += 40;
      }
    }

    // Balance of dark and light modules
    let dark = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) dark += modules[y][x];
    }
    const total = size * size;
    const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
    result += Math.max(0, k) * 10;
    return result;
  }

  /**
   * Encode text into a QR matrix.
   * @param {string} text
   * @param {"L"|"M"|"Q"|"H"} ecc
   * @returns {{ modules: boolean[][], version: number, ecc: string, byteLength: number }}
   */
  function encodeQR(text, ecc) {
    if (!text) throw new Error("EMPTY_PAYLOAD");
    const eccLevel = ECC_INDEX[ecc] !== undefined ? ecc : "M";
    const eccIdx = ECC_INDEX[eccLevel];
    const bytes = encodeTextToBytes(text);

    // Find minimum version that fits bytes in Byte mode
    let version = -1;
    for (let v = 1; v <= 40; v++) {
      const ccBits = v <= 9 ? 8 : 16;
      const neededBits = 4 + ccBits + bytes.length * 8;
      const capacityBits = getNumDataCodewords(v, eccIdx) * 8;
      if (neededBits <= capacityBits) {
        version = v;
        break;
      }
    }
    if (version === -1) {
      throw new Error("QR_TOO_LONG");
    }

    const dataCapacityBits = getNumDataCodewords(version, eccIdx) * 8;
    const bb = [];
    // Mode indicator: Byte mode = 0100
    appendBits(0x4, 4, bb);
    // Character count indicator
    appendBits(bytes.length, version <= 9 ? 8 : 16, bb);
    // Data bytes
    for (let i = 0; i < bytes.length; i++) {
      appendBits(bytes[i], 8, bb);
    }
    // Terminator (up to 4 zero bits)
    appendBits(0, Math.min(4, dataCapacityBits - bb.length), bb);
    // Pad to byte boundary
    appendBits(0, (8 - (bb.length % 8)) % 8, bb);
    // Pad codewords 0xEC, 0x11
    for (let padByte = 0xec; bb.length < dataCapacityBits; padByte ^= 0xec ^ 0x11) {
      appendBits(padByte, 8, bb);
    }

    const dataCodewords = new Uint8Array(bb.length / 8);
    for (let i = 0; i < bb.length; i++) {
      dataCodewords[i >>> 3] |= bb[i] << (7 - (i & 7));
    }

    const allCodewords = addEccAndInterleave(dataCodewords, version, eccIdx);
    const size = version * 4 + 17;
    const modules = createGrid(size);
    const isFunction = createGrid(size);

    drawFunctionPatterns(version, eccIdx, modules, isFunction);
    drawCodewords(allCodewords, modules, isFunction);

    // Choose best mask 0..7
    let bestMask = 0;
    let minPenalty = Infinity;
    for (let mask = 0; mask < 8; mask++) {
      applyMask(mask, modules, isFunction);
      drawFormatBits(version, eccIdx, mask, modules, isFunction);
      const penalty = getPenaltyScore(modules);
      if (penalty < minPenalty) {
        minPenalty = penalty;
        bestMask = mask;
      }
      applyMask(mask, modules, isFunction); // unapply
    }
    applyMask(bestMask, modules, isFunction);
    drawFormatBits(version, eccIdx, bestMask, modules, isFunction);

    const boolModules = [];
    for (let y = 0; y < size; y++) {
      const row = [];
      for (let x = 0; x < size; x++) row.push(modules[y][x] === 1);
      boolModules.push(row);
    }

    return {
      modules: boolModules,
      version,
      ecc: eccLevel,
      byteLength: bytes.length,
    };
  }

  // ---------------------------------------------------------------------------
  // 2. Minimal PDF 1.4 Generator (wraps a JPEG Uint8Array into a print-ready PDF)
  // ---------------------------------------------------------------------------

  function buildPdfFromJpeg(jpegBytes, widthPx, heightPx) {
    // 300 DPI print size in PDF points (1 inch = 72 pt)
    const ptW = Math.round((widthPx / 300) * 72 * 100) / 100;
    const ptH = Math.round((heightPx / 300) * 72 * 100) / 100;
    const enc = new TextEncoder();

    const chunks = [];
    const offsets = [0]; // object 0
    let pos = 0;

    function pushStr(str) {
      const b = enc.encode(str);
      chunks.push(b);
      pos += b.length;
    }
    function pushBytes(b) {
      chunks.push(b);
      pos += b.length;
    }
    function startObj(num) {
      offsets[num] = pos;
      pushStr(num + " 0 obj\n");
    }

    pushStr("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");

    startObj(1);
    pushStr("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

    startObj(2);
    pushStr("<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

    startObj(3);
    pushStr(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ptW} ${ptH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
    );

    startObj(4);
    pushStr(
      `<< /Type /XObject /Subtype /Image /Width ${widthPx} /Height ${heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
    );
    pushBytes(jpegBytes);
    pushStr("\nendstream\nendobj\n");

    const content = `q\n${ptW} 0 0 ${ptH} 0 0 cm\n/Im0 Do\nQ\n`;
    startObj(5);
    pushStr(`<< /Length ${content.length} >>\nstream\n${content}endstream\nendobj\n`);

    const xrefPos = pos;
    pushStr("xref\n0 6\n0000000000 65535 f \n");
    for (let i = 1; i <= 5; i++) {
      pushStr(String(offsets[i]).padStart(10, "0") + " 00000 n \n");
    }
    pushStr(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`);

    const total = new Uint8Array(pos);
    let offset = 0;
    for (const c of chunks) {
      total.set(c, offset);
      offset += c.length;
    }
    return total;
  }

  // ---------------------------------------------------------------------------
  // 3. Minimal Uncompressed ZIP Builder (Store method + CRC32) for Batch Export
  // ---------------------------------------------------------------------------

  const CRC_TABLE = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    CRC_TABLE[n] = c >>> 0;
  }

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  /**
   * @param {{ name: string, data: Uint8Array }[]} files
   * @returns {Uint8Array}
   */
  function buildZip(files) {
    const enc = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const file of files) {
      const nameBytes = enc.encode(file.name);
      const data = file.data;
      const crc = crc32(data);

      // Local file header (30 bytes + name)
      const local = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true); // signature
      lv.setUint16(4, 20, true);         // version needed
      lv.setUint16(6, 0x0800, true);     // UTF-8 flag
      lv.setUint16(8, 0, true);          // method: store
      lv.setUint16(10, 0, true);         // mod time
      lv.setUint16(12, 0, true);         // mod date
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      local.set(nameBytes, 30);

      localParts.push(local, data);

      // Central directory header (46 bytes + name)
      const central = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(central.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      central.set(nameBytes, 46);
      centralParts.push(central);

      offset += local.length + data.length;
    }

    const centralOffset = offset;
    let centralSize = 0;
    for (const c of centralParts) centralSize += c.length;

    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, centralOffset, true);
    ev.setUint16(20, 0, true);

    const out = new Uint8Array(offset + centralSize + 22);
    let pos = 0;
    for (const p of localParts) {
      out.set(p, pos);
      pos += p.length;
    }
    for (const c of centralParts) {
      out.set(c, pos);
      pos += c.length;
    }
    out.set(eocd, pos);
    return out;
  }

  const QRCore = { encodeQR, buildPdfFromJpeg, buildZip };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = QRCore;
  }
  global.QRCore = QRCore;
})(typeof window !== "undefined" ? window : globalThis);
