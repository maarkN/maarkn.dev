"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef, type MouseEvent } from "react";
import { Icon } from "@/components/n1/kit/icon";
import { motionReduced, setMotionPreference, useReducedMotion } from "@/components/n1/kit/motion-preference";
import { currentPage, PAGES } from "@/lib/site/pages";
import { terminalHref } from "@/lib/terminal/address";
import { BrandWords } from "./brand";
import { useGoianiaTime } from "./clock";
import { useHydrated } from "./hydrated";
import type { N1Labels } from "./labels";
import { n1PageLink } from "./links";
import styles from "./chrome.module.css";

const FOOT_PAGES = PAGES.filter((page) => page !== "home");

/** "Voltar ao início": to the top, and the focus to the page's title. Without JavaScript, the anchor of the content. */
function toTop(event: MouseEvent) {
  event.preventDefault();
  window.scrollTo({ top: 0, behavior: motionReduced() ? "instant" : "smooth" });
  document.querySelector<HTMLElement>("#content h1")?.focus({ preventScroll: true });
}

/**
 * The foot of every page (spec `site-chrome`, "Rodapé"): the mark, the time in
 * Goiânia, the motion button, the pages, the CLI version and the way back to
 * the top. On the home it lies over the end of the contact section, as the
 * prototype has it. The time and the motion button need JavaScript, so they
 * only show once the page answers.
 */
export function Footer({ locale, labels }: { locale: string; labels: N1Labels }) {
  const hydrated = useHydrated();
  const time = useGoianiaTime();
  const reduced = useReducedMotion();
  const here = currentPage(usePathname());
  const { footer } = labels;
  const ref = useRef<HTMLElement>(null);

  // Its height, for the home's contact section to keep free (chrome.module.css, `--foot-room`).
  useLayoutEffect(() => {
    const element = ref.current;
    const shell = element?.parentElement;
    if (!element || !shell || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => shell.style.setProperty("--foot-room", `${element.offsetHeight}px`));
    observer.observe(element);
    return () => {
      observer.disconnect();
      shell.style.removeProperty("--foot-room");
    };
  }, []);

  return (
    <footer
      ref={ref}
      className={`n1-root n1-island ${styles.foot}`}
      aria-label={footer.label}
      data-ready={hydrated ? "" : undefined}
    >
      <div className={`frame ${styles.footRow}`}>
        <Link
          className={styles.footBrand}
          {...n1PageLink(locale, "home")}
          prefetch={here?.page === "home" && here.exact ? false : undefined}
          aria-label={labels.brand.label}
        >
          <BrandWords name={labels.brand.name} domain={labels.brand.domain} />
        </Link>
        <span className={`mono ${styles.clock}`} data-js="">
          {footer.place}
          <span aria-hidden="true"> / </span>
          <time aria-label={footer.clock}>{time}</time> {footer.zone}
        </span>
        <ul className={styles.footPages} aria-label={labels.pagesLabel}>
          {FOOT_PAGES.map((page) => (
            <li key={page}>
              <Link {...n1PageLink(locale, page)} aria-current={here?.page === page && here.exact ? "page" : undefined}>
                {labels.pages[page]}
              </Link>
            </li>
          ))}
          <li>
            <Link href={terminalHref(locale)} prefetch={false}>
              {labels.cli}
            </Link>
          </li>
        </ul>
        <button
          type="button"
          className={styles.reduce}
          data-js=""
          onClick={() => setMotionPreference(reduced ? "full" : "reduce")}
        >
          {reduced ? footer.enable : footer.reduce}
        </button>
        <a className={styles.toTop} href="#content" onClick={toTop}>
          <span>{footer.top}</span>
          <Icon name="up" />
        </a>
      </div>
    </footer>
  );
}
