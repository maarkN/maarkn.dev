// @vitest-environment jsdom
import { act, type ComponentType } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NoticeOutlet } from "@/components/n1/kit/notice";
import { RH_SESSIONS } from "@/lib/n1/phone/remote-harness";
import Dermagenix from "./dermagenix";
import DoctorX from "./doctorx";
import RemoteHarness from "./remote-harness";
import type { DemoMedia, DemoProps } from "./types";

/*
 * The flows of the three demos (tasks 5.4 to 5.6), as the visitor goes
 * through them: buttons found by their words or their names, as a screen
 * reader would.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const MEDIA: DemoMedia = {
  rh: { avif: "/rh.avif", webp: "/rh.webp" },
  agent: { avif: "/agent.avif", webp: "/agent.webp" },
  doctorx: "/doctorx.svg",
};

let root: Root;
let container: HTMLDivElement;
let restart: ReturnType<typeof vi.fn<() => void>>;

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  restart = vi.fn<() => void>();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

function show(Demo: ComponentType<DemoProps>) {
  act(() =>
    root.render(
      <div data-demo-root="" tabIndex={-1}>
        <Demo media={MEDIA} copied="Copiado" restart={restart} />
        <NoticeOutlet />
      </div>,
    ),
  );
}

const text = () => container.textContent ?? "";
const named = (element: Element) => (element.getAttribute("aria-label") ?? element.textContent ?? "").replace(/\s+/g, " ").trim();
function button(name: string | RegExp, index = 0): HTMLButtonElement {
  const found = [...container.querySelectorAll("button")].filter((element) =>
    typeof name === "string" ? named(element) === name : name.test(named(element)),
  );
  if (!found[index]) throw new Error(`no button ${name}: ${[...container.querySelectorAll("button")].map(named).join(" | ")}`);
  return found[index];
}
const press = (name: string | RegExp, index = 0) => act(() => button(name, index).click());

/** Types into a field as a person does: React hears the `input` event. */
function type(field: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const prototype = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  act(() => {
    Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("Remote Harness", () => {
  it("runs the tests once the command is allowed", () => {
    show(RemoteHarness);
    expect(text()).toContain("1 waiting");
    press("Allow");
    expect(container.querySelector("[data-result]")?.textContent).toBe("✓ 6 tests passed · 42 ms");
    press("Sessions");
    expect(text()).toContain("0 waiting");
  });

  it("skips the command once it is denied", () => {
    show(RemoteHarness);
    press("Deny");
    expect(container.querySelector("[data-result]")?.textContent).toBe("Permission denied. Command skipped.");
  });

  it("leaves two sessions in Work, and says when the search finds none", () => {
    show(RemoteHarness);
    press("Work");
    expect(button("Work").getAttribute("aria-pressed")).toBe("true");
    expect(RH_SESSIONS.filter((session) => text().includes(session.name))).toHaveLength(2);
    press("all");
    type(container.querySelector<HTMLInputElement>('input[aria-label="Search sessions"]')!, "nothing like this");
    expect(text()).toContain("No sessions found");
  });

  it("starts a session again and resets the demo from its settings", () => {
    show(RemoteHarness);
    press("Deny");
    press("Sessions");
    press("New session");
    press("Start demo session");
    expect(container.querySelector("[data-result]")).toBeNull();
    press("Sessions");
    press("Settings");
    press("Reset demo");
    expect(restart).toHaveBeenCalledOnce();
  });
});

describe("Dermagenix", () => {
  it("reviews the alert: the source excerpt, the edit saved, the alert done", () => {
    show(Dermagenix);
    press("Revisar: Paula Lima");
    const source = button(/Trecho de origem/);
    expect(source.getAttribute("aria-expanded")).toBe("false");
    act(() => source.click());
    expect(source.getAttribute("aria-expanded")).toBe("true");
    expect(text()).toContain("“Vamos rever a evolução daqui a quatro semanas.”");
    press("Editar");
    type(container.querySelector("textarea")!, "Exemplo");
    press("Salvar edição");
    const saved = container.querySelector('[role="status"]')!;
    expect(saved.querySelector("h3")?.textContent?.trim()).toBe("Edição salva");
    expect(saved.textContent).toContain("Exemplo");
    press("Voltar ao início");
    expect(text()).toContain("Revisão concluída · Edição salva");
    expect(container.querySelector('button[aria-label="Revisar: Paula Lima"]')).toBeNull();
  });

  it("accepts the suggestion as it is", () => {
    show(Dermagenix);
    press("Revisar: Paula Lima");
    press("Aceitar sugestão");
    const saved = container.querySelector('[role="status"]')!;
    expect(saved.querySelector("h3 svg")).not.toBeNull();
    expect(saved.querySelector("h3")?.textContent?.trim()).toBe("Sugestão aceita");
    expect(saved.textContent).toContain("Retorno em quatro semanas.");
  });

  it("restarts from “Mais”", () => {
    show(Dermagenix);
    press("Mais");
    press("Reiniciar demonstração");
    expect(restart).toHaveBeenCalledOnce();
  });
});

describe("DoctorX", () => {
  it("keeps a favourite shift in the favourites", () => {
    show(DoctorX);
    press("Favoritar", 1);
    expect(button("Favoritar", 1).getAttribute("aria-pressed")).toBe("true");
    press("Menu");
    press(/Plantões favoritos/);
    expect(text()).toContain("Pedro Martins");
    expect(text()).not.toContain("Marina Lopes");
  });

  it("sends an offer that shows as sent in “Meus plantões”", () => {
    show(DoctorX);
    press("Meus plantões");
    expect(text()).toContain("Nenhuma proposta enviada.");
    press("Buscar plantões");
    press("Visualizar");
    press("Fazer proposta");
    expect(container.querySelector<HTMLInputElement>('input[type="number"]')?.value).toBe("1200");
    press("Enviar proposta");
    expect(button("Meus plantões").getAttribute("aria-current")).toBe("page");
    expect(text()).toContain("Proposta enviada");
    expect(text()).toContain("R$ 1.200,00 · Aguardando aceite");
  });

  it("copies a shift and says so", async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    show(DoctorX);
    await act(async () => button("Compartilhar").click());
    expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/^DoctorX · Demo · Hospital Santa Aurora · /));
    expect(container.querySelector('[role="status"][aria-live]')?.textContent).toBe("Copiado");
  });
});
