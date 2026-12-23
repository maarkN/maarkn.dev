import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Locale } from "@/i18n/config";
import { MARK } from "@/lib/brand";
import { N1_COLORS } from "@/lib/n1/colors";
import { site } from "@/lib/site";

/*
 * The Open Graph / Twitter cards (the image a link shows when it is shared).
 *
 * Every page of the site uses `siteOgImage`: N1, the site's look (the dark
 * page, the mark, the title in Anton capitals, the kicker with the page's
 * name), with the page's own words in the language of its address. The CLI
 * version keeps `terminalOgImage`, the terminal running a command, since that
 * is what its address shows.
 *
 * Satori needs static .ttf/.otf (see the LICENSE files in src/app/fonts/):
 * Anton for the title, the 500 and 650 instances of Space Grotesk for text,
 * and the 30 KB subsets of Cascadia Code for the kicker, the facts and the
 * terminal card.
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
const TITLE_FONT = "Anton";
const TEXT_FONT = "Space Grotesk";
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

/** The four faces of the site's card, read once per server process. */
function loadSiteFonts() {
  siteFonts ??= Promise.all([
    read("Anton-Regular.og.ttf"),
    read("SpaceGrotesk-Text.og.ttf"),
    read("SpaceGrotesk-Strong.og.ttf"),
    read("CascadiaCode-Bold.og.ttf"),
  ]).then(([title, text, strong, label]) => [
    { name: TITLE_FONT, data: title, weight: 400 as const, style: "normal" as const },
    { name: TEXT_FONT, data: text, weight: 500 as const, style: "normal" as const },
    // The instance is 650; Satori only takes hundreds, and nothing else is 600 or 700.
    { name: TEXT_FONT, data: strong, weight: 700 as const, style: "normal" as const },
    { name: FONT, data: label, weight: 700 as const, style: "normal" as const },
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
 * The colours of the card: N1's (src/lib/n1/colors.ts, compared with
 * src/app/n1.css by its test) and the mark's own orange.
 */
export const OG_N1 = {
  page: N1_COLORS.bar,
  text: N1_COLORS.white,
  text2: N1_COLORS.text2,
  text3: N1_COLORS.text3,
  orange: N1_COLORS.orange,
  ice: N1_COLORS.ice,
  line: N1_COLORS.line,
  brand: MARK.color,
} as const;

export type SiteOgCard = {
  locale: Locale;
  /** The address without the language, e.g. `/projects/x`; `` for the home. */
  path: string;
  /** The page, in the kicker above the title, e.g. "Projetos". */
  label: string;
  /** The largest line, in capitals. Long titles get a smaller size and wrap. */
  title: string;
  subtitle?: string;
  /** Up to two lines of facts, in the mono face. */
  lines?: string[];
  /** A dot in ice and a line above the title, e.g. the availability. */
  status?: string;
  /** Who: `Marco Filho · <job title>`, at the foot of the card. */
  byline: string;
};

const PAD = { x: 72, top: 60, bottom: 54 } as const;

/** The mark in its own orange; the repository's social preview (scripts/social-preview.tsx) draws it too. */
export function Mark({ height }: { height: number }) {
  return (
    <svg width={(height * MARK.width) / MARK.height} height={height} viewBox={MARK.viewBox}>
      <path d={MARK.path} fill={OG_N1.brand} />
    </svg>
  );
}

/** The kicker's three stripes: 24×12 parallelograms leaning like the mark (`skew(-28deg)`). */
export function Stripes() {
  const lean = 12 * Math.tan((28 * Math.PI) / 180);
  return (
    <svg width={3 * 13 + lean + 10} height={12} viewBox={`0 0 ${3 * 13 + lean + 10} 12`} style={{ marginRight: 16 }}>
      {[0, 1, 2].map((i) => (
        <path key={i} d={`M${i * 13 + lean} 0h10l${-lean} 12h-10z`} fill={OG_N1.orange} />
      ))}
    </svg>
  );
}

/** The title's size by its length: it wraps to at most three lines in the card's width. */
function titleSize(title: string): number {
  if (title.length <= 18) return 120;
  if (title.length <= 32) return 96;
  if (title.length <= 52) return 76;
  return 60;
}

/** Renders the card of a page of the site. Every `opengraph-image.tsx` of the site calls this. */
export async function siteOgImage(card: SiteOgCard): Promise<ImageResponse> {
  const fonts = await loadSiteFonts();
  const title = clamp(card.title, 90).toLocaleUpperCase(card.locale);
  const subtitle = card.subtitle ? clamp(card.subtitle, 140) : null;
  const lines = (card.lines ?? []).slice(0, 2).map((line) => clamp(line, 70));
  const label = card.label.toLocaleUpperCase(card.locale);
  // The language of the address; the page is the kicker.
  const address = `${site.domain}/${card.locale}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          position: "relative",
          padding: `${PAD.top}px ${PAD.x}px ${PAD.bottom}px`,
          background: `radial-gradient(circle at 86% 0%, rgba(255, 91, 27, 0.16), rgba(10, 11, 13, 0) 52%), ${OG_N1.page}`,
          color: OG_N1.text,
          fontFamily: TEXT_FONT,
          fontWeight: 500,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            <Mark height={34} />
            <span style={{ display: "flex", marginLeft: 16, fontSize: 30, fontWeight: 700, letterSpacing: -0.5 }}>
              {site.domain}
            </span>
          </div>
          <div style={{ display: "flex", fontFamily: FONT, fontWeight: 700, fontSize: 20, color: OG_N1.text3 }}>
            {address}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", flex: 1 }}>
          {label ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                fontFamily: FONT,
                fontWeight: 700,
                fontSize: 22,
                letterSpacing: 2,
                color: OG_N1.text,
                marginBottom: 22,
              }}
            >
              <Stripes />
              {label}
            </div>
          ) : null}
          {card.status ? (
            <div style={{ display: "flex", alignItems: "center", fontSize: 24, color: OG_N1.text2, marginBottom: 18 }}>
              <span
                style={{ display: "flex", width: 12, height: 12, borderRadius: 6, background: OG_N1.ice, marginRight: 14 }}
              />
              {card.status}
            </div>
          ) : null}
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              fontFamily: TITLE_FONT,
              fontSize: titleSize(title),
              lineHeight: 1.06,
              maxWidth: 1056,
            }}
          >
            {title}
          </div>
          {subtitle ? (
            <div style={{ display: "flex", fontSize: 27, lineHeight: 1.36, color: OG_N1.text2, marginTop: 24, maxWidth: 980 }}>
              {subtitle}
            </div>
          ) : null}
          {lines.map((line, i) => (
            <div
              key={i}
              style={{ display: "flex", fontFamily: FONT, fontWeight: 700, fontSize: 20, color: OG_N1.text3, marginTop: i ? 6 : 18 }}
            >
              {line}
            </div>
          ))}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            paddingTop: 22,
            borderTop: `1px solid ${OG_N1.line}`,
            fontSize: 23,
          }}
        >
          <div style={{ display: "flex", color: OG_N1.text2, whiteSpace: "nowrap" }}>{clamp(card.byline, 64)}</div>
          <div style={{ display: "flex", width: 120, height: 6, background: OG_N1.orange }} />
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts },
  );
}
