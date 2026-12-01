/**
 * The icons of the site, written from the mark in src/lib/brand.ts.
 *
 *   pnpm exec tsx scripts/favicons.tsx           write public/favicon/ and src/app/favicon.ico
 *   pnpm exec tsx scripts/favicons.tsx --check   exit 1 when a file is not what the mark makes
 *
 * The SVG is the source; the PNGs are drawn from it by the same renderer as
 * the share cards (`next/og`, resvg), so no browser and no new dependency.
 * The ICO holds the 16, 32 and 48 px PNGs, as every browser since 2010 reads.
 * `src/lib/brand.test.ts` runs the check in `pnpm test`.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { HOME_ICON, TAB_ICON, iconSvg, type IconShape } from "../src/lib/brand";

const ROOT = join(import.meta.dirname, "..");
const DIR = join(ROOT, "public", "favicon");

/** Every file, and what it is drawn from. */
export const ICON_FILES: { file: string; shape: IconShape; size?: number }[] = [
  { file: "favicon.svg", shape: TAB_ICON },
  { file: "favicon-16x16.png", shape: TAB_ICON, size: 16 },
  { file: "favicon-32x32.png", shape: TAB_ICON, size: 32 },
  { file: "apple-touch-icon.png", shape: HOME_ICON, size: 180 },
  { file: "android-chrome-192x192.png", shape: TAB_ICON, size: 192 },
  { file: "android-chrome-512x512.png", shape: TAB_ICON, size: 512 },
  { file: "maskable-512x512.png", shape: HOME_ICON, size: 512 },
];

const ICO_SIZES = [16, 32, 48];

async function png(shape: IconShape, size: number): Promise<Buffer> {
  const src = `data:image/svg+xml;base64,${Buffer.from(iconSvg(shape)).toString("base64")}`;
  const image = new ImageResponse(
    (
      // eslint-disable-next-line @next/next/no-img-element -- Satori draws an <img>, not the browser
      <img src={src} width={size} height={size} alt="" />
    ),
    { width: size, height: size },
  );
  return Buffer.from(await image.arrayBuffer());
}

/** An ICO whose entries are PNGs: a 6-byte header, 16 bytes per entry, then the images. */
function ico(images: { size: number; data: Buffer }[]): Buffer {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // icon
  header.writeUInt16LE(images.length, 4);
  let offset = 6 + 16 * images.length;
  const entries = images.map(({ size, data }) => {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size % 256, 0); // 256 is written as 0
    entry.writeUInt8(size % 256, 1);
    entry.writeUInt8(0, 2); // no palette
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += data.length;
    return entry;
  });
  return Buffer.concat([header, ...entries, ...images.map(({ data }) => data)]);
}

/** What each file should hold, by its path from the root of the repository. */
export async function iconOutputs(): Promise<Map<string, Buffer>> {
  const out = new Map<string, Buffer>();
  for (const { file, shape, size } of ICON_FILES) {
    out.set(join("public", "favicon", file), size ? await png(shape, size) : Buffer.from(iconSvg(shape)));
  }
  const favicon = ico(await Promise.all(ICO_SIZES.map(async (size) => ({ size, data: await png(TAB_ICON, size) }))));
  out.set(join("public", "favicon", "favicon.ico"), favicon);
  // Next serves this one at /favicon.ico, the address crawlers and old browsers ask for.
  out.set(join("src", "app", "favicon.ico"), favicon);
  return out;
}

/** The files that differ from what the mark makes. */
export async function staleIcons(): Promise<string[]> {
  const stale: string[] = [];
  for (const [path, data] of await iconOutputs()) {
    let current: Buffer | null = null;
    try {
      current = readFileSync(join(ROOT, path));
    } catch {
      /* missing */
    }
    if (!current || !current.equals(data)) stale.push(path);
  }
  return stale;
}

async function main() {
  if (process.argv.includes("--check")) {
    const stale = await staleIcons();
    if (stale.length) {
      console.error(`favicons: out of date, run "pnpm exec tsx scripts/favicons.tsx":\n  ${stale.join("\n  ")}`);
      process.exit(1);
    }
    console.log(`favicons: ${ICON_FILES.length + 2} files match the mark`);
    return;
  }
  for (const [path, data] of await iconOutputs()) writeFileSync(join(ROOT, path), data);
  console.log(`favicons: wrote ${DIR} and src/app/favicon.ico`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
