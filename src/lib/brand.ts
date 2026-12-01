import { SITE_THEME_SWATCH } from "./site-theme";

/**
 * The brand's mark: an M drawn twice, as a hologram is, on a 30×30 grid. The
 * top of the site draws it (`Mark` in src/components/site/icons.tsx), and so
 * do the share card (src/lib/og.tsx) and the icons of the site
 * (`scripts/favicons.tsx`, which writes public/favicon/ from `iconSvg`). A fork
 * changes the mark here and runs that script.
 */
export const MARK = {
  viewBox: "0 0 30 30",
  /** In the colour of the text. */
  outer: ["M2 27V10l7-7 6 6 6-6 7 7v13", "M28 26.5v1.5"],
  /** In the colour of the beam. */
  inner: "M8 27V15l7 7 7-7v8",
} as const;

/**
 * The icons are one picture for every theme (a browser tab or a home screen
 * does not know the theme): the mark in the colours of the soft dark theme,
 * `dusk`, on its page colour, which reads on a light tab bar and on a dark one.
 */
export const ICON_COLORS = {
  plate: SITE_THEME_SWATCH.dusk[1],
  outer: "#e8eef4",
  inner: SITE_THEME_SWATCH.dusk[0],
} as const;

export type IconShape = {
  /** Corner radius of the plate, in a 32-unit box; 0 fills the square (home screens round it themselves). */
  radius: number;
  /** How much of the box the mark takes, 0–1. A maskable icon keeps it inside the safe circle. */
  scale: number;
};

/** The tab's icon. */
export const TAB_ICON: IconShape = { radius: 7, scale: 0.8 };
/** Home screens (Apple's touch icon, Android's maskable one): full bleed, mark inside the safe zone. */
export const HOME_ICON: IconShape = { radius: 0, scale: 0.6 };

/** The icon as an SVG document, 32 units square. */
export function iconSvg({ radius, scale }: IconShape): string {
  const size = 30 * scale;
  const offset = (32 - size) / 2;
  const transform = `translate(${round(offset)} ${round(offset)}) scale(${round(scale)})`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">`,
    `<rect width="32" height="32"${radius ? ` rx="${radius}"` : ""} fill="${ICON_COLORS.plate}"/>`,
    `<g fill="none" stroke-width="3" transform="${transform}">`,
    ...MARK.outer.map((d) => `<path d="${d}" stroke="${ICON_COLORS.outer}"/>`),
    `<path d="${MARK.inner}" stroke="${ICON_COLORS.inner}"/>`,
    `</g>`,
    `</svg>`,
    "",
  ].join("\n");
}

const round = (value: number) => Math.round(value * 1000) / 1000;
