// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/dictionaries/en.json";
import ptBR from "@/dictionaries/pt-BR.json";
import { WithAdminWords } from "@/components/admin/test-labels";

/**
 * The editor of a project (tasks 4.1 and 4.2 of rebrand-11-admin-screens): the
 * preview follows the form and shows what the site shows after saving, by the
 * same components; leaving with changes asks first; a refused field shows its
 * error; the gallery refuses a file that is not an image or is too big, says
 * why, and sends the others.
 */

const calls = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: calls.push, refresh: calls.refresh }),
  usePathname: () => "/admin/projects/p1/edit",
}));
vi.mock("@/components/admin/notify", () => ({
  useNotify: () => ({ success: calls.success, error: calls.error, info: vi.fn(), warning: calls.warning }),
}));

const { ProjectEditor } = await import("./editor");
const { GalleryEditor } = await import("./gallery");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// The frame of a hologram measures itself; jsdom has nothing to measure.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  vi.clearAllMocks();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const PROJECT = {
  id: "p1",
  slug: "fresh-tool",
  name: "Fresh tool",
  year: "2026",
  category: "web",
  status: "live",
  featured: false,
  monogram: "FT",
  accentFrom: "#4f6ef7",
  accentTo: "#22d3ee",
  stack: ["Go", "TypeScript"],
  sourceVisibility: "public",
  repoUrl: "https://github.com/example/fresh",
  demoUrl: null,
  caseUrl: null,
  tagline: "A summary",
  taglinePt: "Um resumo",
  description: null,
  descriptionPt: null,
  role: null,
  rolePt: null,
  features: ["First delivery"],
  featuresPt: ["Primeira entrega"],
  caseProblemPt: null,
  caseProblemEn: null,
  caseWorkPt: null,
  caseWorkEn: null,
  caseResultPt: null,
  caseResultEn: null,
  casePosition: null,
  coverImage: null,
};

const preview = {
  "pt-BR": {
    categories: ptBR.projects.categories,
    statuses: ptBR.projects.statuses,
    detail: { code: ptBR.projects.detail.code, sections: ptBR.projects.detail.sections },
  },
  en: {
    categories: en.projects.categories,
    statuses: en.projects.statuses,
    detail: { code: en.projects.detail.code, sections: en.projects.detail.sections },
  },
};
const EMPTY_SEED = {
  text: {
    en: { tagline: null, description: null, role: null, features: [] },
    "pt-BR": { tagline: null, description: null, role: null, features: [] },
  },
  cases: { en: { problem: null, work: null, result: null }, "pt-BR": { problem: null, work: null, result: null } },
};

type Save = (id: string | null, data: FormData) => Promise<{ ok: true; message?: string } | { ok: false; message: string; fieldErrors?: Record<string, string> }>;

function render(action: Save = vi.fn(async () => ({ ok: true as const, message: "Projeto salvo." }))) {
  act(() =>
    root.render(
      <WithAdminWords locale="pt-BR">
        {/* A link of the backoffice, as the menu draws one. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/admin">Visão geral</a>
        <ProjectEditor
          project={PROJECT}
          images={[]}
          seed={EMPTY_SEED}
          words={ptBR.admin.projectEditor}
          vocab={ptBR.admin.vocab}
          preview={preview}
          action={action}
        />
      </WithAdminWords>,
    ),
  );
  return action;
}

function type(id: string, value: string) {
  const field = document.getElementById(id) as HTMLTextAreaElement | HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value")!.set!;
  act(() => {
    setter.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

const button = (text: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === text)!;
const previewCard = () => container.querySelector("[data-preview] [inert] a, [data-preview] [inert] article")!;

describe("the preview", () => {
  it("follows the form as it is typed, in the language chosen", () => {
    render();
    act(() => button("Inglês").click());
    expect(container.querySelector("[data-preview-lang]")?.getAttribute("data-preview-lang")).toBe("en");
    type("project-tagline", "A summary changed in English");
    expect(previewCard().textContent).toContain("A summary changed in English");
    act(() => button("Português").click());
    expect(previewCard().textContent).toContain("Um resumo");
    expect(calls.push).not.toHaveBeenCalled();
  });

  it("falls back to the other language as the site does, and marks it", () => {
    render();
    act(() => button("Inglês").click());
    type("project-tagline", "");
    const text = container.querySelector("[data-preview] [inert]")!;
    const tagline = [...text.querySelectorAll("p")].find((p) => p.textContent === "Um resumo");
    expect(tagline?.getAttribute("lang")).toBe("pt-BR");
  });

  it("is not clickable", () => {
    render();
    expect(container.querySelector("[data-preview] [inert]")).not.toBeNull();
  });
});

describe("leaving", () => {
  it("with changes not saved, asks before going, and goes only on discard", () => {
    render();
    type("project-name", "Another name");
    act(() => (container.querySelector('a[href="/admin"]') as HTMLAnchorElement).click());
    const dialog = document.querySelector('[role="alertdialog"]');
    expect(dialog?.textContent).toContain("Sair sem salvar?");
    expect(calls.push).not.toHaveBeenCalled();
    act(() => button("Descartar alterações").click());
    expect(calls.push).toHaveBeenCalledWith("/admin");
  });

  it("without changes, goes at once", () => {
    render();
    const link = container.querySelector('a[href="/admin"]') as HTMLAnchorElement;
    const event = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });
    act(() => {
      link.dispatchEvent(event);
    });
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
  });
});

describe("a refused field", () => {
  it("shows its error and keeps what was typed", async () => {
    render(
      vi.fn(async () => ({
        ok: false as const,
        message: ptBR.admin.common.checkFields,
        fieldErrors: { demoUrl: ptBR.admin.projectEditor.errors.demoUrl },
      })),
    );
    type("project-demoUrl", "javascript:alert(1)");
    await act(async () => {
      (container.querySelector("form[data-project-editor]") as HTMLFormElement).requestSubmit();
    });
    const field = document.getElementById("project-demoUrl") as HTMLInputElement;
    expect(field.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById("project-demoUrl-error")?.textContent).toContain("http:// ou https://");
    expect(field.value).toBe("javascript:alert(1)");
  });
});

describe("the gallery", () => {
  it("refuses what is not an image or is too big, says why, and sends the others", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ url: "/uploads/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.png" })));
    vi.stubGlobal("fetch", fetch);
    const add = vi.fn(async () => ({ ok: true as const, message: "1 imagem entrou na galeria." }));
    act(() =>
      root.render(
        <WithAdminWords locale="pt-BR">
          <GalleryEditor
            projectId="p1"
            images={[]}
            words={ptBR.admin.gallery}
            actions={{ add, move: vi.fn(), captions: vi.fn(), remove: vi.fn() }}
          />
        </WithAdminWords>,
      ),
    );
    const input = document.getElementById("gallery-upload") as HTMLInputElement;
    const big = new File([new Uint8Array(8 * 1024 * 1024 + 1)], "huge.png", { type: "image/png" });
    const pdf = new File(["%PDF-"], "notes.pdf", { type: "application/pdf" });
    const ok = new File(["png"], "screen.png", { type: "image/png" });
    Object.defineProperty(input, "files", { value: [big, pdf, ok] });
    await act(async () => {
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    // Only the image that fits went up.
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(add).toHaveBeenCalledWith("p1", ["/uploads/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.png"]);
    const refused = [...container.querySelectorAll("[data-refused]")].map((line) => line.textContent);
    expect(refused).toEqual([
      "huge.png foi recusada: passa de 8 MB.",
      "notes.pdf foi recusada: não é uma imagem aceita (PNG, JPG, WebP, GIF ou AVIF).",
    ]);
    vi.unstubAllGlobals();
  });
});
