"use client";

import { useSyncExternalStore } from "react";

/**
 * The time in Goiânia, "14:05", for the footer and the opening. Empty in the
 * server's HTML and while hydrating (T11): it changes between the two, and a
 * visitor without JavaScript sees no time rather than a wrong one. It moves on
 * at each minute boundary, and catches up when the tab comes back.
 */

const MINUTE = 60_000;
const FORMAT = new Intl.DateTimeFormat("pt-BR", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Sao_Paulo",
});

export const goianiaTime = (now = new Date()) => FORMAT.format(now);

function subscribe(onChange: () => void) {
  let interval: ReturnType<typeof setInterval> | undefined;
  const timeout = setTimeout(() => {
    onChange();
    interval = setInterval(onChange, MINUTE);
  }, MINUTE - (Date.now() % MINUTE));
  const onVisible = () => {
    if (document.visibilityState === "visible") onChange();
  };
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    clearTimeout(timeout);
    clearInterval(interval);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

export function useGoianiaTime(): string {
  return useSyncExternalStore(subscribe, () => goianiaTime(), () => "");
}
