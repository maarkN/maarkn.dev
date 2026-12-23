/**
 * The images of N1 (docs/design/fundamentos.md, "N1"): reads the originals,
 * cuts the studio black around the car and the helmet, and writes AVIF and
 * WebP at fixed widths into src/assets/n1/, with the typed list of what it
 * wrote in src/lib/n1/images.ts. The result is committed; run it again only
 * when an original changes.
 *
 *   pnpm exec tsx scripts/n1-images.ts --from <folder with the originals>
 *
 * Needs `dwebp`, `cwebp` (libwebp), `avifenc` (libavif) and `ffmpeg` on the
 * PATH. Widths: 640, 960, 1440 and 1920, never above the original, and the
 * original's own width when it is well past the largest of those.
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cutStudioBlack } from "../src/lib/n1/cut";

const OUT = join(process.cwd(), "src", "assets", "n1");
const MANIFEST = join(process.cwd(), "src", "lib", "n1", "images.ts");

export const WIDTHS = [640, 960, 1440, 1920] as const;
/** The original's width enters when it is at least this much wider than the largest fixed width below it. */
const ORIGINAL_STEP = 1.15;

type Kind = "art" | "photo" | "icon";

type Source = {
  name: string;
  file: string;
  kind: Kind;
  /** Cut the black that touches the edges (the prototype's `cutStudio`). */
  cut?: boolean;
  /**
   * Fixed widths instead of WIDTHS: an icon's, for its sizes on screen at 1x
   * and 2x, or art that a phone needs at other widths: the car of the
   * opening is about 245 px wide there, so 500 covers a density of 2 and 760
   * one of 3 (src/lib/n1/scenes/race.ts, `CAR_SIZES`).
   */
  widths?: number[];
  /** What it is, for whoever reads the manifest. */
  note: string;
};

export const SOURCES: Source[] = [
  { name: "top", file: "top.webp", kind: "art", cut: true, widths: [500, 640, 760, 960], note: "The car seen from above, on the track of the opening" },
  { name: "tarmac", file: "tarmac.webp", kind: "art", note: "The track under the car" },
  { name: "racer", file: "racer.webp", kind: "art", cut: true, note: "The car in the wind tunnel, Stack" },
  { name: "helmet", file: "helmet.webp", kind: "art", cut: true, note: "The helmet, About me" },
  { name: "cockpit", file: "cockpit.webp", kind: "art", note: "F1 cockpit, the first scene of the flight" },
  { name: "flightdeck", file: "flightdeck.webp", kind: "art", note: "Airliner flight deck, the flight" },
  { name: "intercom", file: "intercom.webp", kind: "art", note: "The cabin intercom, the flight" },
  { name: "cabin", file: "cabin.webp", kind: "art", note: "The cabin, the flight" },
  { name: "hangar", file: "hangar.webp", kind: "art", note: "The hangar, Contact" },
  { name: "phones", file: "phones.webp", kind: "art", note: "The phone's wallpaper, Projects" },
  { name: "pilot", file: "pilot.jpg", kind: "photo", note: "Marco's photo, About me" },
  { name: "app-rh", file: "rh.png", kind: "icon", widths: [128, 256], note: "Remote Harness app icon, on the phone" },
  { name: "app-dg", file: "dg.png", kind: "icon", widths: [128, 256], note: "Dermagenix app icon, on the phone" },
  { name: "app-dx", file: "dx.png", kind: "icon", widths: [128, 256], note: "DoctorX app icon, on the phone" },
  { name: "agent", file: "agent.png", kind: "icon", widths: [144], note: "The agent's avatar, in the Remote Harness demo" },
];

/** Copied as they are: drawings. */
export const VECTORS = [{ name: "doctorx", file: "doctorx.svg", note: "DoctorX wordmark, in its demo" }];

/** The widths written for an original `width` pixels wide. */
export function widthsFor(width: number, fixed: readonly number[] = WIDTHS): number[] {
  const below = fixed.filter((w) => w <= width);
  const largest = below.at(-1) ?? 0;
  if (!below.length || width >= largest * ORIGINAL_STEP) return [...below.filter((w) => w < width), width];
  return below;
}

const QUALITY: Record<Kind, { webp: string[]; avif: string[] }> = {
  art: { webp: ["-q", "78"], avif: ["-q", "56", "--qalpha", "90", "--yuv", "420"] },
  photo: { webp: ["-q", "82"], avif: ["-q", "62", "--yuv", "420"] },
  icon: { webp: ["-q", "90"], avif: ["-q", "76", "--qalpha", "95", "--yuv", "444"] },
};

function run(tool: string, args: string[]) {
  execFileSync(tool, args, { stdio: ["ignore", "ignore", "pipe"] });
}

type Raster = { width: number; height: number; rgba: Uint8Array };

/** PAM (P7) with RGB_ALPHA, as dwebp and ffmpeg write it. */
function readPam(path: string): Raster {
  const bytes = readFileSync(path);
  const end = bytes.indexOf("ENDHDR\n");
  const header = bytes.subarray(0, end).toString();
  const field = (name: string) => Number(new RegExp(`${name} (\\d+)`).exec(header)?.[1]);
  if (field("DEPTH") !== 4) throw new Error(`${path}: expected RGBA`);
  return { width: field("WIDTH"), height: field("HEIGHT"), rgba: new Uint8Array(bytes.subarray(end + 7)) };
}

function writePam(path: string, { width, height, rgba }: Raster) {
  const header = `P7\nWIDTH ${width}\nHEIGHT ${height}\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n`;
  writeFileSync(path, Buffer.concat([Buffer.from(header), Buffer.from(rgba)]));
}

/** Decodes with the library the browser uses for WebP, and ffmpeg for the rest. */
function decode(file: string, work: string): Raster {
  const pam = join(work, "decoded.pam");
  if (file.endsWith(".webp")) run("dwebp", [file, "-pam", "-o", pam]);
  else run("ffmpeg", ["-v", "error", "-y", "-i", file, "-pix_fmt", "rgba", "-c:v", "pam", "-f", "image2", pam]);
  return readPam(pam);
}

const hasAlpha = ({ rgba }: Raster) => rgba.some((value, i) => i % 4 === 3 && value < 255);

type Written = { name: string; width: number; height: number; alpha: boolean; widths: number[]; note: string };

function build(source: Source, from: string, work: string): Written {
  const raster = decode(join(from, source.file), work);
  if (source.cut) cutStudioBlack(raster.rgba, raster.width, raster.height);
  const alpha = hasAlpha(raster);
  const full = join(work, "full.pam");
  writePam(full, raster);
  const widths = source.widths?.filter((w) => w <= raster.width) ?? widthsFor(raster.width);
  for (const width of widths) {
    const height = Math.round((raster.height * width) / raster.width);
    const png = join(work, `${source.name}-${width}.png`);
    const scale = width === raster.width ? [] : ["-vf", `scale=${width}:${height}:flags=lanczos+accurate_rnd+full_chroma_int`];
    run("ffmpeg", ["-v", "error", "-y", "-i", full, ...scale, "-pix_fmt", alpha ? "rgba" : "rgb24", png]);
    const base = join(OUT, `${source.name}-${width}`);
    const quality = QUALITY[source.kind];
    run("cwebp", ["-quiet", ...quality.webp, "-m", "6", "-sharp_yuv", "-mt", "-metadata", "none", ...(alpha ? ["-alpha_q", "100"] : []), png, "-o", `${base}.webp`]);
    run("avifenc", ["-s", "4", "-j", "all", "-d", "8", ...quality.avif, png, `${base}.avif`]);
  }
  return { name: source.name, width: raster.width, height: raster.height, alpha, widths, note: source.note };
}

function svgSize(path: string) {
  const svg = readFileSync(path, "utf8");
  const box = /viewBox="([\d.\s-]+)"/.exec(svg)?.[1].trim().split(/\s+/).map(Number);
  if (!box) throw new Error(`${path}: no viewBox`);
  return { width: box[2], height: box[3] };
}

const camel = (name: string) => name.replace(/-(\w)/g, (_, c: string) => c.toUpperCase());

function manifest(images: Written[], vectors: { name: string; width: number; height: number; note: string }[]): string {
  const imports: string[] = [];
  const entries = images.map((image) => {
    const variants = image.widths.map((width) => {
      const id = `${camel(image.name)}${width}`;
      imports.push(`import ${id}Avif from "@/assets/n1/${image.name}-${width}.avif";`);
      imports.push(`import ${id}Webp from "@/assets/n1/${image.name}-${width}.webp";`);
      return `      { width: ${width}, avif: ${id}Avif, webp: ${id}Webp },`;
    });
    return [
      `  /** ${image.note}. */`,
      `  ${JSON.stringify(image.name)}: {`,
      `    width: ${image.width},`,
      `    height: ${image.height},`,
      `    alpha: ${image.alpha},`,
      `    variants: [`,
      ...variants,
      `    ],`,
      `  },`,
    ].join("\n");
  });
  const vectorEntries = vectors.map((vector) => {
    const id = `${camel(vector.name)}Svg`;
    imports.push(`import ${id} from "@/assets/n1/${vector.name}.svg";`);
    return `  /** ${vector.note}. */\n  ${JSON.stringify(vector.name)}: { width: ${vector.width}, height: ${vector.height}, src: ${id} },`;
  });
  return `/*
 * Written by scripts/n1-images.ts: do not edit by hand. The images of N1,
 * one entry per original, with the size of the original and, per width, the
 * AVIF and the WebP the bundler publishes with a hash in /_next/static/media/.
 *
 * Read on the server only (<N1Image>, src/components/n1/image/): each import
 * carries a small blurred preview, which a client component would ship in its
 * JavaScript. A client component gets the addresses it needs through props.
 */
import type { StaticImageData } from "next/image";
${imports.join("\n")}

export type N1ImageVariant = { width: number; avif: StaticImageData; webp: StaticImageData };
export type N1ImageEntry = { width: number; height: number; alpha: boolean; variants: readonly N1ImageVariant[] };

export const N1_IMAGES = {
${entries.join("\n")}
} as const satisfies Record<string, N1ImageEntry>;

export type N1ImageName = keyof typeof N1_IMAGES;

export const N1_VECTORS = {
${vectorEntries.join("\n")}
} as const satisfies Record<string, { width: number; height: number; src: StaticImageData }>;
`;
}

function main() {
  const at = process.argv.indexOf("--from");
  const from = at > 0 ? process.argv[at + 1] : undefined;
  if (!from) {
    console.error("usage: pnpm exec tsx scripts/n1-images.ts --from <folder with the originals>");
    process.exit(2);
  }
  for (const tool of ["dwebp", "cwebp", "avifenc", "ffmpeg"]) {
    try {
      execFileSync("sh", ["-c", `command -v ${tool}`], { stdio: "ignore" });
    } catch {
      console.error(`n1-images: ${tool} is not on the PATH`);
      process.exit(2);
    }
  }
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const work = mkdtempSync(join(tmpdir(), "n1-images-"));
  try {
    const images = SOURCES.map((source) => {
      const written = build(source, from, work);
      console.log(`${source.name}: ${written.width}×${written.height}${written.alpha ? ", alpha" : ""} → ${written.widths.join(", ")}`);
      return written;
    });
    const vectors = VECTORS.map((vector) => {
      copyFileSync(join(from, vector.file), join(OUT, `${vector.name}.svg`));
      return { ...vector, ...svgSize(join(from, vector.file)) };
    });
    writeFileSync(MANIFEST, manifest(images, vectors));
    const total = readdirSync(OUT).reduce((sum, file) => sum + readFileSync(join(OUT, file)).length, 0);
    console.log(`n1-images: ${readdirSync(OUT).length} files, ${(total / 1024).toFixed(0)} KB, and ${MANIFEST}`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1]?.endsWith("n1-images.ts")) main();
