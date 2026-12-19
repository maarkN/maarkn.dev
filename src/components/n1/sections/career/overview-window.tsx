"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { n1PageLink, n1SectionLink } from "@/components/n1/chrome/links";
import type { N1Labels } from "@/components/n1/chrome/labels";
import { ButtonAnchor } from "@/components/n1/kit/button";
import { Dialog } from "@/components/n1/kit/dialog";
import { Icon } from "@/components/n1/kit/icon";
import { TechList } from "@/components/tech/tech-name";
import { OVERVIEW_STACK } from "@/lib/n1/career";
import { site } from "@/lib/site";
import type { SectionKey } from "@/lib/site/pages";
import type { TerminalLocale } from "@/lib/terminal/locale";
import styles from "./overview-window.module.css";

export type OverviewWindowProps = {
  open: boolean;
  onClose: () => void;
  locale: TerminalLocale;
  labels: N1Labels["overview"];
  closeLabel: string;
};

/** "Marco Filho." with its dot in orange; "Senior … / Tech Lead" with its bar. */
const dotted = (text: string) => (text.endsWith(".") ? [text.slice(0, -1), "."] : [text, ""]);

/**
 * The Resumo window (spec site-home, "Janela Resumo"): the essentials for
 * whoever screens résumés, in one window. Leadership, Products and
 * Technologies lead to Trajetória, Talk+ and Stack, and the window closes
 * (a link inside it closes it, kit/dialog.tsx); the CV is the same PDF as the
 * opening's; availability is said only when Marco is available. Opened by
 * the top and by the opening (chrome/overview.tsx), downloaded the first
 * time; without JavaScript the top's item is the link to the 1-minute
 * summary.
 */
export function OverviewWindow({ open, onClose, locale, labels, closeLabel }: OverviewWindowProps) {
  const [name, dot] = dotted(labels.title);
  const [first, second] = labels.role.split(" / ");

  const row = (section: SectionKey | null, label: string, content: ReactNode) => (
    <div>
      <dt>
        {section ? (
          <Link {...n1SectionLink(locale, section)} prefetch={false}>
            {label}
            <Icon name="ne" />
          </Link>
        ) : (
          label
        )}
      </dt>
      <dd>{content}</dd>
    </div>
  );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      closeLabel={closeLabel}
      width={645}
      className={styles.overview}
      title={
        <>
          {name}
          {dot && <em>{dot}</em>}
        </>
      }
    >
      <p className={styles.job}>
        {first}
        {second && (
          <>
            {" "}
            <em>/</em> {second}
          </>
        )}
      </p>
      <p className={styles.intro}>
        {labels.place}
        <br />
        {labels.reach}
      </p>
      {site.available && (
        <p className={styles.available}>
          <i aria-hidden="true" />
          {labels.available}
        </p>
      )}

      <dl className={styles.facts} aria-label={labels.facts}>
        {row("career", labels.leadership.label, labels.leadership.text)}
        {row("talk", labels.products.label, labels.products.text)}
        {row("stack", labels.stack.label, <TechList names={OVERVIEW_STACK} className={styles.stack} />)}
        {row(null, labels.languages.label, labels.languages.text)}
      </dl>

      <div className={styles.actions}>
        <ButtonAnchor
          variant="primary"
          compact
          icon="download"
          iconBefore
          href={site.cvPath}
          download="Marco-Filho-CV.pdf"
          className={styles.cv}
        >
          {labels.cv}
        </ButtonAnchor>
        <a href={`mailto:${site.email}`} className={styles.mail}>
          {site.email}
          <Icon name="ne" />
        </a>
      </div>

      <ul className={styles.links} aria-label={labels.channels}>
        {(
          [
            [labels.linkedin, site.social.linkedin],
            [labels.github, site.social.github],
          ] as const
        ).map(([label, href]) => (
          <li key={href}>
            <a href={href} target="_blank" rel="noopener noreferrer">
              {label}
              <Icon name="ne" />
              <span className="sr-only"> {labels.newTab}</span>
            </a>
          </li>
        ))}
        <li>
          <Link {...n1SectionLink(locale, "projects")} prefetch={false}>
            {labels.projects}
            <Icon name="down" />
          </Link>
        </li>
        <li>
          <Link {...n1PageLink(locale, "summary")} prefetch={false}>
            {labels.summary}
            <Icon name="right" />
          </Link>
        </li>
      </ul>
    </Dialog>
  );
}
