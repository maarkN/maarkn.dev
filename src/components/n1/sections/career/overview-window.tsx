"use client";

import { ButtonLink } from "@/components/n1/kit/button";
import { Dialog } from "@/components/n1/kit/dialog";
import { pageHref } from "@/lib/site/pages";
import type { TerminalLocale } from "@/lib/terminal/locale";
import type { N1Labels } from "@/components/n1/chrome/labels";
import styles from "./overview-window.module.css";

export type OverviewWindowProps = {
  open: boolean;
  onClose: () => void;
  locale: TerminalLocale;
  labels: N1Labels["overview"];
  closeLabel: string;
};

/**
 * The Resumo window (spec `site-home`, "Janela Resumo"). The shell the chrome
 * opens; group 8 writes its content (role, numbers, the four rows, the CV and
 * the links). Until then it points at the 1-minute summary page.
 */
export function OverviewWindow({ open, onClose, locale, labels, closeLabel }: OverviewWindowProps) {
  return (
    <Dialog open={open} onClose={onClose} title={labels.title} closeLabel={closeLabel} width={640}>
      <p className={styles.placeholder}>{labels.placeholder}</p>
      <ButtonLink variant="primary" compact icon="ne" href={pageHref(locale, "summary")} className={styles.page}>
        {labels.page}
      </ButtonLink>
    </Dialog>
  );
}
