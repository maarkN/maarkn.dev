import { describe, expect, it } from "vitest";
import { APP_KEYS, NOTIFYING_APP, PHONE_APPS, siteHost } from "./apps";
import { phoneDate, phoneTime } from "./clock";
import {
  DG_ACCEPTED,
  DG_EDITED,
  DG_PATIENTS,
  DG_REJECTED,
  DG_SUGGESTION,
  dgPending,
  dgReduce,
  dgStart,
  type DgAction,
} from "./dermagenix";
import { DX_SHIFTS, dxMoney, dxOffers, dxReduce, dxShareText, dxShiftDate, dxStart, dxVisible, type DxAction } from "./doctorx";
import {
  PASS_LEAD,
  PASS_STEP,
  PIN_AIR,
  STILL_POSE,
  garageFrame,
  garagePass,
  passMeters,
  phonePose,
  phoneTransform,
  pinnedPart,
  pointerTilt,
  restMeters,
  wedgeDepth,
  WEDGE_MIN_WIDTH,
} from "./motion";
import {
  RH_DENIED,
  RH_PASSED,
  RH_SESSIONS,
  RH_WAITING,
  rhCount,
  rhReduce,
  rhResult,
  rhStart,
  rhStatus,
  rhTerminal,
  rhVisible,
  type RhAction,
} from "./remote-harness";
import { slideDirection } from "./screens";

const run = <S, A>(reduce: (state: S, action: A) => S, start: S, actions: A[]) => actions.reduce(reduce, start);

describe("the three apps", () => {
  it("are Remote Harness, Dermagenix and DoctorX, in this order, each in its product's language", () => {
    expect(APP_KEYS).toEqual(["remote-harness", "dermagenix", "doctorx"]);
    expect(APP_KEYS.map((key) => [PHONE_APPS[key].name, PHONE_APPS[key].lang])).toEqual([
      ["Remote Harness", "en"],
      ["Dermagenix", "pt-BR"],
      ["DoctorX", "pt-BR"],
    ]);
    expect(NOTIFYING_APP).toBe("remote-harness");
  });

  it("are the three apps and show their site without the scheme", () => {
    expect(APP_KEYS).toContain("doctorx");
    expect(APP_KEYS).not.toContain("nectar");
    expect(siteHost("https://remoteharness.app/")).toBe("remoteharness.app");
    expect(APP_KEYS.map((key) => siteHost(PHONE_APPS[key].url))).toEqual(["remoteharness.app", "dermagenix.pro", "doctorx.tech"]);
  });
});

describe("Remote Harness", () => {
  const go = (...actions: RhAction[]) => run(rhReduce, rhStart(), actions);

  it("waits for one permission and answers it as the visitor chose", () => {
    expect(rhResult(rhStart())).toBeNull();
    expect(rhCount(rhStart())).toContain("1 waiting");
    const allowed = go({ type: "open", task: RH_WAITING }, { type: "decide", decision: "allow" });
    expect(rhResult(allowed)).toBe("✓ 6 tests passed · 42 ms");
    expect(rhResult(allowed)).toBe(RH_PASSED);
    expect(rhStatus(allowed, RH_WAITING)).toBe("passed");
    expect(rhCount(allowed)).toContain("0 waiting");
    expect(rhResult(go({ type: "decide", decision: "always" }))).toBe(RH_PASSED);
    const denied = go({ type: "decide", decision: "deny" });
    expect(rhResult(denied)).toBe("Permission denied. Command skipped.");
    expect(rhResult(denied)).toBe(RH_DENIED);
    expect(rhStatus(denied, RH_WAITING)).toBe("denied");
    expect(rhTerminal(denied)).toContain("Permission denied");
    expect(go({ type: "decide", decision: "deny" }, { type: "start" }).decision).toBeNull();
  });

  it("filters the sessions by group and by what their card says", () => {
    expect(rhVisible(rhStart()).sessions).toHaveLength(RH_SESSIONS.length);
    const work = rhVisible(go({ type: "group", group: "Work" }));
    expect(work.sessions).toHaveLength(2);
    expect(work.waitBox).toBe(false);
    expect(rhVisible(go({ type: "search", query: "terraform" })).sessions).toHaveLength(1);
    const none = rhVisible(go({ type: "search", query: "zzz" }));
    expect(none).toEqual({ waitBox: false, sessions: [], nothing: true });
  });

  it("keeps a reply only when it says something, on the session open", () => {
    const state = go({ type: "open", task: 2 }, { type: "reply", text: "  " }, { type: "reply", text: " ship it " });
    expect(state.replies).toEqual([{ task: 2, text: "ship it" }]);
  });
});

describe("Dermagenix", () => {
  const go = (...actions: DgAction[]) => run(dgReduce, dgStart(), actions);

  it("reviews the alert: the edit is what gets saved, and the alert is done", () => {
    const review = go({ type: "review" }, { type: "source" });
    expect(review.screen).toBe("review");
    expect(review.reviewName).toBeNull();
    expect(review.source).toBe(true);
    const edited = run(dgReduce, review, [{ type: "edit" }, { type: "draft", text: "Exemplo" }, { type: "accept" }]);
    expect(edited.screen).toBe("saved");
    expect(edited.verdict).toBe(DG_EDITED);
    expect(edited.clinical).toBe("Exemplo");
    expect(edited.alertVerdict).toBe(DG_EDITED);
    expect(dgPending(edited)).toBe(0);
  });

  it("accepts the suggestion as it is, or rejects it", () => {
    const accepted = go({ type: "review" }, { type: "accept" });
    expect(accepted.verdict).toBe("Sugestão aceita");
    expect(accepted.verdict).toBe(DG_ACCEPTED);
    expect(accepted.clinical).toBe(DG_SUGGESTION);
    expect(go({ type: "review" }, { type: "reject" }).verdict).toBe(DG_REJECTED);
  });

  it("starts an edit from the suggestion and keeps it when emptied", () => {
    expect(go({ type: "review" }, { type: "edit" }).draft).toBe(DG_SUGGESTION);
    expect(go({ type: "review" }, { type: "edit" }, { type: "draft", text: " " }, { type: "accept" }).clinical).toBe(DG_SUGGESTION);
  });

  it("reviews a consultation of the day without closing the alert", () => {
    const state = go({ type: "visit", patient: 1 }, { type: "review" }, { type: "accept" });
    expect(state.reviewName).toBe(DG_PATIENTS[1].name);
    expect(state.alertVerdict).toBeNull();
    expect(dgPending(state)).toBe(1);
  });

  it("saves a manual record only when it has text", () => {
    expect(go({ type: "go", screen: "manual" }, { type: "save", text: "  " }).screen).toBe("manual");
    expect(go({ type: "go", screen: "manual" }, { type: "save", text: "Nota" }).clinical).toBe("Nota");
  });
});

describe("DoctorX", () => {
  const go = (...actions: DxAction[]) => run(dxReduce, dxStart(), actions);
  const now = new Date(2026, 11, 18, 21, 0);

  it("keeps the favourites, and lists only them on their screen", () => {
    const state = go({ type: "favorite", shift: 1 }, { type: "go", screen: "favorite" });
    expect(dxVisible(state)).toEqual([1]);
    expect(dxVisible(go({ type: "go", screen: "favorite" }))).toEqual([]);
    expect(go({ type: "favorite", shift: 1 }, { type: "favorite", shift: 1 }).favorites).toEqual([]);
  });

  it("filters by specialty", () => {
    expect(dxVisible(go({ type: "filter", filter: "Pediatria" }))).toEqual([1]);
    expect(dxVisible(go({ type: "filter", filter: "all" }))).toEqual([0, 1, 2]);
  });

  it("sends an offer to “Meus plantões”, in the app's money", () => {
    expect(dxOffers(dxStart())).toEqual([]);
    const state = go({ type: "detail", shift: 0 }, { type: "go", screen: "bid" }, { type: "offer", amount: 1200, note: " " });
    expect(state.screen).toBe("mine");
    expect(dxOffers(state)).toEqual([{ shift: 0, value: "1.200,00", note: "" }]);
    expect(go({ type: "offer", amount: 0, note: "" }).offers).toEqual({});
    expect(dxMoney(1450)).toBe("1.450,00");
  });

  it("dates the shifts from today and shares them", () => {
    expect(dxShiftDate(0, now)).toBe("domingo, 20 de dezembro");
    expect(dxShareText(0, now)).toBe(`DoctorX · Demo · Hospital ${DX_SHIFTS[0].place} · domingo, 20 de dezembro · ${DX_SHIFTS[0].hours}`);
  });
});

describe("the phone's clock", () => {
  const now = new Date(2026, 11, 18, 9, 5);

  it("tells the time in 24 hours in both languages and the date in the page's", () => {
    expect(phoneTime(now)).toBe("09:05");
    expect(phoneDate(now, "en")).toBe("Friday, December 18");
    expect(phoneDate(now, "pt-BR")).toBe("Sexta-feira, 18 de dezembro");
  });
});

describe("the phone's motion", () => {
  it("brings the phone in turned and small, and still once the section is in", () => {
    const entering = phonePose(garageFrame(900, 1700, 900));
    expect(entering.turn).toBeLessThan(-40);
    expect(entering.scale).toBeCloseTo(0.82);
    const settled = phonePose(garageFrame(0, 820, 900));
    expect(phoneTransform(settled)).toBe("");
    expect(phoneTransform(STILL_POSE)).toBe("");
    expect(phoneTransform(STILL_POSE, { x: 1, y: -2 })).toContain("rotateX(1deg) rotateY(-2deg)");
  });

  it("draws the wedge only wide and with motion", () => {
    const frame = garageFrame(900, 1700, 900);
    expect(wedgeDepth(frame, 1440, false)).toBeCloseTo(1);
    expect(wedgeDepth(frame, WEDGE_MIN_WIDTH - 1, false)).toBe(0);
    expect(wedgeDepth(frame, 1440, true)).toBe(0);
    expect(wedgeDepth(garageFrame(0, 820, 900), 1440, false)).toBe(0);
  });

  it("tilts towards the pointer, within a few degrees", () => {
    const box = { left: 0, top: 0, width: 100, height: 200 };
    const centre = pointerTilt(50, 100, box);
    expect(centre.x).toBeCloseTo(0);
    expect(centre.y).toBeCloseTo(0);
    expect(pointerTilt(100, 0, box)).toEqual({ x: 5, y: 7 });
    expect(pointerTilt(-500, 900, box)).toEqual({ x: -5, y: -7 });
  });

  it("slides forward between screens, back to the first", () => {
    expect(slideDirection("main", "main", "main")).toBe(0);
    expect(slideDirection("main", "detail", "main")).toBe(1);
    expect(slideDirection("detail", "main", "main")).toBe(-1);
  });
});

describe("the pass through the three apps (D32, D36)", () => {
  /* The track of 1440 × 900: 12 + 3 × 80 svh of 900 px. */
  const length = ((PASS_LEAD + 3 * PASS_STEP) * 900) / 100;
  const lead = (PASS_LEAD * 900) / 100;
  const step = (PASS_STEP * 900) / 100;

  it("stays on the home screen through the lead, then opens one app per step, in the list's order", () => {
    expect(garagePass(-200, length, 3)).toEqual({ progress: 0, step: null });
    expect(garagePass(0, length, 3)).toEqual({ progress: 0, step: null });
    // A link lands the section under the top (about 81 px of travel): still the home screen.
    expect(garagePass(81, length, 3).step).toBeNull();
    expect(garagePass(lead, length, 3).step).toBeNull();
    expect(garagePass(lead + 1, length, 3).step).toBe(0);
    expect(garagePass(lead + step * 0.5, length, 3)).toEqual({ progress: 0.5, step: 0 });
    expect(garagePass(lead + step * 1.25, length, 3)).toEqual({ progress: 1.25, step: 1 });
    expect(garagePass(lead + step * 2.9, length, 3).step).toBe(2);
    expect(garagePass(length, length, 3)).toEqual({ progress: 3, step: 2 });
    // Past the pin, the last app stays and the pass is complete.
    expect(garagePass(length + 900, length, 3)).toEqual({ progress: 3, step: 2 });
  });

  it("paints the same frame at the same place, coming down or going up", () => {
    const down = [100, 500, 1200, 1900].map((travel) => garagePass(travel, length, 3));
    const up = [1900, 1200, 500, 100].map((travel) => garagePass(travel, length, 3)).reverse();
    expect(up).toEqual(down);
  });

  it("does nothing without a track", () => {
    expect(garagePass(500, 0, 3)).toEqual({ progress: 0, step: null });
    expect(garagePass(500, Number.NaN, 3)).toEqual({ progress: 0, step: null });
  });

  it("fills the line of each step: the passed ones full, the current one in part, the next ones empty", () => {
    expect(passMeters(0, 3)).toEqual([0, 0, 0]);
    expect(passMeters(0.4, 3)).toEqual([0.4, 0, 0]);
    expect(passMeters(1.25, 3)).toEqual([1, 0.25, 0]);
    expect(passMeters(3, 3)).toEqual([1, 1, 1]);
    // Once the visitor chose, the line of the app open is full and the others empty.
    expect(restMeters(1, 3)).toEqual([0, 1, 0]);
    expect(restMeters(null, 3)).toEqual([0, 0, 0]);
  });

  it("keeps on the screen the whole frame wide, the columns without the case in two, the cards and the phone in one", () => {
    const layout = { frame: 1066, padBottom: 72, copy: 610, more: 701, stage: 778, phone: 731 };
    expect(pinnedPart({ ...layout, width: 1440 })).toBe(1066);
    expect(pinnedPart({ ...layout, width: 900 })).toBe(778 + 72);
    expect(pinnedPart({ ...layout, width: 390 })).toBe(731 + PIN_AIR);
  });
});
