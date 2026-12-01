// @vitest-environment jsdom
/**
 * Undoing a publication by draft from the backoffice (ADR 0005): the control
 * says which publication it undoes and what undoing costs, sends that
 * publication and the fields it said would lose an edit, draws the page again
 * after a refusal, asks for the project's name typed when undoing removes the
 * project, as a delete does (admin AGENTS.md §6, A11), and is not offered when
 * it would delete what the project gained afterwards. It speaks the language
 * of the screen it is on, from the words it is given (A4); here, Portuguese.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Untranslated } from "@/components/admin/admin-locale";
import { WithAdminWords } from "@/components/admin/test-labels";
import ptBR from "@/dictionaries/pt-BR.json";

const calls = vi.hoisted(() => ({
  undo: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@/app/_actions/project-drafts", () => ({ undoProjectPublication: calls.undo }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: calls.push, refresh: calls.refresh }) }));
vi.mock("@/components/admin/notify", () => ({
  useNotify: () => ({ success: calls.success, error: calls.error, info: vi.fn(), warning: vi.fn() }),
}));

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
  id: "pub1",
  publishedBy: "mcp:daily (mk_test_ab12cd34)",
  publishedAt: "29/11/2026 10:00",
  created: false,
  fields: [] as string[],
  editedAfter: [] as string[],
  addedAfter: [] as string[],
};

const PROJECT = { id: "p1", name: "Fresh", slug: "fresh" };

/** As the edit page renders it: keyed by the publication. */
function render(publication: Partial<typeof PUBLICATION> = {}) {
  const shown = { ...PUBLICATION, ...publication };
  act(() =>
    root.render(
      <WithAdminWords locale="en">
        <Untranslated>
          <UndoPublication key={shown.id} project={PROJECT} publication={shown} words={ptBR.admin.drafts.undo} />
        </Untranslated>
      </WithAdminWords>,
    ),
  );
}

const buttonByText = (text: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find((button) =>
    button.textContent?.includes(text),
  );

function openDialog() {
  act(() => buttonByText("Desfazer publicação")!.click());
  return document.querySelector('[role="alertdialog"]')!;
}

const confirmButton = () => document.querySelector<HTMLButtonElement>('[data-slot="alert-dialog-action"]')!;
const nameInput = () => document.querySelector<HTMLInputElement>("#confirm-undo-p1");

async function confirm() {
  await act(async () => {
    confirmButton().click();
  });
}

function type(value: string) {
  const input = nameInput()!;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  act(() => {
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("UndoPublication", () => {
  it("says who published and when, and undoes on confirmation", async () => {
    calls.undo.mockResolvedValue({ ok: true, data: { slug: "demo", removed: false }, message: "Publicação desfeita." });
    render();
    expect(container.textContent).toContain("Publicada por mcp:daily (mk_test_ab12cd34) em 29/11/2026 10:00.");

    const dialog = openDialog();
    expect(dialog.textContent).toContain("Publicada por mcp:daily (mk_test_ab12cd34) em 29/11/2026 10:00.");
    expect(dialog.textContent).toContain("voltam ao que eram antes dela");
    expect(dialog.textContent).not.toContain("perdem essa edição");
    // Nothing is removed: no name to type.
    expect(nameInput()).toBeNull();
    expect(confirmButton().disabled).toBe(false);
    expect(confirmButton().textContent).toBe("Desfazer publicação");
    expect(confirmButton().dataset.variant).toBe("default");
    await confirm();

    expect(calls.undo).toHaveBeenCalledWith("p1", "pub1", []);
    expect(calls.success).toHaveBeenCalledWith("Publicação desfeita.");
    expect(calls.refresh).toHaveBeenCalled();
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
  });

  it("names the fields edited after the publication and sends them as confirmed", async () => {
    calls.undo.mockResolvedValue({ ok: true, data: { slug: "demo", removed: false } });
    render({ fields: ["taglinePt", "stack"], editedAfter: ["taglinePt", "stack"] });
    expect(container.textContent).toContain("Mudou: taglinePt, stack.");
    const dialog = openDialog();
    expect(dialog.textContent).toContain("Mudou: taglinePt, stack.");
    expect(dialog.textContent).toContain("Editados depois da publicação, perdem essa edição: taglinePt, stack.");
    // Losing an edit is a cost: the button says so in the colour of an error.
    expect(confirmButton().dataset.variant).toBe("destructive");
    await confirm();
    expect(calls.undo).toHaveBeenCalledWith("p1", "pub1", ["taglinePt", "stack"]);
  });

  it("asks for the project's name when undoing removes the project", async () => {
    render({ created: true });
    const dialog = openDialog();
    expect(dialog.textContent).toContain("O projeto é excluído e sai do site");
    // The label of the field is the one of `ConfirmDelete`, in the screen's Portuguese.
    expect(document.querySelector('label[for="confirm-undo-p1"]')?.textContent).toBe(
      "Para confirmar, digite o nome: Fresh",
    );
    expect(confirmButton().textContent).toBe("Desfazer e excluir o projeto");
    expect(confirmButton().dataset.variant).toBe("destructive");

    expect(confirmButton().disabled).toBe(true);
    type("Fres");
    expect(confirmButton().disabled).toBe(true);
    type("fresh");
    expect(confirmButton().disabled).toBe(true);
    await confirm();
    expect(calls.undo).not.toHaveBeenCalled();
    type("Fresh");
    expect(confirmButton().disabled).toBe(false);
  });

  it("forgets the typed name when the dialog closes", () => {
    render({ created: true });
    openDialog();
    type("Fresh");
    act(() => buttonByText("Cancelar")!.click());
    openDialog();
    expect(nameInput()!.value).toBe("");
    expect(confirmButton().disabled).toBe(true);
  });

  it("goes back to the list when the undone publication had created the project", async () => {
    calls.undo.mockResolvedValue({ ok: true, data: { slug: "fresh", removed: true }, message: "Publicação desfeita. O projeto saiu do site." });
    render({ created: true });
    expect(container.textContent).toContain("Ela criou o projeto.");
    openDialog();
    type("Fresh");
    await confirm();
    expect(calls.undo).toHaveBeenCalledWith("p1", "pub1", []);
    expect(calls.push).toHaveBeenCalledWith("/admin/projects");
    expect(calls.refresh).not.toHaveBeenCalled();
  });

  it("keeps the dialog open, shows a refusal and draws the page again", async () => {
    calls.undo.mockResolvedValue({ ok: false, message: "Editado depois da publicação: rolePt." });
    render();
    openDialog();
    await confirm();
    expect(calls.error).toHaveBeenCalledWith("Editado depois da publicação: rolePt.");
    // The screen is behind the database: without this, every later
    // confirmation would send what it sent now, and be refused again.
    expect(calls.refresh).toHaveBeenCalledTimes(1);
    expect(calls.success).not.toHaveBeenCalled();
    expect(document.querySelector('[role="alertdialog"]')).not.toBeNull();
  });

  it("after a refusal, names the field edited since and sends it with the next confirmation", async () => {
    calls.undo.mockResolvedValueOnce({ ok: false, message: "Editado depois da publicação: taglinePt." });
    render();
    openDialog();
    await confirm();
    expect(calls.undo).toHaveBeenLastCalledWith("p1", "pub1", []);

    // The page drawn again by the refresh: same publication, the edit now known.
    render({ editedAfter: ["taglinePt"] });
    const dialog = document.querySelector('[role="alertdialog"]')!;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain("perdem essa edição: taglinePt.");

    calls.undo.mockResolvedValueOnce({ ok: true, data: { slug: "fresh", removed: false } });
    await confirm();
    expect(calls.undo).toHaveBeenLastCalledWith("p1", "pub1", ["taglinePt"]);
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
  });

  it("closes the dialog drawn for a publication when the page shows a later one", async () => {
    calls.undo.mockResolvedValueOnce({ ok: false, message: "Houve outra publicação deste projeto." });
    render({ created: true });
    openDialog();
    type("Fresh");
    await confirm();

    // The page drawn again by the refresh shows the publication that came after.
    render({ id: "pub2", publishedBy: "mcp:publish (mk_test_ef56ab78)", created: false, fields: ["rolePt"] });
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
    expect(container.textContent).toContain("Publicada por mcp:publish (mk_test_ef56ab78) em 29/11/2026 10:00. Mudou: rolePt.");

    // Undoing it takes a new confirmation, which names it and sends it.
    calls.undo.mockResolvedValueOnce({ ok: true, data: { slug: "fresh", removed: false } });
    const dialog = openDialog();
    expect(dialog.textContent).toContain("Publicada por mcp:publish (mk_test_ef56ab78) em 29/11/2026 10:00. Mudou: rolePt.");
    await confirm();
    expect(calls.undo).toHaveBeenLastCalledWith("p1", "pub2", []);
  });

  it("is not offered when removing the project would take what it gained afterwards", () => {
    render({ created: true, addedAfter: ["1 imagem na galeria", "a capa"] });
    expect(buttonByText("Desfazer publicação")).toBeUndefined();
    expect(container.textContent).toContain("o projeto ganhou 1 imagem na galeria, a capa, que sairiam junto com ele");
  });
});
