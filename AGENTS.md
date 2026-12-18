<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# maarkn.dev

Public portfolio (`src/app/[lang]`) and a private backoffice (`src/app/admin`) with an MCP server (`src/app/api/mcp`), on one Next.js app, self-hosted. The repository is **public** and meant to be forkable: secrets, third-party personal data, NDA client names and third-party images stay out of it.

## Read first

- `GLOSSARY.md` before naming anything or writing docs: one word per concept, each with the words to avoid.
- `docs/adr/` before changing architecture, storage, MCP permissions or the home's rendering. A change that contradicts an ADR says so.
- `docs/design/` before building any screen: themes, hologram frame, projection, every screen and its copy.
- `src/app/admin/AGENTS.md` before touching `src/app/admin`, `src/app/_actions`, `src/components/admin` or `src/components/ui`.
- `src/lib/terminal/AGENTS.md` before touching `src/lib/terminal` or `src/components/terminal` (the CLI version of the site).
- `openspec/config.yaml` before writing a change, and `docs/roteiro.md` before starting one: it holds the order and the dependencies.
- `plugins/maarkn-dev/README.md` before touching the agent skills (`plugins/maarkn-dev`, the Claude Code plugin) or the name, scopes or schema of an MCP tool: the skills call tools by name.

These files describe what exists today. The task that invalidates a written rule rewrites it in the same change.

## Workflow

- Behavior changes go through OpenSpec: `/openspec-propose`, `/openspec-apply-change`, `/openspec-archive-change`. Artifacts are in Brazilian Portuguese; structural headings and SHALL/MUST stay in English. `openspec validate --all --strict` passes before a commit.
- A push to `main` deploys to production. Work on a branch, and every change reaches `main` through a pull request.
- `deploy.yml` runs on a self-hosted runner and stays free of `pull_request` triggers; `self-hosted` appears in no other workflow.
- Gates: `pnpm lint` (ESLint, dictionary parity, admin utility and colour guards, theme contrast, technology logos), `pnpm test`, `pnpm build`. Run the build without `DATABASE_URL`, as CI does.

## Site UI

`n1-redesign` is moving the public site to **N1**, its one look (`docs/design/fundamentos.md`, "N1"). Until it ends, the public pages are still the old site, built on the hologram (below); the backoffice keeps the hologram and the three themes after it.

### N1

- An N1 screen renders `.n1-root` with `n1FontVars` (`src/app/n1-fonts.ts`) and imports `src/app/n1.css`; outside `.n1-root` the N1 tokens do not exist. A piece that must not paint the document around it (the top, the foot, a preview in the backoffice) is also `.n1-island`. A paper section declares `data-surface="paper"`: the tokens that depend on the surface change there, so a component reads the same name on both. Orange text on paper is `--accent`, an orange icon `--accent-2`, never `--orange`.
- What answers a click comes from `src/components/n1/kit/`: `Button`, `ButtonLink`, `ButtonAnchor` and `IconButton` (`button.tsx`), `InlineLink` and `InlineAnchor` (`link.tsx`), `Chip` and `ChipGroup`, `Accordion` (a `<details>`), `Dialog` (native modal: traps the focus, closes with `Esc`, its button, a click outside or a link inside, gives the focus back, holds the page still), `Field`, and `notify` / `copyText` with `NoticeOutlet` (one in the layout; each `Dialog` carries its own, so the notice shows over an open window). `Kicker` labels a section or a window; `Icon` draws the 47 icons of `src/lib/n1/icons.ts`. The kit carries no visible string: labels come from the dictionaries through props (`kit.test.tsx` checks it).
- Images are `src/assets/n1/`, written by `pnpm exec tsx scripts/n1-images.ts --from <originals>` with their list in `src/lib/n1/images.ts`, and enter through `<N1Image>` (`src/components/n1/image/`): AVIF and WebP by width, size declared, lazy. Only the art of the opening takes `priority`. Never `public/` (no CDN cache) nor `next/image`; the list is read on the server only.
- Reduced motion is `data-motion="reduce"` on `<html>`, which the boot script sets from `localStorage["maarkn-motion"]` (`reduce` or `full`, which wins over the system both ways) or the system. `n1.css` turns every N1 animation and transition off with it; no other N1 CSS reads `prefers-reduced-motion`, and JavaScript asks `useReducedMotion` / `motionReduced` (`src/components/n1/kit/motion-preference.ts`). The footer changes it with `setMotionPreference`.
- Colours come from the tokens; a pair that has a minimum enters `src/lib/n1/contrast.ts`, which `scripts/check-contrast.ts` measures. The colours TypeScript paints with (the browser's bar, the share cards) are `N1_COLORS` (`src/lib/n1/colors.ts`), compared with `n1.css`.
- `/[lang]/n1` shows the tokens, every control of the kit on dark and on paper, the icons and the images. Like `/[lang]/holo`, it exists in `pnpm dev` and in `HOLO_REFERENCE=1 pnpm build` only.

### Hologram (backoffice, and the old site until `n1-redesign` ends)

Built on `docs/design/fundamentos.md` and `docs/design/moldura.md`. Every element that answers a click uses a primitive of `src/components/holo/`; what does not answer never gets a frame, except the window.

| Primitive | Use |
|---|---|
| `HoloButton`, `HoloIconButton` (`button.tsx`) | Actions. 34, 44 or 50 px; `variant="primary"`; `pressed` for a toggle |
| `HoloLink`, `HoloAnchor` (`link.tsx`) | A link that looks like a button; the anchor is for a file or another document |
| `BeamLink` (`link.tsx`) | A link inside running text |
| `HoloTag` (`tag.tsx`) | The label of a section, and the rail item it becomes |
| `HoloCard`, `HoloScreen` (`card.tsx`) | A card with one target; the screen is a card with an image. A link target may be taken over by a click (`href` with `onClick`) |
| `HoloDialog` (`dialog.tsx`) | Window: traps the focus, closes with `Esc`, button or click outside |
| `HoloWindow` (`window.tsx`) | A window that is the page, as the sign-in: nothing behind it, so nothing closes it |
| `HoloField` (`field.tsx`) | Labelled text field, with hint and error; `aria-invalid` alone when the error is the whole form's |
| `HoloSwitch` (`switch.tsx`) | On or off, at once |
| `HoloTabs` (`tabs.tsx`) | Tabs |
| `HoloNotice` (`notice.tsx`) | Result of an action. Content, so solid |
| `HoloFrame` (`frame.tsx`) | The frame itself, for a new primitive only. Geometry is `src/lib/frame/` (pure) |

- A layout that shows site screens renders `.site-root` with `siteFontVars` (`src/app/site-fonts.ts`), imports `src/app/site.css` and mounts `SiteThemeSync`. Outside `.site-root` the site's tokens do not exist; the CLI version keeps its own, under some of the same names.
- The home's sections are `src/components/site/home/`: each one renders on the server and declares `data-tag-slot` and `data-projection-slot`, the places `rebrand-04-projection` takes. Which sections exist is `SECTIONS` (`src/lib/site/pages.ts`); what the rail found is `rail-state.ts`; the assistant is a panel (`src/components/site/assistant/`) that anything opens with `openAssistant`.
- Theme: `useSiteTheme` / `setSiteTheme` (`src/components/site-theme.tsx`), the backoffice's (its layout runs `siteThemeBootScript`). The inline boot script of `[lang]` (`src/lib/theme-boot.ts`: the CLI version's palette and font, N1's reduced motion and the browser's bar) is the only one there; add to it, never a second. It no longer reads the theme: a theme saved by the old site stays in storage, for the backoffice.
- Colours come from the tokens. `--ink-3`, `--beam`, `--beam-2` and `--bad` are for large bold text, icons and edges on `--bg-3`, so a `BeamLink` or a `HoloField` goes on the other surfaces. Text inside a hologram is `--ink` (or `--ink-2` in cards and windows); `BeamLink` and `HoloField` already switch to it there.
- Cards go on `--bg` or `--bg-2`, and the tag of a section on `--bg`. A new colour in `holo.module.css` enters `WRITTEN` (`src/lib/theme-audit.ts`) with the places it is read over.
- `HoloTabs` renders only the chosen panel and keeps the choice to itself. The home's process (`process-steps.tsx`) and technologies (`tech-explorer.tsx`) are the exceptions: they put `role="tab"` on `HoloButton`s by hand, because every panel must be in the HTML, read one after the other without JavaScript, and the process also chooses on its own (`use-auto-advance.ts`). Any other set of tabs uses `HoloTabs`, and a new exception enters this line.
- Primitives carry no visible string: names such as `closeLabel` come from the dictionaries through props.
- The projects pages (`src/app/[lang]/(site)/projects`, `src/components/site/projects/`) read `?cat=` and `?q=` on the server; what they decide (filter, search, highlights, similar projects, quick answers) is `src/lib/site/projects.ts`, pure. A project's icon is `PROJECT_ICONS` (`project-icon.tsx`), by slug; one without an icon shows its monogram.
- A technology's name, on the site or in the backoffice, goes through `TechName` or `TechList` (`src/components/tech/`): its logo, from one sprite, in the colour of the text, before the name. The names a logo answers to are `TECH_LOGOS` (`src/lib/tech/logos.ts`); a new logo comes in by `scripts/tech-logos.ts add`, from LogoForge, CC0 or public domain only.
- `/[lang]/holo` shows every primitive and state. It exists in `pnpm dev` and in `HOLO_REFERENCE=1 pnpm build` (`*.dev.tsx`), never in production. A new state or primitive goes there, and `node scripts/e2e-site.mjs --holo` covers it.

### Chrome

`src/app/[lang]/(site)/layout.tsx` gives every page of the site its top, rail, foot, assistant and menu at the base (`src/components/site/`); the CLI version is in `(terminal)`, outside it.

- A page of the site is a `<main id="content" tabIndex={-1} className="site-root">` with one `<h1 tabIndex={-1}>`, which takes the focus after a navigation (`page-passage.tsx`). The frame, title, path back and not-found the career, summary, notes and links share are `page.module.css` and `not-found.tsx`; the projects have their own.
- A window with an address of its own (an experience over the career) is client state plus `history.pushState`, never a route of its own: its address opened directly is the page. It tells `page-passage.tsx` through `route-window.ts` that opening, moving and closing it is not a passage to another page.
- The chrome is dressed by itself, as `site-root site-island`: only a `.site-root` that is not an island changes the colours of the document around it.
- A page or a section enters `src/lib/site/pages.ts` with the screen that makes it exist. Top, menu, foot and search list what is there. What else finds it in the search is in the dictionaries, under `site.search.terms`.
- Links: to a page of the site through `pageLink` (`PageLink` when framed) and to a section through `SectionLink` (they answer when the visitor is already there, which the router does not; the home restores its own scroll), to the CLI version through `CliLink`, to the other language as a document load (`LanguageLink`). A client navigation between languages replaces `<html>` and loses the CLI version's palette and font.
- What sticks under the top, or stops a scroll there, uses `--site-top`; what stays above the menu at the base, `--site-base`. From 1180 px the rail is fixed on the left, over the page: every page leaves `--site-rail` of room before its content, the foot included.

### Identity and indexing

- A public page's metadata is `pageMetadata` (`src/lib/seo.ts`): its own title and description, from the dictionaries, its canonical address and `hreflang`, and the same title, description and address for the previews (without them a page shares the home's). The home's title and description are `site.meta`.
- A page's share card is an `opengraph-image.tsx` next to it, made with `siteCard` (`src/lib/og-route.ts`): N1 (the dark page, the mark, the page's name as the kicker, the title in Anton capitals), drawn by `siteOgImage` (`src/lib/og.tsx`), with the words of the page in the language of the address. The CLI version keeps `terminalOgImage`.
- The mark is `MARK` (`src/lib/brand.ts`), N1 in its own orange (`#ff5919`, not `--orange`): the top of the site and of the backoffice, the cards and the icons draw it. The icons in `public/favicon/` and `src/app/favicon.ico` are written by `pnpm exec tsx scripts/favicons.tsx`; `pnpm test` fails when one drifts from the mark.
- The browser's bar is the top of N1 on the site (`N1_BAR`), the theme's page in the backoffice, and the CLI version's on its address: the boot scripts paint it before the first paint, `paintThemeColor` after a change of theme or a navigation between the site and the CLI version.
- A public route enters the sitemap (`src/app/sitemap.ts`) in both languages; the CLI version and `/chat` stay out. `node scripts/e2e-site.mjs --only indexação:` checks what a crawler reads on every kind of page.

### Projection

The home's projection, guide line and tag flight (`docs/design/projecao.md`, ADR 0001): pure decisions in `src/lib/projection/` (forms, choreography, renderer), the page side in `src/components/site/stage/`.

- A section declares where things go: `data-projection-slot` (its form, from `data-form` on the still image inside), `data-tag-slot` (its tag, shown while `data-tag="here"`) and `data-reading` (a reading zone: particles fade behind it). The stage only reads these; a new section declares them and gets the rest.
- The still image (`src/lib/site/shapes.ts`) and the particles come from the same lines in `forms.ts`: a form changes there, once.
- Everything the stage draws is `aria-hidden` and takes no pointer. It sits behind the sections, which are positioned: what would cross a text is a reading zone or stays out of the text's column.
- The runtime and the engine are downloaded after `load`, with the page idle; reduced motion and data saving never download the engine. The home's own JavaScript, with it running, stays under 60 kB gzip (`node scripts/e2e-site.mjs --only projeção:orçamento`).

## Invariants

- The build and every public page work without a database; each path that reads it checks `dbConfigured` and degrades.
- Every `/admin` page and route handler starts with the session check and every Server Action with `requireAdmin()`: no middleware protects `/admin`.
- What the MCP writes is born private. Agents create and move records. The one tool that deletes a record is `revert_sync_run`, which undoes a closed sync run and asks for explicit confirmation. `unschedule_interview` deletes no record but removes the interview's compromisso from "Entrevistas" in Google (which keeps it in its trash), so it carries `destructiveHint` instead of a confirmation argument. Publishing follows ADR 0005.
- Agents change the public projects only through drafts (`src/lib/project-drafts.ts`): `upsert_project_draft` (`portfolio:write`) never reaches the site, the sitemap, the assistant or the CLI version; `publish_project_draft` (`portfolio:publish`, a scope apart that no key gets by default) publishes only the revision that was shown. The revision covers which draft it is, so one shown before an undo never publishes the same proposal made again. The project's edit page in the backoffice undoes the last publication, and only the one it showed: it names the fields edited after it, which lose that edit, asks for the project's name typed when undoing removes the project the publication created, and does not remove it once it has gained images, a cover, a case position or a career link. A project's field rules live in `src/lib/project-rules.ts`, shared by the form and the drafts.
- Google Calendar (ADR 0004, `src/lib/google-calendar/`): compromissos are read live, and only those of interviews leave a trace in the database; the audit of `list_calendar` keeps counts, never times. The backoffice writes only to the "Entrevistas" calendar, with no attendees and `sendUpdates=none`; every write takes a `WritableCalendar`, which only `asWritableCalendar` makes. Only a key with `calendar:write` writes to Google: a date that `upsert_interview` or `revert_sync_run` changes becomes a pending on the link. The refresh token exists only sealed with `GOOGLE_CALENDAR_TOKEN_KEY`, never in a log, an answer or the audit. The `calendar:*` scopes are opt-in: no shortcut or migration adds them to a key.
- The agent skills only call MCP tools. The plugin reads its address and key from `MAARKN_MCP_URL` and `MAARKN_MCP_KEY`; the repository holds no key. Two keys, from the templates of `/admin/api-keys` (`MCP_KEY_TEMPLATES`): the daily one never has `portfolio:publish`, and the publishing one (`portfolio:write` and `portfolio:publish`, nothing of the funnel) runs only in a session opened to publish. Only `review-and-publish`, which the model cannot start, publishes; no skill names `revert_sync_run` (`src/lib/mcp/plugin-skills.test.ts`). Tool titles and descriptions are in English; changing a name, a scope or a schema regenerates `src/lib/mcp/test/tool-contracts.json` and is **BREAKING** for the skills.
- Files that contain personal data are never served from `/uploads`, which is public and cached forever. The sent document lives in the database and leaves only through its `/admin` route (ADR 0002).
- Prisma migrations are additive: a deploy migrates before the app restarts, and going back is reverting the code over the newer schema (`DEPLOY.md`, "Going back to a pre-deploy dump").
- Every visible string of the public site comes from `src/dictionaries/*.json`, in both locales, except the projects' text: the database is its source, in both languages, and the dictionaries only seed it (ADR 0003). A fix to published project copy goes in the backoffice; no script or migration overwrites text that is already in the database.
