"use client";
import { useEffect, useId, useLayoutEffect, useState, useSyncExternalStore } from "react";
import styles from "./kit.module.css";

/*
 * The result of an action ("Copiado"), at the foot of the screen: it goes away
 * by itself and is announced. One notice at a time, shown by the outlet on
 * top: the page's (`<NoticeOutlet />` in the layout) or, while a window is
 * open, the one each `<Dialog>` carries. An open modal window makes the rest
 * of the page inert, so the page's outlet would be neither seen above the
 * window's layer nor announced.
 */

export type Note = {
  id: number;
  text: string;
  /** A value the visitor copies by hand (the clipboard was refused): selectable, and it waits longer. */
  value: boolean;
  /** Something to do about it ("Recarregar"): a button in the notice, which then waits longer. */
  action?: NoteAction;
  duration: number;
};

export type NoteAction = { label: string; run: () => void };

const DURATION = 3000;
const VALUE_DURATION = 9000;

let note: Note | null = null;
let serial = 0;
/** Outlets mounted, the last one on top. */
let outlets: string[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

/** Shows a notice. Replaces the one on screen, if any. */
export function notify(text: string, { value = false, action }: { value?: boolean; action?: NoteAction } = {}) {
  note = { id: ++serial, text, value, action, duration: value || action ? VALUE_DURATION : DURATION };
  emit();
}

/** Takes the notice away (its time is up). A newer one stays. */
export function dismissNotice(id: number) {
  if (note?.id !== id) return;
  note = null;
  emit();
}

/**
 * Copies `value` and says so. When the browser refuses both the clipboard and
 * the old `execCommand`, the notice shows the value itself, selectable, so
 * the visitor can still take it.
 */
export async function copyText(value: string, copiedLabel: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    notify(copiedLabel);
    return true;
  } catch {
    // Inside the open window, if any: everything around it is inert and cannot be selected.
    const host = [...document.querySelectorAll("dialog[open]")].at(-1) ?? document.body;
    const area = document.createElement("textarea");
    area.value = value;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    host.append(area);
    area.select();
    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch {
      copied = false;
    }
    area.remove();
    notify(copied ? copiedLabel : value, { value: !copied });
    return copied;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const snapshot = () => note;
const top = () => outlets.at(-1) ?? null;

/**
 * Where the notice shows. One in the site's layout; `<Dialog>` renders its own.
 * Every outlet is a live region from the start (a region that appears with its
 * text is not announced); only the one on top gets the text.
 */
export function NoticeOutlet() {
  const id = useId();
  const current = useSyncExternalStore(subscribe, snapshot, () => null);
  const onTop = useSyncExternalStore(subscribe, top, () => null) === id;
  const shown = onTop ? current : null;
  // Both by the notice's id, so a new notice starts hidden and free.
  const [visibleId, setVisibleId] = useState<number | null>(null);
  const [heldId, setHeldId] = useState<number | null>(null);
  const visible = shown !== null && visibleId === shown.id;
  const held = shown !== null && heldId === shown.id;
  // A value to copy or an action to take waits while the pointer or the focus is on it.
  const holds = !!shown && (shown.value || !!shown.action);

  useLayoutEffect(() => {
    outlets = [...outlets, id];
    emit();
    return () => {
      outlets = outlets.filter((outlet) => outlet !== id);
      emit();
    };
  }, [id]);

  // In on the next frame, so the transition has a start.
  useEffect(() => {
    if (!shown) return;
    const frame = requestAnimationFrame(() => setVisibleId(shown.id));
    return () => cancelAnimationFrame(frame);
  }, [shown]);

  // Out after its time, unless the visitor is holding a value to copy.
  useEffect(() => {
    if (!shown || held) return;
    const timer = setTimeout(() => dismissNotice(shown.id), shown.duration);
    return () => clearTimeout(timer);
  }, [shown, held]);

  return (
    <div className={styles.noticeOutlet} role="status" aria-live="polite" aria-atomic="true">
      {shown && (
        <p
          key={shown.id}
          className={styles.notice}
          data-visible={visible ? "" : undefined}
          data-value={shown.value ? "" : undefined}
          data-action={shown.action ? "" : undefined}
          tabIndex={shown.value ? 0 : undefined}
          onPointerEnter={holds ? () => setHeldId(shown.id) : undefined}
          onPointerLeave={holds ? () => setHeldId(null) : undefined}
          onFocus={holds ? () => setHeldId(shown.id) : undefined}
          onBlur={holds ? () => setHeldId(null) : undefined}
        >
          {shown.text}
          {shown.action && (
            <button type="button" className={styles.noticeAction} onClick={shown.action.run}>
              {shown.action.label}
            </button>
          )}
        </p>
      )}
    </div>
  );
}
