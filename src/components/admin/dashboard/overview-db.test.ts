import { execFileSync } from "node:child_process";
import { PrismaClient, type FunnelStage, type SponsorshipSignal } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { parseOverviewFilters, responseRate, type OverviewFilters } from "@/lib/admin/overview";

/**
 * The reads of the overview as Prisma really runs them, over fixtures whose
 * numbers are known (spec admin-overview): each number by route adds up to the
 * number of every route, the weeks add up to the sends of the period, the reach
 * counts only what is proven, each source of "Precisa de você hoje" is there,
 * and the questions fall on the day of the configured zone.
 *
 * Runs when TEST_DATABASE_URL points at a server where a database can be
 * created; CI has none, so there it is skipped. It creates its own database,
 * migrates it and drops it at the end.
 *
 *   TEST_DATABASE_URL="postgresql://maarkn:maarkn@localhost:5433/maarkn_website" pnpm test
 */
const SERVER = process.env.TEST_DATABASE_URL;

vi.mock("server-only", () => ({}));
const held = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({
  dbConfigured: true,
  db: new Proxy({}, { get: (_t, model) => (held.db as Record<string | symbol, unknown>)[model] }),
}));

const data = await import("./dashboard-data");

/** Tuesday, 1 December 2026, noon in São Paulo. The period of six weeks starts on 26 October. */
const NOW = new Date("2026-12-01T15:00:00Z");
const ZONE = "America/Sao_Paulo";
const scopeOf = (filters: Partial<OverviewFilters> = {}) =>
  data.overviewScope({ ...parseOverviewFilters({ weeks: "6" }), ...filters }, ZONE, NOW);
const day = (date: string) => new Date(`${date}T00:00:00Z`);

describe.skipIf(!SERVER)("the overview on a real Postgres", () => {
  const name = `overview_test_${process.pid}_${Date.now().toString(36)}`;
  let admin: PrismaClient;
  let db: PrismaClient;

  beforeAll(async () => {
    admin = new PrismaClient({ datasources: { db: { url: SERVER! } }, log: [] });
    await admin.$executeRawUnsafe(`CREATE DATABASE "${name}"`);
    const target = new URL(SERVER!);
    target.pathname = `/${name}`;
    execFileSync("node_modules/.bin/prisma", ["migrate", "deploy"], {
      env: { ...process.env, DATABASE_URL: target.toString() },
      encoding: "utf8",
      stdio: "pipe",
    });
    db = new PrismaClient({ datasources: { db: { url: target.toString() } }, log: [] });
    held.db = db;
    await seed(db);
  }, 120_000);

  afterAll(async () => {
    await db?.$disconnect();
    await admin?.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    await admin?.$disconnect();
  }, 60_000);

  it("counts each number, and each route adds up to every route", async () => {
    const all = await data.loadFigures(scopeOf());
    const remote = await data.loadFigures(scopeOf({ route: "remote_b2b" }));
    const relocation = await data.loadFigures(scopeOf({ route: "relocation" }));
    expect(all).toEqual({ failed: false, toTriage: 2, ready: 2, sent: 4, replied: 3, interviews: 2 });
    expect(remote).toEqual({ failed: false, toTriage: 1, ready: 1, sent: 2, replied: 1, interviews: 1 });
    expect(relocation).toEqual({ failed: false, toTriage: 1, ready: 1, sent: 2, replied: 2, interviews: 1 });
    if (all.failed || remote.failed || relocation.failed) throw new Error("unreachable");
    expect(responseRate(all.sent, all.replied)).toBe(0.75);
  });

  it("puts the sends and the replies in their weeks, and the weeks add up to the sends of the period", async () => {
    const weekly = await data.loadWeekly(scopeOf());
    const figures = await data.loadFigures(scopeOf());
    if (weekly.failed || figures.failed) throw new Error("the read failed");
    expect(weekly.sends).toEqual([1, 1, 1, 1, 0, 0]);
    // A reply dated in the period counts in its week, also of a send from before it.
    expect(weekly.replies).toEqual([1, 1, 0, 1, 0, 0]);
    expect(weekly.sends.reduce((a, b) => a + b, 0)).toBe(figures.sent);

    const remote = await data.loadWeekly(scopeOf({ route: "remote_b2b" }));
    const relocation = await data.loadWeekly(scopeOf({ route: "relocation" }));
    if (remote.failed || relocation.failed) throw new Error("the read failed");
    expect(remote.sends.map((n, i) => n + relocation.sends[i])).toEqual(weekly.sends);
  });

  it("counts how far they got with what is proven: the discarded one without a send is not sent", async () => {
    const reach = await data.loadReach(scopeOf());
    if (reach.failed) throw new Error("the read failed");
    const reached = (stage: FunnelStage) => reach.rows.find((row) => row.stage === stage)!.reached;
    // Everything that moved in the period, but the one untouched since September.
    expect(reach.total).toBe(8);
    expect(reached("radar")).toBe(8);
    expect(reached("applied")).toBe(5);
    expect(reached("recruiter_contact")).toBe(4);
    expect(reached("interview")).toBe(2);
    expect(reached("offer")).toBe(1);
    expect(reached("accepted")).toBe(0);
    expect(reach.rows.find((row) => row.stage === "accepted")!.conversion).toBe(0);
  });

  it("lists every source of what needs Marco today, cut by the route", async () => {
    const today = await data.loadToday(scopeOf());
    if (today.failed) throw new Error("the read failed");
    expect(today.calendar.items.map((item) => [item.application.name, item.action])).toEqual([["Bravo", "create"]]);
    expect(today.calendar.items[0].reason).toBe("O Google recusou o pedido.");
    expect(today.prep.items.map((item) => item.application.name)).toEqual(["Bravo"]);
    expect(today.ready.items.map((item) => item.application.name).sort()).toEqual(["Foxtrot", "Golf"]);
    expect(today.followUp).toMatchObject({ total: 2 });
    expect(today.followUp.items.map((item) => [item.application.name, item.note])).toEqual([
      ["Hotel", "cobrar em 2 semanas"],
      ["Foxtrot", "cobrar em 5 dias"],
    ]);

    const relocation = await data.loadToday(scopeOf({ route: "relocation" }));
    if (relocation.failed) throw new Error("the read failed");
    expect(relocation.calendar.total).toBe(0);
    expect(relocation.prep.total).toBe(0);
    expect(relocation.ready.items.map((item) => item.application.name)).toEqual(["Foxtrot"]);
  });

  it("shows in the agenda the interviews the number counts, without calling Google", async () => {
    const agenda = await data.loadAgenda(scopeOf());
    const figures = await data.loadFigures(scopeOf());
    if (agenda.failed || figures.failed) throw new Error("the read failed");
    expect(agenda.items.map((item) => [item.application.name, item.status])).toEqual([
      ["Charlie", "completed"],
      ["Bravo", "scheduled"],
    ]);
    expect(agenda.items).toHaveLength(figures.interviews);
    // No integration configured in the tests: the agenda says so, with the interviews.
    expect(agenda.google).toBe("off");
  });

  it("lists who to follow up and what happened in the period", async () => {
    const awaiting = await data.loadAwaiting(scopeOf());
    const happened = await data.loadHappened(scopeOf());
    if (awaiting.failed || happened.failed) throw new Error("the read failed");
    expect(awaiting.items.map((item) => item.application.name)).toEqual(["Hotel", "Acme"]);
    expect(happened.items.map((item) => [item.application.name, item.type])).toEqual([["Acme", "email_sent"]]);
  });

  it("counts the questions on the day of the configured zone", async () => {
    const assistant = await data.loadAssistant(scopeOf());
    if (assistant.failed) throw new Error("the read failed");
    const days = scopeOf().period.days;
    expect(assistant.perDay[days.indexOf("2026-11-30")]).toBe(3);
    expect(assistant.perDay[days.indexOf("2026-12-01")]).toBe(1);
    expect(assistant.perDay.reduce((a, b) => a + b, 0)).toBe(4);
  });
});

/* ── the fixtures ────────────────────────────────────────────────────────── */

async function seed(db: PrismaClient) {
  const scan = await db.radarScan.create({ data: { scanKey: "2026-11-20", scannedAt: day("2026-11-20") } });
  const job = async (key: string, sponsorship: SponsorshipSignal, verdict: string | null) => {
    const created = await db.job.create({ data: { sourceUrl: `https://jobs.example/${key}`, title: key, sponsorship } });
    if (verdict) {
      await db.radarHit.create({
        data: { radarScanId: scan.id, jobId: created.id, sourceUrl: created.sourceUrl, verdict },
      });
    }
    return created;
  };
  await job("j1-remote", "not_applicable_b2b", "kept"); // to triage
  await job("j2-relocation", "silent", "eliminated"); // not: eliminated
  await job("j3-relocation", "explicit_support", null); // to triage
  const remoteJob = await job("j4-remote", "not_applicable_b2b", "kept"); // not: in the funnel

  const app = async (
    folder: string,
    stage: FunnelStage,
    route: "remote" | "relocation",
    extra: { appliedAt?: string; firstResponseAt?: string; followUp?: string } = {},
  ) => {
    const company = await db.company.create({ data: { folderName: folder, name: folder[0].toUpperCase() + folder.slice(1) } });
    return db.application.create({
      data: {
        folderName: folder,
        companyId: company.id,
        stage,
        // Remote: a job contracted as B2B. Relocation: no job and no signal (silent), or a signal of its own.
        ...(route === "remote" ? { jobId: remoteJob.id } : {}),
        appliedAt: extra.appliedAt ? day(extra.appliedAt) : null,
        firstResponseAt: extra.firstResponseAt ? day(extra.firstResponseAt) : null,
        followUp: extra.followUp ?? null,
      },
    });
  };

  const acme = await app("acme", "applied", "remote", { appliedAt: "2026-11-03" });
  const bravo = await app("bravo", "interview", "remote", { appliedAt: "2026-10-27", firstResponseAt: "2026-11-05" });
  const charlie = await app("charlie", "screening", "relocation", { appliedAt: "2026-11-17" });
  const delta = await app("delta", "rejected", "relocation", { appliedAt: "2026-11-10", firstResponseAt: "2026-11-20" });
  await db.application.update({ where: { id: delta.id }, data: { sponsorship: "explicit_support" } });
  await app("echo", "skipped", "remote");
  await app("foxtrot", "ready", "relocation", { followUp: "cobrar em 5 dias" });
  await app("golf", "package_ready", "remote");
  const hotel = await app("hotel", "applied", "remote", { appliedAt: "2026-09-01", followUp: "cobrar em 2 semanas" });
  const india = await app("india", "offer", "relocation", { appliedAt: "2026-10-20", firstResponseAt: "2026-10-28" });

  // Hotel has not moved since September: outside the period's reach.
  await db.$executeRawUnsafe(`UPDATE "Application" SET "updatedAt" = '2026-09-01' WHERE id = $1`, hotel.id);

  const bravoInterview = await db.interview.create({
    data: { applicationId: bravo.id, kind: "technical", status: "scheduled", scheduledAt: new Date("2026-12-02T14:00:00Z") },
  });
  await db.interview.create({
    data: {
      applicationId: charlie.id,
      kind: "screening",
      status: "completed",
      scheduledAt: new Date("2026-11-30T13:00:00Z"),
      prepMd: "Perguntas prontas.",
    },
  });
  await db.interview.create({
    data: { applicationId: india.id, kind: "final", status: "cancelled", scheduledAt: new Date("2026-12-03T13:00:00Z") },
  });
  await db.interview.create({
    data: { applicationId: delta.id, kind: "final", status: "scheduled", scheduledAt: new Date("2026-12-09T13:00:00Z") },
  });
  await db.interviewCalendarLink.create({
    data: {
      interviewId: bravoInterview.id,
      pending: "create",
      pendingError: "O Google recusou o pedido.",
      pendingSince: new Date("2026-11-30T12:00:00Z"),
      attempts: 1,
    },
  });

  await db.applicationEvent.create({
    data: { applicationId: acme.id, type: "email_sent", occurredAt: new Date("2026-11-03T12:00:00Z") },
  });
  await db.applicationEvent.create({
    data: { applicationId: hotel.id, type: "email_sent", occurredAt: new Date("2026-09-01T12:00:00Z") },
  });

  const question = (createdAt: string) =>
    db.chatLog.create({ data: { clientKeyHash: "visitor", question: "?", createdAt: new Date(createdAt) } });
  // 23:30 of 30 November in São Paulo, though already 1 December in UTC.
  for (let i = 0; i < 3; i += 1) await question("2026-12-01T02:30:00Z");
  await question("2026-12-01T12:00:00Z");
  await question("2026-10-01T12:00:00Z");
}
