"use client";

import { useEffect, useRef, useState } from "react";
import { Link2 } from "lucide-react";
import { HoloButton } from "@/components/holo/button";
import { HoloField } from "@/components/holo/field";
import { HoloNotice } from "@/components/holo/notice";
import styles from "./projects.module.css";

export type CopyLabels = {
  copy: string;
  copied: string;
  copyFailed: string;
  address: string;
  dismiss: string;
};

/** How long the confirmation stays. The failure stays until dismissed: it has work in it. */
const CONFIRMATION_MS = 4000;

/**
 * Copies the address of the page, without its anchor. The result is a notice
 * in the corner, inside a live region that is there from the start, so it is
 * read. When the browser refuses, the notice holds the address, selected, to
 * be copied by hand. Without JavaScript there is no button (projects.module.css).
 */
export function CopyLink({ labels }: { labels: CopyLabels }) {
  const [result, setResult] = useState<{ ok: boolean; href: string } | null>(null);
  const field = useRef<HTMLDivElement>(null);

  const copy = async () => {
    const href = `${window.location.origin}${window.location.pathname}`;
    try {
      if (!navigator.clipboard) throw new Error("no clipboard");
      await navigator.clipboard.writeText(href);
      setResult({ ok: true, href });
    } catch {
      setResult({ ok: false, href });
    }
  };

  useEffect(() => {
    if (result?.ok !== false) return;
    const input = field.current?.querySelector("input");
    input?.focus();
    input?.select();
  }, [result]);

  const dismiss = () => setResult(null);

  return (
    <>
      <HoloButton seed="copy-link" className={styles.copy} onClick={copy}>
        <Link2 aria-hidden="true" />
        {labels.copy}
      </HoloButton>
      <div role="status" className={styles.toast}>
        {result?.ok && (
          <HoloNotice
            tone="ok"
            title={labels.copied}
            announce={false}
            onDismiss={dismiss}
            dismissLabel={labels.dismiss}
            duration={CONFIRMATION_MS}
          />
        )}
        {result && !result.ok && (
          <HoloNotice tone="warn" title={labels.copyFailed} announce={false} onDismiss={dismiss} dismissLabel={labels.dismiss}>
            <div ref={field} className={styles.toastField}>
              <HoloField label={labels.address} value={result.href} readOnly onFocus={(event) => event.target.select()} />
            </div>
          </HoloNotice>
        )}
      </div>
    </>
  );
}
