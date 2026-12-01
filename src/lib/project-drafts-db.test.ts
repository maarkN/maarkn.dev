import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * What only a real Postgres can answer about the drafts of the projects: one
 * open draft per project under concurrency, the locks of a publication, the
 * migration on a database left by the previous version, and the tools of the
 * MCP end to end, with the real audit.
 *
 * Runs when TEST_DATABASE_URL points at a server where a database can be
 * created; CI has none, so there it is skipped. It never touches the database
 * in the URL: it creates its own, migrates them and drops them at the end.
 *
 *   TEST_DATABASE_URL="postgresql://maarkn:maarkn@localhost:5433/maarkn_website" pnpm test
 */
const SERVER = process.env.TEST_DATABASE_URL;
const MIGRATION = "20261129121143_project_drafts";

vi.mock("server-only", () => ({}));
// The backoffice's actions speak the language of the request: Portuguese here.
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "admin-locale" ? { name, value: "pt-BR" } : undefined) }),
  headers: async () => new Headers(),
}));
const mocks = vi.hoisted(() => ({ revalidatePath: vi.fn(), db: null as unknown }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`);
  },
}));
const auth = vi.hoisted(() => vi.fn(async () => ({ user: { email: "marco@example.com" } })));
vi.mock("@/lib/auth", () => ({ auth }));
vi.mock("@/lib/ghost", () => ({ getPosts: async () => [] }));
vi.mock("@/lib/db", () => ({
  dbConfigured: true,
  db: new Proxy({}, { get: (_t, model) => (mocks.db as Record<string | symbol, unknown>)[model] }),
}));

const ROW = {
  slug: "demo",
  name: "Demo",
  year: "2026",
  category: "web",
  status: "live",
  featured: false,
  monogram: "DM",
  accentFrom: "#4f6ef7",
  accentTo: "#22d3ee",
  stackJson: '["Go","TypeScript"]',
  repoUrl: "https://github.com/example/demo",
  demoUrl: null,
  caseUrl: null,
  sourceVisibility: "public",
  tagline: "A summary",
  taglinePt: "Um resumo",
  description: "A description",
  descriptionPt: "Uma descrição",
  role: "A role",
  rolePt: "Uma função",
  featuresJson: '["one"]',
  featuresPtJson: '["um"]',
  coverImage: "/uploads/cover.webp",
};

const CASE = {
  caseProblemEn: "problem",
  caseProblemPt: "problema",
  caseWorkEn: "work",
  caseWorkPt: "trabalho",
  caseResultEn: "result",
  caseResultPt: "resultado",
};

const AGENT = { label: "mcp:test (mk_test_ab12cd34)", apiKeyId: "key_test" };
const MARCO = { label: "admin:marco@example.com" };

describe.skipIf(!SERVER)("project drafts on a real Postgres", () => {
  const suffix = `${process.pid}_${Date.now().toString(36)}`;
  const created: string[] = [];
  const tmp = SERVER ? mkdtempSync(join(tmpdir(), "drafts-db-")) : "";
  let admin: PrismaClient;

  const migrate = (url: string, schema = "prisma/schema.prisma") =>
    execFileSync("node_modules/.bin/prisma", ["migrate", "deploy", "--schema", schema], {
      env: { ...process.env, DATABASE_URL: url },
      encoding: "utf8",
      stdio: "pipe",
    });

  async function createDatabase(label: string): Promise<string> {
    const name = `drafts_test_${label}_${suffix}`;
    await admin.$executeRawUnsafe(`CREATE DATABASE "${name}"`);
    created.push(name);
    const target = new URL(SERVER!);
    target.pathname = `/${name}`;
    return target.toString();
  }

  const connect = (url: string) => new PrismaClient({ datasources: { db: { url } }, log: [] });

  beforeAll(() => {
    admin = connect(SERVER!);
  });

  afterAll(async () => {
    for (const name of created) {
      await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    }
    await admin?.$disconnect();
    rmSync(tmp, { recursive: true, force: true });
  }, 60_000);

  // -------------------------------------------------------------------------

  describe("the migration, on a database left by the previous version", () => {
    it("only adds: the projects keep every column and value", async () => {
      const sql = readFileSync(`prisma/migrations/${MIGRATION}/migration.sql`, "utf8");
      expect(sql).not.toMatch(/\bDROP\b|\bRENAME\b|ALTER TABLE "Project"|ALTER COLUMN/i);

      const url = await createDatabase("upgrade");
      const old = join(tmp, "prisma");
      cpSync("prisma", old, { recursive: true });
      // The previous version: this migration and any that came after it are not there.
      for (const name of readdirSync(join(old, "migrations"))) {
        if (name >= MIGRATION && name !== "migration_lock.toml") {
          rmSync(join(old, "migrations", name), { recursive: true });
        }
      }
      migrate(url, join(old, "schema.prisma"));
      const db = connect(url);
      try {
        await db.$executeRawUnsafe(
          `INSERT INTO "Project" ("id","slug","name","year","category","monogram","accentFrom","accentTo","taglinePt","updatedAt")
           VALUES ('p1','demo','Demo','2026','web','DM','#000000','#ffffff','resumo',now())`,
        );
        const before = await db.$queryRawUnsafe(`SELECT * FROM "Project"`);
        migrate(url);
        expect(await db.$queryRawUnsafe(`SELECT * FROM "Project"`)).toEqual(before);
        expect(await db.projectDraft.count()).toBe(0);
      } finally {
        await db.$disconnect();
      }
    }, 120_000);
  });

  // -------------------------------------------------------------------------

  describe("on an empty database", () => {
    let db: PrismaClient;
    let drafts: typeof import("@/lib/project-drafts");

    beforeAll(async () => {
      const url = await createDatabase("empty");
      migrate(url);
      db = connect(url);
      mocks.db = db;
      drafts = await import("@/lib/project-drafts");
    }, 120_000);

    afterAll(() => db?.$disconnect());

    beforeEach(async () => {
      mocks.revalidatePath.mockClear();
      await db.projectPublication.deleteMany();
      await db.projectDraft.deleteMany();
      await db.careerProject.deleteMany();
      await db.project.deleteMany();
      await db.mcpAuditLog.deleteMany();
      await db.project.create({ data: ROW });
    });

    const project = () => db.project.findUniqueOrThrow({ where: { slug: "demo" } });
    const propose = (fields: Record<string, unknown>, slug = "demo", isNew = false) =>
      drafts.proposeProjectDraft({ slug, isNew, proposal: fields }, AGENT);
    const tagline = (value: string) => ({ text: { "pt-BR": { tagline: value } } });

    /** Resolves once another session of this database is waiting for a lock. */
    async function untilSomeoneWaitsForALock(): Promise<void> {
      for (let tries = 0; tries < 400; tries += 1) {
        const [{ waiting }] = await db.$queryRaw<{ waiting: number }[]>`
          SELECT count(*)::int AS waiting FROM pg_stat_activity
          WHERE datname = current_database() AND wait_event_type = 'Lock'`;
        if (waiting > 0) return;
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      throw new Error("nobody waited for the project's row");
    }

    /**
     * A backoffice save of the project that has written its row and not
     * committed yet, while `during` runs and waits on it.
     */
    async function whileASaveIsOpen(data: Record<string, unknown>, during: () => Promise<unknown>) {
      let settled!: Promise<unknown>;
      await db.$transaction(
        async (tx) => {
          await tx.project.update({ where: { slug: "demo" }, data });
          settled = during().then(
            (value) => value,
            (err: unknown) => err,
          );
          await untilSomeoneWaitsForALock();
        },
        { timeout: 20_000 },
      );
      return settled;
    }

    describe("discarding (the review of rebrand-11-admin-screens)", () => {
      it("closes the draft into the history, leaves the site alone, and the next proposal is another draft", async () => {
        const first = await propose(tagline("Descartado"));
        await drafts.discardProjectDraft({ slug: "demo", revision: first.revision }, MARCO);
        expect(await db.projectDraft.count({ where: { status: "open" } })).toBe(0);
        const closed = await db.projectDraft.findUniqueOrThrow({ where: { id: first.draft.id } });
        expect(closed).toMatchObject({ status: "discarded", updatedBy: MARCO.label });
        expect(closed.closedAt).not.toBeNull();
        expect((await project()).taglinePt).toBe(ROW.taglinePt);
        const history = await drafts.projectDraftHistory("demo", (await project()).id);
        expect(history).toEqual([expect.objectContaining({ kind: "draft", id: first.draft.id, status: "discarded", by: MARCO.label })]);

        const again = await propose(tagline("Descartado"));
        expect(again.draft.id).not.toBe(first.draft.id);
        expect(again.revision).not.toBe(first.revision);
      });

      it("refuses a revision the draft moved past, and discards nothing", async () => {
        const shown = await propose(tagline("Primeira"));
        await propose(tagline("Segunda"));
        await expect(drafts.discardProjectDraft({ slug: "demo", revision: shown.revision }, MARCO)).rejects.toMatchObject({
          code: "draft_changed",
        });
        expect(await db.projectDraft.count({ where: { status: "open" } })).toBe(1);
      });
    });

    describe("one open draft per project", () => {
      it("many proposals at once change one draft, with all of them", async () => {
        const fields = ["tagline", "description", "role"] as const;
        await Promise.all(
          Array.from({ length: 9 }, (_, index) =>
            propose({ text: { [index % 2 ? "en" : "pt-BR"]: { [fields[index % 3]]: `v${index}` } } }),
          ),
        );
        const open = await db.projectDraft.findMany({ where: { status: "open" } });
        expect(open).toHaveLength(1);
        const content = open[0].content as { text: Record<string, Record<string, string>> };
        expect(Object.keys(content.text["pt-BR"]).sort()).toEqual(["description", "role", "tagline"]);
        expect(Object.keys(content.text.en).sort()).toEqual(["description", "role", "tagline"]);
      });

      it("many proposals of the same new project at once are one draft", async () => {
        const fresh = { name: "Fresh", year: "2026", category: "ai", monogram: "FR", accentFrom: "#000000", accentTo: "#ffffff", stack: ["Go"] };
        await Promise.all(Array.from({ length: 6 }, () => propose(fresh, "fresh", true)));
        expect(await db.projectDraft.count({ where: { slug: "fresh", status: "open" } })).toBe(1);
      });

      it("is held by the database even without the application", async () => {
        const demo = await project();
        const draft = { slug: "demo", content: {}, contentHash: "h", createdBy: "x", updatedBy: "x" };
        await db.projectDraft.create({ data: { ...draft, projectId: demo.id } });
        await expect(db.projectDraft.create({ data: { ...draft, projectId: demo.id } })).rejects.toMatchObject({
          code: "P2002",
        });
        await db.projectDraft.create({ data: { ...draft, slug: "new-one" } });
        await expect(db.projectDraft.create({ data: { ...draft, slug: "new-one" } })).rejects.toMatchObject({
          code: "P2002",
        });
        // A closed one does not count.
        await db.projectDraft.create({
          data: { ...draft, projectId: demo.id, status: "published", closedAt: new Date() },
        });
        await expect(
          db.projectDraft.create({ data: { ...draft, projectId: demo.id, status: "published" } }),
        ).rejects.toThrow(/ProjectDraft_closed_when_not_open/);
      });

      it("a second proposal changes the same draft and its revision", async () => {
        const first = await propose(tagline("resumo novo"));
        const second = await propose({ text: { "pt-BR": { role: "função nova" } } });
        expect(second.draft.id).toBe(first.draft.id);
        expect(second.revision).not.toBe(first.revision);
        expect(second.comparison.alterados).toEqual(["taglinePt", "rolePt"]);
      });

      it("the same proposal again changes nothing", async () => {
        const first = await propose(tagline("resumo novo"));
        const again = await propose(tagline("resumo novo"));
        expect(again).toMatchObject({ created: false, changed: false, revision: first.revision });
      });

      it("refuses a project that does not exist, unless it says it is new", async () => {
        await expect(propose(tagline("x"), "ghost")).rejects.toMatchObject({ code: "project_not_found" });
        await expect(propose(tagline("x"), "demo", true)).rejects.toMatchObject({ code: "project_exists" });
        await expect(propose({ name: "Ghost" }, "ghost", true)).rejects.toMatchObject({
          code: "invalid",
          issues: expect.arrayContaining([{ campo: "stack", mensagem: "Obrigatório em um projeto novo." }]),
        });
        expect(await db.projectDraft.count()).toBe(0);
      });

      it("refuses emptying a text of a success case", async () => {
        await db.project.update({ where: { slug: "demo" }, data: { ...CASE, casePosition: 1 } });
        await expect(propose({ text: { en: { caseWork: null } } })).rejects.toMatchObject({
          code: "invalid",
          issues: [{ campo: "caseWorkEn", mensagem: "Para ser caso de sucesso, falta: trabalho (EN)." }],
        });
      });
    });

    describe("proposing does not publish", () => {
      it("the site, the sitemap, the CLI listing and the assistant keep what they had", async () => {
        const repo = await import("@/lib/projects-repo");
        const { default: sitemap } = await import("@/app/sitemap");
        const before = await repo.getAllProjects("pt-BR");
        await propose(tagline("resumo do agente"));
        await propose(
          { name: "Fresh", year: "2026", category: "ai", monogram: "FR", accentFrom: "#000000", accentTo: "#ffffff", stack: ["Go"] },
          "fresh",
          true,
        );

        expect(await repo.getAllProjects("pt-BR")).toEqual(before);
        expect((await repo.getProjectBySlug("demo", "pt-BR"))?.tagline).toEqual({ value: "Um resumo", lang: "pt-BR" });
        expect(await repo.getProjectBySlug("fresh", "en")).toBeNull();
        expect((await repo.getFeaturedProjects("en")).map((p) => p.slug)).not.toContain("fresh");
        expect(JSON.stringify(await sitemap())).not.toContain("fresh");
        // The assistant answers from the knowledge base only; a draft writes nothing there.
        expect(await db.knowledgeChunk.count()).toBe(0);
        expect(mocks.revalidatePath).not.toHaveBeenCalled();
      });
    });

    describe("the comparison", () => {
      it("is against the project as it is when read", async () => {
        await propose(tagline("resumo novo"));
        await db.project.update({ where: { slug: "demo" }, data: { descriptionPt: "editada no backoffice" } });
        const read = (await drafts.readProjectDraft("demo"))!;
        const description = read.comparison!.entradas.find((e) => e.chave === "descriptionPt")!;
        expect(description).toMatchObject({ situacao: "igual", noAr: "editada no backoffice" });
        expect(read.comparison!.alterados).toEqual(["taglinePt"]);
      });
    });

    describe("publishing", () => {
      it("publishes the revision that was shown, and closes the draft", async () => {
        const shown = await propose(tagline("resumo publicado"));
        const outcome = await drafts.publishProjectDraft({ slug: "demo", revision: shown.revision }, AGENT);

        expect(outcome).toMatchObject({ slug: "demo", created: false, fields: ["taglinePt"] });
        expect(await project()).toMatchObject({ taglinePt: "resumo publicado", tagline: "A summary" });
        expect(await db.projectDraft.findUniqueOrThrow({ where: { id: shown.draft.id } })).toMatchObject({
          status: "published",
          closedAt: expect.any(Date),
        });
        const repo = await import("@/lib/projects-repo");
        expect((await repo.getProjectBySlug("demo", "pt-BR"))?.tagline?.value).toBe("resumo publicado");
      });

      it("refuses when the draft changed after the revision", async () => {
        const shown = await propose(tagline("resumo visto"));
        await propose({ text: { en: { tagline: "changed after" } } });
        await expect(
          drafts.publishProjectDraft({ slug: "demo", revision: shown.revision }, AGENT),
        ).rejects.toMatchObject({ code: "draft_changed" });
        expect(await project()).toMatchObject({ taglinePt: "Um resumo", tagline: "A summary" });
        expect(await db.projectPublication.count()).toBe(0);
      });

      it("refuses when the project was edited in the backoffice, and redoes the comparison", async () => {
        const shown = await propose(tagline("resumo visto"));
        await db.project.update({ where: { slug: "demo" }, data: { name: "Renamed" } });
        const refusal = await drafts.publishProjectDraft({ slug: "demo", revision: shown.revision }, AGENT).then(
          () => expect.unreachable("published a stale revision"),
          (err: unknown) => err as InstanceType<typeof drafts.ProjectDraftError>,
        );
        expect(refusal).toMatchObject({ code: "project_changed" });
        expect(refusal.current?.revision).not.toBe(shown.revision);
        expect(refusal.current?.comparison?.entradas.find((e) => e.chave === "name")).toMatchObject({
          noAr: "Renamed",
          situacao: "igual",
        });
        expect(await project()).toMatchObject({ taglinePt: "Um resumo" });

        await drafts.publishProjectDraft({ slug: "demo", revision: refusal.current!.revision! }, AGENT);
        expect(await project()).toMatchObject({ taglinePt: "resumo visto", name: "Renamed" });
      });

      it("waits for a backoffice save in progress, and compares what it left", async () => {
        const shown = await propose(tagline("resumo visto"));
        const result = await whileASaveIsOpen({ name: "Renamed", taglinePt: "corrigido por Marco" }, () =>
          drafts.publishProjectDraft({ slug: "demo", revision: shown.revision }, AGENT),
        );
        // Without the row lock, or without reading the project again under it,
        // the publication compares the project from before the save, finds the
        // revision current and writes over the save.
        expect(result).toMatchObject({ code: "project_changed" });
        expect((result as InstanceType<typeof drafts.ProjectDraftError>).current?.live).toMatchObject({
          name: "Renamed",
        });
        expect(await project()).toMatchObject({ name: "Renamed", taglinePt: "corrigido por Marco" });
        expect(await db.projectPublication.count()).toBe(0);
      });

      it("refuses a draft equal to the site", async () => {
        const shown = await propose(tagline("Um resumo"));
        expect(shown.comparison.temDiferenca).toBe(false);
        await expect(
          drafts.publishProjectDraft({ slug: "demo", revision: shown.revision }, AGENT),
        ).rejects.toMatchObject({ code: "nothing_to_publish" });
      });

      it("refuses without an open draft", async () => {
        const shown = await propose(tagline("resumo"));
        await drafts.publishProjectDraft({ slug: "demo", revision: shown.revision }, AGENT);
        await expect(
          drafts.publishProjectDraft({ slug: "demo", revision: shown.revision }, AGENT),
        ).rejects.toMatchObject({ code: "no_draft" });
      });

      it("revalidates the listing, the detail, the home and the sitemap in both languages", async () => {
        const shown = await propose(tagline("resumo"));
        await drafts.publishProjectDraft({ slug: "demo", revision: shown.revision }, AGENT);
        const paths = mocks.revalidatePath.mock.calls.map(([path]) => path);
        expect(paths).toEqual(
          expect.arrayContaining([
            "/pt-BR",
            "/en",
            "/pt-BR/projects",
            "/en/projects",
            "/pt-BR/projects/demo",
            "/en/projects/demo",
            "/sitemap.xml",
          ]),
        );
      });

      it("creates a new project, which then appears on the site", async () => {
        const shown = await propose(
          {
            name: "Fresh",
            year: "2026",
            category: "ai",
            monogram: "FR",
            accentFrom: "#000000",
            accentTo: "#ffffff",
            stack: ["Go"],
            text: { "pt-BR": { tagline: "novo" } },
          },
          "fresh",
          true,
        );
        const outcome = await drafts.publishProjectDraft({ slug: "fresh", revision: shown.revision }, AGENT);
        expect(outcome.created).toBe(true);
        const repo = await import("@/lib/projects-repo");
        expect((await repo.getProjectBySlug("fresh", "pt-BR"))?.tagline?.value).toBe("novo");
      });
    });

    describe("undoing", () => {
      const comparable = async () => {
        const { updatedAt: _updatedAt, ...rest } = await project();
        void _updatedAt;
        return rest;
      };
      /** The publication the edit page shows now, as its control sends it. */
      const shownId = async (projectId: string) => (await drafts.undoablePublication(projectId))!.id;
      const SITE_PAGES = ["/pt-BR", "/en", "/pt-BR/projects", "/en/projects", "/sitemap.xml"];

      it("publish then undo leaves the project as it was, and the history says who did each", async () => {
        const before = await comparable();
        const shown = await propose({
          name: "Renamed",
          stack: ["Rust"],
          demoUrl: "https://demo.example.com",
          text: { "pt-BR": { tagline: "novo", features: ["a", "b"] }, en: { description: null } },
        });
        await drafts.publishProjectDraft({ slug: "demo", revision: shown.revision }, AGENT);
        expect(await comparable()).not.toEqual(before);

        const demo = await project();
        const offered = await drafts.undoablePublication(demo.id);
        expect(offered).toMatchObject({ publishedBy: AGENT.label });
        // What publishing revalidated says nothing about what undoing does.
        mocks.revalidatePath.mockClear();
        const { undoProjectPublication } = await import("@/app/_actions/project-drafts");
        expect(await undoProjectPublication(demo.id, offered!.id)).toMatchObject({ ok: true, data: { removed: false } });

        expect(await comparable()).toEqual(before);
        expect(await db.projectPublication.findFirstOrThrow()).toMatchObject({
          publishedBy: AGENT.label,
          publishedByKeyId: AGENT.apiKeyId,
          undoneBy: MARCO.label,
          undoneAt: expect.any(Date),
        });
        expect(await drafts.undoablePublication(demo.id)).toBeNull();
        // The home and the sitemap are cached for an hour: without this they
        // keep showing what was undone.
        expect(mocks.revalidatePath.mock.calls.map(([path]) => path)).toEqual(
          expect.arrayContaining([...SITE_PAGES, "/pt-BR/projects/demo", "/en/projects/demo"]),
        );
      });

      it("of a creation takes the project off the site", async () => {
        const fresh = { name: "Fresh", year: "2026", category: "ai", monogram: "FR", accentFrom: "#000000", accentTo: "#ffffff", stack: ["Go"] };
        const shown = await propose(fresh, "fresh", true);
        const { projectId, publicationId } = await drafts.publishProjectDraft(
          { slug: "fresh", revision: shown.revision },
          AGENT,
        );
        mocks.revalidatePath.mockClear();
        expect(await drafts.undoLastPublication(projectId, publicationId, MARCO)).toMatchObject({ removed: true });
        expect(await db.project.findUnique({ where: { slug: "fresh" } })).toBeNull();
        expect(await db.projectPublication.findFirstOrThrow()).toMatchObject({ projectId: null, slug: "fresh" });
        // The listing, the home and the sitemap stop naming it, and its page goes.
        expect(mocks.revalidatePath.mock.calls.map(([path]) => path)).toEqual(
          expect.arrayContaining([...SITE_PAGES, "/pt-BR/projects/fresh", "/en/projects/fresh"]),
        );
      });

      it("undoes only the publication the screen showed, not one published after it", async () => {
        const first = await propose(tagline("resumo mostrado"));
        await drafts.publishProjectDraft({ slug: "demo", revision: first.revision }, AGENT);
        const demo = await project();
        // The edit page is drawn, and its dialog shows this publication.
        const shown = (await drafts.undoablePublication(demo.id))!;
        expect(shown).toMatchObject({ created: false, fields: ["taglinePt"] });

        // An agent publishes again while the dialog is open.
        const second = await propose({ text: { "pt-BR": { role: "função do agente" } } });
        const later = await drafts.publishProjectDraft({ slug: "demo", revision: second.revision }, AGENT);
        mocks.revalidatePath.mockClear();

        const { undoProjectPublication } = await import("@/app/_actions/project-drafts");
        const stale = await undoProjectPublication(demo.id, shown.id, shown.editedAfter);
        expect(stale).toMatchObject({ ok: false });
        expect(stale.message).toContain("Nada foi desfeito");
        await expect(drafts.undoLastPublication(demo.id, shown.id, MARCO)).rejects.toMatchObject({
          code: "publication_changed",
        });
        // Nothing moved: both publications are on the site, and neither is undone.
        expect(await project()).toMatchObject({ taglinePt: "resumo mostrado", rolePt: "função do agente" });
        expect(await db.projectPublication.findMany({ where: { undoneAt: { not: null } } })).toEqual([]);
        expect(mocks.revalidatePath).not.toHaveBeenCalled();

        // The page drawn again shows the later one, and that one is undone.
        expect(await drafts.undoablePublication(demo.id)).toMatchObject({ id: later.publicationId, fields: ["rolePt"] });
        expect(await undoProjectPublication(demo.id, later.publicationId)).toMatchObject({ ok: true });
        expect(await project()).toMatchObject({ taglinePt: "resumo mostrado", rolePt: "Uma função" });
        expect(await db.projectPublication.findUniqueOrThrow({ where: { id: shown.id } })).toMatchObject({
          undoneAt: null,
        });
      });

      it("does not lose a field edited after the publication without being told so", async () => {
        const shown = await propose({ text: { "pt-BR": { tagline: "do agente", role: "função do agente" } } });
        await drafts.publishProjectDraft({ slug: "demo", revision: shown.revision }, AGENT);
        await db.project.update({ where: { slug: "demo" }, data: { taglinePt: "corrigido por Marco depois" } });
        const demo = await project();
        expect(await drafts.undoablePublication(demo.id)).toMatchObject({
          created: false,
          editedAfter: ["taglinePt"],
          addedAfter: [],
        });

        const offered = await shownId(demo.id);
        await expect(drafts.undoLastPublication(demo.id, offered, MARCO)).rejects.toMatchObject({
          code: "edited_after",
          issues: [expect.objectContaining({ campo: "taglinePt" })],
        });
        expect(await project()).toMatchObject({ taglinePt: "corrigido por Marco depois", rolePt: "função do agente" });
        expect(await db.projectPublication.findFirstOrThrow()).toMatchObject({ undoneAt: null });

        // An edit saved after the confirmation was shown is refused too.
        await db.project.update({ where: { slug: "demo" }, data: { rolePt: "também corrigida" } });
        const { undoProjectPublication } = await import("@/app/_actions/project-drafts");
        const stale = await undoProjectPublication(demo.id, offered, ["taglinePt"]);
        expect(stale).toMatchObject({ ok: false });
        expect(stale.message).toContain("rolePt");
        expect(await project()).toMatchObject({ taglinePt: "corrigido por Marco depois", rolePt: "também corrigida" });

        // Told, and confirmed: both go back to what they were before the publication.
        expect(await undoProjectPublication(demo.id, offered, ["taglinePt", "rolePt"])).toMatchObject({ ok: true });
        expect(await project()).toMatchObject({ taglinePt: "Um resumo", rolePt: "Uma função" });
      });

      it("waits for a backoffice save in progress, and sees the edit it made", async () => {
        const shown = await propose(tagline("do agente"));
        const { publicationId } = await drafts.publishProjectDraft({ slug: "demo", revision: shown.revision }, AGENT);
        const demo = await project();
        const result = await whileASaveIsOpen({ taglinePt: "corrigido por Marco" }, () =>
          drafts.undoLastPublication(demo.id, publicationId, MARCO),
        );
        expect(result).toMatchObject({ code: "edited_after" });
        expect(await project()).toMatchObject({ taglinePt: "corrigido por Marco" });
      });

      it("of a creation is refused while the project has what was added after it", async () => {
        const fresh = { name: "Fresh", year: "2026", category: "ai", monogram: "FR", accentFrom: "#000000", accentTo: "#ffffff", stack: ["Go"] };
        const shown = await propose(fresh, "fresh", true);
        const { projectId, publicationId } = await drafts.publishProjectDraft(
          { slug: "fresh", revision: shown.revision },
          AGENT,
        );
        const refused = async (addedAfter: string[]) => {
          expect(await drafts.undoablePublication(projectId)).toMatchObject({ created: true, fields: [], addedAfter });
          const refusal = await drafts.undoLastPublication(projectId, publicationId, MARCO).catch((err: unknown) => err);
          expect(refusal).toMatchObject({ code: "added_after" });
          // The refusal says what the project gained, as the screen does.
          for (const gained of addedAfter) expect((refusal as Error).message).toContain(gained);
          expect(await db.project.findUnique({ where: { id: projectId } })).not.toBeNull();
          expect(await db.projectPublication.findFirstOrThrow()).toMatchObject({ undoneAt: null });
        };

        await db.projectImage.create({ data: { projectId, position: 1, path: "/uploads/a.webp" } });
        await db.project.update({ where: { id: projectId }, data: { coverImage: "/uploads/cover.webp" } });
        await refused(["1 imagem na galeria", "a capa"]);
        expect(await db.projectImage.count({ where: { projectId } })).toBe(1);

        await db.projectImage.deleteMany({ where: { projectId } });
        await db.project.update({ where: { id: projectId }, data: { coverImage: null, ...CASE, casePosition: 1 } });
        const career = await db.careerProject.create({
          data: { slug: `career-${suffix}`, publicName: "fresh", techStack: [], portfolioProjectId: projectId },
        });
        await refused(["a posição de caso de sucesso", "a ligação com um projeto de carreira"]);

        await db.careerProject.delete({ where: { id: career.id } });
        await db.project.update({ where: { id: projectId }, data: { casePosition: null } });
        // What is left is text edited after it: told, and confirmed, it goes.
        expect(await drafts.undoablePublication(projectId)).toMatchObject({ addedAfter: [] });
        await expect(drafts.undoLastPublication(projectId, publicationId, MARCO)).rejects.toMatchObject({
          code: "edited_after",
        });
        const edited = (await drafts.undoablePublication(projectId))!.editedAfter;
        expect(edited).toEqual(expect.arrayContaining(["caseProblemPt", "caseResultEn"]));
        expect(await drafts.undoLastPublication(projectId, publicationId, MARCO, { overwrite: edited })).toMatchObject({
          removed: true,
        });
        expect(await db.project.findUnique({ where: { id: projectId } })).toBeNull();
      });

      it("is not offered, and is refused, when the project has no publication by draft", async () => {
        const demo = await project();
        expect(await drafts.undoablePublication(demo.id)).toBeNull();
        const { undoProjectPublication } = await import("@/app/_actions/project-drafts");
        expect(await undoProjectPublication(demo.id, "none")).toMatchObject({ ok: false });
        expect(await comparable()).toMatchObject({ taglinePt: "Um resumo" });
      });

      it("undoes the last publication only once", async () => {
        const first = await propose(tagline("um"));
        await drafts.publishProjectDraft({ slug: "demo", revision: first.revision }, AGENT);
        const second = await propose(tagline("dois"));
        const { publicationId } = await drafts.publishProjectDraft({ slug: "demo", revision: second.revision }, AGENT);
        const demo = await project();
        await drafts.undoLastPublication(demo.id, publicationId, MARCO);
        expect(await project()).toMatchObject({ taglinePt: "um" });
        // A second tab, drawn before the undo, sends the same publication.
        await expect(drafts.undoLastPublication(demo.id, publicationId, MARCO)).rejects.toMatchObject({
          code: "nothing_to_undo",
        });
        expect(await project()).toMatchObject({ taglinePt: "um" });
      });

      describe("a revision shown before it does not publish the same proposal again", () => {
        // Undoing restores the very columns the revision was computed on, and
        // the same proposal makes the same content: only which draft it is
        // tells the two apart.
        type Shown = { revision: string; draft: { id: string } };

        /** The same proposal again is another draft, and the old revision does not publish it. */
        async function refusedThenShown(slug: string, shown: Shown, again: () => Promise<Shown>) {
          const next = await again();
          expect(next.draft.id).not.toBe(shown.draft.id);
          expect(next.revision).not.toBe(shown.revision);
          await expect(drafts.publishProjectDraft({ slug, revision: shown.revision }, AGENT)).rejects.toMatchObject({
            code: "draft_changed",
          });
          return next;
        }

        it("after Marco undid the publication", async () => {
          const shown = await propose(tagline("resumo desfeito"));
          const { publicationId } = await drafts.publishProjectDraft({ slug: "demo", revision: shown.revision }, AGENT);
          await drafts.undoLastPublication((await project()).id, publicationId, MARCO);

          const next = await refusedThenShown("demo", shown, () => propose(tagline("resumo desfeito")));
          expect(await project()).toMatchObject({ taglinePt: "Um resumo" });
          expect(await db.projectPublication.findMany()).toEqual([expect.objectContaining({ undoneBy: MARCO.label })]);

          // The revision of the new draft, once shown, publishes it.
          await drafts.publishProjectDraft({ slug: "demo", revision: next.revision }, AGENT);
          expect(await project()).toMatchObject({ taglinePt: "resumo desfeito" });
        });

        it("after Marco put the text back by hand", async () => {
          const shown = await propose(tagline("resumo do agente"));
          await drafts.publishProjectDraft({ slug: "demo", revision: shown.revision }, AGENT);
          await db.project.update({ where: { slug: "demo" }, data: { taglinePt: "Um resumo" } });

          await refusedThenShown("demo", shown, () => propose(tagline("resumo do agente")));
          expect(await project()).toMatchObject({ taglinePt: "Um resumo" });
        });

        it("after the creation of a new project was undone", async () => {
          const fresh = { name: "Fresh", year: "2026", category: "ai", monogram: "FR", accentFrom: "#000000", accentTo: "#ffffff", stack: ["Go"] };
          const shown = await propose(fresh, "fresh", true);
          const { projectId, publicationId } = await drafts.publishProjectDraft(
            { slug: "fresh", revision: shown.revision },
            AGENT,
          );
          await drafts.undoLastPublication(projectId, publicationId, MARCO);

          await refusedThenShown("fresh", shown, () => propose(fresh, "fresh", true));
          expect(await db.project.findUnique({ where: { slug: "fresh" } })).toBeNull();
        });
      });

      it("requires a session", async () => {
        auth.mockResolvedValueOnce(null as never);
        const { undoProjectPublication } = await import("@/app/_actions/project-drafts");
        await expect(undoProjectPublication("any", "any")).rejects.toThrow("redirect:/admin/login");
      });
    });

    // -----------------------------------------------------------------------

    describe("the tools, end to end with the real audit", () => {
      type Json = Record<string, unknown>;
      const keys: Record<string, { id: string; scopes: string[]; prefix: string }> = {};

      beforeAll(async () => {
        for (const [name, scopes, hash] of [
          ["daily", ["portfolio:write"], "a"],
          ["publish", ["portfolio:write", "portfolio:publish"], "b"],
        ] as const) {
          const key = await db.apiKey.create({
            data: { name, keyHash: hash.repeat(64), keyPrefix: `mk_test_${hash.repeat(8)}`, scopes: [...scopes] },
          });
          keys[name] = { id: key.id, scopes: [...scopes], prefix: key.keyPrefix };
        }
      });

      async function call(key: "daily" | "publish", name: string, args: Json) {
        const { buildMcpServer } = await import("@/lib/mcp/server");
        const server = buildMcpServer({
          auth: {
            apiKeyId: keys[key].id,
            name: key,
            keyPrefix: keys[key].prefix,
            scopes: keys[key].scopes,
            expiresAt: null,
          } as never,
          ip: "127.0.0.1",
          userAgent: null,
        });
        const client = new Client({ name: "test", version: "0" });
        const [a, b] = InMemoryTransport.createLinkedPair();
        await Promise.all([server.connect(a), client.connect(b)]);
        try {
          const result = await client.callTool({ name, arguments: args });
          return {
            isError: result.isError === true,
            text: (result.content as { text: string }[]).map((block) => block.text).join(""),
            json: (result.structuredContent ?? {}) as Json,
          };
        } finally {
          await client.close();
          await server.close();
        }
      }

      const SECRET_TEXT = "texto proposto que a auditoria da publicacao nao guarda";

      it("a key that can propose cannot publish, and the attempt is audited", async () => {
        const proposed = await call("daily", "upsert_project_draft", { slug: "demo", taglinePt: SECRET_TEXT });
        expect(proposed.isError, proposed.text).toBe(false);
        const refused = await call("daily", "publish_project_draft", {
          slug: "demo",
          revisao: proposed.json.revisao,
        });
        expect(refused.isError).toBe(true);
        expect(refused.text).toContain("portfolio:publish");
        expect(await project()).toMatchObject({ taglinePt: "Um resumo" });
        expect(
          await db.mcpAuditLog.findFirst({ where: { tool: "publish_project_draft", status: "denied" } }),
        ).toMatchObject({ reason: "missing_scope", apiKeyId: keys.daily.id });
      });

      it("the publishing key publishes the revision shown; the audit keeps no text", async () => {
        const proposed = await call("publish", "upsert_project_draft", { slug: "demo", taglinePt: SECRET_TEXT });
        const shown = await call("publish", "get_project", { slug: "demo" });
        expect(shown.json.revisao).toBe(proposed.json.revisao);
        const published = await call("publish", "publish_project_draft", {
          slug: "demo",
          revisao: shown.json.revisao,
        });
        expect(published.isError, published.text).toBe(false);
        expect(published.json).toMatchObject({
          publicado: true,
          camposPublicados: ["taglinePt"],
          enderecos: ["/pt-BR/projects/demo", "/en/projects/demo"],
        });
        expect(published.text).not.toContain(SECRET_TEXT);
        expect(await project()).toMatchObject({ taglinePt: SECRET_TEXT });

        const audit = await db.mcpAuditLog.findFirstOrThrow({
          where: { tool: "publish_project_draft", status: "ok" },
        });
        expect(JSON.stringify(audit)).not.toContain(SECRET_TEXT);
        expect(await db.projectPublication.findFirstOrThrow()).toMatchObject({ auditId: audit.id });
      });

      it("a wrong revision, or a draft changed after it, publishes nothing", async () => {
        const proposed = await call("publish", "upsert_project_draft", { slug: "demo", taglinePt: "visto" });
        await call("publish", "upsert_project_draft", { slug: "demo", taglineEn: SECRET_TEXT });

        const changed = await call("publish", "publish_project_draft", {
          slug: "demo",
          revisao: proposed.json.revisao,
        });
        expect(changed.isError).toBe(true);
        expect(changed.text).toContain("O rascunho mudou depois desta revisão");

        const wrong = await call("publish", "publish_project_draft", {
          slug: "demo",
          revisao: `${"0".repeat(32)}.${"0".repeat(32)}`,
        });
        expect(wrong.isError).toBe(true);

        expect(await project()).toMatchObject({ taglinePt: "Um resumo", tagline: "A summary" });
        const audits = await db.mcpAuditLog.findMany({ where: { tool: "publish_project_draft" } });
        expect(audits.map((row) => row.reason)).toEqual(["revision_conflict", "revision_conflict"]);
        expect(JSON.stringify(audits)).not.toContain(SECRET_TEXT);
      });

      it("a revision shown before Marco undid the publication publishes nothing, for the same proposal", async () => {
        const proposed = await call("daily", "upsert_project_draft", { slug: "demo", taglinePt: "RESUMO-DESFEITO" });
        const published = await call("publish", "publish_project_draft", {
          slug: "demo",
          revisao: proposed.json.revisao,
        });
        expect(published.isError, published.text).toBe(false);
        const { undoProjectPublication } = await import("@/app/_actions/project-drafts");
        const demoId = (await project()).id;
        expect(await undoProjectPublication(demoId, (await drafts.undoablePublication(demoId))!.id)).toMatchObject({
          ok: true,
        });

        const again = await call("daily", "upsert_project_draft", { slug: "demo", taglinePt: "RESUMO-DESFEITO" });
        expect(again.isError, again.text).toBe(false);
        expect(again.json.revisao).not.toBe(proposed.json.revisao);
        const replayed = await call("publish", "publish_project_draft", {
          slug: "demo",
          revisao: proposed.json.revisao,
        });
        expect(replayed.isError).toBe(true);
        expect(replayed.text).toContain("O rascunho mudou depois desta revisão");
        expect(await project()).toMatchObject({ taglinePt: "Um resumo" });
        const audits = await db.mcpAuditLog.findMany({
          where: { tool: "publish_project_draft" },
          orderBy: { createdAt: "asc" },
        });
        expect(audits.map((row) => row.reason)).toEqual([null, "revision_conflict"]);
      });

      it("refuses a link that is not http or https, saying which field", async () => {
        const refused = await call("daily", "upsert_project_draft", { slug: "demo", demoUrl: "javascript:alert(1)" });
        expect(refused.isError).toBe(true);
        expect(refused.text).toContain("demoUrl");
        expect(await db.projectDraft.count()).toBe(0);
      });

      it("lists the projects and the new ones that are only drafts", async () => {
        await call("daily", "upsert_project_draft", {
          slug: "fresh",
          novo: true,
          name: "Fresh",
          year: "2026",
          category: "ai",
          monogram: "FR",
          accentFrom: "#000000",
          accentTo: "#ffffff",
          stack: ["Go"],
        });
        const listed = await call("daily", "list_projects", {});
        expect(listed.json.projetos).toEqual([
          expect.objectContaining({ slug: "demo", novo: false, temRascunho: false }),
          expect.objectContaining({ slug: "fresh", novo: true, temRascunho: true }),
        ]);
      });
    });
  });
});
