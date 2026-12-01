import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import {
  CONTENT_COLUMNS,
  applyDraft,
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
  parseDraftContent,
  revisionConflict,
  revisionOf,
  type Comparison,
  type ContentColumns,
  type DraftContent,
  type FieldIssue,
  type ProjectContent,
} from "@/lib/project-draft-content";
import { revalidateProjectPages } from "@/lib/project-revalidation";

/**
 * Drafts of the public projects: propose, compare, publish the revision that
 * was shown, undo the last publication (ADR 0005, change agent-01).
 *
 * The rules of the content are in `project-draft-content.ts`, which is pure.
 * This module is what needs the database: one open draft per project, the
 * locks that make "the revision that was shown" mean the same thing while the
 * publication is written, and the history.
 *
 * Every write takes a transaction-level advisory lock on the slug, so two
 * proposals for the same project at the same time change one draft one after
 * the other; the partial unique indexes of the `project_drafts` migration hold
 * if anything ever skips it. Publishing and undoing also lock the project's
 * row, so an edit saved in the backoffice in the middle waits, and is then seen
 * by the next comparison.
 *
 * Nothing here deletes a draft or a publication. The one delete is undoing the
 * publication that created a project: the site goes back to not having it. It
 * is refused while the project has anything added after it, which the delete
 * would take along; and undoing never loses an edit made after the publication
 * without the backoffice having said so (`overwrite`).
 */

/** Who is acting: "mcp:<key> (<prefix>)" or "admin:<email>", plus the key's id. */
export type DraftActor = {
  label: string;
  apiKeyId?: string | null;
  /** `McpAuditLog` row of the call, for a publication through the MCP. */
  auditId?: string | null;
};

export type DraftErrorCode =
  | "invalid"
  | "project_not_found"
  | "project_exists"
  | "no_draft"
  | "draft_changed"
  | "project_changed"
  | "nothing_to_publish"
  | "nothing_to_undo"
  | "publication_changed"
  | "edited_after"
  | "added_after";

/** A refusal, with a pt-BR message ready for the agent or the backoffice. */
export class ProjectDraftError extends Error {
  constructor(
    readonly code: DraftErrorCode,
    message: string,
    readonly issues: FieldIssue[] = [],
    /** The comparison redone, when the project changed after the revision. */
    readonly current?: DraftView,
  ) {
    super(message);
    this.name = "ProjectDraftError";
  }
}

export type DraftSummary = {
  id: string;
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
};

export type PublicationSummary = {
  /** What the backoffice sends back to undo it, and only it. */
  id: string;
  publishedAt: Date;
  publishedBy: string;
  /** It created the project: undoing it takes the project off the site. */
  created: boolean;
  /**
   * The fields it changed (`taglinePt`, `stack`), which tell it from another
   * publication of the same author in the same minute. Empty when it created
   * the project, which `created` already says.
   */
  fields: string[];
  /**
   * Fields it changed that were edited after it (`taglinePt`, `stack`).
   * Undoing puts them back as they were before and loses those edits, so the
   * backoffice says so and passes them as `overwrite`.
   */
  editedAfter: string[];
  /**
   * What the project it created gained after it, in pt-BR: gallery images, a
   * cover, a success-case position, a career link. Removing the project would
   * take them along, so undoing is refused while there is any.
   */
  addedAfter: string[];
};

/** A draft side by side with the project on the site. */
export type DraftView = {
  slug: string;
  /** The project on the site; null when the draft proposes a new one. */
  projectId: string | null;
  live: ProjectContent | null;
  draft: DraftSummary | null;
  /** Identifies what was shown: required to publish. Null without a draft. */
  revision: string | null;
  comparison: Comparison | null;
};

type Tx = Prisma.TransactionClient;
type Client = Tx | typeof db;

const PROJECT_SELECT = {
  id: true,
  slug: true,
  casePosition: true,
  coverImage: true,
  ...Object.fromEntries(CONTENT_COLUMNS.map((column) => [column, true])),
} as { [K in keyof ContentColumns | "id" | "slug" | "casePosition" | "coverImage"]: true };

type ProjectRow = ContentColumns & {
  id: string;
  slug: string;
  casePosition: number | null;
  coverImage: string | null;
};
type DraftRow = Prisma.ProjectDraftGetPayload<true>;

/* ── reading ───────────────────────────────────────────────────── */

async function findProject(client: Client, slug: string): Promise<ProjectRow | null> {
  return (await client.project.findUnique({
    where: { slug },
    select: PROJECT_SELECT,
  })) as ProjectRow | null;
}

async function findProjectById(client: Client, id: string): Promise<ProjectRow | null> {
  return (await client.project.findUnique({
    where: { id },
    select: PROJECT_SELECT,
  })) as ProjectRow | null;
}

/** The open draft of a project, or of the new project with that slug. */
async function findOpenDraft(client: Client, slug: string, projectId: string | null): Promise<DraftRow | null> {
  if (projectId) {
    const own = await client.projectDraft.findFirst({ where: { projectId, status: "open" } });
    if (own) return own;
  }
  // A draft that proposed this slug as a new project, before a project with it
  // existed: it is the same proposal, and it is adopted on the next write.
  return client.projectDraft.findFirst({ where: { projectId: null, slug, status: "open" } });
}

function summary(draft: DraftRow): DraftSummary {
  return {
    id: draft.id,
    createdBy: draft.createdBy,
    updatedBy: draft.updatedBy,
    createdAt: draft.createdAt,
    updatedAt: draft.updatedAt,
  };
}

function view(slug: string, project: ProjectRow | null, draft: DraftRow | null): DraftView {
  const live = project ? contentFromColumns(project) : null;
  if (!draft) return { slug, projectId: project?.id ?? null, live, draft: null, revision: null, comparison: null };
  const content = parseDraftContent(draft.content);
  return {
    slug,
    projectId: project?.id ?? null,
    live,
    draft: summary(draft),
    revision: revisionOf(draft.id, draftHash(slug, content), liveHash(slug, live)),
    comparison: compareDraft(live, content),
  };
}

/** The project and its open draft, compared now. Null when neither exists. */
export async function readProjectDraft(slug: string): Promise<DraftView | null> {
  const project = await findProject(db, slug);
  const draft = await findOpenDraft(db, slug, project?.id ?? null);
  if (!project && !draft) return null;
  return view(project?.slug ?? slug, project, draft);
}

/* ── locks ─────────────────────────────────────────────────────── */

/** Serializes every write about one slug until the transaction ends. */
async function lockSlug(tx: Tx, slug: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`project-draft:${slug}`}))`;
}

/** Makes a backoffice save of the same project wait for this transaction. */
async function lockProjectRow(tx: Tx, id: string): Promise<void> {
  await tx.$executeRaw`SELECT 1 FROM "Project" WHERE "id" = ${id} FOR UPDATE`;
}

function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

/* ── proposing ─────────────────────────────────────────────────── */

export type ProposeInput = {
  slug: string;
  /** The proposal says it is a project that does not exist yet. */
  isNew: boolean;
  proposal: DraftContent;
};

export type ProposeOutcome = DraftView & {
  draft: DraftSummary;
  revision: string;
  comparison: Comparison;
  created: boolean;
  /** False when the proposal changed nothing in the draft. */
  changed: boolean;
};

/**
 * Creates the open draft of a project, or changes it. The site does not change.
 * A new proposal is merged into the open draft field by field, and its
 * revision changes with it.
 */
export async function proposeProjectDraft(input: ProposeInput, actor: DraftActor): Promise<ProposeOutcome> {
  const attempt = () =>
    db.$transaction(async (tx) => {
      await lockSlug(tx, input.slug);
      const project = await findProject(tx, input.slug);
      if (!project && !input.isNew) {
        throw new ProjectDraftError(
          "project_not_found",
          `Nenhum projeto com slug '${input.slug}'. Para propor um projeto novo, diga que ele é novo.`,
        );
      }
      if (project && input.isNew) {
        throw new ProjectDraftError(
          "project_exists",
          `Já existe um projeto com slug '${input.slug}'. Proponha a mudança nele, sem dizer que é novo.`,
        );
      }

      const open = await findOpenDraft(tx, input.slug, project?.id ?? null);
      const content = mergeDrafts(open ? parseDraftContent(open.content) : {}, input.proposal);
      const live = project ? contentFromColumns(project) : null;
      const issues = draftIssues({
        slug: input.slug,
        live,
        draft: content,
        casePosition: project?.casePosition ?? null,
      });
      if (issues.length > 0) throw invalid(issues);

      const contentHash = draftHash(input.slug, content);
      const json = content as Prisma.InputJsonObject;
      let draft: DraftRow;
      let changed = true;
      if (!open) {
        draft = await tx.projectDraft.create({
          data: {
            projectId: project?.id ?? null,
            slug: input.slug,
            content: json,
            contentHash,
            createdBy: actor.label,
            updatedBy: actor.label,
            apiKeyId: actor.apiKeyId ?? null,
          },
        });
      } else if (open.contentHash === contentHash && open.projectId === (project?.id ?? null)) {
        draft = open;
        changed = false;
      } else {
        draft = await tx.projectDraft.update({
          where: { id: open.id },
          data: {
            projectId: project?.id ?? null,
            slug: input.slug,
            content: json,
            contentHash,
            updatedBy: actor.label,
            apiKeyId: actor.apiKeyId ?? null,
          },
        });
      }
      const shown = view(input.slug, project, draft);
      return { ...shown, created: !open, changed } as ProposeOutcome;
    });

  try {
    return await attempt();
  } catch (err) {
    // Only reachable if a write skipped the lock: the index refused a second
    // open draft, and the one that won is changed instead.
    if (isUniqueViolation(err)) return attempt();
    throw err;
  }
}

function invalid(issues: FieldIssue[]): ProjectDraftError {
  const fields = [...new Set(issues.map((issue) => issue.campo))].join(", ");
  const detail = issues.map((issue) => `${issue.campo}: ${issue.mensagem}`).join(" ");
  return new ProjectDraftError("invalid", `Campos recusados (${fields}). ${detail}`, issues);
}

/* ── publishing ────────────────────────────────────────────────── */

export type PublishOutcome = {
  publicationId: string;
  projectId: string;
  slug: string;
  created: boolean;
  /** The `chave` of each field the publication changed. */
  fields: string[];
};

/**
 * Publishes the open draft of a project, only if `revision` is the one of the
 * draft and of the project as they are now: a draft changed after it was
 * shown, or a project edited in the backoffice since, is refused. Keeps what
 * the project had before, closes the draft and revalidates the pages.
 */
export async function publishProjectDraft(
  input: { slug: string; revision: string },
  actor: DraftActor,
): Promise<PublishOutcome> {
  let outcome: PublishOutcome;
  try {
    outcome = await db.$transaction(async (tx) => {
      await lockSlug(tx, input.slug);
      let project = await findProject(tx, input.slug);
      if (project) {
        await lockProjectRow(tx, project.id);
        // Read again under the lock: this is the state that gets compared.
        project = await findProject(tx, input.slug);
      }
      const draft = await findOpenDraft(tx, input.slug, project?.id ?? null);
      if (!draft) {
        throw new ProjectDraftError(
          "no_draft",
          `O projeto '${input.slug}' não tem rascunho aberto. Nada foi publicado.`,
        );
      }

      const current = view(input.slug, project, draft) as DraftView & { revision: string; comparison: Comparison };
      const conflict = revisionConflict(input.revision, current.revision);
      if (conflict?.draftChanged) {
        throw new ProjectDraftError(
          "draft_changed",
          "O rascunho mudou depois desta revisão. Nada foi publicado: mostre a comparação de novo e publique a revisão nova.",
          [],
          current,
        );
      }
      if (conflict?.projectChanged) {
        throw new ProjectDraftError(
          "project_changed",
          "O projeto no ar mudou depois desta revisão. Nada foi publicado: a comparação foi refeita e precisa ser vista de novo.",
          [],
          current,
        );
      }

      const content = parseDraftContent(draft.content);
      const live = current.live;
      const issues = draftIssues({
        slug: input.slug,
        live,
        draft: content,
        casePosition: project?.casePosition ?? null,
      });
      if (issues.length > 0) throw invalid(issues);
      if (!current.comparison.temDiferenca) {
        throw new ProjectDraftError(
          "nothing_to_publish",
          "Não há o que publicar: o rascunho é igual ao que está no ar.",
        );
      }

      const after = columnsFromContent(applyDraft(live, content));
      const diff = changedColumns(project, after);
      const written = project
        ? await tx.project.update({ where: { id: project.id }, data: diff.after, select: { id: true } })
        : await tx.project.create({ data: { slug: input.slug, ...after }, select: { id: true } });

      const publication = await tx.projectPublication.create({
        data: {
          projectId: written.id,
          slug: input.slug,
          draftId: draft.id,
          revision: current.revision,
          before: diff.before === null ? Prisma.DbNull : (diff.before as Prisma.InputJsonObject),
          after: diff.after as Prisma.InputJsonObject,
          publishedBy: actor.label,
          publishedByKeyId: actor.apiKeyId ?? null,
          auditId: actor.auditId ?? null,
        },
        select: { id: true },
      });
      await tx.projectDraft.update({
        where: { id: draft.id },
        data: { status: "published", closedAt: new Date(), projectId: written.id },
      });

      return {
        publicationId: publication.id,
        projectId: written.id,
        slug: input.slug,
        created: !project,
        fields: current.comparison.alterados,
      };
    });
  } catch (err) {
    // A project with this slug was created in the backoffice, without the
    // lock, while a new one was being published.
    if (isUniqueViolation(err)) {
      throw new ProjectDraftError(
        "project_changed",
        "O projeto no ar mudou depois desta revisão. Nada foi publicado: a comparação foi refeita e precisa ser vista de novo.",
        [],
        (await readProjectDraft(input.slug)) ?? undefined,
      );
    }
    throw err;
  }

  revalidateProjectPages([outcome.slug]);
  return outcome;
}

/* ── discarding ────────────────────────────────────────────────── */

/**
 * Closes the open draft of a project without publishing it (spec
 * admin-portfolio-editor, "Descartar"): it leaves the review and stays as
 * history, with who discarded it and when. The site does not change, and the
 * next proposal is another draft. Like publishing, it takes the revision that
 * was shown: a draft changed since is not thrown away unseen.
 */
export async function discardProjectDraft(
  input: { slug: string; revision: string },
  actor: DraftActor,
): Promise<{ draftId: string }> {
  return db.$transaction(async (tx) => {
    await lockSlug(tx, input.slug);
    const project = await findProject(tx, input.slug);
    const draft = await findOpenDraft(tx, input.slug, project?.id ?? null);
    if (!draft) {
      throw new ProjectDraftError("no_draft", `O projeto '${input.slug}' não tem rascunho aberto.`);
    }
    const current = view(input.slug, project, draft) as DraftView & { revision: string };
    if (revisionConflict(input.revision, current.revision)?.draftChanged) {
      throw new ProjectDraftError(
        "draft_changed",
        "O rascunho mudou depois desta revisão. Nada foi descartado: veja a comparação de novo.",
        [],
        current,
      );
    }
    await tx.projectDraft.update({
      where: { id: draft.id },
      data: { status: "discarded", closedAt: new Date(), updatedBy: actor.label },
    });
    return { draftId: draft.id };
  });
}

export type DraftHistoryEntry =
  | { kind: "draft"; id: string; status: "published" | "discarded"; by: string; at: Date }
  | { kind: "publication"; id: string; by: string; at: Date; undoneBy: string | null; undoneAt: Date | null };

/** What happened to the drafts of a project, newest first: closed drafts and publications. */
export async function projectDraftHistory(slug: string, projectId: string | null): Promise<DraftHistoryEntry[]> {
  const where = projectId ? { OR: [{ projectId }, { slug }] } : { slug };
  const [drafts, publications] = await Promise.all([
    db.projectDraft.findMany({
      where: { ...where, status: "discarded" },
      orderBy: { closedAt: "desc" },
      take: 20,
      select: { id: true, updatedBy: true, closedAt: true, updatedAt: true },
    }),
    db.projectPublication.findMany({
      where,
      orderBy: { publishedAt: "desc" },
      take: 20,
      select: { id: true, publishedBy: true, publishedAt: true, undoneBy: true, undoneAt: true },
    }),
  ]);
  const entries: DraftHistoryEntry[] = [
    ...drafts.map((row) => ({
      kind: "draft" as const,
      id: row.id,
      status: "discarded" as const,
      by: row.updatedBy,
      at: row.closedAt ?? row.updatedAt,
    })),
    ...publications.map((row) => ({
      kind: "publication" as const,
      id: row.id,
      by: row.publishedBy,
      at: row.publishedAt,
      undoneBy: row.undoneBy,
      undoneAt: row.undoneAt,
    })),
  ];
  return entries.sort((a, b) => b.at.getTime() - a.at.getTime());
}

/* ── undoing ───────────────────────────────────────────────────── */

async function lastPublication(client: Client, projectId: string) {
  return client.projectPublication.findFirst({
    where: { projectId },
    orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
  });
}

type PublicationRow = NonNullable<Awaited<ReturnType<typeof lastPublication>>>;

/** What undoing `last` would cost, on the project as it is now. */
async function undoImpact(
  client: Client,
  project: ProjectRow,
  last: PublicationRow,
): Promise<Pick<PublicationSummary, "created" | "editedAfter" | "addedAfter">> {
  const before = last.before === null ? null : (last.before as Partial<ContentColumns>);
  const editedAfter = editedSincePublication(project, before, last.after as Partial<ContentColumns>);
  const addedAfter: string[] = [];
  if (before === null) {
    // A draft carries none of these, so the project got them after it was created.
    const images = await client.projectImage.count({ where: { projectId: project.id } });
    const career = await client.careerProject.count({ where: { portfolioProjectId: project.id } });
    if (images > 0) addedAfter.push(images === 1 ? "1 imagem na galeria" : `${images} imagens na galeria`);
    if (project.coverImage) addedAfter.push("a capa");
    if (project.casePosition !== null) addedAfter.push("a posição de caso de sucesso");
    if (career > 0) addedAfter.push("a ligação com um projeto de carreira");
  }
  return { created: before === null, editedAfter, addedAfter };
}

/** "a", "a e b", "a, b e c". */
function listPt(items: readonly string[]): string {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} e ${items[items.length - 1]}`;
}

/**
 * The publication the backoffice may offer to undo: the last one of the
 * project, while it is not undone, with what undoing it would cost. Null when
 * there is nothing to undo, and then the option is not offered.
 */
export async function undoablePublication(projectId: string): Promise<PublicationSummary | null> {
  const last = await lastPublication(db, projectId);
  if (!last || last.undoneAt) return null;
  const project = await findProjectById(db, projectId);
  if (!project) return null;
  const after = last.after as Partial<ContentColumns>;
  return {
    id: last.id,
    publishedAt: last.publishedAt,
    publishedBy: last.publishedBy,
    fields: last.before === null ? [] : CONTENT_COLUMNS.filter((column) => column in after).map(columnKey),
    ...(await undoImpact(db, project, last)),
  };
}

export type UndoOutcome = {
  publicationId: string;
  slug: string;
  /** The publication had created the project, which is gone again. */
  removed: boolean;
};

/**
 * Undoes the last publication of a project, the one the backoffice showed
 * (`publicationId`, from `undoablePublication`): the columns it changed go
 * back to what they were, or the project it created goes away. The publication
 * stays, with who undid it and when. Columns the publication did not change are
 * left as they are.
 *
 * Refused, with nothing undone, when the publication shown is no longer the
 * last one (another came after the screen was drawn, and undoing that one
 * would take off the site something nobody was shown), when a column it
 * changed was edited after it and is not in `overwrite` (the fields the
 * backoffice showed would lose their edit), and when the project it created
 * gained images, a cover, a case position or a career link, which the delete
 * would take along.
 */
export async function undoLastPublication(
  projectId: string,
  publicationId: string,
  actor: DraftActor,
  options: { overwrite?: readonly string[] } = {},
): Promise<UndoOutcome> {
  const nothing = () =>
    new ProjectDraftError("nothing_to_undo", "Este projeto não tem publicação por rascunho a desfazer.");

  const outcome = await db.$transaction(async (tx) => {
    // Same order as publishing, slug then row, so the two never wait on each other.
    const found = await tx.project.findUnique({ where: { id: projectId }, select: { slug: true } });
    if (!found) throw nothing();
    await lockSlug(tx, found.slug);
    await lockProjectRow(tx, projectId);
    // Read under the lock: this is the state that is checked and restored.
    const project = await findProjectById(tx, projectId);
    const last = project ? await lastPublication(tx, projectId) : null;
    if (!project || !last) throw nothing();
    // Only the publication the screen showed: one published since was never
    // shown in the confirmation, as a revision is bound to what was shown.
    if (last.id !== publicationId) {
      throw new ProjectDraftError(
        "publication_changed",
        "Houve outra publicação deste projeto depois que a tela foi desenhada, e só a última se desfaz. Nada foi desfeito: veja a publicação nova antes de desfazer.",
      );
    }
    if (last.undoneAt) throw nothing();

    const impact = await undoImpact(tx, project, last);
    if (impact.addedAfter.length > 0) {
      throw new ProjectDraftError(
        "added_after",
        `Esta publicação criou o projeto, e desfazê-la o tiraria do site junto com o que ele ganhou depois: ${listPt(impact.addedAfter)}. Nada foi desfeito. Para tirar o projeto do site mesmo assim, exclua-o na lista de projetos.`,
      );
    }
    const confirmed = new Set(options.overwrite ?? []);
    const unconfirmed = impact.editedAfter.filter((key) => !confirmed.has(key));
    if (unconfirmed.length > 0) {
      throw new ProjectDraftError(
        "edited_after",
        `Editado depois da publicação: ${listPt(unconfirmed)}. Desfazer ${impact.created ? "tira o projeto do site" : "volta esses campos ao que eram antes dela"} e perde essa edição. Nada foi desfeito: confirme de novo, sabendo disso.`,
        unconfirmed.map((campo) => ({ campo, mensagem: "Editado depois da publicação; desfazer perde essa edição." })),
      );
    }

    if (last.before === null) {
      await tx.projectPublication.update({
        where: { id: last.id },
        data: { undoneAt: new Date(), undoneBy: actor.label },
      });
      await tx.project.delete({ where: { id: projectId } });
      return { publicationId: last.id, slug: project.slug, removed: true };
    }

    const before = last.before as Partial<ContentColumns>;
    // The database refuses a success case without its six texts; say why
    // instead of failing on the CHECK.
    const missing = draftIssues({
      slug: project.slug,
      live: contentFromColumns({ ...project, ...before }),
      draft: {},
      casePosition: project.casePosition,
    });
    if (missing.length > 0) {
      throw new ProjectDraftError(
        "invalid",
        `O projeto é caso de sucesso e o texto de antes da publicação não tem tudo o que um caso precisa. Desmarque o caso antes de desfazer. ${missing[0].mensagem}`,
        missing,
      );
    }
    await tx.projectPublication.update({
      where: { id: last.id },
      data: { undoneAt: new Date(), undoneBy: actor.label },
    });
    await tx.project.update({ where: { id: projectId }, data: before });
    return { publicationId: last.id, slug: project.slug, removed: false };
  });

  revalidateProjectPages([outcome.slug]);
  return outcome;
}

/* ── listing ───────────────────────────────────────────────────── */

export type ProjectListing = {
  slug: string;
  name: string | null;
  year: string | null;
  category: string | null;
  status: string | null;
  featured: boolean;
  /** The project only exists as an open draft. */
  isNew: boolean;
  draftId: string | null;
};

/** Every project of the database, and the new projects that are only drafts. */
export async function listProjectsWithDrafts(): Promise<ProjectListing[]> {
  const [projects, drafts] = await Promise.all([
    db.project.findMany({
      select: { id: true, slug: true, name: true, year: true, category: true, status: true, featured: true },
      orderBy: [{ featured: "desc" }, { year: "desc" }, { slug: "asc" }],
    }),
    db.projectDraft.findMany({
      where: { status: "open" },
      select: { id: true, slug: true, projectId: true },
      orderBy: { slug: "asc" },
    }),
  ]);
  const byProject = new Map(drafts.filter((d) => d.projectId).map((d) => [d.projectId!, d.id]));
  const slugs = new Set(projects.map((p) => p.slug));
  return [
    ...projects.map((project) => ({
      slug: project.slug,
      name: project.name,
      year: project.year,
      category: project.category,
      status: project.status,
      featured: project.featured,
      isNew: false,
      draftId: byProject.get(project.id) ?? drafts.find((d) => !d.projectId && d.slug === project.slug)?.id ?? null,
    })),
    ...drafts
      .filter((draft) => !draft.projectId && !slugs.has(draft.slug))
      .map((draft) => ({
        slug: draft.slug,
        name: null,
        year: null,
        category: null,
        status: null,
        featured: false,
        isNew: true,
        draftId: draft.id,
      })),
  ];
}
