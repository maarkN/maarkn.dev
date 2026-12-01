# maarkn.dev

> Personal portfolio of **Marco Filho** — senior AI/LLM & backend engineer working from Brazil with teams across Europe, the US and LatAm.

`maarkn.dev` is the digital business card of [@maarkn](https://github.com/maarkn). The home page says who I am, and `/terminal` says it again as an interactive terminal: it boots, prints a `whoami`, and then hands you a prompt where every command prints something about me — career, stack, projects, posts, contact — or talks to an AI assistant trained on my CV. Recruiters and clients get the whole story in a couple of commands; everyone else gets a toy that is fun to poke at.

[Read this in Portuguese · Leia em português →](./README.pt-BR.md)

![CLI version: boot, help, projects, open 1](./docs/media/terminal-home.gif)

---

## What's inside

A [Next.js 16](https://nextjs.org) application in TypeScript, styled with CSS tokens + [Tailwind CSS v4](https://tailwindcss.com), fully internationalized (English and Brazilian Portuguese), self-hosted behind Traefik with Postgres.

### The CLI version (`/[lang]/terminal`)

- **Boot sequence** — six lines typed character by character on the first visit of a browser session (3–5 s), skippable with any key or tap, skipped entirely under `prefers-reduced-motion`. `reboot` runs it again.
- **Shell** — tmux-style status bar (`maarkn@dev · title · theme · font · lang · clock`), a command menu with numeric shortcuts (`1`–`6`, `?`, `⌫`), a scrollable screen and a prompt `maarkn@dev:~$` with a synthetic cursor. On phones the menu becomes a horizontal strip at the bottom.
- **Command engine** — case-insensitive resolution with aliases (`about` → `whoami`, `work` → `projects`, `resume` → `cv`…), history with `↑`/`↓`, `Tab` autocomplete (commands, `cat <file>`, `cd <dir>`), `Ctrl+C` / `Ctrl+L`, async commands that can append or repaint lines while running, and an interactive prompt commands can take over to ask questions.
- **Content commands** — `whoami`, `experience`, `skills`, `projects` + `open <n>`, `writing` + `read <n>`, `contact`, `cv`, `ls` / `cat <file>`, `neofetch`. They only *format* what the rest of the site already knows: projects and their text from the repository (Postgres, with the seed as fallback), timeline and toolkit from `lib/`, posts from Ghost (mocked when the CMS is missing). Nothing is duplicated inside the terminal.
- **`ask <question>`** — the site's RAG assistant inside the terminal: streamed token by token, markdown rendered in the terminal's typography, conversation context kept for the session (`ask --new` forgets it), `Ctrl+C` aborts. Backed by `/api/chat` with a per-IP and daily rate limit, an admin log, and canned demo replies when no API key is configured. An optional flag forwards unknown three-word-plus input to the assistant.
- **`mail`** — the contact form as a conversation: name → email → company → message → `send? [Y/n]`, validated inline with the same Zod schema as the server action, `Esc` / `Ctrl+C` cancel, answers never enter the history, one message per minute per tab.
- **Navigation** — `cd projects|career|blog|links`, `cd ~` back to the start, `pwd`, `lang en|pt`, and deep-links such as `/en/terminal?cmd=projects` or `/pt-BR/terminal?cmd=whoami;skills` (the old ones, on the home, are redirected). The screen is rebuilt when you come back from a page of the site, and the bar has the way back to the page you came from.
- **Palettes and fonts** — two Dracula palettes, `soft` (default) and `classic`, and two monospace faces, Cascadia Code (default) and DaddyTimeMono, switchable from the bar or with `theme` / `font`. Applied before the first paint, persisted in `localStorage`.
- **Works without JavaScript** — the server renders the MOTD, the `whoami` output and a sitemap line, so crawlers and no-JS visitors still get the bio and every link. The shell adopts those lines when it hydrates.
- **Accessible** — WCAG 2.1 AA: semantic landmarks, skip link to the prompt, one boot announcement for screen readers, each command's output grouped as `output of <command>`, `Esc` to leave the prompt, 4.5:1 contrast in both palettes, `rem` sizing, 44 px touch targets.

### The site

Every page has the same top (brand, pages, search, language, theme, CLI version, contact), foot and, on narrow screens, a menu at the base. The search (`⌘K` / `Ctrl+K`) finds pages, projects, experiences and technologies without caring about accents, switches theme and language, and sends what it cannot find to the assistant.

| Route | What it is |
|---|---|
| `/[lang]` | The home: the opening, for now |
| `/[lang]/terminal` | The CLI version |
| `/[lang]/projects` | All public projects in the `projects` command format, filtered by `?cat=` |
| `/[lang]/projects/[slug]` | Project detail: metadata table, description, role, features, gallery |
| `/[lang]/career` · `/career/[slug]` | Every experience on a timeline and in a list anchored by slug; one opens in a window with its own address, which opened directly is its page |
| `/[lang]/summary` | The 1-minute summary for whoever screens résumés: copies as plain text, prints on one sheet |
| `/[lang]/blog` · `/blog/[slug]` | Notes from Ghost CMS (ISR, 5 min), with the notes kept in the repository when it does not answer |
| `/[lang]/links` | Email, LinkedIn, GitHub, WhatsApp, CV, Instagram and availability, no photo |
| `/[lang]/chat` | Permanent redirect to `/[lang]?cmd=ask`, and from there to the CLI version |

### Admin

`/admin` (no locale prefix) is a NextAuth-protected backoffice of 18 routes, in the three themes of the site and in two languages: a funnel overview, the application tracker as a list and as a board, the full dossier of an application, jobs, contacts, project CRUD with cover upload, a CV / cover-letter generator that draws on the knowledge base, MCP API keys and their audit log, the assistant's chat log, and settings. Sign in at `/admin/login`.

One shell surrounds every screen: a menu in four groups that collapses to icons, a search (`⌘K` / `Ctrl+K`) over screens, applications and actions, a "Create" button and an account menu with theme and language; on a phone, a bar at the foot of the screen. The theme is the one chosen on the site and applied before the first paint. The language starts as the site's and is a cookie of its own, with no prefix in the address; dates follow it and a time zone that can be configured (São Paulo by default). Inside it, the lists, the board and the forms are in the site's design and in both languages: tables ordered and paged by the server, a board of applications in six columns that takes dragging and the arrows, fields that say what is wrong next to them, and results as notices; the overview, the dossier and the project editor are still the previous ones, in Portuguese, until their own changes. Every colour comes from the tokens of the active theme (`src/app/admin/admin.css`), and every pair is measured in the three.

Accessibility is held to AA on the private surface too, and measured rather than assumed. `scripts/a11y-admin-axe.mjs` drives headless Chrome over all 18 routes plus the overlays that only exist after a click (the `Sheet` stays out while it is mounted on no route; `A11Y_SHEET_PATH=` brings it back): axe-core by default, `--keyboard` for the focus walk (focus always visible, no focus trap escape, Escape returns focus to the trigger), `--motion` for `prefers-reduced-motion: reduce` (with `--motion no-preference` as the negative control), `--width 390` for the narrow sweep, `--theme` and `--lang`. `node scripts/e2e-site.mjs --admin` checks what surrounds the screens: access, theme before the first paint, language, menu, search, keyboard and phone. Because the shadcn token vocabulary only resolves inside `.admin-root`, `scripts/check-admin-utilities.ts` runs as part of `pnpm lint` and fails the build if one of those utilities leaks into the public site; `scripts/check-admin-colors.ts` fails it when a colour that is not the theme's gets in.

### Agent skills (Claude Code plugin)

The backoffice is also operated by talking to an agent. `plugins/maarkn-dev` is a Claude Code plugin with thirteen skills (register, update, list and show applications, log an event and attach the PDF sent, schedule interviews and show the week, triage and save jobs, generate a resume, propose and publish drafts of the projects of the site) that only call tools of the MCP server, which checks scopes, limits and audits every call. The repository is its marketplace:

```
/plugin marketplace add maarkN/maarkn.dev
/plugin install maarkn-dev@maarkn-dev
```

The plugin reads the address and the key from the environment: `MAARKN_MCP_URL` (`https://<domain>/api/mcp`) and `MAARKN_MCP_KEY`. There are two keys, created at `/admin/api-keys` from its templates: the daily key (template **Daily**, plus `calendar:read` and `calendar:write` checked by name for the agenda), which never publishes, and the publishing key (template **Publishing**), kept out of the shell profile and used only in a session opened to run `/maarkn-dev:review-and-publish`. Setup, the skills and their rules are in [`plugins/maarkn-dev/README.md`](./plugins/maarkn-dev/README.md).

### SEO and performance

Terminal-style OpenGraph images per route and per language, sitemap (no `/chat` nor `/terminal`), `hreflang` on every public route, JSON-LD for person and website, a single `h1` per page. The home ships about 13 kB of page-specific JavaScript (gzip, budget 60 kB), the search loads on its first opening, the markdown renderer on the first `ask`, `zod` on the first `mail`, and the CLI version's alternative font is downloaded only when selected. Lighthouse mobile on the CLI version, when it was the home (local, median of 3 runs): performance 96–97, accessibility 100, SEO 100, LCP 1.5 s with devtools throttling, CLS 0.

---

## Commands

What `help` prints, plus the ones it only mentions under *also try* and the easter eggs it does not mention at all.

| Command | Aliases | What it does |
|---|---|---|
| `whoami` | `1`, `about` | Name, role, bio and the four headline numbers |
| `experience` | `2`, `career` | Career timeline, newest first, with links to each case |
| `skills` | `3`, `stack` | Toolkit groups and capability bars |
| `projects` | `4`, `work` | Featured projects, numbered; `open <n>` opens one |
| `writing` | `5`, `blog`, `posts` | Latest posts; `read <n>` opens one |
| `contact` | `6` | Email, LinkedIn, GitHub, WhatsApp, CV, availability, timezone |
| `cv` | `resume` | Opens the PDF in a new tab |
| `mail` | | Send a message from the prompt (interactive) |
| `ask <question>` | | Talk to the AI assistant; `ask --new` starts over |
| `open <n>` · `read <n>` | | Open the n-th project / post of the last list |
| `ls` · `cat <file>` | | The fake filesystem: `whoami.txt`, `skills.sys`, `cv.pdf`… |
| `neofetch` | | System info with the monogram and the palette swatches |
| `help` | `?`, `h` | The list |
| `clear` | `cls`, `Ctrl+L` | Wipe the screen (also forgets the `ask` conversation) |
| `theme [soft\|classic]` | | Switch or set the palette |
| `font [caskaydia\|daddytime]` | | Switch or set the font |
| `lang [en\|pt]` | | Switch the language (persisted in the locale cookie) |
| `cd <dir>` · `pwd` | | Navigate to `projects`, `career`, `blog`, `links`; `cd` or `cd ~` returns to the start |
| `history` · `uptime` · `date` · `echo` · `whereami` | | The usual |
| `ping` · `git` · `reboot` | | Latency check, remotes, run the boot again |
| `sudo` · `rm` · `exit` · `logout` · `hack` | | Try them |

The full spec of every command (arguments, output, errors) lives in [`docs/design/commands.md`](./docs/design/commands.md).

![neofetch](./docs/media/neofetch.png)

---

## Tech stack

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router, Turbopack, `output: standalone`) on React 19 |
| Language | TypeScript 5 |
| Styling | CSS custom properties (Dracula `soft` / `classic`) + CSS Modules + Tailwind CSS v4 (admin) |
| Fonts | `next/font/local`, all self-hosted (OFL): Cascadia Code and DaddyTimeMono in the CLI version; Hubot Sans, Mona Sans and Cascadia Code in the site |
| Animation | CSS only (`@keyframes` for the boot, line entrance and cursor) |
| i18n | Next.js dictionary pattern (`getDictionary`), locale routing in `src/proxy.ts` |
| Data | Postgres + pgvector via Prisma 6 (projects, applications, knowledge chunks, chat log) |
| Auth | NextAuth (Auth.js v5) with Credentials |
| AI | OpenAI Chat Completions + embeddings (RAG over `knowledge/`), SSE streaming |
| Blog | Ghost CMS Content API (headless, ISR) |
| Email | Resend (optional) |
| Tests | Vitest (pure modules + a few jsdom component tests) |
| Infra | Docker multi-stage image, Traefik v3 (TLS), GitHub Actions deploy to a DigitalOcean droplet |

---

## Running locally

```bash
# install dependencies (Node 22, pnpm via corepack)
pnpm install

# start the dev server (http://localhost:5050)
pnpm dev

# lint (eslint + dictionary parity check), tests, production build
pnpm lint
pnpm test
pnpm build && pnpm start

# end to end: headless Chrome against the server started above
pnpm test:e2e
```

> Port `5050` is used because `5000` is taken by the macOS AirPlay Receiver and `3000` was unstable locally. Override with `next dev -p <port>`.

### End-to-end checks

`scripts/e2e-site.mjs` drives headless Chrome over the public site as `pnpm start` serves it: it opens each page, scrolls with real wheel input and reports every assertion. Today it walks the CLI version and every project in both locales, checks that the theme is in place before the first paint, covers the site's top, search, languages and the way from one page to another, and checks that the CLI version keeps its palette and font across a language switch; the full list it has to cover by the end of the rebranding is in [`docs/design/verificacoes.md`](./docs/design/verificacoes.md), and each `rebrand-*` change adds its own cases to `CASES`.

- `--width 390 --height 844` for the narrow viewport, `--only busca` for some of the cases, `--verbose` to list what passed, `--json` for the raw result.
- `--holo` runs the cases of the hologram reference (`/[lang]/holo`) instead, an internal page that production does not have: build with `HOLO_REFERENCE=1 pnpm build`, or use `pnpm dev`. `--shots <folder>` also saves its captures in the three themes, at 1x and 2x.
- `E2E_BASE` points it at another address, `CHROME_PATH` at another Chrome (the default is the macOS path), `CDP_PORT` at another debugging port.
- It exits 0 when everything passed, 1 when an assertion failed and 2 when nothing could be measured (server down, Chrome missing, no case matched).

It needs a browser with a GPU, so it is not part of the pull request checks (`.github/workflows/pr.yml`: lint, tests, build without a database, OpenSpec validation). Run it locally.

### Environment variables

| Variable | Purpose |
|---|---|
| `OPENAI_API_KEY` | Optional. Enables the real assistant behind `ask` (and the admin generator). Without it, `ask` streams a few canned demo replies. |
| `OPENAI_MODEL` | Optional. Chat model, defaults to `gpt-4o-mini`. |
| `OPENAI_EMBEDDING_MODEL` | Optional. Embedding model for the knowledge base, defaults to `text-embedding-3-small`. |
| `OPENAI_GENERATOR_MODEL` | Optional. Model for the CV / cover-letter generator in the admin; falls back to `OPENAI_MODEL`. |
| `NEXT_PUBLIC_TERMINAL_ASK_FALLBACK` | Optional, default `false`. When `true`, unknown input with three or more words (not starting with `/`) is forwarded to `ask` after a notice. Public: inlined at build time, so rebuild after changing it. |
| `CHAT_RATE_MAX` / `CHAT_RATE_WINDOW_MS` / `CHAT_DAILY_MAX` | Optional. Assistant limits: messages per visitor per window (10 / 1 h) and per day site-wide (300). |
| `CHAT_IP_SALT` | **Recommended in production**, min. 16 chars (`openssl rand -base64 32`). Secret salt of the HMAC that pseudonymises the chat visitor's IP — the raw IP is never stored. **Missing: the app still starts**, logs one warning and uses a random per-process salt, so hashes stop being stable across restarts and workers: the per-visitor limit resets on every deploy and the admin stops grouping a visitor's sessions. `CHAT_DAILY_MAX` (site-wide) still holds the spend. |
| `TRUSTED_PROXY_HOPS` | Optional, default `1`, minimum `1`. How many trusted proxies sit in front of the app. The client IP behind every per-IP limit (login throttle, `/api/mcp`) is read from the **last** trusted `X-Forwarded-For` hop, never the leftmost one the client writes. Missing: `1`, correct for the current stack (Traefik only). Put a CDN/WAF in front and this must become `2` in the same commit, or those limits become bypassable again. |
| `LOGIN_TRUSTED_PROXY_HOPS` | Optional. Overrides `TRUSTED_PROXY_HOPS` for the login throttle only. Missing (or invalid): falls back to `TRUSTED_PROXY_HOPS`, then to `1`. |
| `RESEND_API_KEY` | Optional. When set, `mail` sends real emails. Without it, the payload is logged server-side and the success line is still shown. |
| `GHOST_URL` / `GHOST_CONTENT_API_KEY` | Optional. Ghost instance for `writing` and `/blog`. Without them, mock posts are served. |
| `DATABASE_URL` | Postgres (with pgvector) connection string. Required for the admin, the knowledge base and DB-backed rate limiting; every public read path falls back to static content when it is missing. |
| `AUTH_SECRET` | Required for the admin. Generate with `openssl rand -base64 32`. |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Read by `prisma/seed.ts` (`pnpm db:seed`) to create the admin user. |
| `UPLOAD_DIR` | Optional. Where admin uploads are written; the Docker image sets `/data/uploads`. |

Copy `.env.example` to `.env.local` and fill in only what you need. `.env.local` is gitignored; `.env.example` documents everything the app reads at runtime.

### Database, seed and knowledge base

```bash
pnpm db:up        # local pgvector container on port 5433 (or point DATABASE_URL at your own Postgres)
pnpm db:migrate   # prisma migrate dev
pnpm db:seed      # admin user + starter projects
pnpm db:ingest    # embed knowledge/**/*.md into pgvector (needs OPENAI_API_KEY)
pnpm db:studio    # Prisma Studio

pnpm db:sync-projects       # create the projects missing from the database; never touches text
pnpm db:fill-project-text   # copy the seed's text into empty columns, once per database; never overwrites
```

**The database is the source of the projects' text**, in Portuguese and English, and `/admin/projects` is where it is edited. `lib/projects.ts` and the dictionaries are the **seed**: they complete the database once, give new projects their text and are what the site shows without one, so fixing a project's copy in a dictionary does not change a site that has a database ([ADR 0003](./docs/adr/0003-banco-como-fonte-do-portfolio.md), [`DEPLOY.md` §7](./DEPLOY.md#7-project-text)).

Tests that need a real Postgres run when `TEST_DATABASE_URL` is set (for the container above, `postgresql://maarkn:maarkn@localhost:5433/maarkn_website`); they create and drop a database of their own. Without it, they are skipped.

`knowledge/` holds the CV and project dossiers the assistant answers from; only its README is versioned (see [`knowledge/README.md`](./knowledge/README.md)).

### Deploying

The production stack (Docker image, Traefik, Postgres, GitHub Actions → droplet) is documented in [`DEPLOY.md`](./DEPLOY.md).

---

## Project structure

```
src/
├── app/
│   ├── globals.css                 # Dracula tokens (soft/classic), fonts, base styles
│   ├── fonts.ts · fonts/           # Cascadia Code + DaddyTimeMono (self-hosted, OFL)
│   ├── site.css · site-fonts.ts    # site themes (dusk/light/dracula), Hubot Sans + Mona Sans
│   ├── manifest.ts · robots.ts · sitemap.ts
│   ├── _actions/                   # server actions: contact, auth, admin CRUD, generator
│   ├── api/chat/route.ts           # streaming assistant (RAG + rate limit + mock fallback)
│   ├── api/admin/upload/route.ts   # cover uploads
│   ├── admin/                      # the backoffice (no [lang]): 18 routes + admin.css, the scoped shadcn token values
│   └── [lang]/
│       ├── layout.tsx              # html, fonts, ThemeProvider, metadata, JSON-LD
│       ├── (terminal)/terminal/    # the CLI version: loads TerminalData, renders MOTD + whoami on the server
│       ├── (site)/                 # top, foot and menu of every page; page.tsx is the home
│       ├── (site)/(pages)/         # inner routes with the terminal chrome
│       │   ├── projects/ · career/ · blog/ · links/
│       │   └── */opengraph-image.tsx
│       ├── (dev)/holo/             # internal hologram reference (*.dev.tsx, never in production)
│       ├── search.json/route.ts    # index of the site's search
│       └── chat/route.ts           # 308 → /[lang]?cmd=ask
├── components/
│   ├── terminal/
│   │   ├── terminal-app.tsx        # registers content + mail + ask + nav commands, mounts the shell
│   │   ├── terminal-shell.tsx      # bar + menu + screen + prompt + boot overlay
│   │   ├── use-terminal.ts         # React adapter: lines, history, autocomplete, shortcuts, session
│   │   ├── boot-overlay.tsx · status-bar.tsx · command-menu.tsx · screen.tsx · prompt.tsx
│   │   ├── output.tsx · line.tsx · primitives.tsx · markdown.tsx · motd.tsx · initial-output.tsx
│   │   ├── page-chrome.tsx · page-footer.tsx · route-chrome.ts · route-focus.ts
│   │   └── terminal.module.css · page.module.css · prose.css
│   ├── theme-provider.tsx          # CLI version: palette + font state
│   ├── site-theme.tsx              # site: theme state (the boot script of both is lib/theme-boot.ts)
│   ├── site/                       # the site's chrome (top, search, foot, language, page change), see AGENTS.md
│   ├── holo/                       # the hologram primitives (frame, button, card, dialog, …), see AGENTS.md
│   ├── admin/                      # the backoffice: shell (menu, search, account), listings, forms, dialogs, kanban
│   └── ui/                         # shadcn primitives — imported only from /admin (see check-admin-utilities)
├── lib/
│   ├── terminal/
│   │   ├── types.ts · registry.ts · parse.ts · complete.ts · history.ts · run.ts
│   │   ├── content-commands.tsx    # whoami … neofetch
│   │   ├── system-commands.tsx     # help, clear, theme, font, history, jokes
│   │   ├── nav-commands.tsx        # cd, pwd, lang
│   │   ├── ask-command.tsx · mail-command.tsx
│   │   ├── data.ts                 # assembles TerminalData on the server
│   │   ├── deeplink.ts · session.ts · anchors.ts · locale.ts · files.ts · listings.tsx · rich.tsx
│   ├── projects-repo.ts · project-text.ts · project-seed.ts · project-fill.ts · projects.ts · timeline.ts · toolkit.ts · site.ts · ghost.ts
│   ├── chat-client.ts · chat-system-prompt.ts · chat-log.ts · rag.ts · embeddings.ts · rate-limit.ts
│   ├── contact-schema.ts · seo.ts · og.tsx · db.ts · auth.ts · uploads.ts
├── dictionaries/en.json · pt-BR.json
├── i18n/config.ts
└── proxy.ts                        # locale routing (Next 16's middleware)
.claude-plugin/marketplace.json     # the repository as a Claude Code marketplace
plugins/maarkn-dev/                 # the plugin: agent skills over the MCP server (see its README)
prisma/                             # schema, migrations, seed
scripts/                            # check-dictionaries, check-admin-utilities, check-admin-colors, check-contrast (lint), ingest-knowledge,
                                    # sync-projects, fill-project-text, align-english-text, check-commands-doc,
                                    # a11y-admin-axe, e2e-site
knowledge/                          # CV + project dossiers for the assistant (gitignored)
```

---

## Conventions

- Commits follow [Conventional Commits](https://www.conventionalcommits.org).
- Command and file names in the terminal stay in English in both languages; only descriptions and messages are translated, and `pnpm lint` fails when the two dictionaries drift.
- No `innerHTML`: every output line is a React node, and everything a visitor types is displayed literally.
- Content lives in the database (projects), `lib/` and the dictionaries; `lib/terminal` only formats it.
- Animations respect `prefers-reduced-motion` on both surfaces, and the admin's are checked against a negative control (`node scripts/a11y-admin-axe.mjs --motion` / `--motion no-preference`).
- The shadcn token vocabulary is admin-only, and the backoffice only uses the colours of the theme; `pnpm lint` fails otherwise.

---

## License

Source code is released under the MIT License. The personal copy, the CV and the knowledge base are © Marco Filho — please do not reuse them without permission. Fonts: Cascadia Code, DaddyTimeMono, Hubot Sans and Mona Sans (OFL 1.1), licenses next to the files in `src/app/fonts/`. Technology logos: from [LogoForge](https://github.com/terravidhal/logoforge), drawn by [Simple Icons](https://github.com/simple-icons/simple-icons) and [gilbarbara/logos](https://github.com/gilbarbara/logos) (CC0 1.0); the origin and licence of each file are in `src/components/tech/logos/sources.json`. The marks belong to their owners and only name the technology; no endorsement is implied.

---

Built with care by [Marco Filho · @maarkn](https://linkedin.com/in/maarkn).
