/**
 * Brings the `Project` table in line with `src/lib/projects.ts`, without
 * touching text (ADR 0003: the database is the source of the projects' text).
 *
 * The public site reads projects DB-first, and `prisma/seed.ts` only inserts
 * into an empty table, so a project added to the static list never reaches a
 * database that was already seeded. This script closes that gap:
 *
 *   - creates every static project that is missing, with the copy of both
 *     dictionaries;
 *   - on the ones that exist, updates only what is not text (year, category,
 *     status, featured, cover, stack, visibility, links), and of that only
 *     the columns that differ: an update bumps `updatedAt`, which the sitemap
 *     gives as the page's `lastmod`, so a run must not date every project;
 *   - deletes the rows listed in `retiredProjectSlugs`;
 *   - leaves alone any other row (projects created in the admin), every uploaded
 *     `coverImage`, the gallery and the choice of success cases.
 *
 * To fill in text a row lacks, see `scripts/fill-project-text.ts`.
 *
 *   pnpm db:sync-projects                (local; production from your machine,
 *                                         through a Cloud SQL Auth Proxy: DEPLOY.md §4.4)
 *   docker compose -f docker-compose.prod.yml run --rm --entrypoint sh migrate -c "pnpm db:sync-projects"
 *                                        (a Docker host)
 */
import { PrismaClient } from "@prisma/client";
import { METADATA_SELECT, changedMetadata, newRow } from "../src/lib/project-seed";
import { projects, retiredProjectSlugs } from "../src/lib/projects";

const db = new PrismaClient();

async function main() {
  // In a table that already has projects, which ones are success cases is
  // Marco's choice, even when that choice is "none".
  const withCase = (await db.project.count()) === 0;

  for (const p of projects) {
    const existing = await db.project.findUnique({
      where: { slug: p.slug },
      select: { id: true, ...METADATA_SELECT },
    });
    if (!existing) {
      await db.project.create({ data: newRow(p, { withCase }) });
      console.log(`[sync-projects] created ${p.slug}`);
      continue;
    }
    const changed = changedMetadata(existing, p);
    if (Object.keys(changed).length === 0) {
      console.log(`[sync-projects] unchanged ${p.slug}`);
      continue;
    }
    await db.project.update({ where: { id: existing.id }, data: changed });
    console.log(`[sync-projects] updated ${p.slug} (${Object.keys(changed).join(", ")})`);
  }

  if (retiredProjectSlugs.length > 0) {
    const { count } = await db.project.deleteMany({ where: { slug: { in: retiredProjectSlugs } } });
    console.log(`[sync-projects] removed ${count} retired project(s): ${retiredProjectSlugs.join(", ")}`);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
