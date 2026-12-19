"use client";
import clsx from "clsx";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { IconButton } from "./button";
import { Kicker } from "./kicker";
import { motionReduced } from "./motion-preference";
import { NoticeOutlet } from "./notice";
import styles from "./kit.module.css";

const FOCUSABLE = "a[href], :is(button, input, select, textarea):not(:disabled), summary, [tabindex]";
const MODAL_ATTR = "data-n1-modal";
const CLOSE_MS = 180;

/** Windows open now: the page behind stays still while there is one (n1.css, `:root[data-n1-modal]`). */
let openWindows = 0;

function lockScroll() {
  if (openWindows++ === 0) document.documentElement.setAttribute(MODAL_ATTR, "");
}

function unlockScroll() {
  openWindows = Math.max(0, openWindows - 1);
  if (openWindows === 0) document.documentElement.removeAttribute(MODAL_ATTR);
}

/** A link that leaves the window for a place of this page or of the site, which the window must not cover. */
function navigates(target: EventTarget | null): boolean {
  const link = target instanceof Element ? target.closest("a[href]") : null;
  return !!link && link.getAttribute("target") !== "_blank" && !link.hasAttribute("download");
}

/**
 * A window of N1, on the native <dialog>: the top layer makes the page inert
 * behind it and keeps it inside `.n1-root`, so it needs no portal. Closes with
 * `Esc`, its button or a click outside, and hands the focus back to whoever
 * had it; a link inside it closes it too, and the focus follows the link. The
 * page behind does not scroll, and does not move when its scroll bar goes
 * (the gutter is kept, n1.css). Opens with the panel rising, closes fading,
 * both instant with reduced motion.
 *
 * `open` is the state; `onClose` asks the parent to change it. The labels
 * (`closeLabel`) come from the dictionaries.
 */
export function Dialog({
  open,
  onClose,
  title,
  kicker,
  closeLabel,
  width,
  className,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  kicker?: ReactNode;
  closeLabel: string;
  /** Maximum width, in px (510 by default). */
  width?: number;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const restoreFocus = useRef(true);
  const pressedOutside = useRef(false);
  const titleId = useId();
  // The content stays while the window fades out.
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);

  /** Whether this window holds the page still (it opened and has not finished closing). */
  const locked = useRef(false);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open) {
      dialog.removeAttribute("data-closing");
      // Open already but not holding the page: React's development mode ran the
      // unmount below and mounted it again (a window downloaded after the click
      // mounts open). It holds the page again, so closing it works.
      if (!locked.current) lockScroll();
      locked.current = true;
      if (dialog.open) return;
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      restoreFocus.current = true;
      dialog.showModal();
      // A panel taller than the screen scrolls, and Chrome gives a scrolling box
      // the focus before what is inside it: the close button takes it, as in any
      // other window.
      if (document.activeElement === panel.current) {
        panel.current?.querySelector<HTMLElement>(`.${styles.dialogHead} button`)?.focus();
      }
      return;
    }
    if (!locked.current) return;

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      dialog.removeAttribute("data-closing");
      if (dialog.open) dialog.close();
      locked.current = false;
      unlockScroll();
      // Browsers hand the focus back too, but not to the same element everywhere.
      if (restoreFocus.current && opener.current?.isConnected) opener.current.focus({ preventScroll: true });
      opener.current = null;
      setMounted(false);
    };
    // Already closed by the browser (a second Esc), with reduced motion, or without the API: at once.
    const animation =
      !dialog.open || motionReduced() || typeof panel.current?.animate !== "function"
        ? null
        : panel.current.animate([{ opacity: 1 }, { opacity: 0, transform: "translateY(10px)" }], {
            duration: CLOSE_MS,
            easing: "cubic-bezier(0.2, 0, 0, 1)",
            fill: "forwards",
          });
    if (!animation) {
      finish();
      return;
    }
    dialog.setAttribute("data-closing", "");
    animation.finished.then(finish, () => {});
    return () => {
      // Opened again while it faded: it stays, as it was.
      if (!finished) animation.cancel();
    };
  }, [open]);

  // Leaving the page with the window open: nothing stays locked behind it.
  useEffect(
    () => () => {
      if (!locked.current) return;
      locked.current = false;
      if (ref.current?.open) ref.current.close();
      unlockScroll();
    },
    [],
  );

  // `showModal` keeps the focus away from the page, not from the browser's own
  // controls: past the last element, Tab would leave the window.
  const keepInside = (event: KeyboardEvent<HTMLDialogElement>) => {
    const dialog = ref.current;
    const active = document.activeElement;
    if (event.key !== "Tab" || !dialog || !active) return;
    const stops = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
      (element) => element.tabIndex >= 0 && (element.checkVisibility?.() ?? true),
    );
    const ahead = event.shiftKey ? Node.DOCUMENT_POSITION_PRECEDING : Node.DOCUMENT_POSITION_FOLLOWING;
    if (dialog.contains(active) && stops.some((stop) => active.compareDocumentPosition(stop) & ahead)) return;
    event.preventDefault();
    stops.at(event.shiftKey ? -1 : 0)?.focus();
  };

  /** A link inside was followed: the parent hears of it once the link's own handlers ran. */
  const leaving = useRef(false);

  const onClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (leaving.current) {
      leaving.current = false;
      onClose();
      return;
    }
    // Both ends of the click outside: releasing a text selection there must not close it.
    if (event.target === ref.current && pressedOutside.current) onClose();
  };

  // A link inside leads elsewhere. Captured before the link's own handler, which may
  // focus its destination at once: the window goes without fading, so the page is
  // no longer inert behind it, and the focus stays where the link puts it. The
  // parent is told in the bubbling (`onClick`), after the link's handlers: between
  // the two phases of a real click the browser runs the page's microtasks, where
  // React would already unmount the link, and the browser would then follow the
  // bare address (a whole new document) without the link's client navigation.
  // Should a handler stop the click there, the native `close` event tells it.
  const onClickCapture = (event: MouseEvent<HTMLDialogElement>) => {
    leaving.current = false;
    if (event.target === ref.current || !navigates(event.target)) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    restoreFocus.current = false;
    if (ref.current?.open) ref.current.close();
    leaving.current = true;
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className={clsx(styles.dialog, className)}
      style={width ? ({ "--dialog-width": `${width}px` } as CSSProperties) : undefined}
      onKeyDown={keepInside}
      onCancel={(event) => {
        if (event.target !== ref.current) return;
        event.preventDefault();
        onClose();
      }}
      onClose={(event) => {
        // Closed without `cancel` (an engine may refuse the second Esc).
        if (event.target === ref.current && open && !ref.current.open) onClose();
      }}
      onPointerDown={(event) => {
        pressedOutside.current = event.target === ref.current;
      }}
      onClick={onClick}
      onClickCapture={onClickCapture}
    >
      {mounted && (
        <>
          <div ref={panel} className={styles.dialogPanel}>
            <div className={styles.dialogHead}>
              <div>
                {kicker && <Kicker>{kicker}</Kicker>}
                <h2 id={titleId} className={styles.dialogTitle}>
                  {title}
                </h2>
              </div>
              <IconButton icon="close" label={closeLabel} onClick={onClose} />
            </div>
            {children}
          </div>
          {open && <NoticeOutlet />}
        </>
      )}
    </dialog>
  );
}
