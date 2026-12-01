// @vitest-environment jsdom
/**
 * Two applications at the same company (one per market) have the same name,
 * and the name is what is typed to delete one: the window says which of them
 * it is, in what it reads with it (its description), and deletes that one.
 *
 * An application that holds a sent document does not leave (`ON DELETE
 * RESTRICT`, Marco on 2026-11-29): the window says why and offers no deletion.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ActionResult } from "@/app/_actions/action-result";
import { ADMIN_WORDS, WithAdminWords } from "@/components/admin/test-labels";

vi.mock("sonner", () => ({ toast: { custom: vi.fn(), dismiss: vi.fn() } }));
const deleteApplication = vi.fn<(id: string, typed?: string) => Promise<ActionResult>>();
vi.mock("@/app/_actions/applications", () => ({
  deleteApplication: (id: string, typed?: string) => deleteApplication(id, typed),
}));

const { DeleteApplication } = await import("./delete-application");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  deleteApplication.mockReset();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function open(locale: "pt-BR" | "en", place: string | null, sentDocuments?: number) {
  act(() =>
    root.render(
      <WithAdminWords locale={locale}>
        <DeleteApplication
          id="app-ca"
          company="Acme"
          folderName="acme--backend-engineer-ca"
          role="Backend Engineer"
          place={place}
          sentDocuments={sentDocuments}
          words={ADMIN_WORDS[locale].applications.delete}
        />
      </WithAdminWords>,
    ),
  );
  // A programmatic click does not move the focus in jsdom, and the focus on the
  // opener is what Radix keeps to give back.
  act(() => {
    const trigger = container.querySelector("button")!;
    trigger.focus();
    trigger.click();
  });
  const dialog = document.querySelector<HTMLElement>('[role="alertdialog"]')!;
  const description = document.getElementById(dialog.getAttribute("aria-describedby")!)!;
  return { dialog, description: description.textContent!.replace(/\s+/g, " ") };
}

describe("DeleteApplication", () => {
  it("says which application it is, with the job, the place and the folder", () => {
    const { dialog, description } = open("pt-BR", "Canadá · Toronto");
    expect(dialog.textContent).toContain("Excluir a candidatura Acme?");
    expect(description).toContain("Backend Engineer · Canadá · Toronto");
    expect(description).toContain("Pasta no vault: acme--backend-engineer-ca.");
  });

  it("in English, and without a place", () => {
    const { description } = open("en", null);
    expect(description).toContain("Backend Engineer");
    expect(description).not.toContain(" · ");
    expect(description).toContain("Vault folder: acme--backend-engineer-ca.");
  });

  it("deletes the application of the row, by its id", async () => {
    deleteApplication.mockResolvedValue({ ok: true, message: "ok" });
    const { dialog } = open("pt-BR", null);
    const field = dialog.querySelector<HTMLInputElement>("input")!;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    act(() => {
      setter.call(field, "Acme");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => document.querySelector<HTMLButtonElement>('[data-slot="alert-dialog-action"]')!.click());
    expect(deleteApplication).toHaveBeenCalledWith("app-ca", "Acme");
  });

  it("says what goes with it without promising that a document leaves: events and checklist go, documents do not", () => {
    const { description } = open("pt-BR", null);
    expect(description).toContain("Eventos, entrevistas e checklist desta candidatura vão junto");
    expect(description).toContain("a empresa, a vaga, os contatos e os textos do vault permanecem");
    expect(description).not.toMatch(/Documentos[^.]*vão junto/);
  });
});

describe("DeleteApplication with a sent document", () => {
  const cancel = () => document.querySelector<HTMLButtonElement>('[data-slot="alert-dialog-cancel"]')!;

  it("says the application has a sent document and that this is why it cannot be deleted", () => {
    const { description } = open("pt-BR", null, 1);
    expect(description).toContain(
      "Esta candidatura tem 1 documento enviado e por isso não pode ser excluída: documento enviado não se apaga, nem a candidatura que o guarda.",
    );
    expect(description).toContain("Pasta no vault: acme--backend-engineer-ca.");
    expect(description).not.toContain("Não dá para desfazer.");
  });

  it("offers no deletion: no field, no button that deletes, only close", () => {
    const { dialog, description } = open("pt-BR", null, 2);
    expect(description).toContain("tem 2 documentos enviados");
    expect(dialog.querySelector("input")).toBeNull();
    expect(document.querySelector('[data-slot="alert-dialog-action"]')).toBeNull();
    expect(dialog.querySelectorAll("button")).toHaveLength(1);
    expect(cancel().textContent).toBe("Fechar");
    expect(dialog.textContent).not.toContain("Tentar de novo");
    expect(deleteApplication).not.toHaveBeenCalled();
  });

  it("the default is still to leave: the focus is on close", () => {
    open("pt-BR", null, 1);
    expect(document.activeElement).toBe(cancel());
  });

  it("in English, with the number", () => {
    const { description } = open("en", null, 3);
    expect(description).toContain(
      "This application has 3 sent documents, so it cannot be deleted: a sent document is never deleted, and neither is the application that holds it.",
    );
    expect(cancel().textContent).toBe("Close");
  });
});
