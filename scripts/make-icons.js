/**
 * Generates crisp minimalist 24x24 and 48x48 monochrome PNG icons for the Adobe XD plugin manifest.
 * Pure Node.js (zero external image dependencies) using zlib + PNG CRC32.
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function createIconPng(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const pad = Math.round(size * 0.08);
  const radius = Math.round(size * 0.22);

  function inRoundedRect(x, y, rx, ry, rw, rh, r) {
    if (x < rx || x >= rx + rw || y < ry || y >= ry + rh) return false;
    const cx = x < rx + r ? rx + r : x >= rx + rw - r ? rx + rw - r - 1 : x;
    const cy = y < ry + r ? ry + r : y >= ry + rh - r ? ry + rh - r - 1 : y;
    const dx = x - cx;
    const dy = y - cy;
    return dx * dx + dy * dy <= r * r;
  }

  // Draw crisp minimalist dark rounded square with "< />" geometric glyph in white
  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < size; x++) {
      const px = rowStart + 1 + x * 4;
      const insideBg = inRoundedRect(x, y, pad, pad, size - pad * 2, size - pad * 2, radius);
      if (!insideBg) {
        raw[px] = 0;
        raw[px + 1] = 0;
        raw[px + 2] = 0;
        raw[px + 3] = 0;
        continue;
      }

      // Normalize coordinates to 0..24 grid
      const gx = (x / size) * 24;
      const gy = (y / size) * 24;
      let isWhite = false;

      // Left chevron "<"
      const leftDist1 = Math.abs((gx - 5.5) - (12 - gy) * 0.72);
      const leftDist2 = Math.abs((gx - 5.5) - (gy - 12) * 0.72);
      if (gy >= 7.5 && gy <= 12 && gx <= 10 && leftDist1 < 1.05) isWhite = true;
      if (gy >= 12 && gy <= 16.5 && gx <= 10 && leftDist2 < 1.05) isWhite = true;

      // Right chevron ">"
      const rightDist1 = Math.abs((18.5 - gx) - (12 - gy) * 0.72);
      const rightDist2 = Math.abs((18.5 - gx) - (gy - 12) * 0.72);
      if (gy >= 7.5 && gy <= 12 && gx >= 14 && rightDist1 < 1.05) isWhite = true;
      if (gy >= 12 && gy <= 16.5 && gx >= 14 && rightDist2 < 1.05) isWhite = true;

      // Center slash "/"
      const slashDist = Math.abs((gx - 12) + (gy - 12) * 0.32);
      if (gy >= 6.8 && gy <= 17.2 && slashDist < 0.95) isWhite = true;

      if (isWhite) {
        raw[px] = 255;
        raw[px + 1] = 255;
        raw[px + 2] = 255;
        raw[px + 3] = 255;
      } else {
        raw[px] = 24;
        raw[px + 1] = 24;
        raw[px + 2] = 27;
        raw[px + 3] = 255;
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

const outDir = path.join(__dirname, '..', 'xd-plugin', 'images');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'icon_24.png'), createIconPng(24));
fs.writeFileSync(path.join(outDir, 'icon_48.png'), createIconPng(48));
console.log('[HTML to XD] Generated minimalist icons in', outDir);
