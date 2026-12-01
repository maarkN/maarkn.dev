<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# maarkn.dev

Public portfolio (`src/app/[lang]`) and a private backoffice (`src/app/admin`) with an MCP server (`src/app/api/mcp`), on one Next.js app, self-hosted. The repository is **public** and meant to be forkable: secrets, third-party personal data, NDA client names and third-party images stay out of it.

## Read first

- `GLOSSARY.md` before naming anything or writing docs: one word per concept, each with the words to avoid.
- `docs/adr/` before changing architecture, storage, MCP permissions or the home's rendering. A change that contradicts an ADR says so.
- `docs/design/` before building any screen of the rebranding: themes, hologram frame, projection, every screen and its copy.
- `src/app/admin/AGENTS.md` before touching `src/app/admin`, `src/app/_actions`, `src/components/admin` or `src/components/ui`.
- `src/lib/terminal/AGENTS.md` before touching `src/lib/terminal` or `src/components/terminal` (the CLI version of the site).
- `openspec/config.yaml` before writing a change, and `docs/roteiro.md` before starting one: it holds the order and the dependencies.
- `plugins/maarkn-dev/README.md` before touching the agent skills (`plugins/maarkn-dev`, the Claude Code plugin) or the name, scopes or schema of an MCP tool: the skills call tools by name.

These files describe what exists today. The task that invalidates a written rule rewrites it in the same change.

## Workflow

- Behavior changes go through OpenSpec: `/openspec-propose`, `/openspec-apply-change`, `/openspec-archive-change`. Artifacts are in Brazilian Portuguese; structural headings and SHALL/MUST stay in English. `openspec validate --all --strict` passes before a commit.
- A push to `main` deploys to production. Work on a branch. The rebranding (`rebrand-*` changes) lands on `feat/rebranding` and reaches `main` once, in `rebrand-12-cutover`; every other change goes to `main`.
- `deploy.yml` runs on a self-hosted runner and stays free of `pull_request` triggers; `self-hosted` appears in no other workflow.
- Gates: `pnpm lint` (ESLint, dictionary parity, admin utility guard), `pnpm test`, `pnpm build`. Run the build without `DATABASE_URL`, as CI does.

## Invariants

- The build and every public page work without a database; each path that reads it checks `dbConfigured` and degrades.
- Every `/admin` page and route handler starts with the session check and every Server Action with `requireAdmin()`: no middleware protects `/admin`.
- What the MCP writes is born private. Agents create and move records. The one tool that deletes a record is `revert_sync_run`, which undoes a closed sync run and asks for explicit confirmation. `unschedule_interview` deletes no record but removes the interview's compromisso from "Entrevistas" in Google (which keeps it in its trash), so it carries `destructiveHint` instead of a confirmation argument. Publishing follows ADR 0005.
- Agents change the public projects only through drafts (`src/lib/project-drafts.ts`): `upsert_project_draft` (`portfolio:write`) never reaches the site, the sitemap, the assistant or the CLI version; `publish_project_draft` (`portfolio:publish`, a scope apart that no key gets by default) publishes only the revision that was shown. The revision covers which draft it is, so one shown before an undo never publishes the same proposal made again. The project's edit page in the backoffice undoes the last publication, and only the one it showed: it names the fields edited after it, which lose that edit, asks for the project's name typed when undoing removes the project the publication created, and does not remove it once it has gained images, a cover, a case position or a career link. A project's field rules live in `src/lib/project-rules.ts`, shared by the form and the drafts.
- Google Calendar (ADR 0004, `src/lib/google-calendar/`): compromissos are read live, and only those of interviews leave a trace in the database; the audit of `list_calendar` keeps counts, never times. The backoffice writes only to the "Entrevistas" calendar, with no attendees and `sendUpdates=none`; every write takes a `WritableCalendar`, which only `asWritableCalendar` makes. Only a key with `calendar:write` writes to Google: a date that `upsert_interview` or `revert_sync_run` changes becomes a pending on the link. The refresh token exists only sealed with `GOOGLE_CALENDAR_TOKEN_KEY`, never in a log, an answer or the audit. The `calendar:*` scopes are opt-in: no shortcut or migration adds them to a key.
- The agent skills only call MCP tools. The plugin reads its address and key from `MAARKN_MCP_URL` and `MAARKN_MCP_KEY`; the repository holds no key. Two keys, from the templates of `/admin/api-keys` (`MCP_KEY_TEMPLATES`): the daily one never has `portfolio:publish`, and the publishing one (`portfolio:write` and `portfolio:publish`, nothing of the funnel) runs only in a session opened to publish. Only `review-and-publish`, which the model cannot start, publishes; no skill names `revert_sync_run` (`src/lib/mcp/plugin-skills.test.ts`). Tool titles and descriptions are in English; changing a name, a scope or a schema regenerates `src/lib/mcp/test/tool-contracts.json` and is **BREAKING** for the skills.
- Files that contain personal data are never served from `/uploads`, which is public and cached forever. The sent document lives in the database and leaves only through its `/admin` route (ADR 0002).
- Prisma migrations are additive while the rebranding branch is open: two branches change the schema.
- Every visible string of the public site comes from `src/dictionaries/*.json`, in both locales, except the projects' text: the database is its source, in both languages, and the dictionaries only seed it (ADR 0003). A fix to published project copy goes in the backoffice; no script or migration overwrites text that is already in the database.
