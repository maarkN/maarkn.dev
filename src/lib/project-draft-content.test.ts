import { describe, expect, it } from "vitest";
import {
  applyDraft,
  canonicalJson,
  changedColumns,
  columnKey,
  columnsFromContent,
  compareDraft,
  contentFromColumns,
  draftHash,
  draftIssues,
  editedSincePublication,
  liveHash,
  mergeDrafts,
  proposalToDraft,
  revisionConflict,
  revisionOf,
  type ContentColumns,
  type DraftContent,
  type ProjectContent,
} from "@/lib/project-draft-content";

const ROW: ContentColumns = {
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
  demoUrl: "https://demo.example.com",
  caseUrl: null,
  sourceVisibility: "public",
  tagline: "A summary",
  taglinePt: "Um resumo",
  description: "A description",
  descriptionPt: "Uma descrição",
  role: null,
  rolePt: null,
  featuresJson: '["one","two"]',
  featuresPtJson: '["um","dois"]',
  caseProblemEn: "problem",
  caseProblemPt: "problema",
  caseWorkEn: "work",
  caseWorkPt: "trabalho",
  caseResultEn: "result",
  caseResultPt: "resultado",
};

const LIVE: ProjectContent = contentFromColumns(ROW);

function propose(input: Record<string, unknown>): DraftContent {
  const { draft, issues } = proposalToDraft(input);
  expect(issues).toEqual([]);
  return draft;
}

const entry = (draft: DraftContent, chave: string, live: ProjectContent | null = LIVE) =>
  compareDraft(live, draft).entradas.find((e) => e.chave === chave)!;

describe("a proposal follows the rules of the backoffice form", () => {
  it.each(["repoUrl", "demoUrl", "caseUrl"])("refuses a %s that is not http or https, naming it", (field) => {
    for (const url of ["javascript:alert(1)", "data:text/html,<b>x</b>", "ftp://example.com/x", "vbscript:x"]) {
      const { draft, issues } = proposalToDraft({ [field]: url });
      expect(issues).toEqual([{ campo: field, mensagem: expect.any(String) }]);
      expect(draft).not.toHaveProperty(field);
    }
  });

  it("takes http and https links", () => {
    expect(propose({ repoUrl: "http://example.com", demoUrl: "https://example.com/x" })).toEqual({
      repoUrl: "http://example.com",
      demoUrl: "https://example.com/x",
    });
  });

  it("refuses a category or a situation it does not know", () => {
    const { issues } = proposalToDraft({ category: "games", status: "beta" });
    expect(issues).toEqual([
      { campo: "category", mensagem: "Selecione uma categoria válida." },
      { campo: "status", mensagem: "Selecione um status válido." },
    ]);
  });

  it("takes every category and situation the form takes", () => {
    for (const category of ["web", "mobile", "ai", "backend", "client"]) {
      expect(propose({ category })).toEqual({ category });
    }
    for (const status of ["live", "internal", "nda", "archived"]) {
      expect(propose({ status })).toEqual({ status });
    }
  });

  it("applies the form's limits, per language, naming the field", () => {
    const { issues } = proposalToDraft({ taglineEn: "x".repeat(281), featuresPt: Array(21).fill("item") });
    expect(issues).toEqual([
      { campo: "featuresPt", mensagem: "No máximo 20 itens." },
      { campo: "taglineEn", mensagem: "Máximo de 280 caracteres." },
    ]);
  });

  it("refuses emptying a field the project cannot go without", () => {
    const { issues } = proposalToDraft({ name: null, stack: [] });
    expect(issues.map((issue) => issue.campo)).toEqual(["name", "stack"]);
  });

  it("empties a link or a text with null, and trims like the form", () => {
    expect(
      propose({ demoUrl: null, rolePt: null, featuresEn: null, monogram: " dm ", taglinePt: "  novo  " }),
    ).toEqual({
      demoUrl: null,
      monogram: "DM",
      text: { "pt-BR": { role: null, tagline: "novo" }, en: { features: [] } },
    });
  });

  it("ignores a key that is not a field", () => {
    expect(propose({ slug: "other", casePosition: 1, coverImage: "/uploads/x.webp" })).toEqual({});
  });
});

describe("two proposals in a row", () => {
  it("keep both changes, the later one winning field by field", () => {
    const first = propose({ taglinePt: "resumo novo", featuresEn: ["a"] });
    const second = propose({ rolePt: "função nova", featuresEn: ["b"] });
    expect(mergeDrafts(first, second)).toEqual({
      text: { "pt-BR": { tagline: "resumo novo", role: "função nova" }, en: { features: ["b"] } },
    });
  });

  it("change the revision", () => {
    const first = propose({ taglinePt: "resumo novo" });
    const both = mergeDrafts(first, propose({ rolePt: "função nova" }));
    expect(draftHash("demo", both)).not.toBe(draftHash("demo", first));
  });
});

describe("the comparison with the project on the site", () => {
  it("marks a new, a changed, a removed and an equal field", () => {
    const draft = propose({ roleEn: "My role", taglineEn: "Another summary", demoUrl: null, featuresPt: null });
    expect(entry(draft, "roleEn")).toMatchObject({ situacao: "novo", noAr: null, proposto: "My role" });
    expect(entry(draft, "taglineEn")).toMatchObject({
      situacao: "alterado",
      noAr: "A summary",
      proposto: "Another summary",
    });
    expect(entry(draft, "demoUrl")).toMatchObject({ situacao: "removido", noAr: "https://demo.example.com" });
    expect(entry(draft, "featuresPt")).toMatchObject({ situacao: "removido", proposto: [] });
    expect(entry(draft, "name")).toMatchObject({ situacao: "igual", noAr: "Demo", proposto: "Demo" });
  });

  it("highlights only English when only English changes, and shows Portuguese as equal", () => {
    const draft = propose({ taglineEn: "Another summary" });
    const tagline = compareDraft(LIVE, draft).entradas.filter((e) => e.campo === "tagline");
    expect(tagline).toEqual([
      expect.objectContaining({ idioma: "pt-BR", situacao: "igual", noAr: "Um resumo", proposto: "Um resumo" }),
      expect.objectContaining({ idioma: "en", situacao: "alterado" }),
    ]);
    expect(compareDraft(LIVE, draft).alterados).toEqual(["taglineEn"]);
  });

  it("says there is nothing to publish when the draft equals the site", () => {
    const comparison = compareDraft(LIVE, propose({ taglinePt: "Um resumo", name: "Demo", featured: false }));
    expect(comparison.temDiferenca).toBe(false);
    expect(comparison.alterados).toEqual([]);
  });

  it("is against the site as it is now, not as it was when proposed", () => {
    const draft = propose({ taglinePt: "resumo novo" });
    const edited = contentFromColumns({ ...ROW, descriptionPt: "editada no backoffice" });
    expect(entry(draft, "descriptionPt", edited)).toMatchObject({ situacao: "igual" });
    expect(applyDraft(edited, draft).text["pt-BR"].description).toBe("editada no backoffice");
  });

  it("lists a new project as all new", () => {
    const draft = propose({ name: "New", year: "2026", category: "ai", monogram: "NW", stack: ["Go"] });
    expect(entry(draft, "name", null)).toMatchObject({ situacao: "novo", noAr: null, proposto: "New" });
    expect(entry(draft, "featured", null)).toMatchObject({ situacao: "igual", proposto: false });
    expect(entry(draft, "taglinePt", null)).toMatchObject({ situacao: "igual", proposto: null });
  });

  it("drops the repository link of a project made private, like the form", () => {
    expect(entry(propose({ sourceVisibility: "private" }), "repoUrl")).toMatchObject({ situacao: "removido" });
    const legacy = contentFromColumns({ ...ROW, sourceVisibility: "private" });
    expect(entry(propose({ taglineEn: "x" }), "repoUrl", legacy)).toMatchObject({ situacao: "igual" });
  });
});

describe("what a draft cannot be published with", () => {
  it("a new project needs a valid slug and the fields the form requires", () => {
    const issues = draftIssues({ slug: "Not A Slug", live: null, draft: propose({ name: "New" }), casePosition: null });
    expect(issues.map((issue) => issue.campo)).toEqual([
      "slug",
      "year",
      "category",
      "monogram",
      "accentFrom",
      "accentTo",
      "stack",
    ]);
  });

  it("a value the form refuses, even when it did not come through a proposal", () => {
    const draft = { demoUrl: "javascript:alert(1)", category: "games" } as unknown as DraftContent;
    expect(draftIssues({ slug: "demo", live: LIVE, draft, casePosition: null }).map((i) => i.campo)).toEqual([
      "category",
      "demoUrl",
    ]);
  });

  it("a success case keeps its six texts", () => {
    const draft = propose({ caseWorkEn: null });
    expect(draftIssues({ slug: "demo", live: LIVE, draft, casePosition: 2 })).toEqual([
      { campo: "caseWorkEn", mensagem: "Para ser caso de sucesso, falta: trabalho (EN)." },
    ]);
    expect(draftIssues({ slug: "demo", live: LIVE, draft, casePosition: null })).toEqual([]);
  });
});

describe("the revision", () => {
  const draft = propose({ taglinePt: "resumo novo" });
  const current = revisionOf("draft_1", draftHash("demo", draft), liveHash("demo", LIVE));

  it("is the same for the same draft and content, whatever the order of the keys", () => {
    const reordered = { text: { "pt-BR": { tagline: "resumo novo" } } } as DraftContent;
    expect(revisionOf("draft_1", draftHash("demo", reordered), liveHash("demo", LIVE))).toBe(current);
    expect(current).toMatch(/^[0-9a-f]{32}\.[0-9a-f]{32}$/);
    expect(canonicalJson({ b: 1, a: [{ d: 2, c: undefined }] })).toBe('{"a":[{"d":2}],"b":1}');
  });

  it("tells that the draft changed after it was shown", () => {
    const changed = revisionOf("draft_1", draftHash("demo", propose({ taglinePt: "outro" })), liveHash("demo", LIVE));
    expect(revisionConflict(current, changed)).toEqual({ draftChanged: true, projectChanged: false });
  });

  it("of another draft with the same content is another one", () => {
    // A published draft is closed for good: the same proposal after the
    // publication was undone is another draft, and the revision shown for the
    // first one must not publish it.
    const again = revisionOf("draft_2", draftHash("demo", draft), liveHash("demo", LIVE));
    expect(revisionConflict(current, again)).toEqual({ draftChanged: true, projectChanged: false });
  });

  it("tells that the project changed in the backoffice after it was shown", () => {
    const edited = contentFromColumns({ ...ROW, name: "Renamed" });
    const changed = revisionOf("draft_1", draftHash("demo", draft), liveHash("demo", edited));
    expect(revisionConflict(current, changed)).toEqual({ draftChanged: false, projectChanged: true });
  });

  it("accepts the revision that was shown, and nothing else", () => {
    expect(revisionConflict(current, current)).toBeNull();
    expect(revisionConflict(current.toUpperCase(), current)).toBeNull();
    expect(revisionConflict("latest", current)).toEqual({ draftChanged: true, projectChanged: true });
  });

  it("of a new project changes when the slug is taken", () => {
    const fresh = propose({ name: "New" });
    expect(liveHash("new", null)).not.toBe(liveHash("new", LIVE));
    expect(draftHash("new", fresh)).not.toBe(draftHash("other", fresh));
  });
});

describe("the columns", () => {
  it("round-trip through the content", () => {
    expect(columnsFromContent(contentFromColumns(ROW))).toEqual(ROW);
  });

  it("that a publication changes are the ones that differ, before and after", () => {
    const after = columnsFromContent(applyDraft(LIVE, propose({ taglinePt: "novo", featuresEn: ["x"] })));
    expect(changedColumns(ROW, after)).toEqual({
      before: { taglinePt: "Um resumo", featuresJson: '["one","two"]' },
      after: { taglinePt: "novo", featuresJson: '["x"]' },
    });
    expect(changedColumns(null, after).before).toBeNull();
  });
});

describe("undoing a publication", () => {
  const published = changedColumns(
    ROW,
    columnsFromContent(applyDraft(LIVE, propose({ taglinePt: "do agente", stack: ["Rust"], roleEn: "agent" }))),
  );

  it("names a column by its field in a proposal", () => {
    expect(columnKey("taglinePt")).toBe("taglinePt");
    expect(columnKey("tagline")).toBe("taglineEn");
    expect(columnKey("featuresPtJson")).toBe("featuresPt");
    expect(columnKey("caseWorkEn")).toBe("caseWorkEn");
    expect(columnKey("stackJson")).toBe("stack");
    expect(columnKey("demoUrl")).toBe("demoUrl");
  });

  it("finds nothing edited while the project is as the publication left it", () => {
    const now = { ...ROW, ...published.after };
    expect(editedSincePublication(now, published.before, published.after)).toEqual([]);
  });

  it("finds the fields it changed that were edited after it, and only those", () => {
    const now = {
      ...ROW,
      ...published.after,
      taglinePt: "corrigido por Marco depois",
      stackJson: '["Rust","Go"]',
      // Not changed by the publication: undoing does not touch it.
      descriptionPt: "editada no backoffice",
    };
    expect(editedSincePublication(now, published.before, published.after)).toEqual(["stack", "taglinePt"]);
  });

  it("does not count a field already put back as it was before", () => {
    const now = { ...ROW, ...published.after, taglinePt: "Um resumo" };
    expect(editedSincePublication(now, published.before, published.after)).toEqual([]);
  });

  it("of a creation counts every field that is not what it left", () => {
    const created = changedColumns(null, { ...ROW });
    expect(editedSincePublication({ ...ROW }, created.before, created.after)).toEqual([]);
    expect(editedSincePublication({ ...ROW, rolePt: "nova" }, created.before, created.after)).toEqual(["rolePt"]);
  });
});
