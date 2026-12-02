// Renders the "Line M" logo sources in assets/brand/*.svg to the platform PNGs in assets/,
// overwriting them in place (PRD playful redesign §8.7), plus public/favicon.png for web. Run with `npm run icons -w apps/mobile`.
// Output is deterministic: the same SVGs always give byte-identical PNGs.
import { Resvg } from "@resvg/resvg-js";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const ASSETS = join(dirname(fileURLToPath(import.meta.url)), "..", "assets");
const PUBLIC = join(ASSETS, "..", "public");
const NAVY = [0x0b, 0x10, 0x20];

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** Encodes 8-bit RGB (channels 3, colour type 2) or RGBA (channels 4, colour type 6) pixels. */
function encodePng(width, height, channels, pixels) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = channels === 3 ? 2 : 6;
  const stride = width * channels;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** Renders an SVG at `size` px wide. `pixels` are premultiplied RGBA, equal to straight RGBA where opaque. */
function render(name, size) {
  const svg = readFileSync(join(ASSETS, "brand", name), "utf8");
  return new Resvg(svg, { fitTo: { mode: "width", value: size }, font: { loadSystemFonts: false } }).render();
}

function dropAlpha(rgba) {
  const rgb = Buffer.alloc((rgba.length / 4) * 3);
  for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) {
    if (rgba[i + 3] !== 255) throw new Error("an opaque (RGB) output has a transparent pixel");
    rgb[j] = rgba[i];
    rgb[j + 1] = rgba[i + 1];
    rgb[j + 2] = rgba[i + 2];
  }
  return rgb;
}

function write(file, png, dir = ASSETS) {
  writeFileSync(join(dir, file), png);
  console.log(`wrote ${relative(join(ASSETS, ".."), join(dir, file))} (${png.length} bytes)`);
}

/** resvg's own encoder writes 8-bit RGBA (colour type 6) with straight alpha. */
const rgbaPng = (name, size) => Buffer.from(render(name, size).asPng());

const full = render("logo-full.svg", 1024);
write("icon.png", encodePng(full.width, full.height, 3, dropAlpha(Buffer.from(full.pixels))));
write("android-icon-foreground.png", rgbaPng("logo-foreground.svg", 1024));
const bg = Buffer.alloc(1024 * 1024 * 3);
for (let i = 0; i < bg.length; i += 3) bg.set(NAVY, i);
write("android-icon-background.png", encodePng(1024, 1024, 3, bg));
write("android-icon-monochrome.png", rgbaPng("logo-monochrome.svg", 1024));
write("splash-icon.png", rgbaPng("splash.svg", 1024));
const favicon = rgbaPng("logo-small.svg", 48);
write("favicon.png", favicon);
// Served as-is on web and linked from public/index.html (Expo itself only emits a generated favicon.ico).
write("favicon.png", favicon, PUBLIC);
