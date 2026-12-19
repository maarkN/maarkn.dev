"use client";

import clsx from "clsx";
import Link from "next/link";
import type { ReactNode } from "react";
import { useGoianiaTime } from "@/components/n1/chrome/clock";
import { n1SectionLink } from "@/components/n1/chrome/links";
import { buttonClass, IconButton } from "@/components/n1/kit/button";
import { Icon } from "@/components/n1/kit/icon";
import { launchSound } from "@/components/n1/sound/sound";
import type { SectionKey } from "@/lib/site/pages";
import { replayLaunch } from "./race-state";
import styles from "./race.module.css";

/**
 * The client islands of the opening (group 4): the time in Goiânia, the links
 * to a section (they answer when the visitor is already there) and
 * "Repetir largada". Everything else of the opening is the server's HTML.
 */

/** "· 14:05 BRT" after the place, once the page answers; nothing before, never an old time. */
export function StartClock({ zone }: { zone: string }) {
  const time = useGoianiaTime();
  if (!time) return null;
  return (
    <>
      <b className={styles.dotSep} aria-hidden="true" />
      <span>
        <time dateTime={time}>{time}</time> {zone}
      </span>
    </>
  );
}

/** A link to a section of the home, as the top's. */
export function StartLink({
  locale,
  section,
  className,
  children,
}: {
  locale: string;
  section: SectionKey;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link className={className} {...n1SectionLink(locale, section)} prefetch={false}>
      {children}
    </Link>
  );
}

/** "Ver projetos": the primary action of the opening. */
export function ProjectsLink({ locale, className, children }: { locale: string; className?: string; children: ReactNode }) {
  return (
    <StartLink locale={locale} section="projects" className={buttonClass({ variant: "primary" }, className)}>
      <span>{children}</span>
      <Icon name="down" />
    </StartLink>
  );
}

/** "Repetir largada": the launch again, and the rising tone when the sound is on. Hidden with reduced motion (CSS). */
export function ReplayButton({ label, className }: { label: string; className?: string }) {
  return (
    <IconButton
      icon="replay"
      label={label}
      title={label}
      className={clsx(styles.replay, className)}
      data-js=""
      onClick={() => {
        replayLaunch();
        launchSound();
      }}
    />
  );
}
