import { LEGACY_SECTIONS as SECTIONS, type LegacySectionKey as SectionKey } from "./pages";

/**
 * Which sections of the home the visitor has found, for the rail
 * (docs/design/projecao.md). A section is found once the visitor leaves it
 * behind: while it is being read its tag is in the section, and it goes to
 * the rail when the next one comes, or when the page ends. It only grows:
 * scrolling back does not take a section out, and reaching one brings in every
 * section before it, so a jump leaves nothing behind. Kept in the tab's
 * storage, so it lasts while the visitor goes through the inner pages and
 * starts over in a new session. Finding is only how the rail looks: every
 * section is always in it.
 */

export type Found = readonly SectionKey[];

export const NONE: Found = [];

const KEY = "maarkn-rail";

/** In reading order, without repeats, whatever order they were found in. */
function inOrder(found: Iterable<SectionKey>): Found {
  const set = new Set(found);
  return SECTIONS.filter((section) => set.has(section));
}

/** The visitor reached `section`: every one before it is found; it is being read. */
export function reach(found: Found, section: SectionKey): Found {
  const until = SECTIONS.indexOf(section);
  return inOrder([...found, ...SECTIONS.slice(0, until)]);
}

/** One section on its own, as when the focus lands on its item of the rail. */
export function reveal(found: Found, section: SectionKey): Found {
  return inOrder([...found, section]);
}

export const all = (): Found => SECTIONS;

export const isFound = (found: Found, section: SectionKey) => found.includes(section);

/** What the storage holds; anything that is not a section is ignored. */
export function parse(raw: string | null): Found {
  if (!raw) return NONE;
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return NONE;
    return inOrder(
      value.filter(
        (item): item is SectionKey => typeof item === "string" && (SECTIONS as readonly string[]).includes(item),
      ),
    );
  } catch {
    return NONE;
  }
}

export function load(storage: Pick<Storage, "getItem"> | null): Found {
  try {
    return parse(storage?.getItem(KEY) ?? null);
  } catch {
    return NONE;
  }
}

export function store(storage: Pick<Storage, "setItem"> | null, found: Found): void {
  try {
    storage?.setItem(KEY, JSON.stringify(found));
  } catch {
    /* blocked storage: it lasts until the document is left */
  }
}

/**
 * The section being read: the last one whose top has passed `line` (a
 * distance from the top of the viewport), or the last of all when the page
 * is at its end. `null` while the opening is still on screen.
 */
export function currentSection(
  tops: readonly { section: SectionKey; top: number }[],
  line: number,
  atEnd: boolean,
): SectionKey | null {
  if (atEnd && tops.length > 0) return tops[tops.length - 1]!.section;
  let current: SectionKey | null = null;
  for (const { section, top } of tops) {
    if (top <= line) current = section;
  }
  return current;
}
