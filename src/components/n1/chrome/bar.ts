"use client";

import { useLayoutEffect } from "react";
import { paintThemeColor } from "@/components/site-theme";
import { N1_BAR } from "@/lib/n1/motion-preference";

/**
 * The browser's bar is the top of N1 on every page of the site, the ones
 * still of the site before N1 included. The boot script paints it on a load;
 * this paints it again, before the first paint, when the chrome mounts after a
 * client navigation from the CLI version, whose layout painted its own colour
 * (`CliThemeColor`). Between pages of the site the chrome stays, and so does
 * the colour.
 */
export function useN1Bar() {
  useLayoutEffect(() => paintThemeColor(N1_BAR), []);
}
