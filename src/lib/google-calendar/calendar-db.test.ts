import { execFileSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeGoogle, type FakeGoogle } from "@/lib/google-calendar/test/fake-google";

/**
 * What only a real Postgres can answer about the calendar tables: the CHECKs
 * of the migration (one connection, never a token in the clear), that the
 * credential is nowhere in the database in the clear after a real connection,
 * the cascade of the link, and the queries of the week and of the
 * reconciliation as Prisma really runs them.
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

describe.skipIf(!SERVER)("the calendar tables on a real Postgres", () => {
  const name = `calendar_test_${process.pid}_${Date.now().toString(36)}`;
  let admin: PrismaClient;
  let db: PrismaClient;
  let google: FakeGoogle;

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
  }, 120_000);

  afterAll(async () => {
    await db?.$disconnect();
    await admin?.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    await admin?.$disconnect();
  }, 60_000);

  beforeEach(async () => {
    vi.restoreAllMocks();
    // DELETE, not TRUNCATE ... CASCADE: the cascade from "Application" reaches
    // "SentDocument", whose trigger (migration `sent_documents`) refuses any
    // TRUNCATE. The links and interviews go with their application.
    await db.$executeRawUnsafe(`DELETE FROM "GoogleCalendarConnection"`);
    await db.$executeRawUnsafe(`DELETE FROM "InterviewCalendarLink"`);
    await db.$executeRawUnsafe(`DELETE FROM "Interview"`);
    await db.$executeRawUnsafe(`DELETE FROM "Application"`);
    await db.$executeRawUnsafe(`DELETE FROM "Company"`);
    google = createFakeGoogle({
      calendars: [{ id: "marco@example.com", summary: "marco@example.com", accessRole: "owner", primary: true }],
      appCalendarIds: ["c_entrevistas"],
    });
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("refuses a token in the clear and a second connection", async () => {
    await expect(
      db.$executeRawUnsafe(
        `INSERT INTO "GoogleCalendarConnection" ("id","refreshTokenCipher","appOrigin","updatedAt") VALUES ('google','plain-refresh-token','https://x',now())`,
      ),
    ).rejects.toThrow(/GoogleCalendarConnection_token_encrypted/);
    await expect(
      db.$executeRawUnsafe(
        `INSERT INTO "GoogleCalendarConnection" ("id","appOrigin","updatedAt") VALUES ('other','https://x',now())`,
      ),
    ).rejects.toThrow(/GoogleCalendarConnection_single_row/);
  });

  it("after a real connection, the token is nowhere in the database in the clear", async () => {
    const { configure, connect } = await import("@/lib/google-calendar/test/harness");
    const key = configure();
    expect(await connect(google, key)).toBe("connected");
    const dump = await db.$queryRawUnsafe<{ row: unknown }[]>(
      `SELECT row_to_json(t)::text AS row FROM "GoogleCalendarConnection" t`,
    );
    const text = JSON.stringify(dump);
    expect(text).toContain("gcm1.");
    expect(text).not.toContain(google.issued.refreshToken);
    expect(text).not.toContain(google.issued.accessToken);
    vi.unstubAllEnvs();
  });

  it("the week's window and the compare-and-set of the reconciliation run as Prisma runs them", async () => {
    await db.company.create({ data: { id: "c", folderName: "acme", name: "Acme" } });
    await db.application.create({ data: { id: "a", folderName: "acme--eng", companyId: "c" } });
    const inside = await db.interview.create({
      data: { applicationId: "a", kind: "technical", status: "scheduled", scheduledAt: new Date("2026-12-02T17:00:00Z") },
    });
    await db.interview.create({
      data: { applicationId: "a", kind: "final", status: "scheduled", scheduledAt: new Date("2026-12-09T17:00:00Z") },
    });
    const window = { gte: new Date("2026-11-30T03:00:00Z"), lt: new Date("2026-12-07T03:00:00Z") };
    const found = await db.interview.findMany({ where: { scheduledAt: window }, select: { id: true } });
    expect(found.map((row) => row.id)).toEqual([inside.id]);

    const link = await db.interviewCalendarLink.create({ data: { interviewId: inside.id, calendarId: "c_entrevistas", eventId: "e1" } });
    const claim = () => db.interviewCalendarLink.updateMany({ where: { id: link.id, etag: null }, data: { etag: '"2"' } });
    expect((await claim()).count).toBe(1);
    // The second reader finds the mark already moved and applies nothing.
    expect((await claim()).count).toBe(0);
  });

  it("deleting the application takes its interviews and their links; what stays in Google is counted first", async () => {
    const { liveCompromissosOf } = await import("@/lib/google-calendar/interview-sync");
    await db.application.create({ data: { id: "a", folderName: "acme--eng" } });
    const live = await db.interview.create({ data: { applicationId: "a", kind: "technical", status: "scheduled", scheduledAt: new Date("2026-12-02T17:00:00Z") } });
    const gone = await db.interview.create({ data: { applicationId: "a", kind: "final" } });
    const waiting = await db.interview.create({ data: { applicationId: "a", kind: "culture", status: "scheduled", scheduledAt: new Date("2026-12-03T17:00:00Z") } });
    await db.interviewCalendarLink.create({ data: { interviewId: live.id, calendarId: "c_entrevistas", eventId: "e1" } });
    await db.interviewCalendarLink.create({ data: { interviewId: gone.id, calendarId: "c_entrevistas", eventId: "e2", goneAt: new Date() } });
    await db.interviewCalendarLink.create({ data: { interviewId: waiting.id, pending: "create" } });

    expect(await liveCompromissosOf("a")).toBe(1);
    await db.application.delete({ where: { id: "a" } });
    expect(await db.interview.count()).toBe(0);
    expect(await db.interviewCalendarLink.count()).toBe(0);
  });

  it("deleting an interview takes its link, and the link never takes the interview", async () => {
    await db.application.create({ data: { id: "a", folderName: "acme--eng" } });
    const row = await db.interview.create({ data: { applicationId: "a", kind: "technical" } });
    const link = await db.interviewCalendarLink.create({ data: { interviewId: row.id, pending: "create" } });
    await db.interviewCalendarLink.delete({ where: { id: link.id } });
    expect(await db.interview.count()).toBe(1);
    await db.interviewCalendarLink.create({ data: { interviewId: row.id } });
    await db.interview.delete({ where: { id: row.id } });
    expect(await db.interviewCalendarLink.count()).toBe(0);
  });
});
