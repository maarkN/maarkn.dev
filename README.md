# maarkn.dev

Personal portfolio site of **Marco Filho**, with a private backoffice and an MCP server: one Next.js 16 app in English and Brazilian Portuguese, running on Kubernetes (GKE) in production.

[![Deploy workflow status](https://github.com/maarkN/maarkn.dev/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/maarkN/maarkn.dev/actions/workflows/deploy.yml)
[![MIT License for the source code](https://img.shields.io/badge/license-MIT-blue)](./LICENSE)
[![Live site: maarkn.dev](https://img.shields.io/badge/site-maarkn.dev-ff5919)](https://maarkn.dev)
[![Next.js version in package.json](https://img.shields.io/github/package-json/dependency-version/maarkN/maarkn.dev/next?logo=nextdotjs&label=Next.js)](./package.json)

[Read this in Portuguese · Leia em português →](./README.pt-BR.md)

[maarkn.dev](https://maarkn.dev) is the digital business card of [@maarkn](https://github.com/maarkn), a senior fullstack engineer and Tech Lead working from Brazil with teams across Europe, the US and LatAm. The home says who I am in ten sections, from a Formula 1 car on the starting grid to a hangar at the contact, with scenes that move as you scroll; the projects, the career, a one-minute summary for whoever screens résumés, notes and links each have a page. The site has one look, **N1**, and an assistant on the radio. The same content also answers as a terminal, the CLI version, and a private backoffice behind it tracks job applications, the week of interviews and the portfolio, also through an MCP server that agents talk to.

![The maarkn.dev home: the opening, with the Formula 1 car on the grid](./docs/media/readme/n1-home.webp)

---

## What's inside

A [Next.js 16](https://nextjs.org) application in TypeScript, styled with CSS tokens and CSS Modules (plus [Tailwind CSS v4](https://tailwindcss.com) in the backoffice), fully internationalized (English and Brazilian Portuguese), running on Kubernetes (GKE Autopilot, Google Cloud) with Postgres on Cloud SQL, behind a Cloudflare Tunnel. The public site and the build work without a database.

### The site

Every page has the same top (the mark, the Resumo, the sections of the home, search, sound, language and "Contact"), foot (the time in Goiânia, the motion switch, the pages and the CLI version) and Rádio button; on a phone the sections go into a menu. The look is N1: a dark ground, paper sections and the orange of the mark, with Anton for titles, Space Grotesk for text and Cascadia Code for labels. The search (`⌘K` / `Ctrl+K`) finds sections, pages, projects, experiences and technologies without caring about accents or case, and sends a sentence it cannot match to the Rádio.

| Route | What it is |
|---|---|
| `/[lang]` | The home, in ten sections: opening, engineering, performance, projects (three apps to try in a phone), Talk+ (an illustrative API reference), how I work, stack, experience, about me and contact |
| `/[lang]/projects` · `/projects/[slug]` | Every public project, with highlights, by category and searchable by name or technology (both kept in the address); the detail has the summary, what it is, the role, deliverables, quick answers, the fact sheet, the gallery and similar projects |
| `/[lang]/career` · `/career/[slug]` | Every experience on a timeline and in a list anchored by slug; one opens in a window with its own address, which opened directly is its page |
| `/[lang]/summary` | The 1-minute summary: role, what I look for, facts, deliveries and the CV. Copies as plain text and prints on one A4 sheet |
| `/[lang]/blog` · `/blog/[slug]` | Notes from Ghost CMS (ISR, 5 min), with the notes kept in the repository when it does not answer |
| `/[lang]/links` | Email, LinkedIn, GitHub, WhatsApp, CV, Instagram and availability, no photo |
| `/[lang]/terminal` | The CLI version |
| `/[lang]/chat` | The home with the Rádio open (a temporary redirect, as are all the redirects of the redesign) |

Addresses from before the redesign still arrive: `/[lang]?cmd=…` opens the CLI version running the same command, `/#about`, `/#projects` and `/#contact` open the home at the section, and the anchors of the old sections land on the ones that replaced them.

| | |
|---|---|
| ![Projects: the three apps in a phone](./docs/media/readme/n1-garage.webp) | ![How I work: the flight from the cockpit](./docs/media/readme/n1-flight.webp) |
| ![The projects page](./docs/media/readme/n1-projects.webp) | ![A project](./docs/media/readme/n1-project.webp) |
| ![The career, year by year](./docs/media/readme/n1-career.webp) | ![The 1-minute summary, in Portuguese](./docs/media/readme/n1-summary-pt-BR.webp) |
| ![The Rádio, on the race engineer's channel](./docs/media/readme/n1-radio.webp) | ![The home on a phone](./docs/media/readme/n1-home-390.webp) |

**The Rádio** is the site's assistant: a window with two channels, the Goiânia tower and the race engineer, which change the voice of the answers and never the facts. Eight topics offer a question; every question goes to the same RAG assistant as the CLI version's `ask`, streamed, and without a model key the Rádio answers with the text prepared for each topic. The visitor's name stays in the page's memory.

**The motion** is an engine of its own, with no library and no WebGL ([ADR 0006](./docs/adr/0006-home-cinematografica-sem-webgl.md)): pure functions turn the scroll into a frame, a scheduler reads and writes once per frame only when something asks, and a frame writes only `transform` and `opacity`. The server's HTML is the final frame of every scene, so the home reads without JavaScript, in print and with reduced motion, which the system or the foot's switch turns on (the switch wins). The phone demos (Remote Harness, Dermagenix, DoctorX) load only when the projects near the screen, in each product's language and with fictional data. The whole is described in [`docs/design/movimento.md`](./docs/design/movimento.md).

### Look, themes and palettes

The site has one look. The backoffice keeps the three themes of the hologram, and the CLI version keeps its own two palettes and two fonts; no choice changes another.

| `dusk` (soft dark) | `light` (soft light) | `dracula` |
|---|---|---|
| ![The backoffice's overview in the dusk theme](./docs/media/admin/overview-dusk.webp) | ![The backoffice's overview in the light theme](./docs/media/admin/overview-light.webp) | ![The backoffice's overview in the dracula theme](./docs/media/admin/overview-dracula.webp) |

The site's colours are the N1 tokens of `src/app/n1.css` and the backoffice's the three themes of `src/app/site.css`, both listed in [`docs/design/fundamentos.md`](./docs/design/fundamentos.md); `pnpm lint` measures every pair of text and background, on the dark ground and on paper, and in the three themes (`scripts/check-contrast.ts`). One inline boot script per surface applies the choice before the first paint, and the browser's bar takes the page colour.

### The CLI version (`/[lang]/terminal`)

![CLI version: boot, help, projects, open 1](./docs/media/terminal-home.gif)

- **Boot sequence**: six lines typed character by character on the first visit of a browser session (3–5 s), skippable with any key or tap, skipped entirely under `prefers-reduced-motion`. `reboot` runs it again.
- **Shell**: tmux-style status bar (`maarkn@dev · title · theme · font · lang · clock`), a command menu with numeric shortcuts (`1`–`6`, `?`, `⌫`), a scrollable screen and a prompt `maarkn@dev:~$` with a synthetic cursor. On phones the menu becomes a horizontal strip at the bottom.
- **Command engine**: case-insensitive resolution with aliases (`about` → `whoami`, `work` → `projects`, `resume` → `cv`…), history with `↑`/`↓`, `Tab` autocomplete (commands, `cat <file>`, `cd <dir>`), `Ctrl+C` / `Ctrl+L`, async commands that can append or repaint lines while running, and an interactive prompt commands can take over to ask questions.
- **Content commands**: `whoami`, `experience`, `skills`, `projects` + `open <n>`, `writing` + `read <n>`, `contact`, `cv`, `ls` / `cat <file>`, `neofetch`. They only *format* what the rest of the site already knows: projects and their text from the repository (Postgres, with the seed as fallback), timeline and toolkit from `lib/`, posts from Ghost (mocked when the CMS is missing). Nothing is duplicated inside the terminal.
- **`ask <question>`**: the site's RAG assistant inside the terminal, streamed token by token, markdown rendered in the terminal's typography, conversation context kept for the session (`ask --new` forgets it), `Ctrl+C` aborts. Backed by `/api/chat` with a per-IP and daily rate limit, an admin log, and canned demo replies when no API key is configured.
- **`mail`**: the contact form as a conversation (name → email → company → message → `send? [Y/n]`), validated inline with the same Zod schema as the server action; one message per minute per tab.
- **Navigation**: `cd projects|career|blog|links`, `cd ~`, `pwd`, `lang en|pt`, and deep-links such as `/en/terminal?cmd=projects` or `/pt-BR/terminal?cmd=whoami;skills`. The screen is rebuilt when you come back from a page of the site, and the bar has the way back to the page you came from.
- **Palettes and fonts**: two Dracula palettes, `soft` (default) and `classic`, and two monospace faces, Cascadia Code (default) and DaddyTimeMono, switchable from the bar or with `theme` / `font`. Applied before the first paint, persisted in `localStorage`. The CLI version never downloads the site's fonts, and the site never downloads DaddyTimeMono.
- **Works without JavaScript**: the server renders the MOTD, the `whoami` output and a sitemap line, so crawlers and no-JS visitors still get the bio and every link.
- **Accessible**: WCAG 2.1 AA, with landmarks, a skip link to the prompt, one boot announcement for screen readers, each command's output grouped as `output of <command>`, 4.5:1 contrast in both palettes and 44 px touch targets.

The CLI version is indexable at its own canonical address and stays out of the sitemap: it says what the pages say.

### Backoffice

`/admin` (no locale prefix) is a NextAuth-protected backoffice of 20 routes, in three themes and in both languages: an overview of the search for a job (what needs me today, response rate, sends and answers per week, how far the applications got), the applications as a list and as a board, the dossier of an application (job, company, interviews, the document sent, why it closed), the week of interviews from Google Calendar, jobs, contacts, the project editor with a live preview in both languages and the review of the drafts agents propose, a CV / cover-letter generator that draws on the knowledge base, MCP API keys and their audit log, the assistant's chat log, and settings. Sign in at `/admin/login`.

| | |
|---|---|
| ![The backoffice's overview of the job search](./docs/media/admin/overview-dusk.webp) | ![The board of applications, in Dracula](./docs/media/admin/r09-board-dracula.webp) |

One shell surrounds every screen: a menu in four groups that collapses to icons, a search (`⌘K` / `Ctrl+K`) over screens, applications and actions, a "Create" button and an account menu with theme and language; on a phone, a bar at the foot of the screen. The theme is chosen in the account menu, and the first visit follows the system. The language starts as the site's and is a cookie of its own, with no prefix in the address; dates follow it and a time zone that can be configured (São Paulo by default). Every colour comes from the tokens of the active theme (`src/app/admin/admin.css`).

Accessibility is held to AA on the private surface too, and measured rather than assumed: `scripts/a11y-admin-axe.mjs` drives headless Chrome over every route and the overlays that only exist after a click (axe-core by default, `--keyboard` for the focus walk, `--motion` for reduced motion, `--width 390`, `--theme`, `--lang`), and `node scripts/e2e-site.mjs --admin` checks the shell. `pnpm lint` fails when a shadcn utility leaks into the public site (`scripts/check-admin-utilities.ts`) or a colour that is not the theme's gets into the backoffice (`scripts/check-admin-colors.ts`).

### Agent skills (Claude Code plugin)

The backoffice is also operated by talking to an agent. `plugins/maarkn-dev` is a Claude Code plugin with thirteen skills (register, update, list and show applications, log an event and attach the PDF sent, schedule interviews and show the week, triage and save jobs, generate a resume, propose and publish drafts of the projects of the site) that only call tools of the MCP server, which checks scopes, limits and audits every call. What an agent writes is born private, and it publishes a project only after the review in the backoffice ([ADR 0005](./docs/adr/0005-agente-publica-so-o-que-foi-revisado.md)). The repository is its marketplace:

```
/plugin marketplace add maarkN/maarkn.dev
/plugin install maarkn-dev@maarkn-dev
```

The plugin reads the address and the key from the environment: `MAARKN_MCP_URL` (`https://<domain>/api/mcp`) and `MAARKN_MCP_KEY`. Setup, the skills and their rules are in [`plugins/maarkn-dev/README.md`](./plugins/maarkn-dev/README.md).

### SEO and performance

- **Identity**: the tab, the home screen and the installed app show the mark of the top (`src/lib/brand.ts`); `scripts/favicons.tsx` writes every icon from it, and a test fails when one drifts. The manifest opens at `/`, where the language is picked, and has a maskable icon. The home's title carries the name and the role in the language of the route.
- **Share cards**: every page has its own card, in N1 (the dark page, the mark, the page's name and its title in Anton capitals) and with the page's words in the language of the address; the CLI version's card is the terminal running `whoami`. Each page declares its own title, description and address for the previews.

  ![The home's card, in Portuguese](./docs/media/readme/n1-share-card-pt-BR.webp)
- **Indexing**: a sitemap with the home, projects, career, summary, notes and links in both languages (no `/chat`, no CLI version), `hreflang` and a canonical address on every public route, JSON-LD for the person and the website in the language of the route, a single `h1` per page.
- **Budget**: the home's own JavaScript stays under 60 kB compressed with the motion engine and every section; the search, the Rádio, the sound, the Resumo window and each phone demo load when opened, the markdown renderer on the first `ask`. A still home asks for no frame. Only the fonts of the first screen are preloaded, and each surface downloads only its own.

---

## Commands of the CLI version

What `help` prints in the CLI version, plus the ones it only mentions under *also try* and the easter eggs it does not mention at all.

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

![The CLI version running neofetch](./docs/media/neofetch.png)

---

## Tech stack

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router, Turbopack, `output: standalone`) on React 19 |
| Language | TypeScript 5 |
| Styling | CSS custom properties (the site's N1 tokens, the backoffice's three themes, two CLI palettes) + CSS Modules; Tailwind CSS v4 and shadcn primitives in the backoffice only |
| Fonts | `next/font/local`, all self-hosted (OFL): Anton, Space Grotesk and Cascadia Code on the site; Hubot Sans, Mona Sans and Cascadia Code in the backoffice; Cascadia Code and DaddyTimeMono in the CLI version |
| Motion | CSS, View Transitions and a scene engine of its own (scroll, `transform` and `opacity`), no library and no WebGL; Web Audio for the sound |
| i18n | Next.js dictionary pattern (`getDictionary`), locale routing in `src/proxy.ts` |
| Data | Postgres + pgvector via Prisma 6 (projects, applications, interviews, knowledge chunks, chat log) |
| Auth | NextAuth (Auth.js v5) with Credentials |
| AI | OpenAI Chat Completions + embeddings (RAG over `knowledge/`), SSE streaming |
| Agents | MCP server at `/api/mcp` with scoped keys, and a Claude Code plugin over it |
| Calendar | Google Calendar API (optional), for the week of interviews |
| Blog | Ghost CMS Content API (headless, ISR) |
| Email | Resend (optional) |
| Tests | Vitest (pure modules and jsdom component tests); end to end over the Chrome DevTools Protocol, with no test framework |
| Infra | Docker multi-stage image on GKE Autopilot (Google Cloud), Cloud SQL for PostgreSQL through the Cloud SQL Auth Proxy, Cloudflare Tunnel, GitHub Actions deploy through Workload Identity Federation; Docker Compose with Traefik v3 for a Docker host |

---

## Running locally

```bash
# install dependencies (Node 22, pnpm via corepack)
pnpm install

# start the dev server (http://localhost:5050)
pnpm dev

# lint (eslint, dictionary parity, admin guards, contrast, logos), tests, production build
pnpm lint
pnpm test
pnpm build && pnpm start

# end to end: headless Chrome against the server started above
pnpm test:e2e
```

> Port `5050` is used because `5000` is taken by the macOS AirPlay Receiver and `3000` was unstable locally. Override with `next dev -p <port>`.

### End-to-end checks

`scripts/e2e-site.mjs` drives headless Chrome over the site as `pnpm start` serves it: it opens each page, scrolls with real wheel input, uses the keyboard, emulates reduced motion, a light system and a blocked storage, and reports every assertion. What it has to cover is listed, numbered, in [`docs/design/verificacoes.md`](./docs/design/verificacoes.md); the cases live next to it, one file per area (`e2e-n1.mjs` and `e2e-n1-*.mjs` for the home, the Rádio and the inner pages, `e2e-chrome.mjs`, `e2e-projects.mjs`, `e2e-pages.mjs`, `e2e-tech.mjs`, `e2e-seo.mjs`…).

- `--width 390 --height 844` for the narrow viewport, `--only <name>` for some of the cases (`n1:`, `garagem:`, `n1-rádio:`, `indexação:`…), `--verbose` to list what passed, `--json` for the raw result.
- `--admin` runs the backoffice's cases (it needs Postgres, `ADMIN_EMAIL` and `ADMIN_PASSWORD`); `--projects-db` adds the gallery, with the fixtures of `scripts/e2e-projects-fixtures.mjs`.
- `--holo` runs the cases of the hologram reference (`/[lang]/holo`), an internal page that production does not have, like the N1 reference (`/[lang]/n1`): build with `HOLO_REFERENCE=1 pnpm build`, or use `pnpm dev`.
- `E2E_BASE` points it at another address, `CHROME_PATH` at another Chrome (the default is the macOS path), `CDP_PORT` at another debugging port.
- Against production, only the cases that read: `--only indexação:`, `--only identidade:`, `--only endereços:`. The contact case never sends a message (its send goes with the bots' trap filled), and the Rádio's cases answer `/api/chat` themselves.
- It exits 0 when everything passed, 1 when an assertion failed and 2 when nothing could be measured.

`scripts/lighthouse.mjs` runs Lighthouse on the phone profile, the median of three runs, on the home, the projects, a project and the career, and checks the home against `site-seo-performance`: against `localhost` in both throttling modes (the simulated one records the score without a limit, since it inflates the LCP there), against any other address in the default one, with every limit. Same `E2E_BASE`, `CHROME_PATH` and `CDP_PORT`; `--out <folder>` keeps the reports.

It needs a browser with a GPU, so it is not part of the pull request checks (`.github/workflows/pr.yml`: lint, tests, build without a database, OpenSpec validation). Run it locally.

### Environment variables

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Postgres (with pgvector) connection string. Required for the admin, the knowledge base and DB-backed rate limiting; every public read path falls back to static content when it is missing. |
| `AUTH_SECRET` | Required for the admin. Generate with `openssl rand -base64 32`. |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Read by `prisma/seed.ts` (`pnpm db:seed`) to create the admin user. |
| `OPENAI_API_KEY` | Optional. Enables the real assistant (and the admin generator). Without it, the assistant streams a few canned demo replies. |
| `OPENAI_MODEL` / `OPENAI_EMBEDDING_MODEL` / `OPENAI_GENERATOR_MODEL` | Optional. Chat model (`gpt-4o-mini`), embedding model (`text-embedding-3-small`) and the generator's model (falls back to `OPENAI_MODEL`). |
| `CHAT_RATE_MAX` / `CHAT_RATE_WINDOW_MS` / `CHAT_DAILY_MAX` | Optional. Assistant limits: messages per visitor per window (10 / 1 h) and per day site-wide (300). |
| `CHAT_IP_SALT` | **Recommended in production**, min. 16 chars. Secret salt of the HMAC that pseudonymises the chat visitor's IP; the raw IP is never stored. Missing, the app starts with a random per-process salt and a warning ([`DEPLOY.md` §2](./DEPLOY.md#2-production-environment)). |
| `TRUSTED_PROXY_HOPS` / `LOGIN_TRUSTED_PROXY_HOPS` | Optional, default `1`. How many trusted proxies sit in front of the app; the client IP of every per-IP limit is read from that hop of `X-Forwarded-For`. |
| `NEXT_PUBLIC_TERMINAL_ASK_FALLBACK` | Optional, default `false`. When `true`, unknown input with three or more words in the CLI version is forwarded to `ask`. Inlined at build time. |
| `RESEND_API_KEY` | Optional. When set, the contact form sends real emails; without it, the payload is logged server-side. |
| `GHOST_URL` / `GHOST_CONTENT_API_KEY` | Optional. Ghost instance for the notes. Without them, the notes kept in the repository are served. |
| `GOOGLE_CALENDAR_*` | Optional. The week of interviews in the backoffice ([`DEPLOY.md` §10](./DEPLOY.md#10-google-calendar-optional)). |
| `MCP_KEY_PEPPER` / `MCP_*` | `MCP_KEY_PEPPER` (min. 32 chars) is required: without it `/api/mcp` refuses every call and the backoffice cannot create an API key. The other `MCP_*` are optional: its limits and the browser origins it allows (`.env.example`). |
| `CLAUDE_REMOTE_UPDATES_TOKEN` / `CLAUDE_REMOTE_UPDATES_DEV_TOKEN` | Optional. The tokens that let a client publish the OTA updates of the Claude Remote app (Expo Updates protocol), served under `/api/claude-remote/updates/`; the second publishes only to the `development` channel. `CLAUDE_REMOTE_UPDATES_DIR` moves where they are kept. |
| `UPLOAD_DIR` | Optional. Where admin uploads are written; the Docker image sets `/data/uploads`. |
| `HOLO_REFERENCE` | Build only, never in production: `1` builds the internal references of the hologram (`/[lang]/holo`) and of N1 (`/[lang]/n1`). |

Copy `.env.example` to `.env.local` and fill in only what you need. `.env.local` is gitignored. `.env.example` explains most of these, with the settings the table leaves out (the `LOGIN_RATE_*` limits of the sign-in, `KNOWLEDGE_PUBLIC_SOURCES` for the knowledge files the public assistant may read, and `GENERATOR_OWN_CONTACTS` for the owner's contacts the generator may write); [`DEPLOY.md` §2](./DEPLOY.md#2-production-environment) lists what production sets.

### Database, seed and knowledge base

```bash
pnpm db:up        # local pgvector container on port 5433 (or point DATABASE_URL at your own Postgres)
pnpm db:migrate   # prisma migrate dev
pnpm db:seed      # admin user + starter projects
pnpm db:seed:demo # fictitious applications, jobs and contacts, to see the backoffice full
pnpm db:ingest    # embed knowledge/**/*.md into pgvector (needs OPENAI_API_KEY)
pnpm db:studio    # Prisma Studio

pnpm db:sync-projects       # create the projects missing from the database; never touches text
pnpm db:fill-project-text   # copy the seed's text into empty columns, once per database; never overwrites
```

**The database is the source of the projects' text**, in Portuguese and English, and `/admin/projects` is where it is edited. `lib/projects.ts` and the dictionaries are the **seed**: they complete the database once, give new projects their text and are what the site shows without one, so fixing a project's copy in a dictionary does not change a site that has a database ([ADR 0003](./docs/adr/0003-banco-como-fonte-do-portfolio.md), [`DEPLOY.md` §7](./DEPLOY.md#7-project-text)).

Tests that need a real Postgres run when `TEST_DATABASE_URL` is set (for the container above, `postgresql://maarkn:maarkn@localhost:5433/maarkn_website`); they create and drop a database of their own. Without it, they are skipped.

`knowledge/` holds the CV and project dossiers the assistant answers from; only its README is versioned (see [`knowledge/README.md`](./knowledge/README.md)).

### Production and deploy

Production runs the app's Docker image on GKE Autopilot (Google Cloud), with the database on Cloud SQL for PostgreSQL with pgvector, reached through the Cloud SQL Auth Proxy beside the app. The only way to the site is a Cloudflare Tunnel: the site has no load balancer and no public IP ([ADR 0007](./docs/adr/0007-producao-no-gke.md)). A push to `main` runs [`deploy.yml`](./.github/workflows/deploy.yml) on GitHub's runners: lint and build, the images to Artifact Registry, a Cloud SQL backup, the migrations in a Kubernetes Job, the app, the tunnel and the network policies of [`deploy/k8s/`](./deploy/k8s) and a request through Cloudflare. It signs in to Google Cloud through Workload Identity Federation, with no stored key.

[`DEPLOY.md`](./DEPLOY.md) has the recipe that recreates production in another Google Cloud project, the backups and the way back, and a Docker host as the alternative.

---

## Forking

The code is yours to reuse (MIT); what is about me is not. To make the site your own:

| What | Where |
|---|---|
| **Name, domain and links** | `src/lib/site.ts` (name, nick, domain, email, social links, the CV's address) and `src/lib/seo.ts` (`SITE_URL`, `SITE_NAME`, `AUTHOR`, keywords and `sameAs`) |
| **Brand** | `MARK` in `src/lib/brand.ts` is the mark of the top, the share cards and the icons; after changing it, run `pnpm exec tsx scripts/favicons.tsx` to write `public/favicon/` and `src/app/favicon.ico` (`pnpm test` fails until you do). The repository's social preview, `docs/media/social-preview.png`, shows the mark, the name and the domain: after changing one of them, run `pnpm exec tsx scripts/social-preview.tsx` and upload the file again in Settings → General → Social preview (no test checks it). The colours TypeScript paints with (the browser's bar, the cards) are `N1_COLORS` in `src/lib/n1/colors.ts` |
| **Copy** | `src/dictionaries/en.json` and `pt-BR.json`: every visible string of the site, the CLI version and the backoffice, the title and description of each page (`site.meta`) and the search's extra terms. `pnpm lint` fails when the two drift apart |
| **Projects** | The seed in `src/lib/projects.ts` and the dictionaries; once there is a database, `/admin/projects` (`pnpm db:seed` creates them) |
| **Career and toolkit** | `src/lib/timeline.ts` and `src/lib/toolkit.ts`, with their text in the dictionaries |
| **CV** | `public/cv/`, and `cvPath` in `src/lib/site.ts` |
| **Assistant** | `knowledge/` (not versioned) and the prompt in `src/lib/chat-system-prompt.ts`; then `pnpm db:ingest` |
| **Look and themes** | The site's N1 tokens in `src/app/n1.css` and the backoffice's three themes in `src/app/site.css`, both mirrored in [`docs/design/fundamentos.md`](./docs/design/fundamentos.md) (a test compares the N1 tables with the stylesheet); `pnpm lint` measures the contrast of each pair. The images of the scenes and the photograph of About me are `src/assets/n1/`, written by `scripts/n1-images.ts` from your originals |
| **Domain and deploy** | Your own Google Cloud project, tunnel and GitHub variables, by [`DEPLOY.md` §3](./DEPLOY.md#3-from-zero-in-a-new-google-cloud-project) (the federation's condition names the repository: name yours), or a Docker host ([`DEPLOY.md`](./DEPLOY.md#self-hosting-on-a-docker-host)) |
| **Variables** | `.env.example` and the [table above](#environment-variables), which says which are optional; production's are in [`DEPLOY.md` §2](./DEPLOY.md#2-production-environment) |

**What you cannot reuse:** the personal content, that is, the copy about me in the dictionaries and in `src/lib/`, the CV, the knowledge base, my photograph (`src/assets/n1/pilot-*`) and the screenshots in `docs/`; the name and the mark "maarkn" / "maarkn.dev"; and anything that would present your site as mine. The fonts (OFL 1.1) and the technology logos (CC0 1.0, marks of their owners) keep their own licences, next to the files. `deploy.yml` needs the variables of the repository's Production environment, and Google accepts it only from this repository: a fork deploys nothing until it builds a production of its own.

---

## Project structure

```
src/
├── app/
│   ├── n1.css · n1-fonts.ts        # the site's N1 tokens, Anton + Space Grotesk
│   ├── site.css · site-fonts.ts    # the backoffice's three themes, Hubot Sans + Mona Sans
│   ├── globals.css · fonts.ts      # the CLI version's palettes (soft/classic) and fonts
│   ├── fonts/                      # every face, self-hosted, with its licence
│   ├── manifest.ts · robots.ts · sitemap.ts · favicon.ico
│   ├── _actions/                   # server actions: contact, auth, admin CRUD, generator
│   ├── api/                        # chat (streaming assistant), mcp, auth, backoffice uploads, Google Calendar callback, Claude Remote updates
│   ├── admin/                      # the backoffice (no [lang]): 20 routes, see its AGENTS.md
│   └── [lang]/
│       ├── layout.tsx              # html, fonts, the boot script, metadata, JSON-LD
│       ├── opengraph-image.tsx     # the home's share card (each page has its own)
│       ├── (site)/                 # the chrome of every page; page.tsx is the home
│       │   └── projects/ · career/ · summary/ · blog/ · links/
│       ├── (terminal)/terminal/    # the CLI version
│       ├── (dev)/holo/ · (dev)/n1/ # internal references (*.dev.tsx, never in production)
│       ├── search.json/route.ts    # index of the site's search
│       └── chat/route.ts           # → /[lang]?ask
├── assets/n1/                      # the images of the scenes, AVIF and WebP by width
├── components/
│   ├── n1/                         # the site: kit, chrome, motion, the home's sections, phone and demos, Rádio, sound, inner pages
│   ├── site/                       # the page passage and the arrival at a section, shared by the chrome
│   ├── holo/                       # the hologram primitives of the backoffice
│   ├── tech/                       # technology logos (one sprite)
│   ├── terminal/                   # the CLI version's shell, see src/lib/terminal/AGENTS.md
│   ├── admin/ · ui/                # the backoffice and its shadcn primitives (admin only)
│   └── site-theme.tsx · theme-provider.tsx
├── lib/
│   ├── brand.ts · seo.ts · og.tsx · og-route.ts   # identity, metadata, share cards
│   ├── n1/                         # the site's pure logic: motion, scenes, phone, Rádio, tokens, images
│   ├── frame/                      # the hologram's geometry
│   ├── site/ · terminal/ · admin/  # each surface's pure logic
│   ├── mcp/ · google-calendar/     # the MCP tools, the calendar
│   └── projects-repo.ts · timeline.ts · toolkit.ts · site.ts · ghost.ts · rag.ts · …
├── dictionaries/en.json · pt-BR.json
├── i18n/config.ts
└── proxy.ts                        # locale routing and the old `?cmd=` addresses
docs/                               # ADRs, the design of the site and the backoffice, the media of this README
deploy/k8s/                         # the production manifests (GKE), see DEPLOY.md
openspec/                           # specs and changes (spec-driven)
plugins/maarkn-dev/                 # the Claude Code plugin over the MCP server
prisma/ · scripts/ · knowledge/
```

---

## Conventions

- Behaviour changes go through [OpenSpec](./openspec): a proposal, specs, design and tasks, validated with `openspec validate --all --strict`. The words of the domain are in [`GLOSSARY.md`](./GLOSSARY.md) and the decisions in [`docs/adr/`](./docs/adr).
- Commits follow [Conventional Commits](https://www.conventionalcommits.org).
- Every visible string comes from the dictionaries, in both languages; command and file names in the CLI version stay in English in both. The phone demos are the exception: their text is in the code, in the product's language, with fictional data.
- No `innerHTML`: every line of the terminal is a React node, and everything a visitor types is displayed literally.
- Animations respect reduced motion on every surface: on the site through `data-motion` on `<html>` (the system, or the foot's switch, which wins), in the backoffice and the CLI version through `prefers-reduced-motion`.
- The shadcn token vocabulary is admin-only, and the backoffice only uses the colours of the theme; `pnpm lint` fails otherwise.

---

## License

The source code is released under the [MIT License](./LICENSE), and only the source code. The personal copy, the CV, the knowledge base, the photograph, the screenshots and the name and mark "maarkn" are © Marco Filho; please do not reuse them without permission ([`NOTICE.md`](./NOTICE.md) lists them and where they live). Fonts: Anton, Cascadia Code, DaddyTimeMono, Hubot Sans, Mona Sans and Space Grotesk (OFL 1.1), licences next to the files in `src/app/fonts/`. Technology logos: from [LogoForge](https://github.com/terravidhal/logoforge), drawn by [Simple Icons](https://github.com/simple-icons/simple-icons) and [gilbarbara/logos](https://github.com/gilbarbara/logos) (CC0 1.0); the origin and licence of each file are in `src/components/tech/logos/sources.json`. The marks belong to their owners and only name the technology; no endorsement is implied.

---

Built with care by [Marco Filho · @maarkn](https://linkedin.com/in/maarkn).
