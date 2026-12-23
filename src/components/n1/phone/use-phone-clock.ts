"use client";

import { useSyncExternalStore } from "react";
import { phoneDate, phoneTime } from "@/lib/n1/phone/clock";

/*
 * The phone's time and date, the visitor's own: empty in the server's HTML
 * and while hydrating (T11), then moving on at each minute boundary and
 * catching up when the tab comes back. The phone keeps room for both, so
 * nothing moves when they arrive.
 */

const MINUTE = 60_000;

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

const snapshot = () => {
  const now = new Date();
  return `${phoneTime(now)}|${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
};

export function usePhoneClock(lang: string): { time: string; date: string } {
  const value = useSyncExternalStore(subscribe, snapshot, () => "");
  if (!value) return { time: "", date: "" };
  return { time: value.split("|")[0], date: phoneDate(new Date(), lang) };
}
