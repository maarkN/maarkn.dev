import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ptBR from "@/dictionaries/pt-BR.json";
import { createFormat } from "@/lib/format";
import type { AgendaWeek, KnownInterview } from "@/lib/google-calendar/agenda";
import type { WeekItem } from "@/lib/google-calendar/week";
import { weekRange } from "@/lib/google-calendar/week";
import { createFakeDb, type FakeDb } from "@/lib/mcp/test/fake-db";

/**
 * The week of the backoffice (tasks 3.2 and 3.3 of rebrand-11-admin-screens):
 * what it shows of each compromisso and of each state of the connection, and
 * what its writes do. Only "Entrevistas" changes: a compromisso of an
 * interview is written through the interview, one of nobody's in Google
 * alone, and the others are read only. Google is stubbed.
 */

const held = vi.hoisted(() => ({
  db: {} as Record<string, unknown>,
  sync: vi.fn(async (): Promise<unknown> => ({ status: "synced", action: "updated", eventId: "evt" })),
  appointments: {
    createAppointment: vi.fn(async (): Promise<unknown> => ({ ok: true, eventId: "new" })),
    moveAppointment: vi.fn(async (): Promise<unknown> => ({ ok: true, eventId: "evt" })),
    removeAppointment: vi.fn(async (): Promise<unknown> => ({ ok: true, eventId: null })),
  },
  week: null as AgendaWeek | null,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "admin-locale" ? { name, value: "pt-BR" } : name === "admin-time-zone" ? { name, value: "America/Sao_Paulo" } : undefined,
  }),
  headers: async () => new Headers(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
  usePathname: () => "/admin/agenda",
}));
vi.mock("@/components/admin/admin-shell", () => ({
  AdminShell: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { email: "admin@example.com" } }) }));
vi.mock("@/lib/db", () => ({
  dbConfigured: true,
  db: new Proxy({}, { get: (_target, model) => held.db[model as string] }),
}));
vi.mock("@/lib/google-calendar/interview-sync", () => ({ syncInterviewCalendar: held.sync }));
vi.mock("@/lib/google-calendar/appointments", () => held.appointments);
vi.mock("@/lib/google-calendar/agenda", () => ({ readAgendaWeek: async () => held.week }));

const { agendaView } = await import("./agenda-data");
const { createFromAgenda, moveFromAgenda, removeFromAgenda } = await import("./actions");
const { default: AgendaPage } = await import("./page");

const TZ = "America/Sao_Paulo";
const range = weekRange("2026-12-01", TZ);
const words = ptBR.admin.agenda;
const format = createFormat({ locale: "pt-BR", timeZone: TZ });
const NOW = new Date("2026-12-02T13:00:00Z");

let db: FakeDb;

beforeEach(() => {
  db = createFakeDb();
  held.db = db as unknown as Record<string, unknown>;
  held.sync.mockClear();
  for (const fn of Object.values(held.appointments)) fn.mockClear();
});

function item(over: Partial<WeekItem>): WeekItem {
  return {
    calendarId: "primary",
    calendarName: "Pessoal",
    inInterviewsCalendar: false,
    eventId: "e1",
    etag: null,
    title: "Dentista",
    description: null,
    location: null,
    htmlLink: "https://calendar.google.com/event?eid=1",
    attendeeCount: 0,
    allDay: false,
    start: new Date("2026-12-01T12:00:00Z"),
    end: new Date("2026-12-01T13:00:00Z"),
    startDate: null,
    endDate: null,
    recurring: false,
    tentative: false,
    free: false,
    interviewId: null,
    ...over,
  };
}

function known(over: Partial<KnownInterview>): KnownInterview {
  return {
    interviewId: "i1",
    applicationId: "a1",
    folderName: "acme--engineer",
    sourceKey: null,
    company: "Acme",
    job: "Engineer",
    kind: "technical",
    round: null,
    status: "scheduled",
    scheduledAt: new Date("2026-12-03T17:00:00Z"),
    durationMin: 60,
    eventId: "evt-i1",
    pending: null,
    ...over,
  };
}

const view = (week: Partial<AgendaWeek>) =>
  agendaView({
    week: { range, google: { ok: true, items: [], skipped: [] }, interviews: [], reconcile: null, ...week },
    now: NOW,
    words,
    vocab: ptBR.admin.vocab,
    roundWord: ptBR.admin.dossier.interviews.round,
    format,
  });

describe("the week as the screen draws it", () => {
  it("tells an interview, a compromisso of nobody in Entrevistas and a personal one apart; only Entrevistas changes", async () => {
    const result = await view({
      google: {
        ok: true,
        skipped: [],
        items: [
          item({}),
          item({ calendarId: "ent", calendarName: "Entrevistas", inInterviewsCalendar: true, eventId: "evt-i1", interviewId: "i1", title: "Entrevista: Acme" , start: new Date("2026-12-03T17:00:00Z"), end: new Date("2026-12-03T18:00:00Z") }),
          item({ calendarId: "ent", calendarName: "Entrevistas", inInterviewsCalendar: true, eventId: "loose", title: "Preparar apresentação" }),
        ],
      },
      interviews: [known({})],
    });
    const items = result.layout.days.flatMap((day) => day.timed.map((placed) => placed.entry));
    expect(items.map((entry) => [entry.kind, entry.title, entry.editable, entry.when])).toEqual([
      ["personal", "Dentista", false, "09:00 – 10:00"],
      ["appointment", "Preparar apresentação", true, "09:00 – 10:00"],
      ["interview", "Entrevista: Acme (Técnica)", true, "14:00 – 15:00"],
    ]);
    // The two at 09:00 on Tuesday share the width.
    expect(result.layout.days[1].timed.map((placed) => [placed.column, placed.columns])).toEqual([
      [0, 2],
      [1, 2],
    ]);
    expect(result.dayNames["2026-12-01"]).toEqual({ long: "terça-feira, 01/12", short: "ter., 01/12" });
    expect(result.heading).toBe("Semana de 30/11/2026 a 04/12/2026");
  });

  it("puts an interview Google does not have on the grid, marked as missing there", async () => {
    const result = await view({ interviews: [known({ eventId: null })] });
    const [entry] = result.layout.days.flatMap((day) => day.timed.map((placed) => placed.entry));
    expect(entry).toMatchObject({ kind: "interview", pending: true, editable: true, interviewId: "i1" });
  });

  it("names the calendars it could not read", async () => {
    const result = await view({ google: { ok: true, items: [], skipped: [{ id: "x", name: "Família" }] } });
    expect(result.google).toEqual({ ok: true, skipped: "Um calendário escolhido não pôde ser lido: Família." });
  });

  it.each([
    ["disconnected", "disconnected", null],
    ["reconnect", "reconnect", "O Google recusou o acesso desta conexão: conecte a conta de novo."],
    ["unavailable", "unavailable", "O Google não respondeu."],
  ] as const)("without Google (%s), says why and keeps the known interviews", async (reason, shown, detail) => {
    const result = await view({
      google: { ok: false, reason, message: detail ?? "", retryable: reason === "unavailable" },
      interviews: [known({})],
    });
    expect(result.google).toEqual({ ok: false, reason: shown, detail });
    expect(result.known).toEqual([
      { id: "i1", applicationId: "a1", title: "Entrevista: Acme (Técnica)", when: "03/12/2026, 14:00", pending: false },
    ]);
    // Not editable without Google: the slots are off too.
    expect(result.layout.days[3].timed[0].entry.editable).toBe(false);
  });
});

describe("the page", () => {
  const render = async () => renderToStaticMarkup(await AgendaPage({ searchParams: Promise.resolve({}) } as never));
  const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

  it("never connected: explains how to connect and lists the scheduled interviews", async () => {
    held.week = { range, google: { ok: false, reason: "disconnected", message: "x", retryable: false }, interviews: [known({})], reconcile: null };
    const page = text(await render());
    expect(page).toContain("O Google Calendar não está conectado. Conecte a conta em Configurações");
    expect(page).toContain("Entrevistas marcadas nesta semana");
    expect(page).toContain("Entrevista: Acme (Técnica)");
  });

  it("an empty week invites to schedule, and every half hour is a button to schedule there", async () => {
    held.week = { range, google: { ok: true, items: [], skipped: [] }, interviews: [], reconcile: null };
    const html = await render();
    expect(text(html)).toContain("Nenhum compromisso nesta semana. Escolha um horário livre para marcar uma entrevista.");
    expect(html).toContain('aria-label="Marcar em segunda-feira, 30/11, às 09:00"');
    // One stop for the whole grid.
    expect(html.match(/data-slot-key="[^"]+" tabindex="0"/g)).toHaveLength(1);
  });
});

describe("the writes", () => {
  function form(values: Record<string, string>): FormData {
    const data = new FormData();
    for (const [key, value] of Object.entries(values)) data.set(key, value);
    return data;
  }

  it("schedule a planned interview from a free slot, in the configured zone", async () => {
    const app = await db.application.create({ data: { folderName: "acme" } });
    const interview = await db.interview.create({ data: { applicationId: app.id, kind: "technical" } });
    const result = await createFromAgenda(form({ link: "interview", interviewId: interview.id, scheduledAt: "2026-12-02T09:30", durationMin: "45" }));
    expect(result).toEqual({ ok: true, message: words.form.scheduled });
    expect(db.rows.interview()[0]).toMatchObject({ status: "scheduled", scheduledAt: new Date("2026-12-02T12:30:00Z"), durationMin: 45 });
    expect(held.appointments.createAppointment).not.toHaveBeenCalled();
  });

  it("schedule a standalone compromisso in Entrevistas", async () => {
    const result = await createFromAgenda(form({ link: "loose", subject: "Preparar", scheduledAt: "2026-12-02T09:30", durationMin: "30" }));
    expect(result).toEqual({ ok: true, message: words.form.created });
    expect(held.appointments.createAppointment).toHaveBeenCalledWith({
      title: "Preparar",
      start: new Date("2026-12-02T12:30:00Z"),
      end: new Date("2026-12-02T13:00:00Z"),
    });
  });

  it("refuse a form without what it needs, field by field", async () => {
    const result = await createFromAgenda(form({ link: "loose", subject: "", scheduledAt: "amanhã", durationMin: "1" }));
    expect(!result.ok && result.fieldErrors).toEqual({
      scheduledAt: words.form.errors.when,
      durationMin: words.form.errors.duration,
      subject: words.form.errors.subject,
    });
  });

  it("move a compromisso of an interview through the interview, found by the link the backoffice keeps", async () => {
    const app = await db.application.create({ data: { folderName: "acme" } });
    const interview = await db.interview.create({
      data: { applicationId: app.id, kind: "technical", status: "scheduled", scheduledAt: new Date("2026-12-02T12:00:00Z") },
    });
    await db.interviewCalendarLink.create({ data: { interviewId: interview.id, eventId: "evt-1", calendarId: "ent" } });
    const result = await moveFromAgenda(form({ calendarId: "ent", eventId: "evt-1", scheduledAt: "2026-12-04T10:00", durationMin: "60" }));
    expect(result).toEqual({ ok: true, message: words.move.interviewDone });
    expect(db.rows.interview()[0].scheduledAt).toEqual(new Date("2026-12-04T13:00:00Z"));
    expect(held.appointments.moveAppointment).not.toHaveBeenCalled();
  });

  it("decide the interview by the link, not by the one the browser names", async () => {
    const app = await db.application.create({ data: { folderName: "acme" } });
    const linked = await db.interview.create({
      data: { applicationId: app.id, kind: "technical", status: "scheduled", scheduledAt: new Date("2026-12-02T12:00:00Z") },
    });
    const named = await db.interview.create({
      data: { applicationId: app.id, kind: "screening", status: "scheduled", scheduledAt: new Date("2026-12-01T12:00:00Z") },
    });
    await db.interviewCalendarLink.create({ data: { interviewId: linked.id, eventId: "evt-1", calendarId: "ent" } });

    const moved = await moveFromAgenda(
      form({ calendarId: "ent", eventId: "evt-1", interviewId: named.id, scheduledAt: "2026-12-04T10:00", durationMin: "60" }),
    );
    expect(moved).toEqual({ ok: true, message: words.move.interviewDone });
    const at = (id: string) => db.rows.interview().find((row) => row.id === id)!.scheduledAt;
    expect([at(linked.id), at(named.id)]).toEqual([new Date("2026-12-04T13:00:00Z"), new Date("2026-12-01T12:00:00Z")]);

    // An event without a link is a compromisso of nobody, even when the browser names an interview.
    expect(await removeFromAgenda(form({ calendarId: "ent", eventId: "loose", interviewId: named.id }))).toEqual({
      ok: true,
      message: words.remove.done,
    });
    expect(held.appointments.removeAppointment).toHaveBeenCalledWith({ calendarId: "ent", eventId: "loose" });
    expect(db.rows.interview().find((row) => row.id === named.id)).toMatchObject({ status: "scheduled" });
  });

  it("move and remove a compromisso of nobody in Google alone", async () => {
    expect(await moveFromAgenda(form({ calendarId: "ent", eventId: "loose", scheduledAt: "2026-12-04T10:00", durationMin: "30" }))).toEqual({
      ok: true,
      message: words.move.done,
    });
    expect(held.appointments.moveAppointment).toHaveBeenCalledWith({
      calendarId: "ent",
      eventId: "loose",
      start: new Date("2026-12-04T13:00:00Z"),
      end: new Date("2026-12-04T13:30:00Z"),
    });
    expect(await removeFromAgenda(form({ calendarId: "ent", eventId: "loose" }))).toEqual({ ok: true, message: words.remove.done });
  });

  it("say so when the compromisso is not of Entrevistas, and change nothing", async () => {
    held.appointments.removeAppointment.mockResolvedValueOnce({ ok: false, reason: "refused", message: "x" });
    expect(await removeFromAgenda(form({ calendarId: "primary", eventId: "dentist" }))).toEqual({
      ok: false,
      message: words.failed.refused,
    });
  });

  it("remove an interview's compromisso by unscheduling it: back to planned, never deleted", async () => {
    const app = await db.application.create({ data: { folderName: "acme" } });
    const interview = await db.interview.create({
      data: { applicationId: app.id, kind: "technical", status: "scheduled", scheduledAt: new Date("2026-12-02T12:00:00Z") },
    });
    expect(await removeFromAgenda(form({ interviewId: interview.id }))).toEqual({ ok: true, message: words.remove.interviewDone });
    expect(db.rows.interview()[0]).toMatchObject({ status: "planned", scheduledAt: null });
  });
});
