"use client";

import { ViewTransition, type ReactNode } from "react";
import { STAY } from "@/lib/n1/transition-types";
import { useHydrated } from "./hydrated";

/** `transitionTypes` of a link that goes deeper (a list to its detail) or back up the path. */
export const FORWARD = "n1-forward";
export const BACK = "n1-back";

/**
 * Passing from one page to the next (T9): the page that leaves fades, the one
 * that comes rises a few pixels as it appears, under 300 ms (n1.css). Only the
 * page takes part: the top and the Rádio button have names of their own and
 * stay still. Not in the server's HTML, where the class would make the
 * browser animate the first load whenever React streams part of it. Without
 * support, and with reduced motion, the change is immediate; a navigation that
 * stays on the page (`STAY`, a filter of the list) is immediate too.
 */
export function N1PageTransition({ children }: { children: ReactNode }) {
  const hydrated = useHydrated();
  return (
    <ViewTransition
      default="none"
      update={hydrated ? { [STAY]: "none", [FORWARD]: "n1-forward", [BACK]: "n1-back", default: "n1-page" } : "none"}
    >
      {children}
    </ViewTransition>
  );
}
