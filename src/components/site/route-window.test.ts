import { beforeEach, describe, expect, it, vi } from "vitest";

/** The module keeps state: each test starts from a fresh one. */
let rw: typeof import("./route-window");
beforeEach(async () => {
  vi.resetModules();
  rw = await import("./route-window");
});

const LIST = "/en/career";
const A = "/en/career/nectar-crm";
const B = "/en/career/sevencred";

describe("a window with an address of its own", () => {
  it("is not a passage to another page when it opens, moves or closes", () => {
    rw.showRouteWindow(LIST, A);
    expect(rw.throughRouteWindow(LIST, A)).toBe(true);
    rw.showRouteWindow(LIST, B);
    expect(rw.throughRouteWindow(A, B)).toBe(true);
    rw.closeRouteWindow();
    expect(rw.throughRouteWindow(B, LIST)).toBe(true);
  });

  it("is told by the addresses, seen late or out of order", () => {
    // Quick arrows: the router shows an address the window already left.
    rw.showRouteWindow(LIST, A);
    rw.showRouteWindow(LIST, B);
    expect(rw.throughRouteWindow(LIST, A)).toBe(true);
    // Closed before the opening was seen.
    rw.closeRouteWindow();
    expect(rw.throughRouteWindow(LIST, A)).toBe(true);
    rw.settleRouteWindow(LIST, A);
    expect(rw.throughRouteWindow(A, LIST)).toBe(true);
  });

  it("is forgotten once its closing was seen", () => {
    rw.showRouteWindow(LIST, A);
    rw.closeRouteWindow();
    rw.settleRouteWindow(A, LIST);
    // The same address, later, from the search: that is the page.
    expect(rw.throughRouteWindow(LIST, A)).toBe(false);
  });

  it("is forgotten when the visitor goes somewhere else", () => {
    rw.showRouteWindow(LIST, A);
    rw.closeRouteWindow();
    expect(rw.throughRouteWindow(A, "/en/projects")).toBe(false);
    rw.settleRouteWindow(A, "/en/projects");
    expect(rw.throughRouteWindow("/en/projects", A)).toBe(false);
  });

  it("is kept while it is open, whatever is seen", () => {
    rw.showRouteWindow(LIST, A);
    rw.settleRouteWindow(LIST, "/en/projects");
    expect(rw.throughRouteWindow(LIST, A)).toBe(true);
  });

  it("starts over when it opens again, with only the new address", () => {
    rw.showRouteWindow(LIST, A);
    rw.closeRouteWindow();
    rw.showRouteWindow(LIST, B);
    expect(rw.throughRouteWindow(LIST, A)).toBe(false);
    expect(rw.throughRouteWindow(LIST, B)).toBe(true);
  });

  it("is nothing before any window opened", () => {
    expect(rw.throughRouteWindow(LIST, A)).toBe(false);
    expect(rw.throughRouteWindow(null, LIST)).toBe(false);
  });
});
