import fs from 'node:fs';
import path from 'node:path';

/**
 * Pure-JS GIF89a encoder with nearest-neighbor scaling and LZW compression.
 */
function encodeLzw(indices, minCodeSize) {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;

  const bytes = [];
  let bitBuffer = 0;
  let bitCount = 0;

  const emit = (code, width) => {
    bitBuffer |= code << bitCount;
    bitCount += width;
    while (bitCount >= 8) {
      bytes.push(bitBuffer & 0xff);
      bitBuffer >>>= 8;
      bitCount -= 8;
    }
  };

  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  let dict = new Map();

  emit(clearCode, codeSize);
  let prefix = indices[0];

  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 8) | k;
    const hit = dict.get(key);
    if (hit !== undefined) {
      prefix = hit;
    } else {
      emit(prefix, codeSize);
      if (nextCode < 4096) {
        dict.set(key, nextCode);
        nextCode += 1;
        if (nextCode > 1 << codeSize && codeSize < 12) {
          codeSize += 1;
        }
      } else {
        emit(clearCode, codeSize);
        dict = new Map();
        codeSize = minCodeSize + 1;
        nextCode = eoiCode + 1;
      }
      prefix = k;
    }
  }

  emit(prefix, codeSize);
  emit(eoiCode, codeSize);
  if (bitCount > 0) {
    bytes.push(bitBuffer & 0xff);
  }

  // Split into <= 255 byte sub-blocks
  const out = [minCodeSize];
  for (let i = 0; i < bytes.length; i += 255) {
    const chunk = bytes.slice(i, i + 255);
    out.push(chunk.length, ...chunk);
  }
  out.push(0x00);
  return Buffer.from(out);
}

function encodeGif({ width, height, palette, frames, delayCs = 12, transparentIndex = -1, loopCount = 0 }) {
  let tableBits = 2;
  while (1 << tableBits < palette.length && tableBits < 8) {
    tableBits += 1;
  }
  const tableSize = 1 << tableBits;
  const minCodeSize = Math.max(2, tableBits);

  const chunks = [];
  const pushU16 = (val) => Buffer.from([val & 0xff, (val >> 8) & 0xff]);

  // Header
  chunks.push(Buffer.from('GIF89a', 'ascii'));

  // Logical Screen Descriptor
  const packed = 0x80 | ((tableBits - 1) << 4) | (tableBits - 1);
  chunks.push(Buffer.concat([
    pushU16(width),
    pushU16(height),
    Buffer.from([packed, 0x00, 0x00]),
  ]));

  // Global Color Table
  const gct = Buffer.alloc(tableSize * 3);
  for (let i = 0; i < palette.length; i++) {
    const [r, g, b] = palette[i];
    gct[i * 3] = r;
    gct[i * 3 + 1] = g;
    gct[i * 3 + 2] = b;
  }
  chunks.push(gct);

  // NETSCAPE2.0 looping extension
  chunks.push(Buffer.from([
    0x21, 0xff, 0x0b,
    0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30,
    0x03, 0x01, loopCount & 0xff, (loopCount >> 8) & 0xff,
    0x00,
  ]));

  const hasTrans = transparentIndex >= 0;
  const gcePacked = hasTrans ? 0x09 : 0x04;
  const transByte = hasTrans ? transparentIndex : 0x00;

  for (const frame of frames) {
    // Graphic Control Extension
    chunks.push(Buffer.concat([
      Buffer.from([0x21, 0xf9, 0x04, gcePacked]),
      pushU16(delayCs),
      Buffer.from([transByte, 0x00]),
    ]));

    // Image Descriptor
    chunks.push(Buffer.concat([
      Buffer.from([0x2c, 0x00, 0x00, 0x00, 0x00]),
      pushU16(width),
      pushU16(height),
      Buffer.from([0x00]),
    ]));

    chunks.push(encodeLzw(frame, minCodeSize));
  }

  chunks.push(Buffer.from([0x3b]));
  return Buffer.concat(chunks);
}

class PixelCanvas {
  constructor(width, height, colorNames, bgName = 'bg') {
    this.w = width;
    this.h = height;
    this.colorMap = new Map(Object.entries(colorNames));
    this.bg = this.colorMap.get(bgName) ?? 0;
    this.grid = new Uint8Array(width * height).fill(this.bg);
  }

  px(x, y, colorName) {
    const xi = Math.round(x);
    const yi = Math.round(y);
    if (xi < 0 || yi < 0 || xi >= this.w || yi >= this.h) return;
    const idx = this.colorMap.get(colorName);
    if (idx === undefined) return;
    this.grid[yi * this.w + xi] = idx;
  }

  rect(x, y, w, h, colorName) {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        this.px(x + dx, y + dy, colorName);
      }
    }
  }

  hline(x, y, len, colorName) {
    this.rect(x, y, len, 1, colorName);
  }

  vline(x, y, len, colorName) {
    this.rect(x, y, 1, len, colorName);
  }

  scale(factor) {
    if (factor <= 1) return this.grid;
    const out = new Uint8Array(this.w * factor * this.h * factor);
    const sw = this.w * factor;
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const c = this.grid[y * this.w + x];
        for (let sy = 0; sy < factor; sy++) {
          const rowOffset = (y * factor + sy) * sw + x * factor;
          for (let sx = 0; sx < factor; sx++) {
            out[rowOffset + sx] = c;
          }
        }
      }
    }
    return out;
  }
}

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function buildPalette(hexTable) {
  const names = {};
  const palette = [];
  Object.entries(hexTable).forEach(([key, hex], idx) => {
    names[key] = idx;
    palette.push(hexToRgb(hex));
  });
  return { names, palette };
}

/**
 * 16x16 logical pixel (64x64px) custom hooded Pixel Developer mascot.
 */
function buildPixelDevGif() {
  const { names, palette } = buildPalette({
    trans: '#000000',
    outline: '#090d12',
    hood: '#1d2d44',
    hoodHi: '#2c4263',
    skin: '#f3c6a5',
    eye: '#16202a',
    laptop: '#475569',
    laptopDark: '#233244',
    teal: '#2dd4bf',
    tealBright: '#99f6e4',
    amber: '#f59e0b',
    desk: '#16202c',
  });

  const frames = [];
  const totalFrames = 8;

  for (let f = 0; f < totalFrames; f++) {
    const c = new PixelCanvas(16, 16, names, 'trans');
    const bob = f === 2 || f === 3 || f === 6 || f === 7 ? 1 : 0;
    const leftHandDown = f % 2 === 0;

    // Hoodie silhouette & head
    c.rect(5, 2 + bob, 6, 6, 'hood');
    c.hline(6, 1 + bob, 4, 'hood');
    c.hline(6, 2 + bob, 4, 'hoodHi');
    c.vline(4, 3 + bob, 4, 'hood');
    c.vline(11, 3 + bob, 4, 'hood');

    // Face inside hood
    c.rect(6, 4 + bob, 4, 3, 'skin');
    c.px(6, 5 + bob, 'eye');
    c.px(9, 5 + bob, 'eye');

    // Shoulders / hoodie torso
    c.rect(3, 8 + bob, 10, 4, 'hood');
    c.hline(4, 8 + bob, 8, 'hoodHi');
    c.px(7, 9 + bob, 'teal'); // hoodie drawstring / badge accent
    c.px(8, 9 + bob, 'teal');

    // Desk line
    c.hline(1, 13, 14, 'desk');
    c.hline(1, 14, 14, 'outline');

    // Laptop base & screen (back-facing or angled front-facing glowing screen)
    c.rect(4, 11, 8, 2, 'laptop');
    c.rect(5, 8, 6, 3, 'laptopDark');
    const screenColor = f % 4 === 0 ? 'tealBright' : 'teal';
    c.rect(6, 9, 4, 2, screenColor);
    // Tiny blinking logo / code dot on laptop lid
    c.px(7 + (f % 2), 9, f % 2 === 0 ? 'amber' : 'tealBright');

    // Typing hands alternating on keyboard
    c.px(5, leftHandDown ? 12 : 11, 'skin');
    c.px(10, leftHandDown ? 11 : 12, 'skin');

    // Floating tiny amber spark / status pixel above monitor on beats
    if (f === 1 || f === 5) {
      c.px(12, 4, 'amber');
    } else if (f === 2 || f === 6) {
      c.px(13, 3, 'tealBright');
    }

    frames.push(c.scale(4));
  }

  return encodeGif({
    width: 64,
    height: 64,
    palette,
    frames,
    delayCs: 14,
    transparentIndex: names.trans,
    loopCount: 0,
  });
}

/**
 * 215x56 logical pixel (860x224px) Late-Night Mechatronics Workbench banner.
 */
function buildWorkbenchBannerGif() {
  const { names, palette } = buildPalette({
    bg: '#0b0f14',
    wall: '#0f161f',
    wallHi: '#15202d',
    border: '#233244',
    sky: '#060a0f',
    skyGlow: '#0d1b2a',
    city: '#121d2b',
    star: '#cbd5e1',
    rain: '#38bdf8',
    desk: '#16202c',
    deskTop: '#1e2c3c',
    deskShadow: '#0d131b',
    mat: '#0e3336',
    matGrid: '#155054',
    metalDark: '#334155',
    metal: '#64748b',
    metalHi: '#94a3b8',
    tealDark: '#0f766e',
    teal: '#2dd4bf',
    tealBright: '#99f6e4',
    amberDark: '#b45309',
    amber: '#f59e0b',
    amberBright: '#fde68a',
    coral: '#f43f5e',
    purple: '#a78bfa',
    mug: '#cbd5e1',
    coffee: '#78350f',
    steam: '#8b9bb0',
  });

  const W = 215;
  const H = 56;
  const frames = [];
  const totalFrames = 16;

  // Predefined stars & rain drops inside window (x: 8..50, y: 6..34)
  const stars = [
    [12, 9], [19, 12], [28, 8], [37, 11], [44, 8], [23, 15], [47, 14],
  ];
  const rainDrops = [
    [11, 7], [17, 13], [24, 9], [31, 15], [39, 8], [46, 12], [15, 21], [29, 23], [42, 19],
  ];

  for (let f = 0; f < totalFrames; f++) {
    const c = new PixelCanvas(W, H, names, 'bg');

    // Wall background & subtle panel lines
    c.rect(1, 1, W - 2, 43, 'wall');
    for (let x = 20; x < W - 2; x += 24) {
      c.vline(x, 1, 43, 'bg');
    }
    c.hline(1, 14, W - 2, 'wallHi');

    // ─── 1. NIGHT WINDOW WITH CITY SKYLINE & RAIN (x: 7..52, y: 5..36) ───
    c.rect(7, 5, 45, 31, 'border');
    c.rect(9, 7, 41, 27, 'sky');
    c.rect(9, 22, 41, 12, 'skyGlow');

    // Twinkling stars
    stars.forEach(([sx, sy], idx) => {
      const bright = (f + idx * 3) % 8 < 5;
      c.px(sx, sy, bright ? 'star' : 'metalDark');
    });

    // Crescent moon
    c.rect(43, 9, 3, 3, 'amberBright');
    c.px(44, 10, 'sky');

    // Manila skyline silhouettes
    c.rect(10, 26, 6, 8, 'city');
    c.rect(17, 23, 7, 11, 'city');
    c.rect(25, 27, 5, 7, 'city');
    c.rect(31, 21, 8, 13, 'city');
    c.rect(40, 25, 9, 9, 'city');
    // Lit tiny skyline windows
    c.px(12, 28, 'amber');
    c.px(19, 25, 'teal');
    c.px(21, 28, 'amber');
    c.px(33, 24, 'teal');
    c.px(36, 27, 'amber');
    c.px(43, 27, 'teal');
    c.px(46, 29, 'amber');

    // Animated falling rain streaks
    rainDrops.forEach(([rx, ry], idx) => {
      const yPos = 7 + ((ry - 7 + f * 2 + idx) % 24);
      const xPos = 9 + ((rx - 9 + Math.floor(f / 2)) % 39);
      c.px(xPos, yPos, 'rain');
      if (yPos + 1 < 33) c.px(xPos, yPos + 1, 'tealDark');
    });

    // Window mullion & sill
    c.vline(29, 7, 27, 'border');
    c.hline(6, 36, 47, 'metalDark');

    // ─── 2. DESKTOP 3D PRINTER / BAMBU-STYLE GANTRY (x: 59..94, y: 15..43) ───
    c.rect(59, 15, 35, 28, 'metalDark');
    c.rect(61, 17, 31, 24, 'bg');
    // Top crossbar & gantry rails
    c.hline(60, 16, 33, 'metal');
    c.hline(61, 19, 31, 'metalHi');
    // Heated build plate
    c.hline(64, 39, 25, 'metal');
    c.hline(64, 40, 25, 'amberDark');
    // Growing teal 3D print object
    c.rect(71, 34, 11, 5, 'tealDark');
    c.rect(72, 32, 9, 2, 'teal');
    // Animated printhead gliding back & forth
    const headCycle = f < 8 ? f : 15 - f; // 0..7..0
    const headX = 67 + headCycle * 2;
    c.hline(62, 26, 29, 'metalDark'); // X gantry bar
    c.rect(headX, 24, 5, 5, 'metalHi');
    c.rect(headX + 1, 25, 3, 2, 'teal');
    // Hotend nozzle & glowing spark
    c.px(headX + 2, 29, 'amber');
    c.px(headX + 2, 30, f % 2 === 0 ? 'amberBright' : 'tealBright');
    // Printer status LED
    c.px(91, 16, f % 4 < 2 ? 'teal' : 'amber');
    // Filament spool mounted above printer
    c.rect(70, 9, 13, 6, 'metalDark');
    c.rect(72, 10, 9, 4, 'tealDark');
    c.hline(73, 11, 7, 'teal');

    // ─── 3. CODING MONITOR + KEYBOARD + MOUSE (x: 101..152, y: 13..43) ───
    // Monitor stand
    c.rect(123, 38, 7, 5, 'metalDark');
    c.hline(119, 42, 15, 'metal');
    // Monitor bezel & screen
    c.rect(102, 13, 49, 26, 'metalDark');
    c.rect(103, 14, 47, 24, 'border');
    c.rect(104, 15, 45, 22, 'sky');
    // IDE sidebar
    c.rect(104, 15, 8, 22, 'wall');
    c.hline(106, 18, 4, 'metal');
    c.hline(106, 21, 5, 'teal');
    c.hline(106, 24, 3, 'metal');
    c.hline(106, 27, 4, 'amber');

    // Animated scrolling syntax-highlighted code lines
    const codeSpecs = [
      { color: 'purple', len: 12 },
      { color: 'teal', len: 20 },
      { color: 'rain', len: 16 },
      { color: 'amber', len: 24 },
      { color: 'tealBright', len: 14 },
      { color: 'metalHi', len: 22 },
      { color: 'coral', len: 10 },
      { color: 'teal', len: 18 },
    ];
    const scrollOffset = Math.floor(f / 2);
    for (let row = 0; row < 6; row++) {
      const spec = codeSpecs[(row + scrollOffset) % codeSpecs.length];
      const yLine = 17 + row * 3;
      const indent = row % 3 === 1 ? 4 : row % 3 === 2 ? 7 : 0;
      c.hline(115 + indent, yLine, Math.min(spec.len, 32 - indent), spec.color);
    }
    // Blinking cursor on active line
    if (f % 4 < 2) {
      c.rect(134, 29, 2, 2, 'tealBright');
    }

    // Subtle monitor glow reflected on desk
    c.hline(107, 43, 39, 'tealDark');

    // Mechanical keyboard & mouse
    c.rect(111, 44, 29, 3, 'metalDark');
    for (let kx = 112; kx <= 138; kx += 2) {
      c.px(kx, 45, kx === 120 + (f % 8) ? 'teal' : 'metalHi');
    }
    c.rect(143, 44, 5, 3, 'metal');
    c.px(145, 44, 'teal');

    // ─── 4. BREADBOARD + ESP32 + OLED WAVEFORM (x: 158..188, y: 26..43) ───
    // Blueprint cutting mat under electronics
    c.rect(156, 43, 34, 6, 'mat');
    for (let mx = 158; mx < 189; mx += 4) {
      c.px(mx, 45, 'matGrid');
      c.px(mx, 47, 'matGrid');
    }

    // Mini OLED module on stand (top-right of electronics zone)
    c.rect(160, 26, 15, 10, 'metalDark');
    c.rect(161, 27, 13, 8, 'sky');
    // Animated oscilloscope waveform on OLED
    for (let wx = 0; wx < 11; wx++) {
      const wy = Math.round(Math.sin((wx + f) * 0.7) * 2);
      c.px(162 + wx, 31 + wy, 'tealBright');
    }

    // ESP32 board & breadboard
    c.rect(158, 38, 16, 6, 'deskTop');
    c.rect(160, 39, 10, 4, 'metalDark'); // ESP32 PCB
    c.hline(161, 39, 8, 'amber'); // gold header pins
    c.hline(161, 42, 8, 'amber');
    // Jumper wires
    c.px(172, 39, 'coral');
    c.px(173, 38, 'coral');
    c.px(174, 39, 'teal');
    c.px(175, 38, 'teal');
    // Breadboard + alternating blinking LEDs
    c.rect(176, 39, 12, 5, 'metalHi');
    c.hline(177, 41, 10, 'metal');
    c.px(178, 38, f % 6 < 3 ? 'tealBright' : 'tealDark');
    c.px(182, 38, (f + 2) % 6 < 3 ? 'amberBright' : 'amberDark');
    c.px(186, 38, (f + 4) % 6 < 3 ? 'coral' : 'metalDark');

    // ─── 5. PEGBOARD & DESK LAMP & COFFEE MUG (x: 185..212, y: 5..43) ───
    // Wall pegboard on right
    c.rect(160, 6, 30, 15, 'wallHi');
    c.rect(161, 7, 28, 13, 'bg');
    for (let py = 9; py <= 17; py += 4) {
      for (let px = 164; px <= 186; px += 4) {
        c.px(px, py, 'border');
      }
    }
    // Tiny hanging caliper & wrench on pegboard
    c.vline(167, 8, 8, 'metalHi');
    c.hline(167, 10, 4, 'metalHi');
    c.vline(178, 9, 7, 'amber');
    c.hline(177, 9, 3, 'amber');

    // Desk lamp arching from far right
    c.rect(203, 41, 6, 2, 'metal');
    c.vline(206, 20, 21, 'metal');
    c.hline(195, 19, 12, 'metal');
    c.rect(192, 19, 6, 3, 'amberDark');
    c.hline(193, 22, 4, 'amberBright'); // bulb glow
    // Subtle warm lamp cone dots
    c.px(194, 24, 'amber');
    c.px(195, 27, 'amberDark');

    // Coffee mug with rising pixel steam
    c.rect(193, 37, 7, 6, 'mug');
    c.vline(200, 38, 4, 'metalHi'); // handle
    c.px(201, 39, 'metalHi');
    c.hline(194, 37, 5, 'coffee');
    // Rising steam wisps
    const steamPhase = f % 4;
    c.px(195, 35 - steamPhase, 'steam');
    c.px(197, 34 - ((steamPhase + 2) % 4), 'steam');

    // ─── 6. WORKBENCH DESK SURFACE (y: 43..54) ───
    c.hline(1, 43, W - 2, 'deskTop');
    c.rect(1, 44, W - 2, 11, 'desk');
    c.hline(1, 50, W - 2, 'deskShadow');
    // Re-draw keyboard/mouse & mat cleanly on top of desk surface
    c.rect(111, 44, 29, 3, 'metalDark');
    for (let kx = 112; kx <= 138; kx += 2) {
      c.px(kx, 45, kx === 120 + (f % 8) ? 'teal' : 'metalHi');
    }
    c.rect(143, 44, 5, 3, 'metal');
    c.px(145, 44, 'teal');

    c.rect(156, 43, 34, 6, 'mat');
    for (let mx = 158; mx < 189; mx += 4) {
      c.px(mx, 45, 'matGrid');
      c.px(mx, 47, 'matGrid');
    }
    // Re-draw bottom of ESP32/breadboard resting on mat
    c.rect(158, 42, 16, 2, 'deskTop');
    c.hline(161, 42, 8, 'amber');
    c.rect(176, 42, 12, 2, 'metalHi');

    // Subtle desk drawer handles
    c.hline(25, 52, 10, 'metal');
    c.hline(75, 52, 10, 'metal');
    c.hline(170, 52, 10, 'metal');

    // Outer 1px Blueprint frame & teal corner ticks
    c.hline(0, 0, W, 'border');
    c.hline(0, H - 1, W, 'border');
    c.vline(0, 0, H, 'border');
    c.vline(W - 1, 0, H, 'border');
    // Corner fiducials
    c.hline(0, 0, 5, 'teal'); c.vline(0, 0, 5, 'teal');
    c.hline(W - 5, 0, 5, 'teal'); c.vline(W - 1, 0, 5, 'teal');
    c.hline(0, H - 1, 5, 'teal'); c.vline(0, H - 5, 5, 'teal');
    c.hline(W - 5, H - 1, 5, 'teal'); c.vline(W - 1, H - 5, 5, 'teal');

    frames.push(c.scale(4));
  }

  return encodeGif({
    width: W * 4,
    height: H * 4,
    palette,
    frames,
    delayCs: 12,
    transparentIndex: -1,
    loopCount: 0,
  });
}

export function generatePixelGifs(assetsDir) {
  fs.mkdirSync(assetsDir, { recursive: true });
  const devGif = buildPixelDevGif();
  fs.writeFileSync(path.join(assetsDir, 'pixel-dev.gif'), devGif);

  const bannerPath = path.join(assetsDir, 'banner-workbench.gif');
  let bannerBytes = 0;
  if (fs.existsSync(bannerPath)) {
    bannerBytes = fs.statSync(bannerPath).size;
  } else {
    const bannerGif = buildWorkbenchBannerGif();
    fs.writeFileSync(bannerPath, bannerGif);
    bannerBytes = bannerGif.length;
  }

  return {
    devBytes: devGif.length,
    bannerBytes,
  };
}
