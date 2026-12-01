// @vitest-environment jsdom
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Switch } from "./switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";

/**
 * The primitives of `ui/` came from a shadcn style written for Base UI, whose
 * parts carry `data-open`, `data-active`, `data-checked`. Radix writes the
 * state in one attribute, `data-state="open"`, and the orientation in
 * `data-orientation`, so a Tailwind variant such as `data-active:` matched
 * nothing: the active tab of the dossier looked like the others and the thumb
 * of a switch never moved. The variants name the attribute Radix writes.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** A variant on an attribute Radix never writes: `data-open:`, `group-data-horizontal/tabs:`. */
const DEAD_VARIANT = /(?<![\w[-])(?:group-|peer-)?data-(?:active|open|closed|checked|unchecked|horizontal|vertical|inset)(?:\/[\w-]+)?:/;

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

describe("Tailwind variants of the Radix primitives", () => {
  // The primitives of `ui/` are Radix; a component of its own may set a
  // `data-active` of its own (the charts do), and that variant is real there.
  it("name only attributes Radix writes", () => {
    const root = join(process.cwd(), "src", "components", "ui");
    const offenders = sources(root).flatMap((file) =>
      readFileSync(file, "utf8")
        .split("\n")
        .flatMap((line, index) => (DEAD_VARIANT.test(line) ? [`${file.slice(root.length + 1)}:${index + 1}`] : [])),
    );
    expect(offenders).toEqual([]);
  });

  describe("in the browser", () => {
    let root: Root;
    let container: HTMLDivElement;
    beforeEach(() => {
      container = document.createElement("div");
      document.body.append(container);
      root = createRoot(container);
    });
    afterEach(() => {
      act(() => root.unmount());
      container.remove();
    });

    it("the active tab carries data-state=active, which its classes style, and aria-selected", () => {
      act(() =>
        root.render(
          <Tabs defaultValue="b">
            <TabsList>
              <TabsTrigger value="a">A</TabsTrigger>
              <TabsTrigger value="b">B</TabsTrigger>
            </TabsList>
            <TabsContent value="a">a</TabsContent>
            <TabsContent value="b">b</TabsContent>
          </Tabs>,
        ),
      );
      const [first, second] = container.querySelectorAll<HTMLElement>('[role="tab"]');
      expect(second.dataset.state).toBe("active");
      expect(second.getAttribute("aria-selected")).toBe("true");
      expect(first.dataset.state).toBe("inactive");
      expect(second.className).toContain("data-[state=active]:");
      expect(container.querySelector('[data-slot="tabs"]')?.getAttribute("data-orientation")).toBe("horizontal");
    });

    it("a switch carries data-state=checked, which moves its thumb", () => {
      act(() => root.render(<Switch defaultChecked aria-label="On" />));
      const thumb = container.querySelector<HTMLElement>('[data-slot="switch-thumb"]')!;
      expect(thumb.dataset.state).toBe("checked");
      expect(thumb.className).toContain("data-[state=checked]:translate-x");
    });
  });
});
