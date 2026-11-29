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
}));

vi.mock("server-only", () => ({}));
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
vi.mock("@/lib/db", () => ({
  dbConfigured: true,
  db: { project: { findUnique: async () => held.project } },
}));
vi.mock("@/lib/project-drafts", () => ({
  undoablePublication: vi.fn(async () => held.publication),
}));

const { undoablePublication } = await import("@/lib/project-drafts");
const { default: EditProjectPage } = await import("./[id]/edit/page");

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
  updatedAt: new Date("2026-11-29T13:00:00Z"),
};

async function page(): Promise<string> {
  const element = await EditProjectPage({ params: Promise.resolve({ id: "p1" }) } as never);
  return renderToStaticMarkup(element);
}

beforeEach(() => {
  held.project = PROJECT;
  held.publication = null;
});

describe("the project's edit page", () => {
  it("offers to undo the last publication by draft", async () => {
    held.publication = {
      id: "pub1",
      publishedAt: new Date("2026-11-29T13:00:00Z"),
      publishedBy: "mcp:daily (mk_test_ab12cd34)",
      created: false,
      editedAfter: ["taglinePt"],
      addedAfter: [],
    };
    const html = await page();
    expect(undoablePublication).toHaveBeenCalledWith("p1");
    expect(html).toContain("Última publicação por rascunho");
    expect(html).toContain("Publicada por mcp:daily (mk_test_ab12cd34) em");
    expect(html).toContain("[ desfazer publicação ]");
  });

  it("offers nothing when the project has no publication by draft to undo", async () => {
    const html = await page();
    expect(html).not.toContain("Última publicação por rascunho");
    expect(html).not.toContain("desfazer");
    // The form is still there.
    expect(html).toContain("Um resumo");
  });
});
