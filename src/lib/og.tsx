import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Locale } from "@/i18n/config";
import { MARK } from "@/lib/brand";
import { buildFrame, toPath } from "@/lib/frame/frame";
import { site } from "@/lib/site";

/*
 * The Open Graph / Twitter cards (the image a link shows when it is shared).
 *
 * Every page of the site uses `siteOgImage`: the brand and the hologram frame
 * of the site, in the soft dark theme (`dusk`), with the page's own words in
 * the language of its address. The CLI version keeps `terminalOgImage`, the
 * terminal running a command, since that is what its address shows.
 *
 * Satori needs .ttf/.otf, so the faces are static instances made from the
 * site's variable fonts (see the LICENSE files in src/app/fonts/): Hubot Sans
 * at width 108 and weight 560 for titles, Mona Sans at 400 for text, and the
 * 30 KB subsets of Cascadia Code for labels and for the terminal card.
 */

export const OG_SIZE = { width: 1200, height: 630 } as const;
export const OG_CONTENT_TYPE = "image/png";

const PALETTE = {
  bg: "#282A36",
  bgDim: "#21222C",
  line: "#363949",
  comment: "#8F93A0",
  fg: "#F6F6F4",
  cyan: "#97E1F1",
  green: "#62E884",
  purple: "#BF9EEE",
  yellow: "#E7EE98",
} as const;

const FONT = "Cascadia Code";
const TITLE_FONT = "Hubot Sans";
const TEXT_FONT = "Mona Sans";
const FONT_DIR = join(process.cwd(), "src/app/fonts");

type Fonts = NonNullable<ConstructorParameters<typeof ImageResponse>[1]>["fonts"];

let terminalFonts: Promise<Fonts> | null = null;
let siteFonts: Promise<Fonts> | null = null;

const read = (file: string) => readFile(join(FONT_DIR, file));

/** Regular + Bold of Cascadia Code, read once per server process. */
function loadFonts() {
  terminalFonts ??= Promise.all([read("CascadiaCode-Regular.og.ttf"), read("CascadiaCode-Bold.og.ttf")]).then(
    ([regular, bold]) => [
      { name: FONT, data: regular, weight: 400 as const, style: "normal" as const },
      { name: FONT, data: bold, weight: 700 as const, style: "normal" as const },
    ],
  );
  return terminalFonts;
}

/** The three faces of the site's card, read once per server process. */
function loadSiteFonts() {
  siteFonts ??= Promise.all([
    read("HubotSans-Title.og.ttf"),
    read("MonaSans-Regular.og.ttf"),
    read("CascadiaCode-Regular.og.ttf"),
  ]).then(([title, text, label]) => [
    // The instance is 560; Satori only takes hundreds, and nothing else is 600.
    { name: TITLE_FONT, data: title, weight: 600 as const, style: "normal" as const },
    { name: TEXT_FONT, data: text, weight: 400 as const, style: "normal" as const },
    { name: FONT, data: label, weight: 400 as const, style: "normal" as const },
  ]);
  return siteFonts;
}

export type OgCard = {
  locale: Locale;
  /** Location shown in the bar, e.g. `~` or `~/projects/<slug>`. */
  path: string;
  /** Command echoed after the prompt, e.g. `whoami`. */
  command: string;
  /** First output line, bold and large. Long titles wrap onto two lines. */
  title: string;
  /** Second output line, in purple. */
  subtitle?: string;
  /** Up to three dim lines below the subtitle. */
  lines?: string[];
  /** Green `●` status line, e.g. availability. */
  status?: string;
};

const clamp = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;

function Ps1() {
  return (
    <span style={{ display: "flex" }}>
      <span style={{ color: PALETTE.green }}>{site.nick}@dev</span>
      <span style={{ color: PALETTE.fg }}>:</span>
      <span style={{ color: PALETTE.purple }}>~</span>
      <span style={{ color: PALETTE.fg }}>$&nbsp;</span>
    </span>
  );
}

/** The CLI version's card: the terminal running `card.command`. */
export async function terminalOgImage(card: OgCard): Promise<ImageResponse> {
  const fonts = await loadFonts();
  const lang = card.locale === "pt-BR" ? "pt" : "en";
  const title = clamp(card.title, 96);
  const subtitle = card.subtitle ? clamp(card.subtitle, 110) : null;
  const lines = (card.lines ?? []).slice(0, 3).map((line) => clamp(line, 120));

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background: PALETTE.bg,
          color: PALETTE.fg,
          fontFamily: FONT,
          fontSize: 28,
        }}
      >
        {/* status bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            height: 64,
            background: PALETTE.bgDim,
            borderBottom: `2px solid ${PALETTE.line}`,
            fontSize: 26,
            paddingRight: 32,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              height: "100%",
              padding: "0 28px",
              background: PALETTE.purple,
              color: PALETTE.bg,
              fontWeight: 700,
            }}
          >
            {site.nick}@dev
          </div>
          <div style={{ display: "flex", padding: "0 28px", color: PALETTE.comment, flex: 1 }}>
            {card.path}
          </div>
          <div style={{ display: "flex", color: PALETTE.comment }}>
            lang&nbsp;<span style={{ color: PALETTE.cyan }}>{lang}</span>
          </div>
          <div style={{ display: "flex", color: PALETTE.yellow, paddingLeft: 28 }}>--:--</div>
        </div>

        {/* screen */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            padding: "44px 64px 40px",
            lineHeight: 1.4,
          }}
        >
          <div style={{ display: "flex" }}>
            <Ps1 />
            <span>{card.command}</span>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              flex: 1,
              justifyContent: "center",
              paddingBottom: 12,
            }}
          >
            <div
              style={{
                display: "flex",
                fontSize: title.length > 48 ? 44 : 56,
                fontWeight: 700,
                lineHeight: 1.2,
                marginBottom: subtitle || lines.length ? 20 : 0,
              }}
            >
              {title}
            </div>
            {subtitle ? (
              <div style={{ display: "flex", color: PALETTE.purple, fontSize: 32, marginBottom: 14 }}>
                {subtitle}
              </div>
            ) : null}
            {lines.map((line, i) => (
              <div key={i} style={{ display: "flex", color: PALETTE.comment, fontSize: 27 }}>
                {line}
              </div>
            ))}
            {card.status ? (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  color: PALETTE.green,
                  fontSize: 27,
                  marginTop: 10,
                }}
              >
                <span
                  style={{
                    display: "flex",
                    width: 12,
                    height: 12,
                    borderRadius: 6,
                    background: PALETTE.green,
                    marginRight: 14,
                  }}
                />
                {card.status}
              </div>
            ) : null}
          </div>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center" }}>
              <Ps1 />
              <span
                style={{
                  display: "flex",
                  width: 16,
                  height: 32,
                  background: PALETTE.fg,
                }}
              />
            </div>
            <div style={{ display: "flex", color: PALETTE.comment, fontSize: 24 }}>{site.domain}</div>
          </div>
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts },
  );
}

/* ── the site's card ─────────────────────────────────────────────────────── */

/**
 * The `dusk` theme (docs/design/fundamentos.md). Copies of the tokens of
 * site.css, which only exist in a browser; og.test.ts compares them.
 */
export const DUSK = {
  bg: "#27303b",
  bg2: "#2e3946",
  ink: "#e8eef4",
  ink2: "#b3c0ce",
  ink3: "#a0afc0",
  beam: "#8ed6f0",
  ok: "#93dcae",
} as const;

export type SiteOgCard = {
  locale: Locale;
  /** The address without the language, e.g. `/projects/x`; `` for the home. Shapes the frame. */
  path: string;
  /** The page, shown at the top right like a section's tag, e.g. "Projetos". */
  label: string;
  /** The largest line. Long titles get a smaller size. */
  title: string;
  subtitle?: string;
  /** Up to two lines of facts, in the label face. */
  lines?: string[];
  /** A green dot and a line above the title, e.g. the availability. */
  status?: string;
  /** Who: `Marco Filho · <job title>`, at the foot of the card. */
  byline: string;
};

const CARD = { x: 56, y: 52, width: 1088, height: 526 } as const;
/** The frame is drawn at half size and doubled: a card's cuts, at the scale of this image. */
const FRAME_SCALE = 2;

function Mark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox={MARK.viewBox} fill="none" strokeWidth={2.2}>
      {MARK.outer.map((d) => (
        <path key={d} d={d} stroke={DUSK.ink} />
      ))}
      <path d={MARK.inner} stroke={DUSK.beam} />
    </svg>
  );
}

/** The frame of a card, the same polygon the site draws (src/lib/frame). */
function CardFrame({ seed }: { seed: string }) {
  const width = CARD.width / FRAME_SCALE;
  const height = CARD.height / FRAME_SCALE;
  const frame = buildFrame({ width, height, seed, kind: "panel" });
  if (!frame) return null;
  return (
    <svg
      width={CARD.width}
      height={CARD.height}
      viewBox={`0 0 ${width} ${height}`}
      style={{ position: "absolute", left: CARD.x, top: CARD.y }}
    >
      <path d={`${toPath([frame.outline])}Z`} fill={DUSK.bg2} fillOpacity={0.72} />
      <path d={toPath(frame.outer)} fill="none" stroke={DUSK.beam} strokeOpacity={0.16} strokeWidth={3.6} />
      <path d={toPath(frame.outer)} fill="none" stroke={DUSK.beam} strokeWidth={1.5} />
      <path d={toPath(frame.inner)} fill="none" stroke={DUSK.beam} strokeOpacity={0.45} strokeWidth={1} />
    </svg>
  );
}

/** Renders the card of a page of the site. Every `opengraph-image.tsx` of the site calls this. */
export async function siteOgImage(card: SiteOgCard): Promise<ImageResponse> {
  const fonts = await loadSiteFonts();
  const title = clamp(card.title, 90);
  const subtitle = card.subtitle ? clamp(card.subtitle, 150) : null;
  const lines = (card.lines ?? []).slice(0, 2).map((line) => clamp(line, 70));
  // The language of the address; the page is the label at the top.
  const address = `${site.domain}/${card.locale}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          background: `radial-gradient(circle at 88% 8%, rgba(142, 214, 240, 0.16), rgba(39, 48, 59, 0) 46%), ${DUSK.bg}`,
          color: DUSK.ink,
          fontFamily: TEXT_FONT,
        }}
      >
        <CardFrame seed={card.path || "/"} />
        <div
          style={{
            position: "absolute",
            left: CARD.x,
            top: CARD.y,
            width: CARD.width,
            height: CARD.height,
            display: "flex",
            flexDirection: "column",
            padding: "44px 64px 40px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center" }}>
              <Mark size={40} />
              <span style={{ display: "flex", marginLeft: 14, fontSize: 30 }}>
                <span style={{ fontFamily: TITLE_FONT, fontWeight: 600 }}>{site.nick}</span>
                <span style={{ color: DUSK.ink2 }}>.{site.domain.split(".").pop()}</span>
              </span>
            </div>
            <div style={{ display: "flex", fontFamily: FONT, fontSize: 24, color: DUSK.beam }}>{card.label}</div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", flex: 1 }}>
            {card.status ? (
              <div style={{ display: "flex", alignItems: "center", fontSize: 26, color: DUSK.ink2, marginBottom: 18 }}>
                <span
                  style={{
                    display: "flex",
                    width: 14,
                    height: 14,
                    borderRadius: 7,
                    background: DUSK.ok,
                    marginRight: 14,
                  }}
                />
                {card.status}
              </div>
            ) : null}
            <div
              style={{
                display: "flex",
                fontFamily: TITLE_FONT,
                fontWeight: 600,
                fontSize: title.length > 42 ? 54 : 68,
                lineHeight: 1.08,
                letterSpacing: -1,
              }}
            >
              {title}
            </div>
            {subtitle ? (
              <div style={{ display: "flex", fontSize: 28, lineHeight: 1.4, color: DUSK.ink2, marginTop: 20 }}>
                {subtitle}
              </div>
            ) : null}
            {lines.map((line, i) => (
              <div
                key={i}
                style={{ display: "flex", fontFamily: FONT, fontSize: 22, color: DUSK.ink3, marginTop: i ? 6 : 18 }}
              >
                {line}
              </div>
            ))}
          </div>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 23 }}>
            <div style={{ display: "flex", color: DUSK.ink2, whiteSpace: "nowrap" }}>{clamp(card.byline, 60)}</div>
            <div style={{ display: "flex", fontFamily: FONT, fontSize: 21, color: DUSK.ink3, whiteSpace: "nowrap" }}>
              {address}
            </div>
          </div>
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts },
  );
}
