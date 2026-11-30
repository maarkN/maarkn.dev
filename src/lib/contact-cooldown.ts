/**
 * The limit of the contact: one message a minute from the same tab, whether it
 * goes out through the form of the home or the `mail` command of the CLI
 * version. Both read and write the same key, so one cannot get around the
 * other.
 */

/** Minimum gap between two messages from the same tab. */
export const MAIL_COOLDOWN_MS = 60_000;
/** `sessionStorage` key holding the epoch ms of the last successful send. */
export const MAIL_SENT_AT_KEY = "maarkn-mail-at";

export type StorageLike = Pick<Storage, "getItem" | "setItem">;

export function defaultStorage(): StorageLike | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}

/** Milliseconds until another message may be sent; `0` when allowed now. */
export function cooldownLeft(now: number, storage: StorageLike | null): number {
  if (!storage) return 0;
  try {
    const at = Number(storage.getItem(MAIL_SENT_AT_KEY));
    if (!Number.isFinite(at) || at <= 0) return 0;
    return Math.max(0, at + MAIL_COOLDOWN_MS - now);
  } catch {
    return 0;
  }
}

export function rememberSent(now: number, storage: StorageLike | null) {
  try {
    storage?.setItem(MAIL_SENT_AT_KEY, String(now));
  } catch {
    /* quota / private mode: the limit lasts only while the page is open */
  }
}
