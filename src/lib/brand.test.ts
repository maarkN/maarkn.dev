import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";
import { staleIcons } from "../../scripts/favicons";
import { HOME_ICON, ICON_COLORS, MARK, TAB_ICON, iconSvg } from "./brand";
import { readPalettes } from "./site-tokens";

describe("the icons", () => {
  it("are the mark of the top, in the colours of dusk", () => {
    const dusk = readPalettes().dusk;
    expect(ICON_COLORS).toEqual({ plate: dusk["--bg"], outer: dusk["--ink"], inner: dusk["--beam"] });
    // The top draws the same paths.
    const top = readFileSync("src/components/site/icons.tsx", "utf8");
    expect(top).toMatch(/viewBox=\{MARK\.viewBox\}/);
    expect(top).toMatch(/d=\{MARK\.inner\}/);
    const tab = iconSvg(TAB_ICON);
    for (const d of [...MARK.outer, MARK.inner]) expect(tab).toContain(`d="${d}"`);
  });

  it("round the tab's icon and fill the home screen's, keeping the mark in the safe circle", () => {
    expect(iconSvg(TAB_ICON)).toMatch(/rx="7"/);
    expect(iconSvg(HOME_ICON)).not.toMatch(/rx=/);
    // A maskable icon is cut to a circle of 80% of its side; the mark's corners stay inside.
    const half = (30 * HOME_ICON.scale) / 2;
    expect(Math.hypot(half, half)).toBeLessThanOrEqual(32 * 0.4);
  });

  it("on disk are what the mark makes (scripts/favicons.tsx)", async () => {
    expect(await staleIcons()).toEqual([]);
  }, 20000);
});

describe("the manifest", () => {
  it("names the site, opens where the proxy picks the language and paints with the icons' plate", () => {
    const m = manifest();
    expect(m.name).toBe("Marco Filho · maarkn.dev");
    expect(m.start_url).toBe("/");
    expect(m.theme_color).toBe(ICON_COLORS.plate);
    expect(m.background_color).toBe(ICON_COLORS.plate);
    expect(m.icons?.map((icon) => icon.purpose)).toContain("maskable");
    for (const icon of m.icons ?? []) {
      expect(readFileSync(`public${icon.src}`).length).toBeGreaterThan(0);
    }
  });
});
