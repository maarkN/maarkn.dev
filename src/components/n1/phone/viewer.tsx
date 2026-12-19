"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";
import { Dialog } from "@/components/n1/kit/dialog";
import { moveDemo, restoreScroll } from "./parts";
import styles from "./viewer.module.css";

export type ViewerProps = {
  open: boolean;
  onClose: () => void;
  /** The app's name, the window's title. */
  title: string;
  closeLabel: string;
  /** The demo's element, which comes into the window and goes back to the phone. */
  demo: HTMLElement;
  /** Where it goes back to: the phone's screen. */
  phone: RefObject<HTMLElement | null>;
};

/**
 * The expanded demo (T7, spec "Demonstração ampliada"): a window of the kit,
 * as tall as a phone, into which the demo itself moves, and from which it
 * goes back when the window has faded. Its notice ("Copiado") shows above the
 * window, as every window's does. Downloaded only when the visitor nears the
 * projects or asks for it.
 */
export default function Viewer({ open, onClose, title, closeLabel, demo, phone }: ViewerProps) {
  // After the window's own effect opened it (a parent's layout effect runs
  // after its children's): only then has the demo a layout to scroll. Once
  // more a frame later, when the window's focus has settled its height.
  useLayoutEffect(() => {
    if (!open) return;
    restoreScroll(demo);
    const frame = requestAnimationFrame(() => restoreScroll(demo));
    return () => cancelAnimationFrame(frame);
  }, [open, demo]);
  return (
    <Dialog open={open} onClose={onClose} title={title} closeLabel={closeLabel} width={448} className={styles.viewer}>
      <Screen demo={demo} phone={phone} />
    </Dialog>
  );
}

function Screen({ demo, phone }: Pick<ViewerProps, "demo" | "phone">) {
  const screen = useRef<HTMLDivElement>(null);
  // In before the window opens (a child's layout effect runs before the
  // window's), so the demo is in place when the window takes the focus; back
  // to the phone once the window has faded.
  useLayoutEffect(() => {
    const home = phone.current;
    if (screen.current) moveDemo(demo, screen.current);
    return () => {
      if (home) moveDemo(demo, home);
    };
  }, [demo, phone]);
  return <div ref={screen} className={styles.screen} data-expanded="" />;
}
