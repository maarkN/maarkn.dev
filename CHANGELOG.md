# Changelog

All notable changes to maarkn.dev. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [Semantic Versioning](https://semver.org/) for the site as a product (the `package.json` version is not bumped).

## [Unreleased] — production on GKE

On 2026-12-23 the DigitalOcean droplet that ran everything (Docker Compose, a shared Traefik, the self-hosted runner that built the images and kept the pre-deploy dumps) was powered off, and the site answered 522 until production moved, the same day, to Kubernetes on Google Cloud, with the data of that morning's backup. Decision in [ADR 0007](./docs/adr/0007-producao-no-gke.md); planned as `openspec/changes/infra-04-gke-deploy`. The app itself did not change.

### Changed

- Production runs on GKE Autopilot in us-east1: one app pod with the Cloud SQL Auth Proxy as a native sidecar (Workload Identity, no key file), two cloudflared pods, and one disk for the uploads and the Claude Remote OTA updates, with a daily snapshot.
- The database is Cloud SQL for PostgreSQL 17 with pgvector 0.8.7: daily backups, point-in-time recovery for 7 days, deletion protection, connections only through the proxy.
- Visitors reach the app only through Cloudflare and a Cloudflare Tunnel: no load balancer, no public IP, no inbound port, and a NetworkPolicy that lets only cloudflared reach the app. The apex is a proxied CNAME to the tunnel.
- `deploy.yml` builds the images on GitHub's runners, pushes them to Artifact Registry by commit, takes an on-demand Cloud SQL backup (in place of the `pg_dump` on the droplet), runs the migrations as a Job and rolls out the manifests of `deploy/k8s/`, rendered by `deploy/k8s/render.sh`. It reaches Google Cloud through Workload Identity Federation, which accepts only `deploy.yml` on `main` of this repository; the account's values are variables of the GitHub environment Production.
- `DEPLOY.md` describes production as it is, with the ordered recipe that recreates it in another Google Cloud project, the restore of a dump into Cloud SQL, operations, backups and the way back; a Docker host with `docker-compose.prod.yml` stays as the alternative for forks. `AGENTS.md`, the READMEs, `.env.example`, `knowledge/README.md` and the comments that described the droplet follow.
- The maarkn.dev project's seed copy says where the site runs now.

### Added

- `make k8s-render`, `k8s-status`, `k8s-logs` and `k8s-rollback`.

### Removed

- The self-hosted runner and `scripts/setup-deploy-runner.sh`; the deploy no longer reads `DEPLOY_APP_DIR` or `EC2_APP_DIR`.
- The Claude Remote OTA updates published before the move: they were not in the backup, and publishing again recreates them.

### Security

- The deployer holds no key, and inside the cluster only a Role that an admin applies: no Secret through the API, no `exec`, no `delete`. The namespace enforces Pod Security "restricted", and the workflow's actions are pinned to commits.
- The client IP of every per-IP limit is still the last hop of `X-Forwarded-For`: behind the tunnel it is the visitor's real IP (Cloudflare appends it, cloudflared adds nothing), checked on 2026-12-23, so `TRUSTED_PROXY_HOPS` stays `1`.

## [2.0.0] — terminal — 2026-09-16

The home page became an interactive terminal. Planned and shipped as fifteen spec-driven changes (`openspec/changes/archive/2026-09-15-terminal-*`), one commit each on `main`, `c76266e`…`05fcaeb` plus this documentation pass.

### Added

- Terminal home: boot sequence (once per browser session, skippable, honours `prefers-reduced-motion`, `reboot` replays it), status bar with palette/font/language controls and a clock, command menu with numeric shortcuts, prompt with synthetic cursor.
- Command engine in `src/lib/terminal/`: registry with aliases, whitespace parser, history with `↑`/`↓` mirrored in `sessionStorage`, `Tab` autocomplete (commands, `cat <file>`, `cd <dir>`), `Ctrl+C` / `Ctrl+L`, async commands that append or repaint lines, interactive prompt (`ctx.ask`) commands can take over.
- Content commands `whoami`, `experience`, `skills`, `projects` / `open <n>`, `writing` / `read <n>`, `contact`, `cv`, `ls` / `cat <file>`, `neofetch`, formatting data from the same sources as the inner pages (`TerminalData` assembled on the server).
- `ask <question>`: the RAG assistant inside the terminal with token streaming, markdown rendered in the terminal typography, per-session conversation context, `ask --new`, `Ctrl+C` abort, friendly rate-limit and failure messages, offline demo replies; optional unknown-input fallback behind `NEXT_PUBLIC_TERMINAL_ASK_FALLBACK`.
- `mail`: the contact form as a prompt conversation with inline validation (shared Zod schema), attempt limit, `Esc`/`Ctrl+C` cancel, answers kept out of the history, one send per minute per tab.
- Navigation: `cd projects|career|blog|links`, `cd ~`, `pwd`, `lang en|pt`; deep-links `/{lang}?cmd=a;b` with sanitisation; session restore (last 10 commands replayed) when returning from an inner page; old `/#about`, `/#projects`, `/#contact` anchors mapped to commands.
- Dracula palettes `soft` (default) and `classic`; monospace fonts Cascadia Code (default, Google Fonts) and DaddyTimeMono (self-hosted, OFL); pre-hydration boot script migrating the old `dark`/`dev`/`light` preferences.
- System and easter-egg commands: `help`, `clear`/`cls`, `history`, `uptime`, `date`, `echo`, `whereami`, `theme`, `font`, `reboot`, `ping`, `git`, `sudo`, `rm`, `exit`/`logout`, `hack`.
- Server-rendered fallback: MOTD, `whoami` output and a sitemap line are in the HTML, so the home works without JavaScript and crawlers see the bio and every link.
- Accessibility (WCAG 2.1 AA): landmarks, skip link to the prompt, single boot announcement, output grouped per command, `Esc` leaves the prompt, `rem` sizing, 44 px touch targets, contrast fixes for `--comment` in both palettes.
- Terminal-style OpenGraph images per route and language; sitemap and `hreflang` tests; new `>_` favicon, manifest and `#282A36` theme colour.
- Vitest with unit tests for the pure modules and jsdom tests for the shell.
- `scripts/check-dictionaries.ts` (dictionary parity, runs in `pnpm lint`) and `scripts/check-commands-doc.ts` (every registered command has a section in `.docs/design/commands.md`).

### Changed

- Inner pages (`/projects`, `/projects/[slug]`, `/career`, `/career/[slug]`, `/blog`, `/blog/[slug]`, `/links`) keep their URLs, content and metadata but render in the terminal chrome: status bar with the path, command-style breadcrumb, 82ch column, `cd ..` back link, monospace prose for Ghost posts.
- `/{lang}/chat` permanently redirects to `/{lang}?cmd=ask`.
- Admin pinned to the `soft` palette with its legacy tokens scoped to `admin.css`; no theme switcher.
- Home JavaScript budget: ~24 kB gzip page-specific (down from ~88 kB), markdown renderer and `zod` loaded on demand, only the default font preloaded.
- Docs: README (en, pt-BR), `AGENTS.md`, `DEPLOY.md`, `.env.example`, PRD v2.0.

### Removed

- The section-based home (Hero, Big Numbers, About, Toolkit, Selected work, Contact, Latest logs) and its components.
- The `light` and `dev` themes (scanlines, marquee, glitch), Konami code overlay, floating chat launcher and `/chat` page.
- Framer Motion, lucide-react from public routes, Inter / Space Grotesk / JetBrains Mono fonts, orphaned photos and boilerplate SVGs.

## [1.9.0] — 2026-07-26

Last release of the section-based site: durable rate limiting and admin usage log for the chat, RAG knowledge base with pgvector, CV generator, job-application tracker, self-hosted Postgres + Traefik stack with GitHub Actions deploy, career detail pages, project galleries, DEV CLI theme and easter eggs. See the git history before `b303418` for details.
