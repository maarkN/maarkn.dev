/*
 * What the client island of Trajetória needs (career-explorer.tsx), apart
 * from the rules of career.ts: this module imports nothing, so the home's
 * first chunk carries only these few lines. career.ts re-exports them.
 */

export const CAREER_GROUPS = ["career", "consulting", "own"] as const;
export type CareerGroup = (typeof CAREER_GROUPS)[number];

/** How many items a group shows before "see all". */
export const SHOWN = 3;

/** The count over a filter, as the prototype writes it: two digits. */
export const twoDigits = (count: number) => String(count).padStart(2, "0");
