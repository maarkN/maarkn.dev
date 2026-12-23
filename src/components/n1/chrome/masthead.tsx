"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type MouseEvent } from "react";
import { Icon } from "@/components/n1/kit/icon";
import { measure, requestScene, useScene } from "@/components/n1/motion";
import { currentItem, isScrolled, readingProgress, SCROLLED_ATTR } from "@/lib/n1/motion/masthead";
import { currentPage, NAV_SECTIONS, PAGES, pageHref, type NavSectionKey, type PageKey } from "@/lib/site/pages";
import { terminalHref } from "@/lib/terminal/address";
import type { TerminalLocale } from "@/lib/terminal/locale";
import { BrandWords } from "./brand";
import { useHydrated } from "./hydrated";
import type { N1Labels } from "./labels";
import { N1LanguageLink } from "./language-link";
import { n1PageLink, n1SectionLink } from "./links";
import { OverviewTrigger } from "./overview";
import { SearchButton } from "./search";
import { SoundButton } from "./sound-button";
import styles from "./chrome.module.css";

/** The section items that are a page of their own once the visitor is in it. */
const PAGE_OF: Partial<Record<NavSectionKey, PageKey>> = { projects: "projects", career: "career" };

/** What the phone menu lists after the sections: every page of the site but the home. */
const MENU_PAGES = PAGES.filter((page) => page !== "home");

/** Still while the page passes (n1.css, `n1-top`); inline because a CSS module would rename it. */
const STILL = { viewTransitionName: "n1-top" } as const;

/** `html` attribute while the phone menu is open: the page behind does not scroll (n1.css). */
const MENU_ATTR = "data-n1-menu";

/**
 * The top of every page (spec `site-chrome`, "Topo"): the mark, the Resumo,
 * the sections of the home, the search, the sound, the language and Contato.
 * Fixed over the page; past 48 px of scroll it turns solid. The orange line
 * at its base is how much of the page has been read. On the home, the item
 * of the section being read is current (`aria-current="location"`); in the
 * projects or the career, that item is the page. Below 1031 px the sections
 * go into the phone menu, with the search, the pages and the CLI version.
 */
export function Masthead({ locale, labels }: { locale: TerminalLocale; labels: N1Labels }) {
  const pathname = usePathname();
  const here = currentPage(pathname);
  const home = here?.page === "home" && here.exact;
  const hydrated = useHydrated();
  const header = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const nav = useRef<HTMLElement>(null);
  const navId = useId();
  const [expanded, setExpanded] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [current, setCurrent] = useState(-1);
  const shown = useRef({ scrolled: false, current: -1, read: -1 });

  useScene(null, {
    read: ({ y, vh, scrollHeight }) => {
      let item = -1;
      if (home) {
        const contact = document.getElementById("contact");
        const tops = NAV_SECTIONS.map((id) => {
          const element = document.getElementById(id);
          return element ? measure(element).top : Infinity;
        });
        item = currentItem(tops, contact ? measure(contact).top : Infinity, vh);
      }
      return { scrolled: isScrolled(y), read: readingProgress(y, scrollHeight, vh), item };
    },
    write: ({ scrolled: past, read, item }) => {
      const last = shown.current;
      if (read !== last.read) {
        header.current?.style.setProperty("--read", read.toFixed(4));
        last.read = read;
      }
      if (past !== last.scrolled) {
        last.scrolled = past;
        document.documentElement.toggleAttribute(SCROLLED_ATTR, past);
        setScrolled(past);
      }
      if (item !== last.current) {
        last.current = item;
        setCurrent(item);
      }
    },
  });

  // A new page closes the menu (during the render, so it never shows open over
  // the new page), and is measured again from its own top.
  const [menuPath, setMenuPath] = useState(pathname);
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setExpanded(false);
  }
  useEffect(() => requestScene(), [pathname]);

  useEffect(() => () => document.documentElement.removeAttribute(SCROLLED_ATTR), []);

  // The phone menu. Its items come before its button in the HTML (they are
  // the sections of the top on a wide screen), so opening it takes the focus
  // to the first of them: Tab then walks the menu, the controls and the
  // button, in the order they are seen. It closes on Esc (the focus back on
  // its button), on a tap outside the top, when the focus leaves the top (the
  // page behind it is covered), and when the screen grows past the phone
  // layout.
  useEffect(() => {
    if (!expanded) return;
    const root = document.documentElement;
    const top = header.current;
    root.setAttribute(MENU_ATTR, "");
    nav.current?.querySelector<HTMLElement>("a[href], button")?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setExpanded(false);
      menuButton.current?.focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !top?.contains(event.target)) setExpanded(false);
    };
    // Only a focus that goes somewhere else in the page: switching windows leaves it open.
    const onFocusOut = (event: FocusEvent) => {
      if (event.relatedTarget instanceof Node && !top?.contains(event.relatedTarget)) setExpanded(false);
    };
    const wide = window.matchMedia("(min-width: 1031px)");
    const onWide = () => wide.matches && setExpanded(false);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    top?.addEventListener("focusout", onFocusOut);
    wide.addEventListener("change", onWide);
    return () => {
      root.removeAttribute(MENU_ATTR);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
      top?.removeEventListener("focusout", onFocusOut);
      wide.removeEventListener("change", onWide);
    };
  }, [expanded]);

  const close = () => setExpanded(false);
  /**
   * A window opened from the phone menu (the search, the Resumo): the menu
   * closes behind it, so the button that opened the window is hidden when the
   * window gives the focus back. The focus then goes to the menu's button,
   * where the visitor was, and not to the page's start.
   */
  const fromMenu = useRef(false);
  useEffect(() => {
    // Lost: on the page's start, or still on what the closed window held
    // (the browser moves it to the start only at its next frame).
    const lost = (active: Element | null) =>
      !active || active === document.body || !!active.closest("dialog:not([open])") || !(active.checkVisibility?.() ?? true);
    const onClose = (event: Event) => {
      if (!fromMenu.current || !(event.target instanceof HTMLDialogElement)) return;
      fromMenu.current = false;
      const back = () => {
        if (lost(document.activeElement)) menuButton.current?.focus({ preventScroll: true });
      };
      back();
      requestAnimationFrame(back);
    };
    // A dialog's `close` does not bubble: it is heard on its way down.
    document.addEventListener("close", onClose, true);
    return () => document.removeEventListener("close", onClose, true);
  }, []);
  // A choice in the menu closes it; a tap on its empty space does not.
  const onNavClick = (event: MouseEvent<HTMLElement>) => {
    if (!(event.target instanceof Element)) return;
    const choice = event.target.closest("a, button");
    if (!choice) return;
    if (expanded && choice.matches("button")) fromMenu.current = true;
    close();
  };

  const item = (section: NavSectionKey, index: number) => {
    const page = PAGE_OF[section];
    const inPage = page && here?.page === page;
    const link = inPage ? n1PageLink(locale, page) : n1SectionLink(locale, section);
    const ariaCurrent = inPage ? (here.exact ? "page" : "true") : home && current === index ? "location" : undefined;
    return (
      <Link key={section} className={styles.item} {...link} prefetch={home ? false : undefined} aria-current={ariaCurrent}>
        {labels.sections[section]}
      </Link>
    );
  };

  return (
    <header
      ref={header}
      className={`n1-root n1-island ${styles.mast}`}
      style={STILL}
      data-scrolled={scrolled ? "" : undefined}
      data-expanded={expanded ? "" : undefined}
      data-ready={hydrated ? "" : undefined}
    >
      <div className={`frame ${styles.head}`}>
        {/* On the home, a link to it would prefetch the page already here. */}
        <Link
          className={styles.brand}
          {...n1PageLink(locale, "home", close)}
          prefetch={home ? false : undefined}
          aria-label={labels.brand.label}
        >
          <BrandWords name={labels.brand.name} domain={labels.brand.domain} />
        </Link>

        <nav ref={nav} id={navId} className={styles.nav} aria-label={labels.nav} onClick={onNavClick}>
          <OverviewTrigger label={labels.overview.trigger} summaryHref={pageHref(locale, "summary")} />
          {NAV_SECTIONS.map(item)}
          <div className={styles.menuMore}>
            <SearchButton label={labels.search.open} className={styles.menuSearch}>
              <span>{labels.search.open}</span>
            </SearchButton>
            <ul className={styles.menuPages} aria-label={labels.pagesLabel}>
              {MENU_PAGES.map((page) => (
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
          </div>
        </nav>

        <div className={styles.controls}>
          <SearchButton label={labels.search.open} shortcut />
          <SoundButton labels={labels.sound} />
          <N1LanguageLink locale={locale} short={labels.language} name={labels.languageNames[locale === "en" ? "pt-BR" : "en"]} />
          <Link className={styles.contact} {...n1SectionLink(locale, "contact", close)} prefetch={home ? false : undefined}>
            <span>{labels.contact}</span>
            <Icon name="ne" />
          </Link>
          <button
            ref={menuButton}
            type="button"
            className={styles.menu}
            aria-expanded={expanded}
            aria-controls={navId}
            aria-label={labels.menu}
            data-js=""
            onClick={() => setExpanded((open) => !open)}
          >
            <i />
            <i />
          </button>
        </div>
      </div>
      <div className={styles.reading} aria-hidden="true" />
    </header>
  );
}
