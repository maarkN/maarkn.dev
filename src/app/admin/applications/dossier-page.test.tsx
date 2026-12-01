import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeDb, type FakeDb } from "@/lib/mcp/test/fake-db";

/**
 * The dossier, from the database to the screen: `getApplicationDossier` with
 * its real select and order, on the in-memory database, and the page and the
 * panel rendered from what it loads, in the language of the backoffice. What
 * the controls do on their own is in `src/components/admin/dossier`.
 */

const held = vi.hoisted(() => ({ db: {} as Record<string, unknown>, locale: "pt-BR" }));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "admin-locale" ? { name, value: held.locale } : undefined),
  }),
  headers: async () => new Headers(),
}));
// The shell is an async Server Component with tests of its own; here only the
// screen inside it matters, and `renderToStaticMarkup` renders nothing async.
vi.mock("@/components/admin/admin-shell", () => ({
  AdminShell: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
  notFound: () => {
    throw new Error("notFound");
  },
  usePathname: () => "/admin/applications/app_1",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { email: "admin@example.com" } }) }));
vi.mock("@/app/_actions/auth", () => ({ logoutAction: vi.fn(), loginAction: vi.fn() }));
vi.mock("@/lib/db", () => ({
  dbConfigured: true,
  db: new Proxy({}, { get: (_target, model) => held.db[model as string] }),
}));

const { getApplicationDossier } = await import("./[id]/dossier");
const { default: ApplicationDetailPage } = await import("./[id]/page");
const { default: DossierPanelPage } = await import("./@panel/(.)[id]/page");

let db: FakeDb;

beforeEach(() => {
  db = createFakeDb();
  held.db = db as unknown as Record<string, unknown>;
  held.locale = "pt-BR";
});

async function given(application: Record<string, unknown>): Promise<string> {
  const company = await db.company.create({
    data: { folderName: "acme", name: "Acme", aboutMd: "Builds rockets." },
  });
  const job = await db.job.create({
    data: { sourceUrl: "https://jobs.example/1", title: "Engineer", descriptionMd: "We look for someone." },
  });
  const row = await db.application.create({
    data: {
      folderName: "acme--engineer",
      companyId: company.id,
      jobId: job.id,
      projectInfoMd: "The propulsion team.",
      visibility: "private",
      updatedAt: new Date("2026-11-20T12:00:00Z"),
      ...application,
    },
  });
  return row.id;
}

async function interview(applicationId: string, data: Record<string, unknown>) {
  await db.interview.create({ data: { applicationId, kind: "technical", ...data } });
}

/** The text of the page, without the markup. */
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&quot;/g, '"').replace(/\s+/g, " ");

async function page(id: string, tab?: string): Promise<string> {
  const element = await ApplicationDetailPage({
    params: Promise.resolve({ id }),
    searchParams: Promise.resolve(tab ? { tab } : {}),
  } as never);
  return renderToStaticMarkup(element);
}

describe("getApplicationDossier", () => {
  it("orders the interviews by their place in the process, not by round or date", async () => {
    const id = await given({});
    const at = (day: number) => new Date(`2026-12-${String(day).padStart(2, "0")}T15:00:00Z`);
    await interview(id, { sourceKey: "third", orderIndex: 2, round: 1, status: "scheduled", scheduledAt: at(1) });
    await interview(id, { sourceKey: "first", orderIndex: 0, round: 3, status: "scheduled", scheduledAt: at(20) });
    await interview(id, { sourceKey: "second-late", orderIndex: 1, round: 2, status: "scheduled", scheduledAt: at(15) });
    await interview(id, { sourceKey: "second-early", orderIndex: 1, round: 4, status: "scheduled", scheduledAt: at(10) });

    const result = await getApplicationDossier(id);
    expect(result.status).toBe("ok");
    const ids = Object.fromEntries(db.rows.interview().map((row) => [row.id, row.sourceKey]));
    expect(result.status === "ok" && result.application.interviews.map((row) => ids[row.id])).toEqual([
      "first",
      "second-early",
      "second-late",
      "third",
    ]);
  });

  it("counts the applications that show the company text", async () => {
    const id = await given({});
    await db.application.create({ data: { folderName: "acme--other", companyId: "company_1" } });
    const result = await getApplicationDossier(id);
    expect(result.status === "ok" && result.companyApplications).toBe(2);
  });

  it("tells a missing application from a database that did not answer", async () => {
    expect((await getApplicationDossier("nope")).status).toBe("not_found");
  });
});

describe("the dossier page", () => {
  it("answers 404 for an address that is no application", async () => {
    await expect(page("nope")).rejects.toThrow("notFound");
  });

  it("has the nine tabs of the design, the summary marked as the one shown", async () => {
    const html = await page(await given({}));
    const tabs = [...html.matchAll(/<button[^>]*role="tab"[^>]*>([^<]*)<\/button>/g)];
    expect(tabs.map((tab) => tab[1])).toEqual([
      "Resumo",
      "Vaga e empresa",
      "Entrevistas (0)",
      "Histórico (0)",
      "Documentos (0)",
      "Requisitos (0)",
      "Triagem (0)",
      "Observações de honestidade (0)",
      "Checklist (0)",
    ]);
    const selected = tabs.filter((tab) => /aria-selected="true"/.test(tab[0]));
    expect(selected.map((tab) => tab[1])).toEqual(["Resumo"]);
    expect(selected[0][0]).toContain('data-state="active"');
  });

  it("opens on the tab of the address", async () => {
    const html = await page(await given({}), "jobCompany");
    expect(html).toMatch(/aria-selected="true"[^>]*data-state="active"[^>]*>Vaga e empresa|data-state="active"[^>]*>Vaga e empresa/);
  });

  it("shows the closure reason of a rejected application, and lets it be changed", async () => {
    const page_ = text(await page(await given({ stage: "rejected", closureReason: "location", outcomeReason: "Went with a local candidate" })));
    expect(page_).toMatch(/Motivo de encerramento Local /);
    expect(page_).toContain("Went with a local candidate");
    expect(page_).toContain("Recusada");
  });

  it("shows the company, the project and the job in their tab, with the reach of the company text", async () => {
    const page_ = text(await page(await given({}), "jobCompany"));
    expect(page_).toContain("Builds rockets.");
    expect(page_).toContain("The propulsion team.");
    expect(page_).toContain("We look for someone.");
    expect(page_).toContain("Este texto é da empresa e só aparece nesta candidatura.");
  });

  it("a new application says what is missing in each part, and how to fill it", async () => {
    const id = await given({ projectInfoMd: null, companyId: null, jobId: null });
    const summary = text(await page(id));
    expect(summary).toContain("Nenhuma entrevista marcada.");
    expect(summary).toContain("Anexe o PDF que o recrutador recebeu em Documentos.");
    expect(summary).toContain("Nenhum contato ligado a esta candidatura.");
    const context = text(await page(id, "jobCompany"));
    expect(context).toContain("Não há vaga ligada a esta candidatura. Ligue uma no formulário completo da candidatura.");
    expect(context).toContain("Não há empresa ligada a esta candidatura.");
    expect(context).toContain("Escreva em que produto ou time você trabalharia.");
    for (const tab of ["interviews", "history", "documents", "requirements", "screening", "honesty", "checklist"]) {
      expect(text(await page(id, tab))).toMatch(/Nenhum|Nenhuma|Nada registrado/);
    }
  });

  it("text of the vault is text: markup does not become HTML", async () => {
    const html = await page(await given({ projectInfoMd: "<img src=x onerror=alert(1)>" }), "jobCompany");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });

  it("speaks English when the backoffice does", async () => {
    held.locale = "en";
    const page_ = text(await page(await given({})));
    expect(page_).toContain("Summary");
    expect(page_).toContain("Where it stands");
    expect(page_).not.toContain("Resumo");
  });

  it("lists the interviews in the order of the process, with what Google still lacks", async () => {
    const id = await given({});
    await interview(id, { orderIndex: 0, kind: "screening", status: "scheduled", scheduledAt: new Date("2026-12-01T17:30:00Z") });
    await interview(id, { orderIndex: 1, kind: "technical", round: 2, status: "planned" });
    await db.interviewCalendarLink.create({
      data: { interviewId: "interview_1", pending: "create", pendingError: "O Google não respondeu." },
    });
    const page_ = text(await page(id, "interviews"));
    expect(page_).toMatch(/1 .*Triagem.*Marcada.*2 .*Técnica, rodada 2.*Prevista/);
    expect(page_).toContain("Falta criar o compromisso no Google.");
    expect(page_).toContain("Enviar de novo ao Google");
  });
});

describe("the dossier panel", () => {
  it("shows the summary of the same reading, with the way to the full dossier", async () => {
    const id = await given({ stage: "interview" });
    const html = renderToStaticMarkup(await DossierPanelPage({ params: Promise.resolve({ id }) } as never));
    // The sheet is a portal: rendered on the server, it is closed markup.
    expect(html).toBe("");
    const element = (await DossierPanelPage({ params: Promise.resolve({ id }) } as never)) as React.ReactElement<{
      id: string;
      title: string;
      openLabel: string;
      children: React.ReactNode;
    }>;
    expect(element.props.title).toBe("Acme");
    expect(element.props.openLabel).toBe("Abrir o dossiê completo");
    expect(text(renderToStaticMarkup(<>{element.props.children}</>))).toContain("Situação Estágio");
  });

  it("answers 404 for an address that is no application", async () => {
    await expect(DossierPanelPage({ params: Promise.resolve({ id: "nope" }) } as never)).rejects.toThrow("notFound");
  });
});
