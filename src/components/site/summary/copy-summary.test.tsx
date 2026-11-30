// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ptBR from "@/dictionaries/pt-BR.json";
import { CopySummary } from "./copy-summary";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const labels = ptBR.site.summary.actions;
const TEXT = "Marco Filho — Tech Lead\n\nCargo: Tech Lead\n\nContatos\n- Mande email: contact@maarkn.dev\n";

let root: Root;
let container: HTMLDivElement;
const $ = <T extends Element = HTMLElement>(selector: string) => container.querySelector<T>(selector);

function clipboard(writeText: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root.render(<CopySummary text={TEXT} labels={labels} />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("copying the summary", () => {
  it("writes the plain text and says it did, in a live region that was already there", async () => {
    const writeText = vi.fn(async () => {});
    clipboard(writeText);
    expect($("[role=status]")).not.toBeNull();
    await act(async () => $<HTMLButtonElement>("button")!.click());
    expect(writeText).toHaveBeenCalledWith(TEXT);
    expect($("[role=status]")?.textContent).toContain(labels.copied);
  });

  it("when the browser refuses, says so and leaves the whole text selected to copy by hand", async () => {
    clipboard(async () => {
      throw new DOMException("blocked", "NotAllowedError");
    });
    await act(async () => $<HTMLButtonElement>("button")!.click());
    expect($("[role=status]")?.textContent).toContain(labels.copyFailed);
    const area = $<HTMLTextAreaElement>("[role=status] textarea")!;
    expect(area.value).toBe(TEXT);
    expect(area.readOnly).toBe(true);
    expect(document.activeElement).toBe(area);
    expect([area.selectionStart, area.selectionEnd]).toEqual([0, TEXT.length]);
  });

  it("also fails gracefully where there is no clipboard at all", async () => {
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    await act(async () => $<HTMLButtonElement>("button")!.click());
    expect($("[role=status]")?.textContent).toContain(labels.copyFailed);
  });

  it("renders the button on the server, hidden by the stylesheet when there is no JavaScript", () => {
    const html = renderToString(<CopySummary text={TEXT} labels={labels} />);
    expect(html).toContain(labels.copy);
    expect(html).toMatch(/class="[^"]*copy/);
  });
});
