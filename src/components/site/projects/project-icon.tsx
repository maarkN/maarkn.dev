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
import clsx from "clsx";
import styles from "./projects.module.css";

/**
 * The icon of each project of the seed. A project created in the backoffice
 * has none until it gets one here, and shows its monogram instead.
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

/** Only a colour can go into the style: the value comes from the database. */
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

export type IconProject = {
  slug: string;
  monogram: string;
  accent: { from: string; to: string };
};

/** The tint of the plate, from the project's own colours. */
export function accentStyle({ accent }: IconProject): CSSProperties | undefined {
  if (!HEX.test(accent.from) || !HEX.test(accent.to)) return undefined;
  return { "--accent-from": accent.from, "--accent-to": accent.to } as CSSProperties;
}

/** The glyph alone: the icon of the project, or its monogram. */
export function ProjectGlyph({ project, className }: { project: IconProject; className?: string }) {
  const Icon = PROJECT_ICONS[project.slug];
  if (Icon) return <Icon className={className} aria-hidden="true" focusable="false" strokeWidth={1.6} />;
  return (
    <span className={clsx(styles.monogram, className)} aria-hidden="true">
      {project.monogram.slice(0, 2)}
    </span>
  );
}

/**
 * The project's icon on its plate. Decorative: the name is always beside it.
 * On the plate only `--on-plate` is written (docs/design/fundamentos.md).
 */
export function ProjectIcon({ project, size = "md" }: { project: IconProject; size?: "sm" | "md" | "lg" }) {
  return (
    <span className={clsx(styles.plate, styles[`plate-${size}`])} style={accentStyle(project)} aria-hidden="true">
      <ProjectGlyph project={project} className={styles.glyph} />
    </span>
  );
}
