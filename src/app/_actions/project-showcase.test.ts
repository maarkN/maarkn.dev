import { beforeEach, describe, expect, it, vi } from "vitest";
import ptBR from "@/dictionaries/pt-BR.json";

/**
 * The showcase from the backoffice (tasks 4.2 to 4.4 of
 * rebrand-11-admin-screens): the success cases of the home, at most three and
 * only with their text; the gallery, in order; and the review of a draft, with
 * its two conflicts. On a small in-memory table; the locks and the history of
 * the drafts on a real Postgres are in `src/lib/project-drafts-db.test.ts`.
 */

type Row = Record<string, unknown> & { id: string };
const held = vi.hoisted(() => ({
  projects: [] as Row[],
  images: [] as Row[],
  drafts: {
    publishProjectDraft: vi.fn(),
    discardProjectDraft: vi.fn(),
    undoLastPublication: vi.fn(),
  },
}));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "admin-locale" ? { name, value: "pt-BR" } : undefined) }),
  headers: async () => new Headers(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { email: "admin@example.com" } }) }));

function matches(row: Row, where: Record<string, unknown> = {}): boolean {
  return Object.entries(where).every(([key, value]) => {
    if (value && typeof value === "object" && "not" in (value as object)) return row[key] !== (value as { not: unknown }).not;
    if (value && typeof value === "object" && "gt" in (value as object)) return (row[key] as number) > (value as { gt: number }).gt;
    return row[key] === value;
  });
}
function table(rows: () => Row[], unique?: (row: Row, all: Row[]) => void) {
  return {
    findUnique: async ({ where }: { where: Record<string, unknown> }) => {
      const row = rows().find((r) => matches(r, where));
      if (!row) return null;
      const project = held.projects.find((p) => p.id === row.projectId);
      return { ...row, project: project ? { slug: project.slug } : undefined };
    },
    findMany: async ({ where, orderBy }: { where?: Record<string, unknown>; orderBy?: Record<string, "asc" | "desc"> } = {}) => {
      const out = rows().filter((r) => matches(r, where)).map((r) => ({ ...r }));
      if (orderBy) {
        const [key, dir] = Object.entries(orderBy)[0];
        out.sort((a, b) => ((a[key] as number) - (b[key] as number)) * (dir === "asc" ? 1 : -1));
      }
      return out;
    },
    update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
      const row = rows().find((r) => r.id === where.id)!;
      Object.assign(row, data);
      unique?.(row, rows());
      const project = held.projects.find((p) => p.id === row.projectId);
      return { ...row, project: project ? { slug: project.slug } : undefined };
    },
    create: async ({ data }: { data: Record<string, unknown> }) => {
      const row = { id: `img${rows().length + 1}`, captionPt: null, captionEn: null, ...data } as Row;
      rows().push(row);
      unique?.(row, rows());
      return row;
    },
    delete: async ({ where }: { where: { id: string } }) => {
      const index = rows().findIndex((r) => r.id === where.id);
      return rows().splice(index, 1)[0];
    },
  };
}

/** `casePosition` and `(projectId, position)` are unique, as in Postgres. */
const uniqueCase = (row: Row, all: Row[]) => {
  if (row.casePosition !== null && all.some((other) => other !== row && other.casePosition === row.casePosition)) {
    throw new Error("Unique constraint failed on casePosition");
  }
};
const uniquePosition = (row: Row, all: Row[]) => {
  if (all.some((other) => other !== row && other.projectId === row.projectId && other.position === row.position)) {
    throw new Error("Unique constraint failed on position");
  }
};

vi.mock("@/lib/db", () => ({
  dbConfigured: true,
  db: {
    project: table(() => held.projects, uniqueCase),
    projectImage: table(() => held.images, uniquePosition),
    $transaction: async (writes: Promise<unknown>[]) => {
      const out = [];
      for (const write of writes) out.push(await write);
      return out;
    },
  },
}));
vi.mock("@/lib/project-drafts", async () => {
  const actual = await vi.importActual<typeof import("@/lib/project-drafts")>("@/lib/project-drafts");
  return { ...actual, ...held.drafts };
});

const { moveSuccessCase, setSuccessCase } = await import("./project-cases");
const { addProjectImages, moveProjectImage, removeProjectImage, saveImageCaptions } = await import("./project-gallery");
const { discardDraft, publishDraft } = await import("./project-drafts");
const { ProjectDraftError } = await import("@/lib/project-drafts");

const words = ptBR.admin;
const CASE_TEXT = {
  caseProblemPt: "p",
  caseProblemEn: "p",
  caseWorkPt: "w",
  caseWorkEn: "w",
  caseResultPt: "r",
  caseResultEn: "r",
};

function project(id: string, name: string, casePosition: number | null, text: Partial<typeof CASE_TEXT> = CASE_TEXT): Row {
  return { id, slug: id, name, casePosition, ...Object.fromEntries(Object.keys(CASE_TEXT).map((key) => [key, null])), ...text };
}

beforeEach(() => {
  held.projects = [];
  held.images = [];
  for (const fn of Object.values(held.drafts)) fn.mockReset();
});

describe("the success cases", () => {
  it("take a project in the first free position", async () => {
    held.projects = [project("a", "Alpha", 1), project("b", "Beta", 3), project("c", "Gamma", null)];
    expect(await setSuccessCase("c", true)).toEqual({ ok: true, message: "Gamma entrou nos casos de sucesso, na posição 2." });
    expect(held.projects[2].casePosition).toBe(2);
  });

  it("refuse a fourth, naming the three to turn one off", async () => {
    held.projects = [project("a", "Alpha", 1), project("b", "Beta", 2), project("c", "Gamma", 3), project("d", "Delta", null)];
    expect(await setSuccessCase("d", true)).toEqual({
      ok: false,
      message: "Já há três casos de sucesso (Alpha, Beta, Gamma). Desmarque um antes de marcar Delta.",
    });
    expect(held.projects[3].casePosition).toBeNull();
  });

  it("refuse a project without the text of its case, saying what is missing", async () => {
    held.projects = [project("a", "Alpha", null, { ...CASE_TEXT, caseWorkEn: undefined, caseResultPt: "" })];
    const result = await setSuccessCase("a", true);
    expect(result).toEqual({
      ok: false,
      message: "Para Alpha ser caso de sucesso falta o texto: trabalho (EN), resultado (PT). Escreva-o no editor do projeto.",
    });
  });

  it("let one go, and change their order", async () => {
    held.projects = [project("a", "Alpha", 1), project("b", "Beta", 2), project("c", "Gamma", 3)];
    expect(await moveSuccessCase("c", "up")).toEqual({ ok: true, message: words.projects.cases.moved });
    expect(held.projects.map((p) => [p.id, p.casePosition])).toEqual([
      ["a", 1],
      ["b", 3],
      ["c", 2],
    ]);
    expect(await setSuccessCase("a", false)).toEqual({ ok: true, message: "Alpha saiu dos casos de sucesso." });
    expect(held.projects[0].casePosition).toBeNull();
  });
});

describe("the gallery", () => {
  const path = (n: number) => `/uploads/${String(n).repeat(8)}-aaaa-aaaa-aaaa-aaaaaaaaaaaa.png`;

  it("adds what the upload returned, at the end, and nothing else", async () => {
    held.projects = [project("p", "Proj", null)];
    held.images = [{ id: "x", projectId: "p", path: path(1), position: 1 }];
    expect(await addProjectImages("p", [path(2), path(3)])).toMatchObject({ ok: true, message: "2 imagens entraram na galeria." });
    expect(held.images.map((image) => image.position)).toEqual([1, 2, 3]);
    expect(await addProjectImages("p", ["https://elsewhere.example/a.png", "/uploads/../secret.png"])).toEqual({
      ok: false,
      message: words.gallery.errors.path,
    });
  });

  it("moves an image, captions it and removes it by its name typed", async () => {
    held.projects = [project("p", "Proj", null)];
    held.images = [1, 2, 3].map((n) => ({ id: `i${n}`, projectId: "p", path: path(n), position: n }));
    expect(await moveProjectImage("i3", "up")).toEqual({ ok: true, message: words.gallery.moved });
    const order = () => [...held.images].sort((a, b) => (a.position as number) - (b.position as number)).map((image) => image.id);
    expect(order()).toEqual(["i1", "i3", "i2"]);

    const data = new FormData();
    data.set("captionPt", "Tela inicial");
    data.set("captionEn", "");
    expect(await saveImageCaptions("i1", data)).toEqual({ ok: true, message: "Legendas da imagem 1 salvas." });
    expect(held.images[0]).toMatchObject({ captionPt: "Tela inicial", captionEn: null });

    expect((await removeProjectImage("i1", "Imagem 2")).ok).toBe(false);
    expect(held.projects[0].updatedAt).toBeUndefined();
    expect(await removeProjectImage("i1", "Imagem 1")).toEqual({ ok: true, message: words.gallery.remove.done });
    expect(order()).toEqual(["i3", "i2"]);
    expect(held.images.map((image) => image.position).sort()).toEqual([1, 2]);
  });

  it("dates the project when an image goes, even the last one, which leaves no row behind", async () => {
    held.projects = [project("p", "Proj", null)];
    held.images = [{ id: "i1", projectId: "p", path: path(1), position: 1 }];
    const before = Date.now();
    expect(await removeProjectImage("i1", "Imagem 1")).toEqual({ ok: true, message: words.gallery.remove.done });
    expect(held.images).toEqual([]);
    expect(held.projects[0].updatedAt).toBeInstanceOf(Date);
    expect((held.projects[0].updatedAt as Date).getTime()).toBeGreaterThanOrEqual(before);
  });
});

describe("the review of a draft", () => {
  it("publishes the revision shown, and says where the site shows it", async () => {
    held.drafts.publishProjectDraft.mockResolvedValue({ publicationId: "pub1", projectId: "p1", slug: "demo", created: false, fields: ["taglinePt"] });
    expect(await publishDraft("demo", "rev")).toEqual({
      ok: true,
      data: { publicationId: "pub1", projectId: "p1", path: "/projects/demo" },
      message: "Publicado. O site já mostra a mudança em /projects/demo.",
    });
    expect(held.drafts.publishProjectDraft).toHaveBeenCalledWith({ slug: "demo", revision: "rev" }, { label: "admin:admin@example.com" });
  });

  it.each([
    ["draft_changed", words.drafts.conflict.draft_changed],
    ["project_changed", words.drafts.conflict.project_changed],
  ] as const)("refuses when the %s since it was shown, and says the comparison was updated", async (code, message) => {
    held.drafts.publishProjectDraft.mockRejectedValue(new ProjectDraftError(code, "x"));
    expect(await publishDraft("demo", "old")).toEqual({ ok: false, message });
  });

  it("discards it into the history", async () => {
    held.drafts.discardProjectDraft.mockResolvedValue({ draftId: "d1" });
    expect(await discardDraft("demo", "rev")).toEqual({ ok: true, message: words.drafts.discard.done });
    expect(held.drafts.discardProjectDraft).toHaveBeenCalledWith({ slug: "demo", revision: "rev" }, { label: "admin:admin@example.com" });
  });
});
