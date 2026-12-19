import clsx from "clsx";
import type { CSSProperties } from "react";
import {
  Album,
  AudioWaveform,
  Building2,
  Coins,
  Droplet,
  FingerprintPattern,
  Globe,
  HandCoins,
  Landmark,
  Leaf,
  MapPinPlus,
  Package,
  Pill,
  Radar,
  ReceiptText,
  ScanFace,
  SquareTerminal,
  Store,
  Tractor,
  type LucideIcon,
} from "lucide-react";
import styles from "./projects.module.css";

/**
 * The glyph of each project of the seed, on its plate. A project created in
 * the backoffice has none until it gets one here, and shows its monogram. The
 * three with a real app icon show it instead (`art`, from art.ts).
 */
export const PROJECT_ICONS: Record<string, LucideIcon> = {
  "remote-harness": SquareTerminal,
  "go-v2-fiscal-backend": ReceiptText,
  "dermatology-ai-platform": Droplet,
  "medical-shift-marketplace": MapPinPlus,
  "drug-leaflet-platform": Pill,
  "voip-platform": AudioWaveform,
  "municipalities-chatbot": Landmark,
  "miami-real-estate-assistant": Building2,
  "maarkn-dev": Globe,
  "jobradar-ai": Radar,
  "cloudscraper-go": FingerprintPattern,
  "museum-institutional-site": Coins,
  "agritech-field-sales-platform": Tractor,
  "carbon-credit-platform": Leaf,
  "betting-audit-kyc": ScanFace,
  "fintech-loan-api": HandCoins,
  "collectprime-app": Album,
  locasty: Store,
  "cloudscraper-js": Package,
};

/** An app icon as the browser picks it: AVIF, then WebP, 128 or 256 px wide. */
export type IconArt = { avif: string; webp: string; src: string };

export type IconProject = {
  slug: string;
  monogram: string;
  accent: { from: string; to: string };
};

export type IconSize = "sm" | "md" | "lg" | "xl";

/** How wide each size shows, for `sizes`. */
const SHOWN: Record<IconSize, string> = { sm: "44px", md: "56px", lg: "88px", xl: "min(42vw, 240px)" };

/** Only a colour can go into the style: the value comes from the database. */
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** The tint of the plate, from the project's own colours. */
export function accentStyle({ accent }: IconProject): CSSProperties | undefined {
  if (!HEX.test(accent.from) || !HEX.test(accent.to)) return undefined;
  return { "--plate-from": accent.from, "--plate-to": accent.to } as CSSProperties;
}

/**
 * The project's icon: its app icon, its glyph on a plate tinted with its
 * colours, or its monogram. Decorative: the name is always beside it.
 */
export function ProjectIcon({
  project,
  art,
  size = "md",
  className,
}: {
  project: IconProject;
  art?: IconArt;
  size?: IconSize;
  className?: string;
}) {
  if (art) {
    return (
      <picture className={clsx(styles.plate, styles[size], styles.art, className)}>
        <source type="image/avif" srcSet={art.avif} sizes={SHOWN[size]} />
        <source type="image/webp" srcSet={art.webp} sizes={SHOWN[size]} />
        <img src={art.src} alt="" width={256} height={256} loading="lazy" decoding="async" />
      </picture>
    );
  }
  const Glyph = PROJECT_ICONS[project.slug];
  return (
    <span className={clsx(styles.plate, styles[size], className)} style={accentStyle(project)} aria-hidden="true">
      {Glyph ? (
        <Glyph className={styles.glyph} focusable="false" strokeWidth={1.6} />
      ) : (
        <span className={styles.monogram}>{project.monogram.slice(0, 2)}</span>
      )}
    </span>
  );
}
