import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ADMIN_WORDS, WithAdminWords } from "@/components/admin/test-labels";
import { createFormat } from "@/lib/format";
import type { OverviewFilters } from "@/lib/admin/overview";

/**
 * What the overview shows from what it reads (spec admin-overview): "—" and
 * not 0% without a send, each number a link to its list with the route, a
 * failed read said where it failed and never as a zero, what needs Marco with
 * the way to solve it, and the known interviews with the way to connect Google.
 */

const held = vi.hoisted(() => ({ configured: true, results: {} as Record<string, unknown> }));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/admin" }));
vi.mock("@/app/_actions/overview", () => ({ retryCalendarPending: vi.fn() }));
vi.mock("@/lib/db", () => ({
  get dbConfigured() {
    return held.configured;
  },
  db: {},
}));
vi.mock("./dashboard-data", async (original) => {
  const real = await original<typeof import("./dashboard-data")>();
  const load = (name: string) => async () => held.results[name];
  return {
    ...real,
    loadFigures: load("figures"),
    loadWeekly: load("weekly"),
    loadReach: load("reach"),
    loadAssistant: load("assistant"),
    loadToday: load("today"),
    loadAgenda: load("agenda"),
    loadAwaiting: load("awaiting"),
    loadHappened: load("happened"),
  };
});

const { overviewScope } = await import("./dashboard-data");
const sections = await import("./overview-sections");
const { AgendaTab } = await import("./next-steps");

const labels = ADMIN_WORDS["pt-BR"];
const format = createFormat({ locale: "pt-BR", timeZone: "America/Sao_Paulo" });
const props = (filters: Partial<OverviewFilters> = {}) => {
  const all: OverviewFilters = { weeks: 6, route: "", ...filters };
  return { filters: all, labels, format, scope: overviewScope(all, "America/Sao_Paulo", new Date("2026-12-01T15:00:00Z")) };
};
const html = async (element: Promise<ReactElement> | ReactElement) =>
  renderToStaticMarkup(<WithAdminWords>{await element}</WithAdminWords>);
const ref = (name: string, stage = "interview") => ({ id: `app_${name}`, name, role: null, stage });

beforeEach(() => {
  held.configured = true;
  held.results = {};
});

describe("the numbers", () => {
  it("write the rate as “—” without a send, never as 0%", async () => {
    held.results.figures = { failed: false, toTriage: 3, ready: 1, sent: 0, replied: 0, interviews: 0 };
    const page = await html(sections.FiguresSection(props()));
    expect(page).toContain("—");
    expect(page).toContain("nenhum envio no período");
    expect(page).not.toContain("0%");
  });

  it("write the rate with its base when there are sends", async () => {
    held.results.figures = { failed: false, toTriage: 9, ready: 4, sent: 20, replied: 11, interviews: 3 };
    const page = await html(sections.FiguresSection(props()));
    expect(page).toContain("55%");
    expect(page).toContain("11 de 20 enviadas");
  });

  it("each take to its list, already cut, with the route", async () => {
    held.results.figures = { failed: false, toTriage: 9, ready: 4, sent: 20, replied: 11, interviews: 3 };
    const page = await html(sections.FiguresSection(props({ route: "remote_b2b" })));
    const links = [...page.matchAll(/<a [^>]*href="([^"]+)"[^>]*>(?:(?!<\/a>)[\s\S])*?class="admin-row-link[^"]*">([^<]+)</g)].map(([, href, name]) => [
      name,
      href.replaceAll("&amp;", "&"),
    ]);
    expect(links).toEqual([
      ["Vagas a triar", "/admin/jobs?link=triage&route=remote_b2b"],
      ["Prontas", "/admin/applications?column=ready&route=remote_b2b"],
      ["Taxa de resposta", "/admin/applications?sentFrom=2026-10-26&route=remote_b2b"],
      ["Entrevistas", "#proximos-passos"],
      ["Enviadas", "/admin/applications?sentFrom=2026-10-26&route=remote_b2b"],
    ]);
  });
});

describe("a read that fails", () => {
  const SECTIONS = [
    ["figures", sections.FiguresSection],
    ["weekly", sections.WeeklySection],
    ["reach", sections.ReachSection],
    ["assistant", sections.AssistantSection],
    ["today", sections.TodaySection],
  ] as const;

  it.each(SECTIONS)("%s says it failed, with the way to try again, and shows no number", async (name, Section) => {
    held.results[name] = { failed: true };
    const page = await html(Section({ ...props(), titleId: "t" }));
    expect(page).toContain('data-list-state="failed"');
    expect(page).toContain("o banco não respondeu");
    expect(page).toContain("Tentar de novo");
    expect(page).not.toMatch(/>\s*0\s*</);
  });

  it("without a database, says that is why", async () => {
    held.configured = false;
    held.results.figures = { failed: true };
    const page = await html(sections.FiguresSection(props()));
    expect(page).toContain(labels.common.noDatabase);
    expect(page).not.toContain("Tentar de novo");
  });
});

describe("what needs Marco today", () => {
  const none = { items: [], total: 0 };

  it("says everything is up to date when nothing waits", async () => {
    held.results.today = { failed: false, calendar: none, prep: none, ready: none, followUp: none };
    const page = await html(sections.TodaySection(props()));
    expect(page).toContain("Tudo em dia: nada espera por você.");
  });

  it("lists an appointment Google did not receive, with why and the way to try again", async () => {
    held.results.today = {
      failed: false,
      calendar: {
        total: 1,
        items: [
          {
            interviewId: "int_1",
            application: ref("Acme"),
            kind: "technical",
            at: new Date("2026-12-02T14:00:00Z"),
            action: "create",
            reason: "O Google recusou o pedido.",
          },
        ],
      },
      prep: none,
      ready: { total: 7, items: [{ application: ref("Bravo", "ready") }] },
      followUp: none,
    };
    const page = await html(sections.TodaySection(props()));
    expect(page).toContain("Compromisso pendente no Google");
    expect(page).toContain("Técnica, qua às 11:00 · O Google ainda não recebeu o compromisso desta entrevista.");
    // What the library says is in Portuguese, and marked so.
    expect(page).toMatch(/<div lang="pt-BR"[^>]*>O Google recusou o pedido\.<\/div>/);
    expect(page).toContain('aria-label="Tentar de novo: compromisso de Acme"');
    expect(page).toContain('href="/admin/applications/app_Acme"');
    // More than it shows, with the list that has them all.
    expect(page).toContain("e mais 6 · Ver todas as prontas");
    expect(page).toContain('href="/admin/applications?column=ready"');
  });
});

describe("the agenda", () => {
  it("shows the interviews the backoffice knows and the way to connect Google", async () => {
    held.results.agenda = {
      failed: false,
      google: "disconnected",
      items: [
        { interviewId: "int_1", application: ref("Acme"), kind: "final", status: "scheduled", at: new Date("2026-12-02T14:00:00Z") },
      ],
    };
    const page = await html(AgendaTab(props()));
    expect(page).toContain("O Google Calendar não está conectado");
    expect(page).toContain('href="/admin/settings"');
    expect(page).toContain("Acme");
    expect(page).toContain('href="/admin/applications/app_Acme"');
    expect(page).toContain(">qua<");
    expect(page).toContain(">11:00<");
  });

  it("says nothing about Google when it is connected", async () => {
    held.results.agenda = { failed: false, google: "connected", items: [] };
    const page = await html(AgendaTab(props()));
    expect(page).not.toContain("/admin/settings");
    expect(page).toContain("Nenhuma entrevista nesta semana.");
  });
});

describe("the questions to the assistant", () => {
  it("have no route: with one chosen, the section says so instead of uncut numbers", async () => {
    held.results.assistant = { failed: false, perDay: [5] };
    const page = await html(sections.AssistantSection({ ...props({ route: "relocation" }), titleId: "t" }));
    expect(page).toContain("não têm rota");
    expect(page).toContain('href="/admin?weeks=6"');
    expect(page).not.toContain('role="slider"');
  });
});
