import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/dictionaries/en.json";
import ptBR from "@/dictionaries/pt-BR.json";
import { WithAdminWords } from "@/components/admin/test-labels";

/**
 * Task 4.1 of rebrand-11-admin-screens: the preview and the site have the same
 * text. The form is saved by the real action, the site reads the row it wrote
 * (`getAllProjects`) and draws its own card; the preview draws the same form
 * before saving. The two cards say the same, in both languages, with the
 * fallback of an empty field to the other language.
 */

const held = vi.hoisted(() => ({ saved: null as Record<string, unknown> | null }));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "admin-locale" ? { name, value: "pt-BR" } : undefined) }),
  headers: async () => new Headers(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn(), useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { email: "admin@example.com" } }) }));
vi.mock("@/lib/db", () => ({
  dbConfigured: true,
  db: {
    project: {
      update: async ({ data }: { data: Record<string, unknown> }) => {
        held.saved = { id: "p1", ...data, images: [], createdAt: new Date(), updatedAt: new Date() };
        return held.saved;
      },
      findMany: async () => (held.saved ? [held.saved] : []),
    },
  },
}));

const { saveProject } = await import("@/app/_actions/admin-projects");
const { getAllProjects } = await import("@/lib/projects-repo");
const { ProjectCard } = await import("@/components/n1/pages/projects/project-card");
const { ProjectPreview, previewRow } = await import("./preview");
const { seedText, seedCaseText } = await import("@/lib/project-text");

beforeEach(() => {
  held.saved = null;
});

/** The form as the editor sends it. */
function form(values: Record<string, string>): FormData {
  const data = new FormData();
  const all = {
    slug: "fresh-tool",
    name: "Fresh tool",
    year: "2026",
    category: "ai",
    status: "live",
    featured: "off",
    monogram: "FT",
    accentFrom: "#4f6ef7",
    accentTo: "#22d3ee",
    stack: "Go\nTypeScript, PostgreSQL",
    sourceVisibility: "public",
    repoUrl: "https://github.com/example/fresh",
    demoUrl: "",
    caseUrl: "",
    coverImage: "",
    tagline: "",
    taglinePt: "",
    description: "",
    descriptionPt: "",
    role: "",
    rolePt: "",
    features: "",
    featuresPt: "",
    caseProblemPt: "",
    caseProblemEn: "",
    caseWorkPt: "",
    caseWorkEn: "",
    caseResultPt: "",
    caseResultEn: "",
    casePosition: "none",
    ...values,
  };
  for (const [key, value] of Object.entries(all)) data.set(key, value);
  return data;
}

const labels = {
  "pt-BR": {
    categories: ptBR.projects.categories,
    statuses: ptBR.projects.statuses,
    detail: { code: ptBR.projects.detail.code, sections: ptBR.projects.detail.sections },
  },
  en: {
    categories: en.projects.categories,
    statuses: en.projects.statuses,
    detail: { code: en.projects.detail.code, sections: en.projects.detail.sections },
  },
} as const;

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

/** The preview, as drawn before saving; it starts in Portuguese, and `labels` says which words it uses. */
function previewHtml(data: FormData, shown: typeof labels, lang: "pt-BR" | "en" = "pt-BR"): string {
  return renderToStaticMarkup(
    <WithAdminWords locale="pt-BR">
      <ProjectPreview
        row={previewRow(data, [])}
        seed={{ text: seedText("fresh-tool"), cases: seedCaseText("fresh-tool") }}
        labels={shown}
        words={{ ...ptBR.admin.projectEditor.preview, languages: ptBR.admin.projectEditor.languages }}
        initialLang={lang}
      />
    </WithAdminWords>,
  );
}

/** The site's card of the saved project, read back by the site's own repository. */
async function siteCard(lang: "pt-BR" | "en"): Promise<string> {
  const [project] = await getAllProjects(lang);
  return renderToStaticMarkup(
    <ProjectCard project={project} locale={lang} labels={{ categories: labels[lang].categories, statuses: labels[lang].statuses }} heading="h3" />,
  );
}

describe("the preview and the site", () => {
  it("draw the same card after saving, in Portuguese", async () => {
    const data = form({ taglinePt: "Uma ferramenta nova", tagline: "A new tool" });
    expect((await saveProject("p1", data)).ok).toBe(true);
    const site = await siteCard("pt-BR");
    expect(text(site)).toContain("Uma ferramenta nova");
    expect(previewHtml(data, labels)).toContain(site);
  });

  it("draw the same card in English, with the summary that falls back to Portuguese", async () => {
    const data = form({ taglinePt: "Só em português", tagline: "" });
    expect((await saveProject("p1", data)).ok).toBe(true);
    const site = await siteCard("en");
    expect(text(site)).toContain("Só em português");
    expect(site).toContain('lang="pt-BR"');
    expect(previewHtml(data, labels, "en")).toContain(site);
  });
});
