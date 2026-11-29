import type { Dictionary } from "@/i18n/config";

/**
 * The facts the home is made of that are not text: which experiences, which
 * projects, in what order. The words are in the dictionaries; the projects
 * come from `projects-repo` and the experiences from `timeline`. Pure, so the
 * choices are tested without a page.
 */

/** How many experiences the home shows: the newest ones. */
export const RECENT_EXPERIENCES = 3;

/** A pain of "What I solve", by the key the dictionaries give it. */
export type Pain = keyof Dictionary["site"]["home"]["solve"]["items"];

/**
 * The project that proves each pain of "What I solve" (docs/design/site.md),
 * by the pain's key in `site.home.solve.items`, never by its place: moving a
 * pain in the dictionaries keeps its proof, and a pain without one does not
 * compile.
 */
export const SOLVE_PROOFS = {
  team: "dermatology-ai-platform",
  vendor: "voip-platform",
  handover: "agritech-field-sales-platform",
  whatsapp: "miami-real-estate-assistant",
  scattered: "drug-leaflet-platform",
  slow: "go-v2-fiscal-backend",
} as const satisfies Record<Pain, string>;

/**
 * The two loops of the process, from one step back to another (1 to 5, in the
 * order of `site.home.process.steps`): adjusting until it makes sense, between
 * the prototype and the proposal, and the next cycle, from delivery back to
 * listening.
 */
export const PROCESS_LOOPS = [
  { key: "adjust", from: 3, to: 2 },
  { key: "next", from: 5, to: 1 },
] as const;

/** Where the routes of "About me" start, and where they can go. */
export const HOME_BASE = { lat: -16.68, lon: -49.25 } as const;
export const DESTINATIONS = {
  canada: { lat: 43.65, lon: -79.38 },
  ireland: { lat: 53.35, lon: -6.26 },
  germany: { lat: 52.52, lon: 13.4 },
  spain: { lat: 40.42, lon: -3.7 },
  netherlands: { lat: 52.37, lon: 4.9 },
} as const;
export type DestinationKey = keyof typeof DESTINATIONS;
export const DESTINATION_KEYS = Object.keys(DESTINATIONS) as DestinationKey[];

/**
 * The personal projects: the ones whose code is open, on a public repository.
 * The first is the featured one; a featured project of the portfolio goes
 * first. Keeps the order it is given otherwise.
 */
export function personalProjects<
  P extends { featured: boolean; sourceVisibility?: string; links?: { repo?: string | null } },
>(projects: readonly P[]): { featured: P | null; others: P[] } {
  const open = projects.filter((p) => (p.sourceVisibility ?? "public") === "public" && !!p.links?.repo);
  const first = open.find((p) => p.featured) ?? open[0] ?? null;
  return { featured: first, others: open.filter((p) => p !== first) };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Apr 2026" in the language of the page: "abr 2026". */
function month(text: string, locale: string): string {
  const [name, year] = text.trim().split(/\s+/);
  const index = MONTHS.indexOf(name ?? "");
  if (index === -1 || !year) return text.trim();
  const short = new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" })
    .format(new Date(Date.UTC(2000, index, 1)))
    .replace(/\.$/, "");
  return `${short} ${year}`;
}

/**
 * The period of an experience ("Apr 2026 — Now", as `timeline` writes it) in
 * the language of the page. Anything it cannot read is shown as it is.
 */
export function formatPeriod(period: string, locale: string, now: string): string {
  const [from, to] = period.split("—");
  if (!from || !to) return period;
  const end = to.trim() === "Now" ? now : month(to, locale);
  return `${month(from, locale)} – ${end}`;
}
