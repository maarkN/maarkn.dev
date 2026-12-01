// @vitest-environment jsdom
/**
 * Readable charts (spec admin-overview, "Gráficos legíveis"): a title, the
 * values by pointer and by keyboard, a table with the same values, identity
 * beyond colour, and a sentence instead of an empty axis.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BarChart, ColumnChart, LineChart } from "./chart";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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

const WORDS = { table: "Mostrar a tabela", keys: "Aponte ou use ← → para ler cada semana." };
const WEEKS = ["15/09", "22/09", "29/09"];
const SENDS = [8, 2, 5];
const REPLIES = [2, 3, 0];
const READOUTS = WEEKS.map((week, i) => `Semana de ${week}: ${SENDS[i]} envios, ${REPLIES[i]} respostas`);
const TABLE = {
  headers: ["Semana", "Envios", "Respostas"],
  rows: WEEKS.map((week, i) => [week, String(SENDS[i]), String(REPLIES[i])]),
};

function line(sends = SENDS, replies = REPLIES) {
  act(() =>
    root.render(
      <>
        <h2 id="weekly">Envios e respostas por semana</h2>
        <LineChart
          titleId="weekly"
          categories={WEEKS}
          series={[
            { name: "Envios", values: sends },
            { name: "Respostas", values: replies },
          ]}
          readouts={READOUTS}
          table={TABLE}
          empty="Nenhum envio nem resposta no período."
          words={WORDS}
        />
      </>,
    ),
  );
}

const slider = () => container.querySelector<HTMLElement>('[role="slider"]')!;
const key = (target: HTMLElement, name: string) =>
  act(() => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }));
  });
const focus = (target: HTMLElement) => act(() => target.focus());

describe("a line chart", () => {
  it("is named by its title and says how to read it with the keys", () => {
    line();
    const plot = slider();
    expect(plot.tabIndex).toBe(0);
    expect(plot.getAttribute("aria-labelledby")).toBe("weekly");
    const hint = document.getElementById(plot.getAttribute("aria-describedby")!)!;
    expect(hint.textContent).toBe(WORDS.keys);
  });

  it("reads each point by keyboard, from the most recent one", () => {
    line();
    const plot = slider();
    focus(plot);
    expect(plot.getAttribute("aria-valuetext")).toBe(READOUTS[2]);
    expect(container.querySelector("[data-chart-readout]")?.textContent).toContain("5Envios");
    key(plot, "ArrowLeft");
    expect(plot.getAttribute("aria-valuetext")).toBe(READOUTS[1]);
    expect(plot.getAttribute("aria-valuenow")).toBe("2");
    key(plot, "Home");
    expect(plot.getAttribute("aria-valuetext")).toBe(READOUTS[0]);
    key(plot, "ArrowLeft");
    expect(plot.getAttribute("aria-valuetext")).toBe(READOUTS[0]);
    key(plot, "End");
    expect(plot.getAttribute("aria-valuenow")).toBe("3");
  });

  it("reads the point under the pointer", () => {
    line();
    const plot = slider();
    plot.getBoundingClientRect = () => ({ left: 0, width: 200, top: 0, height: 100, right: 200, bottom: 100, x: 0, y: 0, toJSON: () => ({}) });
    act(() => {
      plot.dispatchEvent(new MouseEvent("pointermove", { clientX: 90, bubbles: true }));
    });
    expect(container.querySelector("[data-chart-readout]")?.textContent).toContain("22/09");
  });

  it("shows the same values as a table, behind a toggle", () => {
    line();
    const toggle = container.querySelector<HTMLButtonElement>('button[aria-pressed]')!;
    expect(toggle.getAttribute("aria-label")).toBe(WORDS.table);
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    act(() => toggle.click());
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    const table = container.querySelector("table")!;
    expect(table.getAttribute("aria-labelledby")).toBe("weekly");
    const cells = [...table.querySelectorAll("tbody tr")].map((row) =>
      [...row.querySelectorAll("th, td")].map((cell) => cell.textContent),
    );
    expect(cells).toEqual(TABLE.rows);
  });

  it("tells the series apart by more than colour: the second is dashed, and so is its key", () => {
    line();
    const lines = container.querySelectorAll("polyline");
    expect(lines[0].getAttribute("stroke-dasharray")).toBeNull();
    expect(lines[1].getAttribute("stroke-dasharray")).not.toBeNull();
    const keys = container.querySelectorAll("li svg line");
    expect(keys[1].getAttribute("stroke-dasharray")).not.toBeNull();
    expect(container.textContent).toContain("Envios");
    expect(container.textContent).toContain("Respostas");
  });

  it("says there is nothing in the period instead of drawing an empty axis", () => {
    line([0, 0, 0], [0, 0, 0]);
    expect(container.querySelector('[role="slider"]')).toBeNull();
    expect(container.querySelector("svg")).toBeNull();
    expect(container.querySelector("[data-chart-state=empty]")?.textContent).toBe("Nenhum envio nem resposta no período.");
  });
});

describe("a column chart", () => {
  it("reads each day, and says when there is none", () => {
    const render = (values: number[]) =>
      act(() =>
        root.render(
          <>
            <h2 id="questions">Conversas com a assistente</h2>
            <ColumnChart
              titleId="questions"
              categories={["30/11", "01/12"]}
              values={values}
              readouts={values.map((value, i) => `Dia ${i}: ${value} perguntas`)}
              table={{ headers: ["Dia", "Perguntas"], rows: values.map((value, i) => [`Dia ${i}`, String(value)]) }}
              empty="Nenhuma pergunta à assistente no período."
              words={WORDS}
            />
          </>,
        ),
      );
    render([3, 1]);
    const plot = slider();
    focus(plot);
    expect(plot.getAttribute("aria-valuetext")).toBe("Dia 1: 1 perguntas");
    key(plot, "ArrowLeft");
    expect(plot.getAttribute("aria-valuetext")).toBe("Dia 0: 3 perguntas");
    expect(container.querySelectorAll("svg rect[fill='var(--c1)']")).toHaveLength(2);

    render([0, 0]);
    expect(container.querySelector('[role="slider"]')).toBeNull();
    expect(container.textContent).toContain("Nenhuma pergunta à assistente no período.");
  });
});

describe("a bar chart", () => {
  it("goes through the rows with ↑ ↓, from the first", () => {
    act(() =>
      root.render(
        <>
          <h2 id="reach">Até onde chegaram</h2>
          <BarChart
            titleId="reach"
            rows={[
              { key: "radar", label: "Radar", value: 10, note: "10" },
              { key: "applied", label: "Enviada", value: 4, note: "4 · 40%" },
            ]}
            readouts={["Radar: 10 chegaram", "Enviada: 4 chegaram, 40% do estágio anterior"]}
            table={{ headers: ["Estágio", "Chegaram"], rows: [["Radar", "10"], ["Enviada", "4"]] }}
            empty="Nenhuma candidatura se mexeu no período."
            words={WORDS}
          />
        </>,
      ),
    );
    const plot = slider();
    focus(plot);
    expect(plot.getAttribute("aria-valuetext")).toBe("Radar: 10 chegaram");
    key(plot, "ArrowDown");
    expect(plot.getAttribute("aria-valuetext")).toBe("Enviada: 4 chegaram, 40% do estágio anterior");
    expect(container.querySelector("[data-active]")?.textContent).toContain("4 · 40%");
    const widths = [...container.querySelectorAll("svg rect")].map((rect) => Number(rect.getAttribute("width")));
    expect(widths).toEqual([100, 40]);
  });
});
