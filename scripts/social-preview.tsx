/**
 * The repository's social preview: the picture GitHub shows when a link to the
 * repository is shared. It is uploaded by hand, in Settings → General →
 * Social preview; this script only writes the file.
 *
 *   pnpm exec tsx scripts/social-preview.tsx   write docs/media/social-preview.png
 *
 * N1, as the share cards of the site (src/lib/og.tsx): the dark page, the mark
 * and the domain, the kicker, the name in Anton capitals as the opening of the
 * home writes it, and the car of the opening on its track (src/assets/n1/), at
 * the angle the home shows it. 1280 × 640, GitHub's size; what must be read
 * keeps 64 px or more from every edge, which a crop to 1.91:1 does not reach.
 * Drawn by the renderer of the share cards (`next/og`, resvg), so no browser
 * and no new dependency, and the same bytes every run. Nothing checks it: a
 * fork that changes the mark (src/lib/brand.ts), the name or the domain
 * (src/lib/site.ts) runs it again and uploads the new file.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { Mark, OG_N1, Stripes } from "../src/lib/og";
import { site } from "../src/lib/site";
import { techLogo } from "../src/lib/tech/logos";

const ROOT = join(import.meta.dirname, "..");
const OUT = join(ROOT, "docs", "media", "social-preview.png");

/** GitHub's recommended size, 2:1. */
const SIZE = { width: 1280, height: 640 } as const;
/** How far from every edge the text keeps. */
const SAFE = 64;
const LEFT = SAFE + 8;

/** The page and the rule of the share cards (`OG_N1`), with nothing of them left: where a fade ends. */
const CLEAR = { page: `${OG_N1.page}00`, line: `${OG_N1.line.slice(0, 7)}00` } as const;

/** What the repository is, in the words of the README. */
const KICKER = "Portfolio · Backoffice · MCP server";
const SUMMARY = "One Next.js 16 app, in English and Brazilian Portuguese.";
/** The main technologies, as a stack writes them: `techLogo` finds the logo of those that have one. */
const STACK = ["Next.js", "TypeScript", "PostgreSQL + pgvector", "GKE", "Cloudflare Tunnel"];

/**
 * The opening's lane (src/components/n1/sections/race/race.module.css): a
 * square of side `size` turned 32°, the angle of the car at rest on a wide
 * screen (src/lib/n1/motion/hero.ts), with the car two thirds of its width
 * and the track stretched under it.
 */
const LANE = { size: 528, x: 1000, y: 270, angle: 32 } as const;
/** Room around the car for its shadows: the renderer clips a filter to the image's box. */
const SHADOW_ROOM = 48;

const font = (file: string) => readFileSync(join(ROOT, "src", "app", "fonts", file));
const dataUri = (type: string, data: Buffer | string) => `data:${type};base64,${Buffer.from(data).toString("base64")}`;

/** The part of sharp's API used here. */
type SharpImage = {
  resize(width: number, height: number, options: { fit: "fill" }): SharpImage;
  extend(options: {
    top: number;
    bottom: number;
    left: number;
    right: number;
    background: { r: number; g: number; b: number; alpha: number };
  }): SharpImage;
  removeAlpha(): SharpImage;
  png(options?: { compressionLevel: number; adaptiveFiltering: boolean }): SharpImage;
  toBuffer(): Promise<Buffer>;
};

/**
 * The renderer draws PNG and JPEG, not the WebP of src/assets/n1/. sharp, an
 * optional dependency of next (its image optimizer), turns a picture into a
 * PNG of the size it is drawn at, and packs the card at the end without
 * changing a pixel. Not a dependency of the repository, so it is found
 * through next.
 */
const sharp = createRequire(createRequire(import.meta.url).resolve("next/package.json"))("sharp") as (
  input: Buffer,
) => SharpImage;

/** A picture of src/assets/n1/ at the size it is drawn, with `room` transparent pixels around it. */
async function art(file: string, width: number, height: number, room = 0): Promise<string> {
  const source = readFileSync(join(ROOT, "src", "assets", "n1", file));
  let image = sharp(source).resize(width, height, { fit: "fill" });
  if (room > 0) {
    image = image.extend({ top: room, bottom: room, left: room, right: room, background: { r: 0, g: 0, b: 0, alpha: 0 } });
  }
  return dataUri("image/png", await image.png().toBuffer());
}

/** A technology's logo in one colour, as `TechName` draws it in the colour of the text. */
function logoUri(name: string, color: string): string | null {
  const logo = techLogo(name);
  if (!logo) return null;
  const svg = readFileSync(join(ROOT, "src", "components", "tech", "logos", `${logo}.svg`), "utf8");
  return dataUri("image/svg+xml", svg.replace("<svg ", `<svg fill="${color}" `));
}

async function render(): Promise<Buffer> {
  const s = LANE.size;
  // The track where `.ground` and `.road` put it: 1.2 sides wide, 2.775 high, its top 0.8875 of a side above the lane's.
  const road = { left: -0.1 * s, top: -0.8875 * s, width: Math.round(1.2 * s), height: Math.round(2.775 * s) };
  const [track, car] = await Promise.all([
    art("tarmac-960.webp", road.width, road.height),
    art("top-960.webp", (s * 2) / 3, s, SHADOW_ROOM),
  ]);
  const [first, ...rest] = site.name.toLocaleUpperCase("en").split(" ");

  const image = new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          background: OG_N1.page,
          color: OG_N1.text,
          fontFamily: "Space Grotesk",
          fontWeight: 500,
        }}
      >
        <div
          style={{
            display: "flex",
            position: "absolute",
            left: LANE.x - s / 2,
            top: LANE.y - s / 2,
            width: s,
            height: s,
            transform: `rotate(${LANE.angle}deg)`,
          }}
        >
          {/* The track, faded at its sides as `.ground` is. */}
          {/* eslint-disable-next-line @next/next/no-img-element -- Satori draws an <img>, not the browser */}
          <img
            src={track}
            width={road.width}
            height={road.height}
            alt=""
            style={{
              position: "absolute",
              left: road.left,
              top: road.top,
              maskImage: "linear-gradient(90deg, transparent 0%, black 27%, black 94%, transparent 100%)",
            }}
          />
          {/* The car on the track, with the opening's shadows (`.car`), in a box `SHADOW_ROOM` larger on every side. */}
          {/* eslint-disable-next-line @next/next/no-img-element -- Satori draws an <img>, not the browser */}
          <img
            src={car}
            width={(s * 2) / 3 + 2 * SHADOW_ROOM}
            height={s + 2 * SHADOW_ROOM}
            alt=""
            style={{
              position: "absolute",
              left: s / 6 - SHADOW_ROOM,
              top: -SHADOW_ROOM,
              filter: "drop-shadow(-4px 11px 5px #030304b0) drop-shadow(-17px 17px 14px #030304bf)",
            }}
          />
        </div>
        {/* The page over the left of the track, where the text is, as the opening's shade. */}
        <div
          style={{
            display: "flex",
            position: "absolute",
            inset: 0,
            background: `linear-gradient(90deg, ${OG_N1.page} 0%, ${OG_N1.page} 34%, ${CLEAR.page} 62%)`,
          }}
        />

        <div style={{ display: "flex", alignItems: "center", position: "absolute", left: LEFT, top: SAFE }}>
          <Mark height={34} />
          <span style={{ display: "flex", marginLeft: 16, fontSize: 30, fontWeight: 700, letterSpacing: -0.5 }}>
            {site.domain}
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", position: "absolute", left: LEFT, top: 146 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              fontFamily: "Cascadia Code",
              fontWeight: 700,
              fontSize: 20,
              letterSpacing: 2,
              marginBottom: 18,
            }}
          >
            <Stripes />
            {KICKER.toLocaleUpperCase("en")}
          </div>
          {/* The name as the opening writes it: the first word, then the rest and an orange full stop. */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontFamily: "Anton",
              fontSize: 120,
              lineHeight: 1.03,
              letterSpacing: -3,
              marginLeft: -2,
            }}
          >
            <span style={{ display: "flex" }}>{first}</span>
            <span style={{ display: "flex" }}>
              {rest.join(" ")}
              <span style={{ color: OG_N1.orange }}>.</span>
            </span>
          </div>
          <div style={{ display: "flex", fontSize: 26, color: OG_N1.text2, marginTop: 18 }}>{SUMMARY}</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", position: "absolute", left: LEFT, right: LEFT, bottom: SAFE }}>
          {/* The foot's rule, fading where the track begins. */}
          <div
            style={{
              display: "flex",
              height: 1,
              background: `linear-gradient(90deg, ${OG_N1.line} 0%, ${OG_N1.line} 50%, ${CLEAR.line} 78%)`,
            }}
          />
          <div style={{ display: "flex", alignItems: "center", paddingTop: 20, fontSize: 21, color: OG_N1.text3 }}>
            {STACK.map((tech, i) => {
              const logo = logoUri(tech, OG_N1.text3);
              return (
                <span key={tech} style={{ display: "flex", alignItems: "center", marginLeft: i ? 26 : 0 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- Satori draws an <img>, not the browser */}
                  {logo ? <img src={logo} width={20} height={20} alt="" style={{ marginRight: 9 }} /> : null}
                  {tech}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    ),
    {
      ...SIZE,
      fonts: [
        { name: "Anton", data: font("Anton-Regular.og.ttf"), weight: 400, style: "normal" },
        { name: "Space Grotesk", data: font("SpaceGrotesk-Text.og.ttf"), weight: 500, style: "normal" },
        // The instance is 650; Satori only takes hundreds.
        { name: "Space Grotesk", data: font("SpaceGrotesk-Strong.og.ttf"), weight: 700, style: "normal" },
        { name: "Cascadia Code", data: font("CascadiaCode-Bold.og.ttf"), weight: 700, style: "normal" },
      ],
    },
  );
  // The card is opaque: without the alpha channel and with a filter per row,
  // the same pixels take about a fifth less than resvg's PNG.
  return sharp(Buffer.from(await image.arrayBuffer()))
    .removeAlpha()
    .png({ compressionLevel: 9, adaptiveFiltering: true })
    .toBuffer();
}

async function main() {
  const png = await render();
  writeFileSync(OUT, png);
  console.log(`social preview: wrote docs/media/social-preview.png (${SIZE.width}×${SIZE.height}, ${png.length} bytes)`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
