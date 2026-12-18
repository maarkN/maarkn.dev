import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";
import { staleIcons } from "../../scripts/favicons";
import { APP_COLOR, HOME_ICON, ICON_COLORS, MARK, TAB_ICON, iconSvg } from "./brand";
import { readN1Dark } from "./n1/tokens";

describe("the icons", () => {
  it("are the mark of the top, N1 in its own orange, on the prototype's plate", () => {
    expect(MARK.viewBox).toBe(`0 0 ${MARK.width} ${MARK.height}`);
    expect(ICON_COLORS).toEqual({ plate: "#090a0b", mark: "#ff5919" });
    // The colour of the mark's file, not the site's orange, and the token of n1.css.
    expect(MARK.color).toBe(readN1Dark()["--brand"]);
    expect(MARK.color).not.toBe(readN1Dark()["--orange"]);
    // The top draws the same shape.
    const top = readFileSync("src/components/site/icons.tsx", "utf8");
    expect(top).toMatch(/viewBox=\{MARK\.viewBox\}/);
    expect(top).toMatch(/d=\{MARK\.path\}/);
    const tab = iconSvg(TAB_ICON);
    expect(tab).toContain(`d="${MARK.path}"`);
    expect(tab).toContain(`fill="${ICON_COLORS.mark}"`);
  });

  it("round the tab's icon and fill the home screen's, keeping the whole mark in the safe circle", () => {
    expect(iconSvg(TAB_ICON)).toMatch(/rx="6"/);
    expect(iconSvg(HOME_ICON)).not.toMatch(/rx=/);
    // A maskable icon is cut to a circle of 80% of its side; the corners of the shape stay inside.
    const k = (32 * HOME_ICON.scale) / MARK.width;
    const half = { x: (MARK.extent.width * k) / 2, y: (MARK.extent.height * k) / 2 };
    expect(Math.hypot(half.x, half.y)).toBeLessThanOrEqual(32 * 0.4);
    // And the shape is centred on the plate: its extent is centred in the grid.
    expect(MARK.extent.x + MARK.extent.width / 2).toBe(MARK.width / 2);
    expect(MARK.extent.y + MARK.extent.height / 2).toBe(MARK.height / 2);
  });

  it("on disk are what the mark makes (scripts/favicons.tsx)", async () => {
    expect(await staleIcons()).toEqual([]);
  }, 20000);
});

describe("the manifest", () => {
  it("names the site, opens where the proxy picks the language and paints with the top of N1", () => {
    const m = manifest();
    expect(m.name).toBe("Marco Filho · maarkn.dev");
    expect(m.start_url).toBe("/");
    expect(APP_COLOR).toBe(readN1Dark()["--deep-2"]);
    expect(m.theme_color).toBe(APP_COLOR);
    expect(m.background_color).toBe(APP_COLOR);
    expect(m.icons?.map((icon) => icon.purpose)).toContain("maskable");
    for (const icon of m.icons ?? []) {
      expect(readFileSync(`public${icon.src}`).length).toBeGreaterThan(0);
    }
  });
});
