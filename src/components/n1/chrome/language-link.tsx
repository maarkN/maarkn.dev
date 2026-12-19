"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, type MouseEvent } from "react";
import { SECTIONS } from "@/lib/site/pages";
import { READING_LINE } from "@/lib/n1/motion/masthead";
import { localizedHref, otherLocale, rememberLocale, type TerminalLocale } from "@/lib/terminal/locale";
import styles from "./chrome.module.css";

type Props = { locale: TerminalLocale; short: string; name: string; className?: string };

/** The section of the home being read now, past the reading line of the top. */
function sectionBeingRead(): string | null {
  const line = window.innerHeight * READING_LINE;
  let found: string | null = null;
  for (const section of SECTIONS) {
    const element = document.getElementById(section);
    if (element && element.getBoundingClientRect().top <= line) found = section;
  }
  return found === "start" ? null : found;
}

function Anchor({ locale, short, name, className, search }: Props & { search: string }) {
  const next = otherLocale(locale);
  const pathname = usePathname();
  const href = localizedHref(pathname, search, next);
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    rememberLocale(next);
    // On the home, the other language opens on the section being read.
    const section = /^\/[^/]+\/?$/.test(pathname) ? sectionBeingRead() : null;
    if (section) event.currentTarget.href = `${href}#${section}`;
  };
  return (
    <a
      className={className ?? styles.language}
      href={href}
      hrefLang={next}
      lang={next}
      aria-label={`${short}, ${name}`}
      onClick={onClick}
    >
      {short}
    </a>
  );
}

function AnchorHere(props: Props) {
  const search = useSearchParams().toString();
  return <Anchor {...props} search={search ? `?${search}` : ""} />;
}

/**
 * The same page in the other language: its abbreviation ("EN" in Portuguese,
 * "PT" in English), and for screen readers the abbreviation and the full name,
 * in that language ("EN, English": the name holds what is seen, so a voice
 * command that says "EN" finds it). A
 * document load on purpose: `<html lang>` and the texts change, and a client
 * navigation between languages replaces <html>, which would put the CLI
 * version's palette and font back to their defaults. The search and the
 * filter of the address go along, and on the home the section being read.
 */
export function N1LanguageLink(props: Props) {
  return (
    <Suspense fallback={<Anchor {...props} search="" />}>
      <AnchorHere {...props} />
    </Suspense>
  );
}
