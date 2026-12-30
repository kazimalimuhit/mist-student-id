const zlib = require("node:zlib");

// Precomputed CRC32 table for PNG chunks
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function parseHexColor(hex) {
  const clean = hex.replace("#", "");
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

/**
 * Generates a real 240x240 PNG placeholder portrait for a fake DEMO student
 * (colored background, top amber DEMO stripe, and stylized head/shoulders silhouette).
 * Works natively in browsers and React Native <Image> with zero native dependencies.
 *
 * @param {string} hexColor e.g. "#2563EB"
 * @returns {Buffer}
 */
function generateDemoAvatarPng(hexColor) {
  const width = 240;
  const height = 240;
  const [bgR, bgG, bgB] = parseHexColor(hexColor);

  // Raw scanlines: 1 filter byte (0) + width * 3 RGB bytes per row
  const stride = width * 3 + 1;
  const raw = Buffer.alloc(stride * height);

  const cx = width / 2;
  const headCy = 104;
  const headR = 38;
  const bodyCy = 228;
  const bodyRx = 72;
  const bodyRy = 68;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * stride;
    raw[rowOffset] = 0; // filter type: None

    for (let x = 0; x < width; x++) {
      let r = bgR;
      let g = bgG;
      let b = bgB;

      // Top DEMO indicator stripe (amber)
      if (y < 24) {
        r = 245;
        g = 158;
        b = 11;
      } else {
        // Subtle radial vignette
        const dx = x - cx;
        const dyHead = y - headCy;
        const inHead = dx * dx + dyHead * dyHead <= headR * headR;

        const dyBody = y - bodyCy;
        const inBody =
          (dx * dx) / (bodyRx * bodyRx) + (dyBody * dyBody) / (bodyRy * bodyRy) <= 1;

        if (inHead || inBody) {
          // Crisp off-white silhouette
          r = 241;
          g = 245;
          b = 249;
        }
      }

      const px = rowOffset + 1 + x * 3;
      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
    }
  }

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: Truecolor (RGB)
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const idat = zlib.deflateSync(raw, { level: 6 });

  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

module.exports = { generateDemoAvatarPng };
