"use client";

import { useHydrated } from "@/components/n1/chrome/hydrated";
import { Button } from "@/components/n1/kit/button";
import { copyText } from "@/components/n1/kit/notice";

/**
 * "Copy as text" and "Print": they only work with JavaScript, so before it
 * they wait invisible in their place (nothing moves when they appear) and out
 * of reach. The copy says so in the notice at the foot of the screen; when the
 * browser refuses, the notice holds the text.
 */
export function SummaryActions({ text, labels }: { text: string; labels: { copy: string; copied: string; print: string } }) {
  const hydrated = useHydrated();
  const waiting = hydrated ? {} : ({ style: { visibility: "hidden" }, "aria-hidden": true, tabIndex: -1 } as const);
  return (
    <>
      <Button icon="copy" iconBefore onClick={() => void copyText(text, labels.copied)} {...waiting}>
        {labels.copy}
      </Button>
      <Button variant="text" icon="list" iconBefore onClick={() => window.print()} {...waiting}>
        {labels.print}
      </Button>
    </>
  );
}
