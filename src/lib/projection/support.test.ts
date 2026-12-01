import { describe, expect, it } from "vitest";
import { conditions, stillReason } from "./support";

const browser = (queries: string[], saveData?: boolean) => ({
  matchMedia: (query: string) => ({ matches: queries.includes(query) }),
  navigator: saveData === undefined ? {} : { connection: { saveData } },
});

describe("when the projection stays a still image", () => {
  it("moves when nothing says otherwise", () => {
    expect(stillReason(conditions(browser([])))).toBeNull();
    expect(stillReason({ reducedMotion: false, saveData: false, webgl: true })).toBeNull();
  });

  it("stays still with reduced motion", () => {
    expect(stillReason(conditions(browser(["(prefers-reduced-motion: reduce)"])))).toBe("reduced-motion");
  });

  it("stays still when the visitor saves data, by the connection or by the media query", () => {
    expect(stillReason(conditions(browser([], true)))).toBe("save-data");
    expect(stillReason(conditions(browser(["(prefers-reduced-data: reduce)"])))).toBe("save-data");
    expect(stillReason(conditions(browser([], false)))).toBeNull();
  });

  it("stays still without WebGL", () => {
    expect(stillReason({ reducedMotion: false, saveData: false, webgl: false })).toBe("no-webgl");
  });

  it("says motion first, since it also stops the tags flying", () => {
    expect(stillReason({ reducedMotion: true, saveData: true, webgl: false })).toBe("reduced-motion");
  });

  it("assumes nothing when the browser cannot tell", () => {
    expect(conditions({})).toEqual({ reducedMotion: false, saveData: false });
    const throwing = {
      matchMedia: () => {
        throw new Error("no");
      },
    };
    expect(conditions(throwing)).toEqual({ reducedMotion: false, saveData: false });
  });
});
