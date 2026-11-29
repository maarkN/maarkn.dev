// @vitest-environment jsdom
/**
 * Undoing a publication by draft from the backoffice (ADR 0005): the control
 * says what undoing costs, sends the fields it said would lose an edit, and is
 * not offered when it would delete what the project gained afterwards.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({
  undo: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@/app/_actions/project-drafts", () => ({ undoProjectPublication: calls.undo }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: calls.push, refresh: calls.refresh }) }));
vi.mock("sonner", () => ({ toast: { success: calls.success, error: calls.error } }));

const { UndoPublication } = await import("./undo-publication");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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

const PUBLICATION = {
  publishedBy: "mcp:daily (mk_test_ab12cd34)",
  publishedAt: "29/11/2026 10:00",
  created: false,
  editedAfter: [] as string[],
  addedAfter: [] as string[],
};

function render(publication: Partial<typeof PUBLICATION> = {}) {
  act(() => root.render(<UndoPublication projectId="p1" publication={{ ...PUBLICATION, ...publication }} />));
}

const buttonByText = (text: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find((button) =>
    button.textContent?.includes(text),
  );

function openDialog() {
  act(() => buttonByText("[ desfazer publicação ]")!.click());
  return document.querySelector('[role="alertdialog"]')!;
}

async function confirm() {
  await act(async () => {
    buttonByText("[ desfazer ]")!.click();
  });
}

describe("UndoPublication", () => {
  it("says who published and when, and undoes on confirmation", async () => {
    calls.undo.mockResolvedValue({ ok: true, data: { slug: "demo", removed: false }, message: "Publicação desfeita." });
    render();
    expect(container.textContent).toContain("Publicada por mcp:daily (mk_test_ab12cd34) em 29/11/2026 10:00.");

    const dialog = openDialog();
    expect(dialog.textContent).toContain("voltam ao que eram antes dela");
    expect(dialog.textContent).not.toContain("perdem essa edição");
    await confirm();

    expect(calls.undo).toHaveBeenCalledWith("p1", []);
    expect(calls.success).toHaveBeenCalledWith("Publicação desfeita.");
    expect(calls.refresh).toHaveBeenCalled();
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
  });

  it("names the fields edited after the publication and sends them as confirmed", async () => {
    calls.undo.mockResolvedValue({ ok: true, data: { slug: "demo", removed: false } });
    render({ editedAfter: ["taglinePt", "stack"] });
    const dialog = openDialog();
    expect(dialog.textContent).toContain("Editados depois da publicação, perdem essa edição: taglinePt, stack.");
    await confirm();
    expect(calls.undo).toHaveBeenCalledWith("p1", ["taglinePt", "stack"]);
  });

  it("goes back to the list when the undone publication had created the project", async () => {
    calls.undo.mockResolvedValue({ ok: true, data: { slug: "fresh", removed: true }, message: "Publicação desfeita. O projeto saiu do site." });
    render({ created: true });
    expect(container.textContent).toContain(", criando o projeto.");
    expect(openDialog().textContent).toContain("O projeto sai do site");
    await confirm();
    expect(calls.push).toHaveBeenCalledWith("/admin/projects");
    expect(calls.refresh).not.toHaveBeenCalled();
  });

  it("keeps the dialog open and shows a refusal", async () => {
    calls.undo.mockResolvedValue({ ok: false, message: "Editado depois da publicação: rolePt." });
    render();
    openDialog();
    await confirm();
    expect(calls.error).toHaveBeenCalledWith("Editado depois da publicação: rolePt.");
    expect(calls.refresh).not.toHaveBeenCalled();
    expect(document.querySelector('[role="alertdialog"]')).not.toBeNull();
  });

  it("is not offered when removing the project would take what it gained afterwards", () => {
    render({ created: true, addedAfter: ["1 imagem na galeria", "a capa"] });
    expect(buttonByText("[ desfazer publicação ]")).toBeUndefined();
    expect(container.textContent).toContain("o projeto ganhou 1 imagem na galeria, a capa, que sairiam junto com ele");
  });
});
