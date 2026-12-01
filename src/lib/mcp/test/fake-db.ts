import { Prisma } from "@prisma/client";

/**
 * An in-memory stand-in for the few Prisma calls the application tools, the
 * rollback of a sync run and the dossier's loader make, so their tests run
 * without a database (CI has none). It holds the two CHECKs of the `dossier_fields` migration, with the
 * message Postgres gives: a write that the real database would refuse is
 * refused here too. The sent documents keep what the `sent_documents`
 * migration holds: one row per file and application, at most 10 per
 * application, never changed nor deleted, and an application that holds one
 * is not deleted. What only a real Postgres can answer is in
 * `src/lib/dossier-db.test.ts` and `src/lib/sent-documents-db.test.ts`.
 */

type Row = Record<string, unknown> & { id: string };
type Where = Record<string, unknown>;

const comparable = (value: unknown) => (value instanceof Date ? value.getTime() : value);

/**
 * Equality on plain values, `{ in: [...] }`, and the range operators the
 * calendar reads use (`gte`, `gt`, `lt`, `lte`, on dates or numbers).
 * Everything else a tool sends is not a filter here.
 */
function matches(row: Row, where: Where | undefined): boolean {
  return Object.entries(where ?? {}).every(([key, value]) => {
    if (value === null || typeof value !== "object" || value instanceof Date) {
      return comparable(row[key]) === comparable(value);
    }
    const ops = value as Record<string, unknown>;
    if (Array.isArray(ops.in) && !ops.in.includes(row[key])) return false;
    const ranged = ["gte", "gt", "lt", "lte"].filter((op) => op in ops);
    if (ranged.length === 0) return true;
    const actual = comparable(row[key]);
    if (actual === null || actual === undefined) return false;
    return ranged.every((op) => {
      const bound = comparable(ops[op]) as number;
      const x = actual as number;
      return op === "gte" ? x >= bound : op === "gt" ? x > bound : op === "lt" ? x < bound : x <= bound;
    });
  });
}

class Table {
  rows: Row[] = [];
  private seq = 0;

  constructor(
    private readonly name: string,
    private readonly defaults: Record<string, unknown> | ((seq: number) => Record<string, unknown>) = {},
    private readonly check: (row: Row) => void = () => {},
  ) {}

  private save(row: Row, data: Where): Row {
    const next = { ...row };
    for (const [key, value] of Object.entries(data)) {
      // JSON null, as Prisma writes it.
      if (value !== undefined) next[key] = value === Prisma.DbNull ? null : value;
    }
    this.check(next);
    return next;
  }

  create = async ({ data }: { data: Where }): Promise<Row> => {
    this.seq += 1;
    const defaults = typeof this.defaults === "function" ? this.defaults(this.seq) : this.defaults;
    const row = this.save({ id: `${this.name}_${this.seq}`, ...defaults }, data);
    this.rows.push(row);
    return { ...row };
  };
  delete = async ({ where }: { where: Where }): Promise<Row> => {
    const index = this.rows.findIndex((row) => matches(row, where));
    if (index < 0) throw new Error(`${this.name}: no row to delete`);
    return this.rows.splice(index, 1)[0];
  };
  deleteMany = async ({ where }: { where?: Where } = {}): Promise<{ count: number }> => {
    const kept = this.rows.filter((row) => !matches(row, where));
    const count = this.rows.length - kept.length;
    this.rows = kept;
    return { count };
  };
  update = async ({ where, data }: { where: Where; data: Where }): Promise<Row> => {
    const index = this.rows.findIndex((row) => matches(row, where));
    if (index < 0) throw new Error(`${this.name}: no row to update`);
    this.rows[index] = this.save(this.rows[index], data);
    return { ...this.rows[index] };
  };
  updateMany = async ({ where, data }: { where: Where; data: Where }): Promise<{ count: number }> => {
    const found = this.rows.filter((row) => matches(row, where));
    for (const row of found) this.rows[this.rows.indexOf(row)] = this.save(row, data);
    return { count: found.length };
  };
  /** A taken `sourceKey` is refused, or skipped when the caller asks for it. */
  createManyAndReturn = async (args: { data: Where[]; skipDuplicates?: boolean }): Promise<Row[]> => {
    const created: Row[] = [];
    for (const data of args.data) {
      if (!this.rows.some((row) => row.sourceKey === data.sourceKey)) {
        created.push(await this.create({ data }));
      } else if (!args.skipDuplicates) {
        throw new Error(`UNIQUE ${this.name}.sourceKey`);
      }
    }
    return created;
  };
  upsert = async (args: { where: Where; create: Where; update: Where }): Promise<Row> =>
    this.rows.some((row) => matches(row, args.where))
      ? this.update({ where: args.where, data: args.update })
      : this.create({ data: args.create });
  findUnique = async ({ where }: { where: Where }): Promise<Row | null> => {
    const row = this.rows.find((candidate) => matches(candidate, where));
    return row ? { ...row } : null;
  };
  findMany = async (args: { where?: Where; orderBy?: unknown } = {}): Promise<Row[]> =>
    sort(
      this.rows.filter((row) => matches(row, args.where)).map((row) => ({ ...row })),
      args.orderBy,
    );
  findFirst = async (args: { where?: Where; orderBy?: unknown } = {}): Promise<Row | null> =>
    (await this.findMany(args))[0] ?? null;
  count = async (args: { where?: Where } = {}): Promise<number> =>
    (await this.findMany(args)).length;
  groupBy = async () => [];
}

/**
 * Only what `select` asks for, as Prisma returns it: a field the query leaves
 * out is not there, and a relation is selected the same way, one level down.
 */
function project(value: unknown, select: Where): unknown {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) return value.map((item) => project(item, select));
  const row = value as Row;
  const out: Record<string, unknown> = {};
  for (const [key, spec] of Object.entries(select)) {
    if (!spec) continue;
    const nested = typeof spec === "object" ? (spec as { select?: Where }).select : undefined;
    out[key] = nested ? project(row[key], nested) : (row[key] ?? null);
  }
  return out;
}

/** What Prisma throws when Postgres refuses a row by a CHECK (the message only). */
function checkViolation(table: string, constraint: string): Error {
  return new Error(
    `Error occurred during query execution: new row for relation \\"${table}\\" violates check constraint \\"${constraint}\\"`,
  );
}

/** What Prisma throws on a taken unique key. */
function uniqueViolation(model: string): Error {
  return new Prisma.PrismaClientKnownRequestError(`Unique constraint failed on ${model}`, {
    code: "P2002",
    clientVersion: "fake",
    meta: { modelName: model },
  });
}

/** What the trigger of the `sent_documents` migration raises. */
function immutable(operation: string): Error {
  return new Error(`sent document is immutable: ${operation} refused`);
}

/** What Prisma throws when `ON DELETE RESTRICT` keeps a row that another one references. */
function restrictViolation(constraint: string): Error {
  return new Prisma.PrismaClientKnownRequestError(`Foreign key constraint violated on the constraint: \`${constraint}\``, {
    code: "P2003",
    clientVersion: "fake",
    meta: { constraint },
  });
}

function sort(rows: Row[], orderBy: unknown): Row[] {
  const keys = (Array.isArray(orderBy) ? orderBy : orderBy ? [orderBy] : []) as Record<
    string,
    "asc" | "desc"
  >[];
  return rows.sort((a, b) => {
    for (const key of keys) {
      const [field, direction] = Object.entries(key)[0];
      const [x, y] = [a[field], b[field]].map((v) => (v instanceof Date ? v.getTime() : v));
      if (x === y) continue;
      const order = x === null || x === undefined ? 1 : y === null || y === undefined ? -1 : x < y ? -1 : 1;
      return direction === "desc" ? -order : order;
    }
    return 0;
  });
}

export function createFakeDb() {
  const company = new Table("company", { aboutMd: null });
  const job = new Table("job");
  const contact = new Table("contact");
  const application = new Table(
    "application",
    {
      stage: "radar",
      closureReason: null,
      outcomeReason: null,
      projectInfoMd: null,
      companyId: null,
      jobId: null,
      updatedAt: new Date(0),
    },
    (row) => {
      if (row.closureReason && row.stage !== "rejected" && row.stage !== "withdrawn") {
        throw checkViolation("Application", "Application_closureReason_stage");
      }
    },
  );
  const interview = new Table(
    "interview",
    { status: "planned", orderIndex: 0, scheduledAt: null, interviewers: [], contactId: null },
    (row) => {
      const dated = row.scheduledAt !== null;
      if (row.status === "planned" ? dated : row.status !== "cancelled" && !dated) {
        throw checkViolation("Interview", "Interview_status_date");
      }
    },
  );
  const applicationEvent = new Table("applicationEvent");
  // Rows in the order they were recorded: the rollback reads them backwards.
  const provenance = new Table("provenance", (seq) => ({ recordedAt: new Date(seq) }));
  const syncRun = new Table("syncRun", () => ({ startedAt: new Date(), finishedAt: null }));
  const syncState = new Table("syncState");
  const googleCalendarConnection = new Table("googleCalendarConnection", {
    accountEmail: null,
    refreshTokenCipher: null,
    scopes: [],
    selectedCalendarIds: [],
    interviewsCalendarId: null,
    revokedAt: null,
  });
  const interviewCalendarLink = new Table("interviewCalendarLink", {
    calendarId: null,
    eventId: null,
    etag: null,
    eventStart: null,
    eventEnd: null,
    goneAt: null,
    pending: null,
    pendingError: null,
    pendingSince: null,
    attempts: 0,
  });
  const sentDocument = new Table("sentDocument", (seq) => ({ createdAt: new Date(seq) }));
  /** `{ applicationId_sha256: {...} }` is a compound key: compare its parts. */
  const flatKey = (where: Where): Where =>
    (where.applicationId_sha256 as Where | undefined) ?? where;
  const selected = (row: Row | null, select?: Where) => (row && select ? project(row, select) : row);

  /** The relations `get_application` and `list_applications` read. */
  const withRelations = async (row: Row | null, include?: Where): Promise<Row | null> => {
    if (!row) return null;
    const interviews = (include?.interviews ?? {}) as { orderBy?: unknown };
    return {
      ...row,
      company: row.companyId ? await company.findUnique({ where: { id: row.companyId } }) : null,
      job: row.jobId ? await job.findUnique({ where: { id: row.jobId } }) : null,
      resumeTemplate: null,
      documents: [],
      artifacts: [],
      verifications: [],
      contacts: [],
      checklistItems: [],
      screeningQuestions: [],
      requirementCoverages: [],
      honestyNotes: [],
      interviews: (
        await interview.findMany({ where: { applicationId: row.id }, orderBy: interviews.orderBy })
      ).map((item) => ({
        ...item,
        contact: null,
        calendarLink: interviewCalendarLink.rows.find((link) => link.interviewId === item.id) ?? null,
      })),
      // What the query selects, as Prisma would: the content only when asked.
      sentDocuments: await (async () => {
        const spec = include?.sentDocuments as { select?: Where; orderBy?: unknown } | undefined;
        const rows = await sentDocument.findMany({ where: { applicationId: row.id }, orderBy: spec?.orderBy });
        return spec?.select ? rows.map((doc) => project(doc, spec.select!)) : rows;
      })(),
      events: (await applicationEvent.findMany({ where: { applicationId: row.id } })).map((event) => ({
        ...event,
      })),
    };
  };

  return {
    company,
    job,
    contact,
    application: Object.assign(Object.create(application) as Table, {
      /** `ON DELETE RESTRICT` of the `sent_documents` migration: an application that holds a sent document stays. */
      delete: async (args: { where: Where }) => {
        const target = application.rows.find((row) => matches(row, args.where));
        if (target && sentDocument.rows.some((doc) => doc.applicationId === target.id)) {
          throw restrictViolation("SentDocument_applicationId_fkey");
        }
        return application.delete(args);
      },
      findUnique: async (args: { where: Where; include?: Where; select?: Where }) =>
        args.include
          ? withRelations(await application.findUnique(args), args.include)
          : args.select
            ? project(await withRelations(await application.findUnique(args), args.select), args.select)
            : application.findUnique(args),
      findMany: async (args: { where?: Where; orderBy?: unknown }) =>
        Promise.all((await application.findMany(args)).map((row) => withRelations(row))),
    }),
    interview,
    applicationEvent,
    provenance,
    syncRun,
    syncState,
    googleCalendarConnection,
    interviewCalendarLink,
    sentDocument: Object.assign(Object.create(sentDocument) as Table, {
      findUnique: async (args: { where: Where; select?: Where }) =>
        selected(await sentDocument.findUnique({ where: flatKey(args.where) }), args.select),
      create: async (args: { data: Where; select?: Where }) => {
        // The trigger `SentDocument_cap` runs before the unique index.
        const held = sentDocument.rows.filter((row) => row.applicationId === args.data.applicationId).length;
        if (held >= 10) throw new Error(`sent document cap: the application already has ${held} sent documents, at most 10`);
        const taken = sentDocument.rows.some(
          (row) => row.applicationId === args.data.applicationId && row.sha256 === args.data.sha256,
        );
        if (taken) throw uniqueViolation("SentDocument");
        return selected(await sentDocument.create({ data: args.data }), args.select);
      },
      update: async () => {
        throw immutable("UPDATE");
      },
      updateMany: async () => {
        throw immutable("UPDATE");
      },
      upsert: async () => {
        throw immutable("UPDATE");
      },
      delete: async () => {
        throw immutable("DELETE");
      },
      deleteMany: async () => {
        throw immutable("DELETE");
      },
    }),
    /** The operations already ran, one after the other; none fails here halfway. */
    $transaction: async (operations: Promise<unknown>[]) => Promise.all(operations),
    /** The raw rows, for assertions. */
    rows: {
      company: () => company.rows,
      application: () => application.rows,
      interview: () => interview.rows,
      applicationEvent: () => applicationEvent.rows,
      provenance: () => provenance.rows,
      googleCalendarConnection: () => googleCalendarConnection.rows,
      interviewCalendarLink: () => interviewCalendarLink.rows,
      syncRun: () => syncRun.rows,
      sentDocument: () => sentDocument.rows,
    },
  };
}

export type FakeDb = ReturnType<typeof createFakeDb>;
