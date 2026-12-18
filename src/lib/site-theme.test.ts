// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { paintThemeColor, setSiteTheme } from "@/components/site-theme";
import {
  CLI_PAGE,
  isSiteTheme,
  resolveSiteTheme,
  SITE_THEME_KEY,
  SITE_THEME_SWATCH,
  SITE_THEMES,
  siteThemeBootScript,
  THEME_COLOR_FALLBACK,
} from "./site-theme";
import { paletteBlocks, readBlocks, readPalettes, type Tokens } from "./site-tokens";
import { N1_BAR } from "./n1/motion-preference";
import { themeBootScript } from "./theme-boot";

const root = document.documentElement;

/**
 * The table of the "Temas" section of docs/design/fundamentos.md: `--c1` /
 * `--c2` share a row. The "N1" section has tables of its own (n1/tokens.test.ts).
 */
function designTable(): Record<string, Tokens> {
  const themes: Record<string, Tokens> = { dusk: {}, light: {}, dracula: {} };
  const columns = Object.keys(themes);
  const doc = readFileSync("docs/design/fundamentos.md", "utf8");
  const start = doc.indexOf("\n## Temas");
  for (const line of doc.slice(start, doc.indexOf("\n## ", start + 1)).split("\n")) {
    const cells = line.split("|").map((cell) => cell.trim());
    const names = cells[1]?.match(/--[a-z0-9-]+/g);
    if (!names) continue;
    columns.forEach((theme, i) => {
      const values = cells[i + 2]?.match(/#[0-9a-f]{6}/gi) ?? [];
      names.forEach((name, j) => {
        if (values[j]) themes[theme][name] = values[j];
      });
    });
  }
  return themes;
}

/**
 * Runs the backoffice's boot script the way the parser does, in the global
 * scope: the three themes are the backoffice's (the public site has one look).
 */
function boot() {
  for (const name of root.getAttributeNames()) root.removeAttribute(name);
  (0, eval)(siteThemeBootScript);
}

/** The boot script of the [lang] layout: the CLI version's preferences and N1's (n1/motion-preference.test.ts). */
function siteBoot() {
  for (const name of root.getAttributeNames()) root.removeAttribute(name);
  (0, eval)(themeBootScript);
}

function system({ light }: { light: boolean }) {
  window.matchMedia = vi.fn((query: string) => ({
    matches: query === "(prefers-color-scheme: light)" && light,
  })) as unknown as typeof window.matchMedia;
}

beforeEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  system({ light: false });
});

describe("tokens", () => {
  it("match the table of docs/design/fundamentos.md, theme by theme", () => {
    const table = designTable();
    expect(Object.keys(table.dusk).length).toBe(18);
    expect(readPalettes()).toEqual(table);
  });

  it("repeat the light palette for a visitor without JavaScript whose system is light", () => {
    const block = paletteBlocks().find(({ media }) => media);
    expect(block?.media).toBe("@media (prefers-color-scheme: light)");
    expect(block?.selector).toContain(":root:not([data-site-theme]) .site-root");
    expect(block?.tokens).toEqual(paletteBlocks().find(({ selector }) => selector.includes('"light"'))?.tokens);
  });

  it("only exist where a site screen is: never on the CLI version", () => {
    for (const { selector } of readBlocks()) {
      if (selector.startsWith("@font-face") || selector.includes("view-transition")) continue;
      // Every alternative of every selector needs `.site-root` in the document.
      const inside = selector.startsWith(":is(") ? selector.slice(4, -1).split(", ") : [selector];
      for (const alternative of inside) expect(alternative).toMatch(/\.site-root/);
      expect(selector).not.toMatch(/data-theme\b|data-font/);
    }
  });

  it("are what the control that offers a theme shows", () => {
    const palettes = readPalettes();
    for (const theme of SITE_THEMES) {
      expect(SITE_THEME_SWATCH[theme]).toEqual([palettes[theme]["--beam"], palettes[theme]["--bg"]]);
    }
  });

  it("stay inside an island: of the page around it, only the scroll is the site's", () => {
    const around = readBlocks().filter(({ selector }) => selector.includes(":has(.site-root)"));
    expect(around.length).toBeGreaterThan(0);
    for (const { tokens } of around) {
      for (const name of Object.keys(tokens)) expect(name).toMatch(/^(--site-|scroll-)/);
    }
  });

  it("leave the CLI version's own tokens as they are", () => {
    const cli = readBlocks(readFileSync("src/app/globals.css", "utf8"));
    const soft = cli.find(({ selector }) => selector === ":root");
    expect(soft?.tokens["--bg"]).toBe("#282A36");
    for (const { selector } of cli) expect(selector).not.toMatch(/data-site-theme|site-root/);
  });
});

describe("resolveSiteTheme", () => {
  it("keeps a known choice, whatever the system prefers", () => {
    for (const theme of SITE_THEMES) {
      expect(resolveSiteTheme(theme, true)).toBe(theme);
      expect(resolveSiteTheme(theme, false)).toBe(theme);
    }
  });

  it("follows the system without a choice, or with one it does not know", () => {
    for (const saved of [null, undefined, "", "soft", "classic", "dark", "DUSK", 1]) {
      expect(isSiteTheme(saved)).toBe(false);
      expect(resolveSiteTheme(saved, true)).toBe("light");
      expect(resolveSiteTheme(saved, false)).toBe("dusk");
    }
  });
});

describe("the backoffice's boot script", () => {
  it("first visit: light when the system prefers light, dusk otherwise", () => {
    system({ light: true });
    boot();
    expect(root.getAttribute("data-site-theme")).toBe("light");
    system({ light: false });
    boot();
    expect(root.getAttribute("data-site-theme")).toBe("dusk");
    // Following the system is not a choice.
    expect(localStorage.getItem(SITE_THEME_KEY)).toBeNull();
  });

  it("saved choice: applied over the system", () => {
    system({ light: true });
    for (const theme of SITE_THEMES) {
      localStorage.setItem(SITE_THEME_KEY, theme);
      boot();
      expect(root.getAttribute("data-site-theme")).toBe(theme);
    }
  });

  it("invalid value: the system, without error and without rewriting it", () => {
    system({ light: true });
    localStorage.setItem(SITE_THEME_KEY, "classic");
    expect(boot).not.toThrow();
    expect(root.getAttribute("data-site-theme")).toBe("light");
    expect(localStorage.getItem(SITE_THEME_KEY)).toBe("classic");
  });

  it("blocked storage: the system", () => {
    system({ light: true });
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("denied", "SecurityError");
    });
    expect(boot).not.toThrow();
    expect(root.getAttribute("data-site-theme")).toBe("light");
  });

  it("no matchMedia: dusk", () => {
    window.matchMedia = undefined as unknown as typeof window.matchMedia;
    expect(boot).not.toThrow();
    expect(root.getAttribute("data-site-theme")).toBe("dusk");
  });

});

describe("the site's boot script", () => {
  it("blocked storage: the CLI version's defaults", () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("denied", "SecurityError");
    });
    expect(siteBoot).not.toThrow();
    expect(root.getAttribute("data-theme")).toBe("soft");
    expect(root.getAttribute("data-font")).toBe("caskaydia");
  });

  it("leaves a theme saved by the old site where it is, for the backoffice, and reads the CLI version's", () => {
    localStorage.setItem(SITE_THEME_KEY, "light");
    localStorage.setItem("maarkn-theme", "classic");
    localStorage.setItem("maarkn-font", "daddytime");
    siteBoot();
    expect(root.hasAttribute("data-site-theme")).toBe(false);
    expect(root.getAttribute("data-theme")).toBe("classic");
    expect(root.getAttribute("data-font")).toBe("daddytime");
    expect(localStorage.getItem(SITE_THEME_KEY)).toBe("light");

    // The CLI version's migration of legacy values does not reach the backoffice's key.
    localStorage.setItem("maarkn-theme", "dev");
    localStorage.setItem(SITE_THEME_KEY, "dracula");
    siteBoot();
    expect(localStorage.getItem("maarkn-theme")).toBe("soft");
    expect(localStorage.getItem(SITE_THEME_KEY)).toBe("dracula");
  });

  it("is rendered by the layout as the one inline script, before anything else in <body>", () => {
    const layout = readFileSync("src/app/[lang]/layout.tsx", "utf8");
    const body = layout.slice(layout.indexOf("<body"));
    expect(body.indexOf("themeBootScript")).toBeGreaterThan(0);
    expect(body.indexOf("themeBootScript")).toBeLessThan(body.indexOf("<ThemeProvider>"));
    // next/script's `beforeInteractive` queues inline code for after the first paint.
    expect(layout).not.toMatch(/from "next\/script"/);
    expect(layout.match(/<script\s/g)?.length).toBe(2); // this one and the JSON-LD data
  });
});

describe("browser bar", () => {
  /** The colour the browser takes: the first `theme-color` whose media matches (here, the one without media). */
  const bar = () =>
    [...document.head.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].find((m) => !m.media)?.content;

  beforeEach(() => {
    document.head.innerHTML = "";
    document.body.innerHTML = "";
    window.history.replaceState(null, "", "/en");
  });

  it("is the top of N1 on the site, before the first paint, whatever theme the old site saved", () => {
    for (const theme of [...SITE_THEMES, null]) {
      if (theme) localStorage.setItem(SITE_THEME_KEY, theme);
      system({ light: true });
      siteBoot();
      expect(bar()).toBe(N1_BAR);
    }
    window.history.replaceState(null, "", "/pt-BR/terminal");
    siteBoot();
    expect(bar()).toBe(CLI_PAGE);
    expect(document.head.querySelectorAll("meta[data-theme-color]")).toHaveLength(1);
  });

  it("is the top of N1 after a navigation to a page of N1, and the theme's around an island", () => {
    boot();
    setSiteTheme("light");
    document.body.innerHTML = '<main class="n1-root"></main>';
    paintThemeColor();
    expect(bar()).toBe(N1_BAR);
    document.body.innerHTML = '<div class="n1-root n1-island"></div>';
    paintThemeColor();
    expect(bar()).toBe("#dfe4ee");
  });

  it("in the backoffice, is the page of the theme, before the first paint, ahead of what the server rendered", () => {
    const fallback = document.createElement("meta");
    fallback.name = "theme-color";
    fallback.media = THEME_COLOR_FALLBACK[0].media;
    fallback.content = THEME_COLOR_FALLBACK[0].color;
    document.head.append(fallback);
    for (const theme of SITE_THEMES) {
      localStorage.setItem(SITE_THEME_KEY, theme);
      boot();
      expect(bar()).toBe(SITE_THEME_SWATCH[theme][1]);
      expect(document.head.firstElementChild?.getAttribute("content")).toBe(SITE_THEME_SWATCH[theme][1]);
    }
    expect(document.head.querySelectorAll("meta[data-theme-color]")).toHaveLength(1);
  });

  it("follows the system on a first visit, light included", () => {
    system({ light: true });
    boot();
    expect(bar()).toBe("#dfe4ee");
  });

  it("is the CLI version's page there, whatever the theme of the site", () => {
    window.history.replaceState(null, "", "/pt-BR/terminal");
    for (const theme of SITE_THEMES) {
      localStorage.setItem(SITE_THEME_KEY, theme);
      boot();
      expect(bar()).toBe(CLI_PAGE);
    }
    // A page of the site whose address only contains the word is the site's.
    window.history.replaceState(null, "", "/en/projects/terminal-app");
    localStorage.setItem(SITE_THEME_KEY, "light");
    boot();
    expect(bar()).toBe("#dfe4ee");
  });

  it("the CLI version's colour is the page of both palettes", () => {
    const cli = readBlocks(readFileSync("src/app/globals.css", "utf8"));
    expect(cli.find(({ selector }) => selector === ":root")?.tokens["--bg"]?.toLowerCase()).toBe(CLI_PAGE);
    expect(cli.find(({ selector }) => selector.includes("classic"))?.tokens["--bg"]).toBeUndefined();
  });

  it("without JavaScript, is the top of N1 on the site, and follows the system in the backoffice", () => {
    expect(readFileSync("src/app/[lang]/layout.tsx", "utf8")).toMatch(/themeColor: N1_BAR/);
    expect(THEME_COLOR_FALLBACK).toEqual([
      { media: "(prefers-color-scheme: dark)", color: readPalettes().dusk["--bg"] },
      { media: "(prefers-color-scheme: light)", color: readPalettes().light["--bg"] },
    ]);
  });

  it("changes with the theme, and with a navigation between the site and the CLI version", () => {
    boot();
    setSiteTheme("light");
    expect(bar()).toBe("#dfe4ee");
    setSiteTheme("dracula");
    expect(bar()).toBe("#282a36");

    document.body.innerHTML = '<div data-terminal-route=""></div>';
    setSiteTheme("light");
    expect(bar()).toBe(CLI_PAGE);
    document.body.innerHTML = "";
    paintThemeColor();
    expect(bar()).toBe("#dfe4ee");
  });

  it("comes back when a navigation took the meta away", () => {
    boot();
    document.head.innerHTML = "";
    paintThemeColor();
    expect(bar()).toBe(SITE_THEME_SWATCH.dusk[1]);
  });
});
