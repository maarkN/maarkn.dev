// @vitest-environment jsdom
/**
 * The key screen warns about the scope that publishes on the site (ADR 0005):
 * no scope comes checked, and checking `portfolio:publish` says the key is one
 * apart, not the daily one, in the language of the screen.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ADMIN_WORDS, WithAdminWords } from "@/components/admin/test-labels";

vi.mock("@/app/_actions/api-keys", () => ({ createApiKey: vi.fn() }));
vi.mock("sonner", () => ({ toast: { custom: vi.fn(), dismiss: vi.fn() } }));

const { CreateKeyDialog } = await import("./create-key-dialog");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// The Radix checkbox measures itself; jsdom has no ResizeObserver.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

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

const warning = () => document.querySelector("#key-publish-warning");
const checkbox = (scope: string) =>
  document.querySelector<HTMLButtonElement>(`#scope-${scope.replace(":", "-")}`)!;

function open(locale: "pt-BR" | "en" = "pt-BR") {
  const words = ADMIN_WORDS[locale];
  act(() =>
    root.render(
      <WithAdminWords locale={locale}>
        <CreateKeyDialog
          words={{
            create: words.apiKeys.create,
            vocab: { scope: words.vocab.scope, expiry: words.vocab.expiry },
            never: words.apiKeys.never,
            write: words.apiKeys.write,
          }}
        />
      </WithAdminWords>,
    ),
  );
  act(() => {
    container.querySelector<HTMLButtonElement>('[data-slot="dialog-trigger"]')!.click();
  });
}

describe("CreateKeyDialog — the scope that publishes", () => {
  it("starts with no scope checked, the publishing one included", () => {
    open();
    expect(checkbox("portfolio:publish").getAttribute("aria-checked")).toBe("false");
    expect(checkbox("portfolio:write").getAttribute("aria-checked")).toBe("false");
    expect(warning()).toBeNull();
  });

  it("warns once portfolio:publish is checked, and not for portfolio:write", () => {
    open();
    act(() => checkbox("portfolio:write").click());
    expect(warning()).toBeNull();
    act(() => checkbox("portfolio:publish").click());
    expect(warning()?.textContent).toContain("publica no site");
    expect(warning()?.textContent).toContain("separada da chave do dia a dia");
    act(() => checkbox("portfolio:publish").click());
    expect(warning()).toBeNull();
  });

  it("says it in English on an English screen", () => {
    open("en");
    act(() => checkbox("portfolio:publish").click());
    expect(warning()?.textContent).toBe(ADMIN_WORDS.en.apiKeys.create.publishWarning);
  });
});

// The word on each template button comes from the dictionary of the screen.
const TEMPLATES = ADMIN_WORDS["pt-BR"].apiKeys.create.templates;
const templateButton = (label: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent === label)!;
const checked = (scope: string) => checkbox(scope).getAttribute("aria-checked") === "true";

describe("CreateKeyDialog — key templates", () => {
  it("offers reading, every day and publishing", () => {
    open();
    for (const label of [TEMPLATES.read, TEMPLATES.daily, TEMPLATES.publish]) {
      expect(templateButton(label)).toBeTruthy();
    }
    expect(TEMPLATES).toEqual({ read: "Só leitura", daily: "Dia a dia", publish: "Publicação" });
  });

  it("checks portfolio:publish only from the publishing template", () => {
    open();
    act(() => templateButton(TEMPLATES.read).click());
    expect(checked("portfolio:publish")).toBe(false);
    expect(checked("applications:write")).toBe(false);

    act(() => templateButton(TEMPLATES.daily).click());
    expect(checked("portfolio:publish")).toBe(false);
    expect(checked("portfolio:write")).toBe(true);
    expect(checked("applications:write")).toBe(true);
    expect(warning()).toBeNull();

    act(() => templateButton(TEMPLATES.publish).click());
    expect(checked("portfolio:publish")).toBe(true);
    expect(checked("applications:read")).toBe(false);
    expect(warning()?.textContent).toContain("publica no site");
  });

  it("leaves the calendar unchecked in every template", () => {
    open();
    for (const label of [TEMPLATES.read, TEMPLATES.daily, TEMPLATES.publish]) {
      act(() => templateButton(label).click());
      expect(checked("calendar:read")).toBe(false);
      expect(checked("calendar:write")).toBe(false);
    }
  });

  it("names the templates and says what they leave out, in English on an English screen", () => {
    const en = ADMIN_WORDS.en.apiKeys.create;
    open("en");
    for (const label of [en.templates.read, en.templates.daily, en.templates.publish]) {
      expect(templateButton(label).getAttribute("aria-describedby")).toBe("key-templates-help");
    }
    expect(document.querySelector("#key-templates-help")?.textContent).toBe(en.templatesHelp);
  });
});
