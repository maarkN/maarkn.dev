import { describe, expect, it } from "vitest";
import { auditN1, DARK_SURFACES, DARK_TEXT, failsN1, PAPER_TEXT } from "./contrast";
import { readN1Dark, readN1Paper } from "./tokens";

describe("the N1 contrast audit", () => {
  it("measures every text over every surface, the focus and the edges, and all of them pass", () => {
    const measures = auditN1();
    for (const surface of DARK_SURFACES) {
      for (const ink of [...DARK_TEXT, "--focus", "--edge"]) {
        expect(measures.some(({ theme, pair }) => theme === "n1" && pair === `${ink} on ${surface}`), `${ink} on ${surface}`).toBe(true);
      }
    }
    for (const ink of [...PAPER_TEXT, "--accent-2", "--focus", "--edge"]) {
      expect(measures.some(({ theme, pair }) => theme === "n1 paper" && pair === `${ink} on --paper`)).toBe(true);
    }
    expect(measures.some(({ pair }) => pair.includes("the scrolled top"))).toBe(true);
    expect(measures.filter(failsN1)).toEqual([]);
  });

  it("fails an orange label on paper below 4.5:1, the prototype's --orange for instance", () => {
    const paper = { ...readN1Paper(), "--accent": readN1Dark()["--orange"] };
    const failed = auditN1(readN1Dark(), paper).filter(failsN1);
    expect(failed.map(({ pair }) => pair)).toEqual(["--accent on --paper"]);
    expect(failed[0].value).toBeLessThan(4.5);
  });

  it("fails a focus ring that does not reach 3:1, the prototype's teal on paper", () => {
    const paper = { ...readN1Paper(), "--focus": readN1Dark()["--focus"] };
    expect(auditN1(readN1Dark(), paper).filter(failsN1).map(({ pair }) => pair)).toEqual(["--focus on --paper"]);
  });

  it("takes the edge of a control with its alpha, over the surface under it", () => {
    const faint = { ...readN1Dark(), "--edge": "#ffffff22" };
    expect(auditN1(faint, readN1Paper()).filter(failsN1).some(({ pair }) => pair === "--edge on --deep")).toBe(true);
  });
});
