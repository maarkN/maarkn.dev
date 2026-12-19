"use client";

import { useHydrated } from "@/components/n1/chrome/hydrated";
import { Button } from "@/components/n1/kit/button";
import { copyText } from "@/components/n1/kit/notice";

/**
 * Copies the address of the page, without its anchor, and says so in the
 * notice at the foot of the screen; when the browser refuses, the notice holds
 * the address to be copied by hand (`copyText`). Only with JavaScript: before
 * it, the button waits invisible in its place.
 */
export function CopyLink({ labels }: { labels: { copy: string; copied: string } }) {
  const hydrated = useHydrated();
  return (
    <Button
      variant="text"
      icon="copy"
      iconBefore
      style={hydrated ? undefined : { visibility: "hidden" }}
      aria-hidden={hydrated ? undefined : true}
      tabIndex={hydrated ? undefined : -1}
      onClick={() => void copyText(`${window.location.origin}${window.location.pathname}`, labels.copied)}
    >
      {labels.copy}
    </Button>
  );
}
