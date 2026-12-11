/**
 * Zero-dependency ISO/IEC 18004 QR Code matrix encoder (Byte mode, ECC Level M, Versions 1..6).
 * Generates crisp 2D boolean matrices ready for 1-bit e-paper rendering.
 */

// Version metadata for Error Correction Level M (Versions 1..6, up to 106 UTF-8 bytes)
const VERSION_TABLE_M = [
  null,
  { size: 21, totalBytes: 26, dataBytes: 16, ecPerBlock: 10, blocks: 1, align: [] },
  { size: 25, totalBytes: 44, dataBytes: 28, ecPerBlock: 16, blocks: 1, align: [6, 18] },
  { size: 29, totalBytes: 70, dataBytes: 44, ecPerBlock: 26, blocks: 1, align: [6, 22] },
  { size: 33, totalBytes: 100, dataBytes: 64, ecPerBlock: 18, blocks: 2, align: [6, 26] },
  { size: 37, totalBytes: 134, dataBytes: 86, ecPerBlock: 24, blocks: 2, align: [6, 30] },
  { size: 41, totalBytes: 172, dataBytes: 108, ecPerBlock: 16, blocks: 4, align: [6, 34] }
];

// GF(256) tables with primitive polynomial 0x11d
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let v = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = v;
    GF_LOG[v] = i;
    v <<= 1;
    if (v & 0x100) v ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEcc(data, ecLen) {
  const gen = rsGeneratorPoly(ecLen);
  const rem = new Uint8Array(ecLen);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecLen - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecLen; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

function utf8Bytes(str) {
  return new TextEncoder().encode(String(str));
}

function selectVersion(byteLen) {
  for (let v = 1; v < VERSION_TABLE_M.length; v++) {
    // Byte mode header: 4-bit mode + 8-bit length = 12 bits -> max payload = dataBytes - 2
    if (byteLen <= VERSION_TABLE_M[v].dataBytes - 2) {
      return v;
    }
  }
  throw new Error(`QR payload too long (${byteLen} bytes, max 106 bytes)`);
}

function encodeDataCodewords(bytes, dataBytes) {
  const bits = [];
  const pushBits = (val, count) => {
    for (let i = count - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  };

  // Mode indicator: Byte mode (0100)
  pushBits(0b0100, 4);
  // Character count indicator (8 bits for Versions 1..9)
  pushBits(bytes.length, 8);
  for (const b of bytes) {
    pushBits(b, 8);
  }

  const maxBits = dataBytes * 8;
  // Terminator (up to 4 zero bits)
  const termLen = Math.min(4, maxBits - bits.length);
  pushBits(0, termLen);
  // Pad to byte boundary
  while (bits.length % 8 !== 0) bits.push(0);

  const out = new Uint8Array(dataBytes);
  for (let i = 0; i < bits.length / 8; i++) {
    let byte = 0;
    for (let b = 0; b < 8; b++) {
      byte = (byte << 1) | bits[i * 8 + b];
    }
    out[i] = byte;
  }

  // Pad codewords alternating 0xEC and 0x11
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  for (let i = bits.length / 8; i < dataBytes; i++) {
    out[i] = padBytes[padIdx];
    padIdx ^= 1;
  }
  return out;
}

function interleaveBlocks(dataCodewords, spec) {
  const blockDataLen = spec.dataBytes / spec.blocks;
  const dataBlocks = [];
  const ecBlocks = [];

  for (let b = 0; b < spec.blocks; b++) {
    const slice = dataCodewords.subarray(b * blockDataLen, (b + 1) * blockDataLen);
    dataBlocks.push(slice);
    ecBlocks.push(rsComputeEcc(slice, spec.ecPerBlock));
  }

  const result = new Uint8Array(spec.totalBytes);
  let pos = 0;
  for (let i = 0; i < blockDataLen; i++) {
    for (let b = 0; b < spec.blocks; b++) {
      result[pos++] = dataBlocks[b][i];
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) {
      result[pos++] = ecBlocks[b][i];
    }
  }
  return result;
}

function buildFunctionTemplate(spec) {
  const n = spec.size;
  const modules = Array.from({ length: n }, () => new Uint8Array(n));
  const isFunc = Array.from({ length: n }, () => new Uint8Array(n));

  const setFunc = (r, c, dark) => {
    if (r < 0 || r >= n || c < 0 || c >= n) return;
    modules[r][c] = dark ? 1 : 0;
    isFunc[r][c] = 1;
  };

  // Finder patterns + 1-module white separators
  const drawFinder = (top, left) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= n || c < 0 || c >= n) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark =
          inOuter &&
          (dr === 0 ||
            dr === 6 ||
            dc === 0 ||
            dc === 6 ||
            (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFunc(r, c, dark);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Alignment patterns (Versions 2..6 have single non-overlapping center)
  for (const r of spec.align) {
    for (const c of spec.align) {
      if ((r === 6 && c === 6) || (r === 6 && c === n - 7) || (r === n - 7 && c === 6)) {
        continue;
      }
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(r + dr, c + dc, dist === 0 || dist === 2);
        }
      }
    }
  }

  // Reserve format info strips & dark module
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFunc(8, i, false);
      setFunc(i, 8, false);
    }
  }
  for (let i = n - 8; i < n; i++) {
    setFunc(8, i, false);
    setFunc(i, 8, false);
  }
  setFunc(n - 8, 8, true); // Dark module

  return { modules, isFunc };
}

function placeDataBits(modules, isFunc, codewords) {
  const n = modules.length;
  let bitIndex = 0;
  const totalBits = codewords.length * 8;
  let upward = true;

  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5; // Skip vertical timing column
    for (let step = 0; step < n; step++) {
      const r = upward ? n - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = right - dx;
        if (isFunc[r][c]) continue;
        let dark = 0;
        if (bitIndex < totalBits) {
          dark = (codewords[bitIndex >> 3] >> (7 - (bitIndex & 7))) & 1;
          bitIndex++;
        }
        modules[r][c] = dark;
      }
    }
    upward = !upward;
  }
}

function maskCondition(maskId, r, c) {
  switch (maskId) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return false;
  }
}

function computeFormatBitsM(maskId) {
  // ECC Level M indicator = 0b00
  const data = (0b00 << 3) | (maskId & 7);
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) {
      rem ^= 0x537 << (i - 10);
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function writeFormatInfo(modules, maskId) {
  const n = modules.length;
  const bits = computeFormatBitsM(maskId);
  const getBit = (i) => (bits >> i) & 1;

  // Around top-left finder
  const coords1 = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]
  ];
  for (let i = 0; i < 15; i++) {
    const [r, c] = coords1[i];
    modules[r][c] = getBit(14 - i);
  }

  // Split across bottom-left & top-right finders
  for (let i = 0; i < 7; i++) {
    modules[n - 1 - i][8] = getBit(14 - i);
  }
  for (let i = 0; i < 8; i++) {
    modules[8][n - 8 + i] = getBit(7 - i);
  }
}

function scorePenalty(modules) {
  const n = modules.length;
  let score = 0;

  // Rule 1: Runs of >= 5 same-color modules in rows & cols
  for (let r = 0; r < n; r++) {
    let runColor = modules[r][0];
    let runLen = 1;
    for (let c = 1; c < n; c++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) score += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5);
  }

  for (let c = 0; c < n; c++) {
    let runColor = modules[0][c];
    let runLen = 1;
    for (let r = 1; r < n; r++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) score += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5);
  }

  // Rule 2: 2x2 same-color blocks
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = modules[r][c];
      if (v === modules[r][c + 1] && v === modules[r + 1][c] && v === modules[r + 1][c + 1]) {
        score += 3;
      }
    }
  }

  // Rule 4: Dark balance near 50%
  let darkCount = 0;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      darkCount += modules[r][c];
    }
  }
  const ratioDiff = Math.abs((darkCount * 100) / (n * n) - 50);
  score += Math.floor(ratioDiff / 5) * 10;
  return score;
}

/**
 * Generate a QR Code matrix for the given UTF-8 string.
 * @returns {{ version: number, size: number, mask: number, modules: Uint8Array[] }}
 */
export function generateQrMatrix(text) {
  const bytes = utf8Bytes(text);
  const version = selectVersion(bytes.length);
  const spec = VERSION_TABLE_M[version];
  const dataCodewords = encodeDataCodewords(bytes, spec.dataBytes);
  const fullCodewords = interleaveBlocks(dataCodewords, spec);

  const { modules: base, isFunc } = buildFunctionTemplate(spec);
  placeDataBits(base, isFunc, fullCodewords);

  let bestMask = 0;
  let bestScore = Infinity;
  let bestModules = null;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = base.map((row) => new Uint8Array(row));
    for (let r = 0; r < spec.size; r++) {
      for (let c = 0; c < spec.size; c++) {
        if (!isFunc[r][c] && maskCondition(mask, r, c)) {
          candidate[r][c] ^= 1;
        }
      }
    }
    writeFormatInfo(candidate, mask);
    const s = scorePenalty(candidate);
    if (s < bestScore) {
      bestScore = s;
      bestMask = mask;
      bestModules = candidate;
    }
  }

  return {
    version,
    size: spec.size,
    mask: bestMask,
    modules: bestModules
  };
}

/**
 * Escape special characters and build a standard iOS/Android Wi-Fi QR string.
 */
export function formatWifiQrPayload({ ssid, password = '', auth = 'WPA', hidden = false }) {
  const escape = (val) => String(val || '').replace(/([\\;,:"])/g, '\\$1');
  const safeAuth = password ? (auth === 'WEP' ? 'WEP' : 'WPA') : 'nopass';
  const hiddenFlag = hidden ? 'H:true;' : '';
  return `WIFI:T:${safeAuth};S:${escape(ssid)};P:${escape(password)};${hiddenFlag};`;
}
