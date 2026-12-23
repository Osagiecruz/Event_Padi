// Small QR code encoder for EventPadi tickets. No extra package.
// Byte mode, error correction level M, versions 1 to 10 (up to 212 bytes).
// encodeQr(text) returns a square matrix. Each row is an array of 1 (dark)
// and 0 (light) modules, without the quiet border.

const RS_BLOCKS = {
  1: [10, 1, 16, 0, 0],
  2: [16, 1, 28, 0, 0],
  3: [26, 1, 44, 0, 0],
  4: [18, 2, 32, 0, 0],
  5: [24, 2, 43, 0, 0],
  6: [16, 4, 27, 0, 0],
  7: [18, 4, 31, 0, 0],
  8: [22, 2, 38, 2, 39],
  9: [22, 3, 36, 2, 37],
  10: [26, 4, 43, 1, 44],
};

const ALIGN = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
  9: [6, 26, 46],
  10: [6, 28, 50],
};

// GF(256) tables for Reed-Solomon with the QR polynomial 0x11D.
const EXP = new Array(512);
const LOG = new Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) EXP[i] = EXP[i - 255];
}

function gfMul(a, b) {
  if (!a || !b) return 0;
  return EXP[LOG[a] + LOG[b]];
}

function rsGenerator(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i += 1) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data, degree) {
  const gen = rsGenerator(degree);
  const rem = new Array(degree).fill(0);
  for (let i = 0; i < data.length; i += 1) {
    const factor = data[i] ^ rem[0];
    rem.shift();
    rem.push(0);
    for (let j = 0; j < degree; j += 1) rem[j] ^= gfMul(gen[j + 1], factor);
  }
  return rem;
}

function utf8Bytes(text) {
  const out = [];
  for (const ch of String(text)) {
    const code = ch.codePointAt(0);
    if (code < 0x80) out.push(code);
    else if (code < 0x800) {
      out.push(0xc0 | (code >> 6), 0x80 | (code & 63));
    } else if (code < 0x10000) {
      out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
    } else {
      out.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 63),
        0x80 | ((code >> 6) & 63),
        0x80 | (code & 63)
      );
    }
  }
  return out;
}

function dataCodewordCount(version) {
  const [, g1, d1, g2, d2] = RS_BLOCKS[version];
  return g1 * d1 + g2 * d2;
}

function chooseVersion(byteLength) {
  for (let v = 1; v <= 10; v += 1) {
    const countBits = v <= 9 ? 8 : 16;
    if (4 + countBits + byteLength * 8 <= dataCodewordCount(v) * 8) return v;
  }
  return 0;
}

function buildCodewords(bytes, version) {
  const bits = [];
  const append = (value, length) => {
    for (let i = length - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1);
  };
  append(0b0100, 4);
  append(bytes.length, version <= 9 ? 8 : 16);
  bytes.forEach((b) => append(b, 8));

  const capacity = dataCodewordCount(version) * 8;
  for (let i = 0; i < 4 && bits.length < capacity; i += 1) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j += 1) b = (b << 1) | bits[i + j];
    data.push(b);
  }
  let pad = 0xec;
  while (data.length < dataCodewordCount(version)) {
    data.push(pad);
    pad = pad === 0xec ? 0x11 : 0xec;
  }

  const [ecLen, g1, d1, g2, d2] = RS_BLOCKS[version];
  const blocks = [];
  let pos = 0;
  for (let i = 0; i < g1; i += 1) {
    const chunk = data.slice(pos, pos + d1);
    pos += d1;
    blocks.push({ data: chunk, ec: rsRemainder(chunk, ecLen) });
  }
  for (let i = 0; i < g2; i += 1) {
    const chunk = data.slice(pos, pos + d2);
    pos += d2;
    blocks.push({ data: chunk, ec: rsRemainder(chunk, ecLen) });
  }

  const out = [];
  const maxData = Math.max(d1, d2);
  for (let i = 0; i < maxData; i += 1) {
    blocks.forEach((b) => {
      if (i < b.data.length) out.push(b.data[i]);
    });
  }
  for (let i = 0; i < ecLen; i += 1) blocks.forEach((b) => out.push(b.ec[i]));
  return out;
}

function drawFinder(grid, reserved, size, ox, oy) {
  for (let dy = -1; dy <= 7; dy += 1) {
    for (let dx = -1; dx <= 7; dx += 1) {
      const x = ox + dx;
      const y = oy + dy;
      if (x < 0 || y < 0 || x >= size || y >= size) continue;
      const inside = dx >= 0 && dx <= 6 && dy >= 0 && dy <= 6;
      let dark = 0;
      if (inside) {
        const ring = dx === 0 || dx === 6 || dy === 0 || dy === 6;
        const core = dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4;
        dark = ring || core ? 1 : 0;
      }
      grid[y][x] = dark;
      reserved[y][x] = true;
    }
  }
}

function drawAlignment(grid, reserved, size, cx, cy) {
  const nearFinder =
    (cx <= 8 && cy <= 8) || (cx >= size - 9 && cy <= 8) || (cx <= 8 && cy >= size - 9);
  if (nearFinder) return;
  for (let dy = -2; dy <= 2; dy += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      const x = cx + dx;
      const y = cy + dy;
      const dark = Math.max(Math.abs(dx), Math.abs(dy)) !== 1;
      grid[y][x] = dark ? 1 : 0;
      reserved[y][x] = true;
    }
  }
}

function drawFormat(grid, reserved, size, mask) {
  // Error correction level M has format bits 00.
  const data = mask;
  let rem = data;
  for (let i = 0; i < 10; i += 1) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  const bits = ((data << 10) | rem) ^ 0x5412;
  const set = (x, y, i) => {
    grid[y][x] = (bits >>> i) & 1;
    if (reserved) reserved[y][x] = true;
  };
  for (let i = 0; i <= 5; i += 1) set(8, i, i);
  set(8, 7, 6);
  set(8, 8, 7);
  set(7, 8, 8);
  for (let i = 9; i < 15; i += 1) set(14 - i, 8, i);
  for (let i = 0; i < 8; i += 1) set(size - 1 - i, 8, i);
  for (let i = 8; i < 15; i += 1) set(8, size - 15 + i, i);
  grid[size - 8][8] = 1;
  if (reserved) reserved[size - 8][8] = true;
}

function drawVersion(grid, reserved, size, version) {
  let rem = version;
  for (let i = 0; i < 12; i += 1) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
  const bits = (version << 12) | rem;
  for (let i = 0; i < 18; i += 1) {
    const bit = (bits >>> i) & 1;
    const a = size - 11 + (i % 3);
    const b = Math.floor(i / 3);
    grid[b][a] = bit;
    grid[a][b] = bit;
    reserved[b][a] = true;
    reserved[a][b] = true;
  }
}

function maskBit(mask, x, y) {
  switch (mask) {
    case 0:
      return (x + y) % 2 === 0;
    case 1:
      return y % 2 === 0;
    case 2:
      return x % 3 === 0;
    case 3:
      return (x + y) % 3 === 0;
    case 4:
      return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
    case 5:
      return ((x * y) % 2) + ((x * y) % 3) === 0;
    case 6:
      return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
    default:
      return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
  }
}

function lineAt(line, start, pattern) {
  for (let i = 0; i < pattern.length; i += 1) {
    if (line[start + i] !== pattern[i]) return false;
  }
  return true;
}

function penaltyScore(grid) {
  const size = grid.length;
  let score = 0;
  const p1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
  const p2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];

  const scanLine = (line) => {
    let runColor = line[0];
    let runLen = 1;
    for (let i = 1; i < line.length; i += 1) {
      if (line[i] === runColor) runLen += 1;
      else {
        if (runLen >= 5) score += runLen - 2;
        runColor = line[i];
        runLen = 1;
      }
    }
    if (runLen >= 5) score += runLen - 2;
    for (let i = 0; i <= line.length - 11; i += 1) {
      if (lineAt(line, i, p1) || lineAt(line, i, p2)) score += 40;
    }
  };

  for (let y = 0; y < size; y += 1) scanLine(grid[y]);
  for (let x = 0; x < size; x += 1) {
    const col = [];
    for (let y = 0; y < size; y += 1) col.push(grid[y][x]);
    scanLine(col);
  }

  let dark = 0;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (grid[y][x]) dark += 1;
      if (x < size - 1 && y < size - 1) {
        const c = grid[y][x];
        if (c === grid[y][x + 1] && c === grid[y + 1][x] && c === grid[y + 1][x + 1]) score += 3;
      }
    }
  }
  const total = size * size;
  score += Math.floor(Math.abs(dark * 20 - total * 10) / total) * 10;
  return score;
}

export function encodeQr(text) {
  const bytes = utf8Bytes(text);
  const version = chooseVersion(bytes.length);
  if (!version) throw new Error('The ticket text is too long for a QR code.');
  const size = 17 + 4 * version;
  const grid = Array.from({ length: size }, () => new Array(size).fill(0));
  const reserved = Array.from({ length: size }, () => new Array(size).fill(false));

  drawFinder(grid, reserved, size, 0, 0);
  drawFinder(grid, reserved, size, size - 7, 0);
  drawFinder(grid, reserved, size, 0, size - 7);

  const positions = ALIGN[version];
  positions.forEach((cy) => positions.forEach((cx) => drawAlignment(grid, reserved, size, cx, cy)));

  for (let i = 0; i < size; i += 1) {
    if (!reserved[6][i]) {
      grid[6][i] = i % 2 === 0 ? 1 : 0;
      reserved[6][i] = true;
    }
    if (!reserved[i][6]) {
      grid[i][6] = i % 2 === 0 ? 1 : 0;
      reserved[i][6] = true;
    }
  }

  drawFormat(grid, reserved, size, 0);
  if (version >= 7) drawVersion(grid, reserved, size, version);

  const codewords = buildCodewords(bytes, version);
  const totalBits = codewords.length * 8;
  let bitIndex = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert += 1) {
      for (let j = 0; j < 2; j += 1) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!reserved[y][x]) {
          let dark = 0;
          if (bitIndex < totalBits) {
            dark = (codewords[bitIndex >> 3] >> (7 - (bitIndex & 7))) & 1;
            bitIndex += 1;
          }
          grid[y][x] = dark;
        }
      }
    }
  }

  let best = null;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask += 1) {
    const candidate = grid.map((row) => row.slice());
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        if (!reserved[y][x] && maskBit(mask, x, y)) candidate[y][x] ^= 1;
      }
    }
    drawFormat(candidate, null, size, mask);
    const score = penaltyScore(candidate);
    if (score < bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  return best;
}
