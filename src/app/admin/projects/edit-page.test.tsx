import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The project's edit page is where the backoffice undoes the last publication
 * by draft (ADR 0005): it offers the control when `undoablePublication` says
 * there is one, and nothing when there is not. What the control does on its
 * own is in `undo-publication.test.tsx`; the undo itself, on a real Postgres,
 * in `project-drafts-db.test.ts`.
 */

const held = vi.hoisted(() => ({
  project: null as Record<string, unknown> | null,
  publication: null as Record<string, unknown> | null,
  draft: null as Record<string, unknown> | null,
}));

vi.mock("server-only", () => ({}));
// The language and the time zone of the backoffice come from the request; a
// request without cookies gets the defaults.
vi.mock("next/headers", () => ({
  // The editor is translated: these read it in Portuguese.
  cookies: async () => ({ get: (name: string) => (name === "admin-locale" ? { name, value: "pt-BR" } : undefined) }),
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
  usePathname: () => "/admin/projects/p1/edit",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { email: "admin@example.com" } }) }));
vi.mock("@/app/_actions/auth", () => ({ logoutAction: vi.fn(), loginAction: vi.fn() }));
vi.mock("@/app/_actions/admin-projects", () => ({ saveProject: vi.fn(), deleteProject: vi.fn() }));
vi.mock("@/app/_actions/project-drafts", () => ({ undoProjectPublication: vi.fn() }));
vi.mock("@/app/_actions/project-gallery", () => ({
  addProjectImages: vi.fn(),
  moveProjectImage: vi.fn(),
  saveImageCaptions: vi.fn(),
  removeProjectImage: vi.fn(),
}));
vi.mock("@/lib/db", () => ({
  dbConfigured: true,
  db: {
    project: { findUnique: async () => held.project },
    projectDraft: { findFirst: async () => held.draft },
  },
}));
vi.mock("@/lib/project-drafts", () => ({
  undoablePublication: vi.fn(async () => held.publication),
}));

const { undoablePublication } = await import("@/lib/project-drafts");
const { default: EditProjectPage } = await import("./[id]/edit/page");
const { UndoPublication } = await import("@/components/admin/undo-publication");

const PROJECT = {
  id: "p1",
  slug: "demo",
  name: "Demo",
  year: "2026",
  category: "web",
  status: "live",
  featured: false,
  monogram: "DM",
  accentFrom: "#4f6ef7",
  accentTo: "#22d3ee",
  stackJson: '["Go"]',
  sourceVisibility: "public",
  repoUrl: null,
  demoUrl: null,
  caseUrl: null,
  tagline: "A summary",
  description: null,
  role: null,
  featuresJson: "[]",
  taglinePt: "Um resumo",
  descriptionPt: null,
  rolePt: null,
  featuresPtJson: "[]",
  caseProblemPt: null,
  caseProblemEn: null,
  caseWorkPt: null,
  caseWorkEn: null,
  caseResultPt: null,
  caseResultEn: null,
  casePosition: null,
  coverImage: null,
  images: [],
  updatedAt: new Date("2026-11-29T13:00:00Z"),
};

async function page(): Promise<string> {
  const element = await EditProjectPage({ params: Promise.resolve({ id: "p1" }) } as never);
  return renderToStaticMarkup(element);
}

/** The undo control the page renders, found in the tree it returns. */
async function undoElement(): Promise<{ key: string | null; props: Record<string, unknown> } | null> {
  const element = await EditProjectPage({ params: Promise.resolve({ id: "p1" }) } as never);
  const queue: unknown[] = [element];
  while (queue.length > 0) {
    const node = queue.shift();
    if (Array.isArray(node)) queue.push(...node);
    else if (node && typeof node === "object" && "props" in node) {
      const { type, key, props } = node as { type: unknown; key: string | null; props: Record<string, unknown> };
      if (type === UndoPublication) return { key, props };
      queue.push(props.children);
    }
  }
  return null;
}

beforeEach(() => {
  held.project = PROJECT;
  held.publication = null;
  held.draft = null;
});

describe("the project's edit page", () => {
  it("offers to undo the last publication by draft", async () => {
    held.publication = {
      id: "pub1",
      publishedAt: new Date("2026-11-29T13:00:00Z"),
      publishedBy: "mcp:daily (mk_test_ab12cd34)",
      created: false,
      fields: ["taglinePt"],
      editedAfter: ["taglinePt"],
      addedAfter: [],
    };
    const html = await page();
    expect(undoablePublication).toHaveBeenCalledWith("p1");
    expect(html).toContain("Última publicação por rascunho");
    expect(html).toContain("Publicada por mcp:daily (mk_test_ab12cd34) em");
    expect(html).toContain("Mudou: taglinePt.");
    expect(html).toContain("Desfazer publicação");
  });

  it("gives the control the project's name, to be typed when undoing removes it", async () => {
    held.publication = {
      id: "pub1",
      publishedAt: new Date("2026-11-29T13:00:00Z"),
      publishedBy: "mcp:daily (mk_test_ab12cd34)",
      created: true,
      fields: [],
      editedAfter: [],
      addedAfter: [],
    };
    expect((await undoElement())?.props).toMatchObject({
      project: { id: "p1", name: "Demo", slug: "demo" },
      publication: { id: "pub1", created: true, editedAfter: [], addedAfter: [] },
    });
  });

  it("gives the control the publication it shows, and keys it by that publication", async () => {
    held.publication = {
      id: "pub2",
      publishedAt: new Date("2026-11-29T13:00:00Z"),
      publishedBy: "mcp:publish (mk_test_ef56ab78)",
      created: false,
      fields: ["rolePt"],
      editedAfter: [],
      addedAfter: [],
    };
    // The undo sends this id back, and a later publication, once the page is
    // drawn again, is another control: a dialog open for the one before closes.
    expect(await undoElement()).toMatchObject({
      key: "pub2",
      props: { publication: { id: "pub2", fields: ["rolePt"] } },
    });
  });

  it("offers nothing when the project has no publication by draft to undo", async () => {
    const html = await page();
    expect(html).not.toContain("Última publicação por rascunho");
    expect(html).not.toContain("Desfazer publicação");
    // The form is still there.
    expect(html).toContain("Um resumo");
  });

  it("speaks the language of the backoffice, and says when a draft waits for review", async () => {
    held.draft = { createdBy: "mcp:daily (mk_test_ab12cd34)" };
    const html = await page();
    expect(html).toContain("Editar Demo");
    expect(html).toContain("Este projeto tem um rascunho aberto, proposto por mcp:daily (mk_test_ab12cd34).");
    expect(html).toContain('href="/admin/projects/drafts/demo"');
    expect(html).toContain("Salvar projeto");
  });
});
