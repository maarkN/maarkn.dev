import { describe, expect, it } from "vitest";
import { all, currentSection, load, NONE, parse, reach, reveal, store } from "./discovery";

function memory() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

describe("finding the sections of the home", () => {
  it("starts with nothing found", () => {
    expect(load(memory())).toEqual(NONE);
  });

  it("brings in every section before the one reached, so a jump leaves nothing behind", () => {
    expect(reach(NONE, "about")).toEqual([]);
    expect(reach(NONE, "experience")).toEqual(["about"]);
    expect(reach(NONE, "contact")).toEqual(all().slice(0, 7));
    expect(reach(["about"], "solve")).toEqual(["about", "experience", "cases"]);
  });

  it("leaves the section being read out: its tag is still in the section", () => {
    expect(reach(NONE, "cases")).not.toContain("cases");
    expect(reach(["tech"], "cases")).toEqual(["about", "experience", "tech"]);
  });

  it("only grows: going back up takes nothing out", () => {
    const deep = reach(NONE, "solve");
    expect(reach(deep, "about")).toEqual(deep);
    expect(reach(deep, "experience")).toEqual(deep);
  });

  it("reveals one section on its own, in reading order", () => {
    expect(reveal(["about"], "tech")).toEqual(["about", "tech"]);
    expect(reveal(["tech"], "about")).toEqual(["about", "tech"]);
    expect(reveal(["about"], "about")).toEqual(["about"]);
  });

  it("lasts in the storage of the tab, and ignores what is not a section", () => {
    const storage = memory();
    store(storage, reach(NONE, "solve"));
    expect(load(storage)).toEqual(["about", "experience", "cases"]);
    expect(parse('["contact","nope",3,"about","about"]')).toEqual(["about", "contact"]);
    expect(parse("{")).toEqual(NONE);
    expect(parse('{"about":1}')).toEqual(NONE);
  });

  it("works with the storage blocked", () => {
    const blocked = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("SecurityError");
      },
    };
    expect(load(blocked)).toEqual(NONE);
    expect(() => store(blocked, all())).not.toThrow();
    expect(load(null)).toEqual(NONE);
  });
});

describe("the section being read", () => {
  const tops = (...values: number[]) =>
    (["about", "experience", "cases"] as const).map((section, i) => ({ section, top: values[i]! }));

  it("is none while the opening is on screen", () => {
    expect(currentSection(tops(700, 1500, 2300), 360, false)).toBeNull();
  });

  it("is the last one whose top passed the line", () => {
    expect(currentSection(tops(-200, 300, 1100), 360, false)).toBe("experience");
    expect(currentSection(tops(-900, -100, 360), 360, false)).toBe("cases");
  });

  it("is the last of all at the end of the page, however short it is", () => {
    expect(currentSection(tops(-900, -100, 600), 360, true)).toBe("cases");
  });
});
