// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/dictionaries/en.json";
import { ProcessSteps } from "./process-steps";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const t = en.site.home.process;
const LABELS = { list: t.label, step: t.step, happens: t.happens, part: t.part, get: t.get };
const LOOPS = [
  { key: "adjust", from: 3, to: 2, label: t.loops.adjust, between: t.loops.between },
  { key: "next", from: 5, to: 1, label: t.loops.next, between: t.loops.between },
];

let root: Root;
let container: HTMLDivElement;
let observed: ((entries: { isIntersecting: boolean }[]) => void) | null;
let still = false;

const $ = <T extends Element = HTMLElement>(selector: string) => container.querySelector<T>(selector)!;
const $$ = (selector: string) => [...container.querySelectorAll<HTMLElement>(selector)];
const selected = () => $("[role=tab][aria-selected=true]").textContent;
const shown = () => $("[role=tabpanel][data-selected]").querySelector("h3")?.textContent;
const tick = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const onScreen = (visible = true) => act(() => observed?.([{ isIntersecting: visible }]));
const render = () => act(() => root.render(<ProcessSteps steps={t.steps} loops={LOOPS} labels={LABELS} />));

beforeEach(() => {
  vi.useFakeTimers();
  observed = null;
  still = false;
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: typeof observed) {
        observed = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", () => ({ matches: still, addEventListener() {}, removeEventListener() {} }));
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the process", () => {
  it("has the five steps and both loops in the HTML, every step with its parts", () => {
    const html = document.createElement("div");
    html.innerHTML = renderToString(<ProcessSteps steps={t.steps} loops={LOOPS} labels={LABELS} />);
    expect([...html.querySelectorAll("[role=tab]")].map((tab) => tab.textContent)).toEqual(
      t.steps.map((step, i) => `${i + 1}${step.name}`),
    );
    expect(html.querySelectorAll("[role=tabpanel]")).toHaveLength(5);
    for (const step of t.steps) {
      for (const text of [step.happens, step.part, step.get]) expect(html.textContent).toContain(text);
    }
    expect(html.textContent).toContain("adjusts until it makes sense (from step 3 back to step 2)");
    expect(html.textContent).toContain("next cycle (from step 5 back to step 1)");
  });

  it("goes from step to step on its own while it is on screen", () => {
    render();
    expect(selected()).toBe("1I listen to the pain");
    tick(6000);
    expect(selected()).toBe("1I listen to the pain"); // not on screen yet
    onScreen();
    tick(6000);
    expect(selected()).toBe("2I propose paths");
    expect(shown()).toBe("Step 2 · I propose paths");
    tick(6000 * 4);
    expect(selected()).toBe("1I listen to the pain"); // around the cycle
    onScreen(false);
    tick(6000 * 2);
    expect(selected()).toBe("1I listen to the pain");
  });

  it("stops for good at the first interaction", () => {
    render();
    onScreen();
    act(() => $("[role=tab]:nth-child(4)").dispatchEvent(new Event("pointerdown", { bubbles: true })));
    act(() => $<HTMLButtonElement>("[role=tab]:nth-child(4)").click());
    expect(selected()).toBe("4I build");
    tick(6000 * 3);
    expect(selected()).toBe("4I build");
  });

  it("never moves on its own with reduced motion", () => {
    still = true;
    render();
    onScreen();
    tick(6000 * 3);
    expect(selected()).toBe("1I listen to the pain");
  });

  it("is a set of tabs for the keyboard", () => {
    render();
    const list = $("[role=tablist]");
    $<HTMLButtonElement>("[role=tab]").focus();
    const press = (key: string) =>
      act(() => void list.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));
    press("ArrowRight");
    expect(selected()).toBe("2I propose paths");
    expect(document.activeElement?.getAttribute("aria-selected")).toBe("true");
    press("End");
    expect(selected()).toBe("5I ship it live");
    press("ArrowRight");
    expect(selected()).toBe("1I listen to the pain");
    expect($$("[role=tab][tabindex='0']")).toHaveLength(1);
    // A key is an interaction: nothing moves on its own afterwards.
    onScreen();
    tick(6000 * 2);
    expect(selected()).toBe("1I listen to the pain");
  });
});
