"use client";

import { useEffect, useRef, useState } from "react";
import { Copy } from "lucide-react";
import { HoloButton } from "@/components/holo/button";
import { HoloField } from "@/components/holo/field";
import { HoloNotice } from "@/components/holo/notice";
import styles from "./summary.module.css";

export type CopySummaryLabels = {
  copy: string;
  copied: string;
  copyFailed: string;
  field: string;
  dismiss: string;
};

/** How long the confirmation stays. The failure stays until dismissed: it has work in it. */
const CONFIRMATION_MS = 4000;

/**
 * Copies the summary as plain text, in the language of the page, with the
 * contacts (`summaryText`). The result is a notice inside a live region that
 * is there from the start, so it is read. When the browser refuses, the notice
 * holds the whole text, selected, to be copied by hand. Without JavaScript
 * there is no button (summary.module.css): the page itself is the text.
 */
export function CopySummary({ text, labels }: { text: string; labels: CopySummaryLabels }) {
  const [result, setResult] = useState<"copied" | "failed" | null>(null);
  const field = useRef<HTMLDivElement>(null);

  const copy = async () => {
    try {
      if (!navigator.clipboard) throw new Error("no clipboard");
      await navigator.clipboard.writeText(text);
      setResult("copied");
    } catch {
      setResult("failed");
    }
  };

  useEffect(() => {
    if (result !== "failed") return;
    const area = field.current?.querySelector("textarea");
    area?.focus();
    area?.select();
  }, [result]);

  const dismiss = () => setResult(null);

  return (
    <>
      <HoloButton seed="copy-summary" className={styles.copy} onClick={copy}>
        <Copy aria-hidden="true" />
        {labels.copy}
      </HoloButton>
      <div role="status" className={styles.toast}>
        {result === "copied" && (
          <HoloNotice
            tone="ok"
            title={labels.copied}
            announce={false}
            onDismiss={dismiss}
            dismissLabel={labels.dismiss}
            duration={CONFIRMATION_MS}
          />
        )}
        {result === "failed" && (
          <HoloNotice tone="warn" title={labels.copyFailed} announce={false} onDismiss={dismiss} dismissLabel={labels.dismiss}>
            <div ref={field} className={styles.toastField}>
              <HoloField
                multiline
                label={labels.field}
                value={text}
                readOnly
                rows={8}
                onFocus={(event) => event.target.select()}
              />
            </div>
          </HoloNotice>
        )}
      </div>
    </>
  );
}
