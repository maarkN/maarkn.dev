import { N1_COLORS } from "./n1/colors";

/**
 * The brand's mark, N1: one filled shape on a 76×32 grid, in its own orange
 * (`#ff5919`, the colour of the mark's file, not the site's `--orange`). The
 * top of the site and of the backoffice draw it (`Mark` in
 * src/components/site/icons.tsx), and so do the share cards (src/lib/og.tsx),
 * the icons of the site (`scripts/favicons.tsx`, which writes public/favicon/
 * from `iconSvg`) and the repository's social preview
 * (`scripts/social-preview.tsx`, which writes docs/media/social-preview.png).
 * A fork changes the mark here, runs both scripts and uploads the preview
 * again in the repository's settings.
 */
export const MARK = {
  viewBox: "0 0 76 32",
  width: 76,
  height: 32,
  path: "M0 29 15.5 3H29v11L36 3h14L34 29H23V16l-8 13zM48 29 57.5 13.5 46 18 50.5 10 64 3H76L60 29Z",
  color: "#ff5919",
  /** Where the shape ends inside the grid: it spans the width, and 3 to 29 in height. */
  extent: { x: 0, y: 3, width: 76, height: 26 },
} as const;

/**
 * The icons are one picture wherever they show (a browser tab or a home screen
 * knows nothing of the page): the mark on the dark plate of the prototype's
 * icon, which reads on a light tab bar and on a dark one.
 */
export const ICON_COLORS = {
  plate: "#090a0b",
  mark: MARK.color,
} as const;

/**
 * The colour of the splash and of the browser's bar, for an installed site
 * (src/app/manifest.ts) and every page of it (the boot script): the top of N1.
 */
export const APP_COLOR = N1_COLORS.bar;

export type IconShape = {
  /** Corner radius of the plate, in a 32-unit box; 0 fills the square (home screens round it themselves). */
  radius: number;
  /** How much of the box's width the mark takes, 0–1. A maskable icon keeps it inside the safe circle. */
  scale: number;
};

/** The tab's icon: the prototype's, an 84-unit plate with rx 16 and the mark 76 wide. */
export const TAB_ICON: IconShape = { radius: 6, scale: 0.905 };
/** Home screens (Apple's touch icon, Android's maskable one): full bleed, mark inside the safe zone. */
export const HOME_ICON: IconShape = { radius: 0, scale: 0.72 };

/** The icon as an SVG document, 32 units square, the mark centred on the plate. */
export function iconSvg({ radius, scale }: IconShape): string {
  const k = (32 * scale) / MARK.width;
  const x = (32 - MARK.width * k) / 2;
  const y = (32 - MARK.height * k) / 2;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">`,
    `<rect width="32" height="32"${radius ? ` rx="${radius}"` : ""} fill="${ICON_COLORS.plate}"/>`,
    `<path fill="${ICON_COLORS.mark}" transform="translate(${round(x)} ${round(y)}) scale(${round(k)})" d="${MARK.path}"/>`,
    `</svg>`,
    "",
  ].join("\n");
}

const round = (value: number) => Math.round(value * 1000) / 1000;
