/**
 * UI-003: the "Line M" logo sources (§8.7), the rendered platform PNGs and the app.json wiring.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const BRAND = __dirname;
const ASSETS = resolve(__dirname, "..");
const MOBILE = resolve(__dirname, "../..");

const svg = (name: string) => readFileSync(join(BRAND, name), "utf8");

const M_GRAD_STOPS = ['stop-color="#6366F1"', 'stop-color="#8B5CF6"', 'stop-color="#22D3EE"'];
const BG_GRAD_STOPS = ['stop-color="#0B1020"', 'stop-color="#1A1F3D"'];
const SHADOW =
  '<filter id="logo-shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="18" stdDeviation="22" flood-color="#000000" flood-opacity="0.45"/></filter>';
const FULL_M = 'd="M290 720 V340 L512 560 L734 340 V720"';
const FULL_DOT = '<circle id="logo-dot" cx="734" cy="340" r="56" fill="#22D3EE"/>';
const FG_M = 'd="M345.5 668 V383 L512 548 L678.5 383 V668"';
const FG_DOT = '<circle id="logo-dot" cx="678.5" cy="383" r="42" fill="#22D3EE"/>';

/** The opening tags of the drawn elements, in document order (defs content excluded). */
function drawnElements(text: string): string[] {
  const body = text.replace(/<defs>[\s\S]*?<\/defs>/, "");
  return [...body.matchAll(/<(rect|path|circle)\b[^>]*>/g)].map((m) => m[1]);
}

describe("brand SVG sources (§8.7)", () => {
  it("logo-full.svg: navy tile, gradient M with shadow, cyan dot", () => {
    const t = svg("logo-full.svg");
    expect(t).toContain('viewBox="0 0 1024 1024"');
    expect(t).toContain('<linearGradient id="logo-bg-grad" x1="0" y1="0" x2="1" y2="1">');
    expect(t).toContain('<linearGradient id="logo-m-grad" x1="0" y1="0" x2="1" y2="0">');
    for (const s of [...BG_GRAD_STOPS, ...M_GRAD_STOPS]) expect(t).toContain(s);
    expect(t).toContain(SHADOW);
    expect(t).toMatch(/<rect id="logo-bg" x="0" y="0" width="1024" height="1024" fill="url\(#logo-bg-grad\)"\/>/);
    expect(t).not.toMatch(/<rect[^>]*\brx=/);
    expect(t).toContain(
      `<path id="logo-m" ${FULL_M} fill="none" stroke="url(#logo-m-grad)" stroke-width="112" stroke-linecap="round" stroke-linejoin="round" filter="url(#logo-shadow)"/>`,
    );
    expect(t).toContain(FULL_DOT);
    expect(t.indexOf("<defs>")).toBeLessThan(t.indexOf("<rect"));
    expect(drawnElements(t)).toEqual(["rect", "path", "circle"]);
  });

  it("logo-foreground.svg: transparent, M and dot scaled 0.75, same gradient and filter", () => {
    const t = svg("logo-foreground.svg");
    expect(t).toContain('viewBox="0 0 1024 1024"');
    for (const s of M_GRAD_STOPS) expect(t).toContain(s);
    expect(t).toContain(SHADOW);
    expect(t).toContain(
      `<path id="logo-m" ${FG_M} fill="none" stroke="url(#logo-m-grad)" stroke-width="84" stroke-linecap="round" stroke-linejoin="round" filter="url(#logo-shadow)"/>`,
    );
    expect(t).toContain(FG_DOT);
    expect(t).not.toContain("transform");
    expect(drawnElements(t)).toEqual(["path", "circle"]);
  });

  it("logo-monochrome.svg: the scaled path only, white, no gradient, filter or dot", () => {
    const t = svg("logo-monochrome.svg");
    expect(t).toContain(`${FG_M} fill="none" stroke="#FFFFFF" stroke-width="84"`);
    expect(t).not.toMatch(/Gradient|filter|logo-dot|<circle|transform/);
    expect(drawnElements(t)).toEqual(["path"]);
  });

  it("logo-small.svg: 48 viewBox, rounded tile, no filter", () => {
    const t = svg("logo-small.svg");
    expect(t).toContain('viewBox="0 0 48 48"');
    for (const s of [...BG_GRAD_STOPS, ...M_GRAD_STOPS]) expect(t).toContain(s);
    expect(t).toContain('<rect x="0" y="0" width="48" height="48" rx="10" fill="url(#logo-bg-grad)" id="logo-bg"/>');
    expect(t).toContain(
      '<path id="logo-m" d="M13.5 34 V16 L24 26.5 L34.5 16 V34" fill="none" stroke="url(#logo-m-grad)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>',
    );
    expect(t).toContain('<circle id="logo-dot" cx="34.5" cy="16" r="3" fill="#22D3EE"/>');
    expect(t).not.toContain("filter");
    expect(drawnElements(t)).toEqual(["rect", "path", "circle"]);
  });

  it("splash.svg: the full M and dot on transparent, cropped viewBox", () => {
    const t = svg("splash.svg");
    expect(t).toContain('viewBox="212 230 600 600"');
    for (const s of M_GRAD_STOPS) expect(t).toContain(s);
    expect(t).toContain(SHADOW);
    expect(t).toContain(FULL_M);
    expect(t).toContain('stroke-width="112"');
    expect(t).toContain(FULL_DOT);
    expect(drawnElements(t)).toEqual(["path", "circle"]);
  });
});

/** Every painted point's farthest distance from (512, 512): path vertices + half stroke, circles + r. */
function farthestPaint(text: string): number {
  let max = 0;
  const dist = (x: number, y: number) => Math.hypot(x - 512, y - 512);
  for (const m of text.matchAll(/<path\b[^>]*>/g)) {
    const tag = m[0];
    const d = /\bd="([^"]+)"/.exec(tag)![1];
    const half = Number(/stroke-width="([\d.]+)"/.exec(tag)?.[1] ?? 0) / 2;
    let x = 0;
    let y = 0;
    for (const [, cmd, args] of d.matchAll(/([MLHV])\s*([^MLHV]*)/g)) {
      const n = args.trim().split(/[\s,]+/).map(Number);
      if (cmd === "M" || cmd === "L") [x, y] = n;
      else if (cmd === "H") x = n[0];
      else y = n[0];
      max = Math.max(max, dist(x, y) + half);
    }
  }
  for (const m of text.matchAll(/<circle\b[^>]*>/g)) {
    const num = (a: string) => Number(new RegExp(`\\b${a}="([\\d.]+)"`).exec(m[0])![1]);
    max = Math.max(max, dist(num("cx"), num("cy")) + num("r"));
  }
  return max;
}

describe("Android adaptive safe zone", () => {
  const SAFE = (66 / 108) * (1024 / 2); // 312.9

  it.each(["logo-foreground.svg", "logo-monochrome.svg"])("%s stays within 313 px of the centre", (name) => {
    const far = farthestPaint(svg(name));
    expect(Math.floor(far * 10) / 10).toBe(270.1); // the bottom-left cap of the M (270.16)
    expect(far).toBeLessThan(SAFE);
    expect(far).toBeLessThan(313);
  });
});

function ihdr(file: string): { width: number; height: number; colourType: number } {
  const b = readFileSync(join(ASSETS, file));
  expect(b.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  expect(b.subarray(12, 16).toString("ascii")).toBe("IHDR");
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20), colourType: b[25] };
}

const PNGS: [string, number, number | null, string][] = [
  ["icon.png", 1024, 2, "7165a53c"],
  ["android-icon-foreground.png", 1024, 6, "3a9e5016"],
  ["android-icon-background.png", 1024, 2, "5ffefc5b"],
  ["android-icon-monochrome.png", 1024, 6, "77484ebd"],
  ["favicon.png", 48, null, "408bd746"],
  ["splash-icon.png", 1024, 6, "03d6f6b6"],
];

describe("rendered PNGs", () => {
  it("assets/ holds exactly the six platform PNGs", () => {
    expect(readdirSync(ASSETS).filter((f) => f.endsWith(".png")).sort()).toEqual(PNGS.map(([f]) => f).sort());
  });

  it.each(PNGS)("%s is %d px square with the right colour type", (file, size, colourType) => {
    const h = ihdr(file);
    expect(h.width).toBe(size);
    expect(h.height).toBe(size);
    if (colourType !== null) expect(h.colourType).toBe(colourType);
  });

  it.each(PNGS)("%s is not the Expo placeholder", (file, _size, _type, placeholder) => {
    const hash = execFileSync("git", ["hash-object", join(ASSETS, file)], { encoding: "utf8" }).trim();
    expect(hash).toMatch(/^[0-9a-f]{40}$/);
    expect(hash.startsWith(placeholder)).toBe(false);
  });
});

describe("web favicon", () => {
  it("public/favicon.png is the rendered favicon and public/index.html links it as a PNG", () => {
    expect(readFileSync(join(MOBILE, "public/favicon.png")).equals(readFileSync(join(ASSETS, "favicon.png")))).toBe(true);
    const html = readFileSync(join(MOBILE, "public/index.html"), "utf8");
    expect(html).toContain('<link rel="icon" type="image/png" sizes="48x48" href="/favicon.png" />');
    expect(html).toContain('<div id="root"></div>');
  });
});

describe("app.json", () => {
  const appJson = JSON.parse(readFileSync(join(MOBILE, "app.json"), "utf8"));
  const expo = appJson.expo;

  it("wires the icon, adaptive icon, favicon and splash to the rendered PNGs", () => {
    expect(expo.icon).toBe("./assets/icon.png");
    expect(expo.android.adaptiveIcon).toEqual({
      backgroundColor: "#0B1020",
      foregroundImage: "./assets/android-icon-foreground.png",
      backgroundImage: "./assets/android-icon-background.png",
      monochromeImage: "./assets/android-icon-monochrome.png",
    });
    expect(expo.web.favicon).toBe("./assets/favicon.png");
    expect(expo.plugins).toContainEqual([
      "expo-splash-screen",
      {
        image: "./assets/splash-icon.png",
        imageWidth: 200,
        resizeMode: "contain",
        backgroundColor: "#0B1020",
        dark: { backgroundColor: "#0B1020" },
      },
    ]);
  });

  it("every .png path in app.json exists", () => {
    const paths: string[] = [];
    const walk = (v: unknown) => {
      if (typeof v === "string" && v.endsWith(".png")) paths.push(v);
      else if (v && typeof v === "object") Object.values(v).forEach(walk);
    };
    walk(appJson);
    expect(paths.length).toBeGreaterThanOrEqual(6);
    for (const p of paths) expect(existsSync(join(MOBILE, p))).toBe(true);
  });
});
