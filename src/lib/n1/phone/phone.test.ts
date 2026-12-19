import { describe, expect, it } from "vitest";
import { APP_KEYS, NOTIFYING_APP, PHONE_APPS, isAppKey, siteHost } from "./apps";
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
import { STILL_POSE, garageFrame, phonePose, phoneTransform, pointerTilt, wedgeDepth, WEDGE_MIN_WIDTH } from "./motion";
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

  it("recognise their keys and show their site without the scheme", () => {
    expect(isAppKey("doctorx")).toBe(true);
    expect(isAppKey("nectar")).toBe(false);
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
