# Deploying maarkn.dev (self-host)

Production stack: **Next.js (standalone) + Postgres/pgvector + Traefik v3.6 (TLS)**,
via `docker-compose.prod.yml`. The Next app lives in `app/` (the git repo root);
run everything from there.

Network topology: Traefik and the app share the public `web` network; the app and
Postgres share a private `internal` network (`internal: true`), so the database is
never reachable from Traefik or the public entrypoints.

## 1. Server prerequisites
- A VPS / EC2 with **Docker + Docker Compose v2**.
- DNS **A record**: `maarkn.dev` → server public IP. Ports **80** and **443** open
  (80 is required even with TLS — it serves the HTTP→HTTPS redirect).
- If the instance has **< 2 GB RAM**, add swap before building on-box (`next build`
  is memory-hungry): see [§8](#8-ci-cd-github-actions).

## 2. Production `.env`
Create `app/.env` (next to `docker-compose.prod.yml`):

```dotenv
# --- database ---
POSTGRES_USER=maarkn
POSTGRES_PASSWORD=<strong-random-password>
POSTGRES_DB=maarkn
DATABASE_URL=postgresql://maarkn:<strong-random-password>@postgres:5432/maarkn?schema=public

# --- domain / TLS ---
APP_DOMAIN=maarkn.dev
ACME_EMAIL=you@example.com
# Cloudflare API token for the DNS-01 challenge (Zone > DNS > Edit + Zone > Zone > Read
# on the zones served here, limited to this server's IP)
CF_DNS_API_TOKEN=<token>

# --- auth / admin (first login) ---
AUTH_SECRET=<openssl rand -base64 32>
ADMIN_EMAIL=you@maarkn.dev
ADMIN_PASSWORD=<strong-admin-password>

# --- AI (the terminal's `ask` command + résumé/job generator) ---
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o-mini
OPENAI_EMBEDDING_MODEL=text-embedding-3-small
# OPENAI_GENERATOR_MODEL=gpt-4o   # optional: nicer generator output
# CHAT_RATE_MAX=10                # optional: `ask` messages per visitor per window
# CHAT_RATE_WINDOW_MS=3600000     # optional: that window (1 h)
# CHAT_DAILY_MAX=300              # optional: `ask` messages per day, site-wide
CHAT_IP_SALT=<openssl rand -base64 32>   # strongly recommended: see the note below

# --- client IP behind the proxy (the key of every per-IP limit) ---
# TRUSTED_PROXY_HOPS=1            # optional: trusted proxies in front (default 1)
# LOGIN_TRUSTED_PROXY_HOPS=1      # optional: login-only override of the line above

# --- terminal (build-time; see the note below) ---
NEXT_PUBLIC_TERMINAL_ASK_FALLBACK=false

# --- optional: Google Calendar in the backoffice (see §10) ---
# GOOGLE_CALENDAR_CLIENT_ID=<id>.apps.googleusercontent.com
# GOOGLE_CALENDAR_CLIENT_SECRET=<secret>
# GOOGLE_CALENDAR_TOKEN_KEY=<openssl rand -base64 32>
# GOOGLE_CALENDAR_REDIRECT_URI=https://maarkn.dev/api/admin/google-calendar/callback

# --- optional ---
# CLAUDE_REMOTE_UPDATES_TOKEN=<openssl rand -base64 32>      # publishes Claude Remote OTA updates to any channel
# CLAUDE_REMOTE_UPDATES_DEV_TOKEN=<openssl rand -base64 32>  # only the `development` channel (kept in GitHub Actions)
RESEND_API_KEY=
GHOST_URL=
GHOST_CONTENT_API_KEY=
```

`NEXT_PUBLIC_TERMINAL_ASK_FALLBACK` (`true` forwards unknown terminal input with
three or more words to the AI assistant) is a **build-time** value: Next inlines
`NEXT_PUBLIC_*` into the client bundle, and `.env` is not part of the Docker build
context. `docker-compose.prod.yml` forwards it to the image as a build arg, so it
takes effect on the next `up --build`, not on a restart. Leave it `false` unless
you want typos to spend the assistant's quota.

Generate `AUTH_SECRET` with `openssl rand -base64 32`. Use the **same** password in
`POSTGRES_PASSWORD` and inside `DATABASE_URL`.

`CHAT_IP_SALT` (min. 16 chars) is the salt of the HMAC that pseudonymises the chat
visitor's IP — the raw IP is never written to the database. **Leaving it out does
not fail the deploy**, and that is the point to watch: the app logs a single
warning and falls back to a random per-process salt, so the hashes stop being
comparable across restarts and across workers. The per-visitor limit
(`CHAT_RATE_MAX`) then resets on every restart and every `up --build`, each worker
counts its own, and `/admin` stops grouping one visitor's sessions; only
`CHAT_DAILY_MAX`, which does not depend on the hash, still caps the spend. Set it
once and keep it — rotating it re-pseudonymises everyone (old rows stop matching
new ones), which is also the emergency move if the salt leaks.

`TRUSTED_PROXY_HOPS` is a property of **this topology**, not of the code. Every
per-IP limit (the login throttle, the pre-auth 60/min on `/api/mcp`) keys on the
IP taken from the *last* trusted `X-Forwarded-For` hop; the leftmost element is
written by the client, and using it would give an attacker a fresh bucket per
request. With the stack above there is exactly one trusted hop (Traefik, the only
thing that can reach the app container — it does not publish a port), so the
default `1` is correct and the variable can stay unset. If you ever put a
CDN/WAF in front of Traefik, raise it to `2` **in the same change**, or those
limits quietly stop limiting. `LOGIN_TRUSTED_PROXY_HOPS` overrides it for the
login path only and falls back to `TRUSTED_PROXY_HOPS`, then to `1`.

`HOLO_REFERENCE` is never set here: `1` builds the internal reference of the
hologram primitives (`/[lang]/holo`), which only `pnpm dev` and local checks use.

Everything else the app reads at runtime — including the `/api/mcp` variables
(`MCP_KEY_PEPPER`, `MCP_ALLOWED_ORIGINS`, the `MCP_RATE_*` limits,
`MCP_MAX_BODY_BYTES`, `MCP_MAX_BATCH_MESSAGES`) — is documented in
`app/.env.example`.

## 3. Database + migrations
```bash
docker compose -f docker-compose.prod.yml up -d postgres
docker compose -f docker-compose.prod.yml run --rm migrate        # prisma migrate deploy + project text
```
After the schema, the service fills in the projects' text ([§7](#7-project-text)).
On an empty database there is nothing to fill: the seed below creates the rows.

## 4. Seed the admin user (first deploy only)
```bash
docker compose -f docker-compose.prod.yml run --rm --entrypoint sh migrate -c "npm run db:seed"
```
Creates the admin user from `ADMIN_EMAIL` / `ADMIN_PASSWORD` plus the projects of
the seed, with their text in both languages and the three success cases. (If you
skip projects, the public site falls back to the built-in list until you add some in
`/admin`.) **Change the admin password after first login.**

## 5. Index the knowledge base (for the terminal's `ask` command)
```bash
docker compose -f docker-compose.prod.yml run --rm --entrypoint sh migrate -c "npm run db:ingest"
```
Embeds `app/knowledge/**` into pgvector — what `ask` and the admin generator answer from. Re-run whenever you edit `knowledge/`.

## 6. Start the app + Traefik
```bash
docker compose -f docker-compose.prod.yml up -d --build
```
Traefik obtains a Let's Encrypt certificate for `APP_DOMAIN` automatically, through
the DNS-01 challenge on Cloudflare (`CF_DNS_API_TOKEN`), so it works with the Cloudflare
proxy on; with real origin certificates the zones can use SSL mode "Full (strict)".
- Site: `https://maarkn.dev`; CLI version: `https://maarkn.dev/en/terminal` (`?cmd=projects` deep-links work, old ones on the home included)
- Admin: `https://maarkn.dev/admin` · Generator: `/admin/generator` · Chat log: `/admin/chat`

## 7. Project text
The database is the source of the projects' text, in Portuguese and English
([ADR 0003](./docs/adr/0003-banco-como-fonte-do-portfolio.md)). The dictionaries are
the seed: they complete the database once, give new projects their text and are what
the site shows without a database. **Fixing copy in a dictionary does not change the
published site**; edit the project in `/admin/projects`, no deploy needed.

| Command | Creates missing projects | Text of existing ones | Everything else |
|---|---|---|---|
| `db:fill-project-text` | no | on the first run, fills empty columns and never overwrites; after it, untouched | untouched |
| `db:sync-projects` | yes, with text | untouched | year, category, status, featured, cover colours, stack and links follow `src/lib/projects.ts`; the projects in `retiredProjectSlugs` are deleted |

`db:fill-project-text` runs on every deploy and acts on one: the first run leaves a row
in `DataMigration`, and the next ones stop there. A field cleared or a success case
unmarked in the backoffice stays that way. A database that had no projects when the
table was created starts with the row: there is nothing to complete.

The order of a deploy, which `deploy.yml` follows on its own:
1. build the images, dump the database;
2. `run --rm migrate`: the additive migration, then `db:fill-project-text`. If the
   script fails, the deploy stops here with the previous version still serving;
3. restart the app. The text is already there, so no page is ever without it.

A project added to `src/lib/projects.ts` reaches the database with
`docker compose -f docker-compose.prod.yml run --rm --entrypoint sh migrate -c "npm run db:sync-projects"`.

**Once, around the deploy that brings the `portfolio_content` migration.** Until then
the dictionary won over the database for four columns of the projects it knows:
`tagline`, `description`, `role` and `featuresJson`. The English stored there was
never on the site and may be older than what is published. From that deploy on it is
what visitors read. The other columns were always read from the database.
- *Before*, with the previous version still running, in the app directory of the
  droplet. A dump first, because the one the deploy takes comes after this; go no
  further if it fails:
  ```bash
  mkdir -p ~/db-backups
  docker compose -f docker-compose.prod.yml exec -T postgres \
    sh -c 'pg_dump -Fc -U "$POSTGRES_USER" -d "$POSTGRES_DB"' \
    > ~/db-backups/before-portfolio-content-$(date -u +%Y%m%dT%H%M%SZ).dump

  git fetch origin pull/16/head   # only fetches: the checkout stays on the live version
  align() {
    git show FETCH_HEAD:scripts/align-english-text.mjs |
      docker compose -f docker-compose.prod.yml run --rm -T --entrypoint node migrate --input-type=module - "$@"
  }
  align           # lists the projects and columns that differ from the site
  align --write   # replaces those columns with the text of the live version's dictionary
  ```
  Lost by `--write`: English text saved in the backoffice in those four columns, which
  no visitor has seen. It is in the dump. Nothing else is written or deleted, and the
  script refuses to run after the deploy.
  **Do not use `db:sync-projects` of the previous version for this**: besides the text,
  it overwrites name, year, category, status, featured, cover colours, stack,
  visibility and links, whose edits are on the site today, and deletes the projects in
  `retiredProjectSlugs`.
- *After*, read the lines `kept, differs from the seed` in the output of `migrate` of
  that deploy (the next ones do not repeat them). Each one is text that is now public
  and is not the dictionary's; fix it in `/admin/projects` if it is not what you want.
- Check the projects in both languages (`/en/projects`, `/pt-BR/projects`).

The CLI version (`/[lang]/terminal`) is prerendered at build time, without a database:
its `projects` command shows the seed until the page revalidates (up to one hour after
the build, or at the first save in `/admin/projects`). Listing, detail pages and social
cards read the database on every request.

To go back, revert the code: the previous version ignores the new columns. A project
created while it is reverted has no Portuguese when the new version returns; write it
in `/admin/projects`.

## Updating (new code)
Once CI/CD is set up ([§8](#8-ci-cd-github-actions)) every push to `main` deploys
automatically. To update by hand, SSH in and run:
```bash
git pull
docker compose -f docker-compose.prod.yml build migrate             # `run` reuses an old image
docker compose -f docker-compose.prod.yml run --rm migrate         # apply new migrations, fill project text
docker compose -f docker-compose.prod.yml up -d --build app         # rebuild + restart
```

## 8. CI/CD (GitHub Actions)
`.github/workflows/deploy.yml` runs on every push to `main`:
1. **CI** (GitHub-hosted runner): `pnpm install` → `pnpm lint` → `pnpm build`.
2. **Deploy** (only if CI passes): runs **on the droplet itself**, through a
   self-hosted runner, and does `git reset --hard <the commit CI tested>` → build →
   dump the database → migrate → restart. The **build happens on the droplet**
   (the "build-on-host" strategy), so the box needs Docker and enough RAM.

   The type check does **not** run here: the `ci` job already does it on a
   GitHub-hosted runner, and `deploy` has `needs: ci`. Running it twice is what
   killed a deploy — the droplet was OOM-killed 22 minutes into the check, while
   the GitHub runner does it in ~6 s. `SKIP_TYPECHECK=1` in the Dockerfile moves
   it, it does not remove it.

   The order matters: `migrate` is built from the `builder` stage, and
   `docker compose run` reuses an existing image instead of rebuilding. Migrating
   before building therefore applied the *previous* deploy's migrations and
   reported "No pending migrations" with six waiting — the new app would have
   started against the old schema.

### What to do on the droplet (one-time)
1. **Install Docker + Compose v2** and add your login user to the `docker` group:
   ```bash
   sudo usermod -aG docker "$USER" && newgrp docker
   ```
2. **Clone the repo** where the deploy will run from (this path becomes the
   `DEPLOY_APP_DIR` secret). The repo root already contains `docker-compose.prod.yml`:
   ```bash
   git clone git@github.com:maarkN/maarkn.dev.git ~/maarkn.dev
   ```
   For `git` over SSH to work unattended, add a **read-only GitHub Deploy Key**:
   ```bash
   ssh-keygen -t ed25519 -f ~/.ssh/github_deploy -N ""
   cat ~/.ssh/github_deploy.pub   # -> GitHub repo → Settings → Deploy keys (read-only)
   printf 'Host github.com\n  IdentityFile ~/.ssh/github_deploy\n  IdentitiesOnly yes\n' >> ~/.ssh/config
   ```
   (Or clone via HTTPS with a PAT — but a deploy key is cleaner.)
3. **Register the box as the deploy runner.** Get a registration token from
   repo → Settings → Actions → Runners → *New self-hosted runner* (it expires in
   about an hour), then, as the same user that owns the clone:
   ```bash
   ./scripts/setup-deploy-runner.sh <REGISTRATION_TOKEN> ~/maarkn.dev
   ```
   The second argument is optional but worth passing: the script then verifies
   the two things the deploy does first — that the path is a git clone and that
   this user's git can actually reach the remote — instead of letting the first
   deploy discover it.

   It also checks docker access, architecture and swap, installs the runner's
   .NET runtime dependencies (a minimal Ubuntu lacks libicu and registration
   aborts without it), and installs the runner as a systemd service with the
   `maarkn-prod` label that `runs-on` asks for.

   On a droplet the user is usually `root`, and that is allowed: the deploy's job
   is to drive `docker compose`, so its user has to be in the `docker` group —
   and that group is already root-equivalent, since anything that reaches the
   socket can mount the host. A separate `deploy` user in that group would buy
   appearance, not safety.

   There is **no SSH key for GitHub to hold**: the runner dials out. That removed
   an inbound port open to the whole internet, a host address in a secret that
   went stale when the droplet's IP changed (a month of
   `dial tcp ***:22: i/o timeout`), and the production private key sitting in a
   GitHub secret.
4. **Create `~/maarkn.dev/.env`** with the production values from [§2](#2-production-env).
5. **Run the first deploy manually** ([§3](#3-database--migrations)–[§6](#6-start-the-app--traefik))
   — seed/ingest are first-time only and are **not** re-run by CI.
6. **Swap** if RAM < 2 GB (so `next build` doesn't OOM on the instance):
   ```bash
   sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile
   sudo mkswap /swapfile && sudo swapon /swapfile
   echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
   ```
7. **Firewall**: inbound **80** + **443** (public) and **22 for your own IP only**.
   The deploy no longer needs 22 — that is the point of the runner. Leaving it open
   to `0.0.0.0/0` was only ever a workaround for GitHub's runner IPs being
   unenumerable.

### GitHub secrets (repo → Settings → Secrets and variables → Actions)
| Secret | Value |
|---|---|
| `DEPLOY_APP_DIR` | Absolute path to the clone, e.g. `/home/maarkn/maarkn.dev` |

That is the only one left. `EC2_APP_DIR` still works (the workflow reads either),
so the rename can wait; the box is a DigitalOcean droplet, not EC2, and the old
prefix lies. **Delete `EC2_HOST`, `EC2_USER` and `EC2_SSH_KEY`** once a deploy has
gone through the runner — the runner makes them dead weight, and the third was a
production private key held by GitHub.

The `deploy` job targets a GitHub **Environment** named `production` — create it
under repo → Settings → Environments. Leave it unprotected for auto-deploy, or add
*required reviewers* later if you want a manual approval gate before each release.

## 9. CDN cache (Cloudflare)
The zone is proxied by Cloudflare, and one cache rule (Caching > Cache Rules,
phase `http_request_cache_settings`) decides what it may store:

| Setting | Value |
|---|---|
| Matches | `maarkn.dev`, except paths starting with `/admin`, `/api`, `/uploads`, `/cdn-cgi` and requests with an `authjs` cookie |
| Cache eligibility | eligible |
| Edge TTL | use the origin's cache headers; bypass when it sends none (`bypass_by_default`) |
| Browser TTL | respect the origin |

Read it with `cf rulesets entrypoint get http_request_cache_settings --zone maarkn.dev`.
The `cf` commands in this section find the zone by its name only when the token sees a
single account: otherwise set `CLOUDFLARE_ACCOUNT_ID`, or pass the zone id that
`cf zones list` shows.

The rule stores whatever the origin allows, and Next allows a lot: a year for static
pages (`s-maxage=31536000`), and the revalidated ones (the home, the blog) are served
stale while they revalidate. Cached that way, the HTML of a page outlives the deploy that
produced it and keeps pointing at the previous build's scripts, which 404 once they leave
the cache: `/en` did not hydrate for about an hour on 2026-11-26, and `/en/links` was
served ten days old on 2026-11-29.

So the app sends `Cloudflare-CDN-Cache-Control: no-store` on every response except
`/_next/static` and `/_next/image` (`cdnCacheRule` in `next.config.ts`, guarded by
`src/lib/cdn-cache.test.ts`):
- Cloudflare reads that header ahead of `Cache-Control` and never forwards it, so the
  browser still gets Next's `Cache-Control`. Pages and `?_rsc=` navigation data always come
  from the origin, which serves the prerendered HTML from its own cache.
- `/_next/static` keeps `public, max-age=31536000, immutable` and stays in the CDN: its
  names change with their content. Without that exclusion every visit would fetch every
  script from the droplet.
- `/_next/image` stays in the CDN for another reason: an optimized image is not HTML and
  points at no script, and Next sends it with `max-age=14400, must-revalidate`
  (`minimumCacheTTL`, 4 h). Its address is keyed by `url`, `w` and `q`, not by the file's
  content, so a file in `public/` that a deploy changes can show its old optimized copy
  for up to 4 h. Today the public site optimizes only uploaded screenshots, whose names
  are UUIDs and never change in place.
- With nothing stored, an origin that is down shows Cloudflare's error page, never an old
  copy. Always Online would show an archived one: leave it off, and read it with
  `cf zones settings get always_online --zone maarkn.dev` (`value` must be `off`).

The header only works while the rule respects the origin. **An Edge TTL override
("ignore cache-control header and use this TTL") in that rule wins over it** and brings
the stale pages back; so does a Cache Response Rule with `set_cache_control`. Change the
rule only together with this section.

**Once, after the first deploy that sends the header.** What the CDN already holds stays
there until it expires, up to a year. Purge the zone once (`--dry-run` shows the request
first) and check:
```bash
cf cache purge --zone maarkn.dev --body '{"purge_everything":true}'
curl -sI https://maarkn.dev/en/links | grep -iE '^(cf-cache-status|age):'   # BYPASS, no age
js=$(curl -s https://maarkn.dev/en/links | grep -oE '/_next/static/[^"]+\.js' | head -1)
curl -sI "https://maarkn.dev$js" >/dev/null
curl -sI "https://maarkn.dev$js" | grep -i '^cf-cache-status:'               # HIT
```
`Cloudflare-CDN-Cache-Control` never reaches the browser, so the first `curl` does not
show it; the proof is `cf-cache-status`, which is never `HIT` on a page. No purge is
needed on later deploys.

## 10. Google Calendar (optional)
The backoffice reads the week live from Google Calendar and writes only to a calendar
named **Entrevistas**, which it creates itself, without attendees and without notifying
anyone ([ADR 0004](./docs/adr/0004-google-calendar-como-fonte-dos-compromissos.md)).
Without the variables below the integration is off and nothing else changes;
`/admin/settings` says what is missing.

**The account** is the `@maarkn.dev` one, of the maarkn.dev Google Workspace
organization, and the consent screen is **Internal**: no Google verification, no
"Google hasn't verified this app" warning, and no seven-day expiry of the refresh token.

**What the code asks Google for**, exactly these three scopes and nothing else:

| Scope | Why |
|---|---|
| `https://www.googleapis.com/auth/calendar.calendarlist.readonly` | list the calendars, to choose which the week shows |
| `https://www.googleapis.com/auth/calendar.events.readonly` | read the compromissos of the chosen calendars, without being able to change them |
| `https://www.googleapis.com/auth/calendar.app.created` | create "Entrevistas" and create, move and remove compromissos only in the calendars the app itself created |

So "only Entrevistas" holds at Google too: with these scopes Google refuses a write in any
calendar the app did not create, and the server refuses it before asking. **Do not create
"Entrevistas" by hand**: a calendar made by hand (or shared by another account) is not
writable with these scopes, and the backoffice ignores it even with that name. The
backoffice finds its own again by the id it keeps, also when it is hidden from the list in
Google Calendar; if it was deleted in Google, it creates another (when connecting, on
"Procurar de novo", or when an interview is marked). The compromissos of the deleted one
went with it: their interviews go back to planned on the next read, and one marked again
gets its compromisso in the new "Entrevistas".

**Return addresses** (must match the client exactly, scheme, port and path included):
- production: `https://maarkn.dev/api/admin/google-calendar/callback`
- development: `http://localhost:5050/api/admin/google-calendar/callback`

`pnpm dev` serves plain `http`, so an `https://localhost:5050/...` entry in the client never
matches it. Without `GOOGLE_CALENDAR_REDIRECT_URI` the app builds the address from the one
in the browser: in development open the backoffice at `http://localhost:5050`, not
`127.0.0.1`, or Google answers `redirect_uri_mismatch`.

Steps, in the [Google Cloud console](https://console.cloud.google.com/), signed in with an
account of the maarkn.dev organization that can edit the project:
1. **Project.** Pick the project (for maarkn.dev: `maarkn-dev`, where the Google Calendar
   API is already enabled). It must belong to the maarkn.dev organization, or *Internal*
   is not offered in step 2. In a fork: create one and enable *Google Calendar API* under
   *APIs & Services → Library*.
2. **Consent screen** (*Google Auth Platform*):
   - *Branding*: app name (e.g. `maarkn.dev backoffice`), support e-mail and developer
     contact.
   - *Audience*: user type **Internal**. Only accounts of the organization can consent,
     there is no *Testing* status to publish from, and Google asks for no verification.
   - *Data access → Add or remove scopes*: add the three scopes of the table above, and
     nothing else.
3. **Client** (*Clients → Create client*): type **Web application**. Under *Authorized
   redirect URIs* add the two return addresses above. No JavaScript origin is needed.
   Copy the client id and secret into `.env` as `GOOGLE_CALENDAR_CLIENT_ID` and
   `GOOGLE_CALENDAR_CLIENT_SECRET`. They never go into the repository.
4. **Encryption key.** `openssl rand -base64 32` into `GOOGLE_CALENDAR_TOKEN_KEY`. It seals
   the refresh token in the database (AES-256-GCM) and is separate from `AUTH_SECRET` so
   either can be rotated alone; rotating it means connecting again. Without it the
   connection stays unavailable, with the reason, instead of storing the token in clear.
   Optionally pin `GOOGLE_CALENDAR_REDIRECT_URI` to the production address; without it the
   app uses the origin of the request plus `/api/admin/google-calendar/callback`.
5. **Restart the app** so it reads the new variables:
   `docker compose -f docker-compose.prod.yml up -d app`.
6. **Connect.** `/admin/settings` → "Conectar conta Google" → choose the `@maarkn.dev`
   account → consent to the three permissions (all boxes; a partial grant connects
   nothing) → back on the settings screen, "Entrevistas" now exists in that account.
   Choose the calendars the week shows → "Salvar calendários".
7. **Check.** With an MCP key that has `calendar:write` (scopes `calendar:read` and
   `calendar:write` are opt-in: no existing key has them), `schedule_interview` an
   interview and confirm the compromisso appears in "Entrevistas", with no guests and no
   e-mail sent. `list_calendar` with `calendar:read` shows personal compromissos only as
   "ocupado". The vault sync (`upsert_interview`) never writes to Google: an interview that
   gets its date there shows "falta criar o compromisso" in the dossier, and
   "Tentar de novo" sends it. One whose date the sync takes away shows "falta remover
   o compromisso": "Tentar de novo", or `unschedule_interview` with a `calendar:write`
   key, removes it (`schedule_interview` only creates or moves one).

**Calendars of a Gmail account** show in the list (and so in the week) once they are shared
with the `@maarkn.dev` account: in Google Calendar of the Gmail account, *Settings → the
calendar → Share with specific people → add the `@maarkn.dev` account* with permission
*See all event details*. They are only read: writing stays only in "Entrevistas", which
lives in the `@maarkn.dev` account.

Disconnecting in `/admin/settings` revokes the grant at Google and deletes the token;
"Entrevistas" stays in Google, and connecting the same account again finds it through the
compromissos the backoffice wrote there (one that never got a compromisso is not found,
and the backoffice creates another: the empty one can be deleted in Google). A grant
removed at [myaccount.google.com/permissions](https://myaccount.google.com/permissions)
makes the backoffice ask to connect again; the interviews stay. A connection granted with
other scopes (the ones asked before `calendar.app.created`) also asks to connect again.
A date the vault sync changes while Google is disconnected, on an interview that already
has a compromisso, stays pending in the dossier: connect again, then "Tentar de novo".
Deleting an application in the backoffice does not touch Google: its compromissos stay in
"Entrevistas", and the message of the deletion says how many, to delete there by hand.
To turn the integration off, remove the variables and restart.

**In a fork without Google Workspace**, *Internal* is not offered: choose *External*, then
**Publish app** so the status is **In production** (in *Testing* the refresh token expires
after seven days). The app stays unverified, and Google shows "Google hasn't verified this
app" once per connection (*Advanced → Go to …*).

## 11. The deploy of the redesign (once)
The redesign of the site and the backoffice reaches `main` in one merge
(`rebrand-12-cutover`) and is deployed by the usual workflow. What that deploy
changes in production, besides the code:
- **No new variable.** The redesign reads the same environment as the version
  before it; `.env` stays as it is.
- **Additive migrations only.** From `b838733`, the commit production ran before the
  redesign (`main` moved on while production was down), there are four: sent
  documents, the Google Calendar, project drafts and the `discarded` status of a
  draft. The previous version ignores the new tables and columns, so it works on the
  migrated database: going back is reverting the code, as below. One difference
  after going back: the database protects a sent document (a trigger and a
  restrictive foreign key), so the previous version cannot delete an application
  that has one. It shows its generic error and nothing is lost.
- **Addresses.** None disappears. `/[lang]?cmd=…` now goes to `/[lang]/terminal?cmd=…`
  and `/[lang]/chat` to the home with the assistant open, both temporary redirects. A
  browser that kept the old permanent redirect of `/[lang]/chat` (to `?cmd=ask`) lands
  on the CLI version instead, which still answers.
- **Nothing to purge** in Cloudflare: pages are `no-store` there ([§9](#9-cdn-cache-cloudflare)),
  and the new icons, share cards and scripts have new addresses or are read by the
  networks again.

**Rehearse it first, with a copy of the database, off the droplet.** The copy holds
personal data: keep it on your machine, out of any repository, and delete it at the end.

The rehearsal runs in a worktree of its own, never in the checkout you work in. A fresh
worktree has no `.env`, so the server sees only what the lines below give it, and every
value is the rehearsal's: no production secret comes to your machine. Left out on
purpose, and checked in production after the deploy instead:
- `RESEND_API_KEY`: the contact form logs the message on the server instead of sending it.
- `GOOGLE_CALENDAR_*`: the agenda shows the integration off. The copy's Google token
  stays encrypted with the production key, unread.
- `OPENAI_API_KEY`: the assistant answers with its canned replies, which the e2e suite
  expects.
- The production `MCP_KEY_PEPPER`: the copy's keys do not validate under the rehearsal's
  pepper, so the MCP check uses a key created in the rehearsal.

Do not copy the production `.env` to make a check pass: the copy would then send email
through Resend, write to the real Google Calendar and spend the OpenAI quota.
```bash
# On the droplet: a copy of the live database (read only), then fetch it.
cd /home/maarkn/maarkn.dev
docker compose -f docker-compose.prod.yml exec -T postgres \
  sh -c 'pg_dump -Fc -U "$POSTGRES_USER" -d "$POSTGRES_DB"' > ~/db-backups/rehearsal.dump

# On your machine, from your checkout: the dump, a worktree and a Postgres, all three new.
scp <droplet>:db-backups/rehearsal.dump /tmp/rehearsal.dump
PROD=$(ssh <droplet> 'git -C <app dir> rev-parse HEAD')   # the commit production runs: b838733 for the redesign
git fetch origin && git worktree add --detach /tmp/maarkn-rehearsal "$PROD"
cd /tmp/maarkn-rehearsal
docker run -d --name rehearsal-pg -e POSTGRES_USER=maarkn -e POSTGRES_PASSWORD=rehearsal \
  -e POSTGRES_DB=maarkn -p 127.0.0.1:5499:5432 pgvector/pgvector:pg17
# Ready over TCP, not the socket: the image's first-boot server answers on the socket and then stops.
until docker exec rehearsal-pg pg_isready -h 127.0.0.1 -U maarkn -d maarkn -q; do sleep 1; done
docker exec -i rehearsal-pg pg_restore -U maarkn -d maarkn --no-owner --no-acl \
  --exit-on-error --single-transaction < /tmp/rehearsal.dump
export DATABASE_URL="postgresql://maarkn:rehearsal@127.0.0.1:5499/maarkn?schema=public"
export AUTH_SECRET="$(openssl rand -base64 32)" MCP_KEY_PEPPER="$(openssl rand -base64 48)"

# 1. The version in production, as it is: the commit the droplet runs, which is not
#    `main` when `main` moved on without a deploy.
pnpm install --frozen-lockfile && env -u DATABASE_URL pnpm build
pnpm exec next start -H 127.0.0.1 -p 5090   # 127.0.0.1: the copy is not served to your network
#    open /en, /pt-BR/projects and /admin (your real password: the copy has your user); Ctrl-C

# 2. The deploy: what `deploy.yml` does, in its order.
git switch --detach origin/main   # inside the rehearsal's worktree: the commit the deploy takes,
                                  # main after the cutover merge
pnpm install --frozen-lockfile && env -u DATABASE_URL pnpm build
pnpm exec prisma migrate deploy && pnpm db:fill-project-text   # what the `migrate` service runs
pnpm exec next start -H 127.0.0.1 -p 5090
#    in another terminal, the suite against it, then the checks below:
#    E2E_BASE=http://127.0.0.1:5090 CDP_PORT=9400 node scripts/e2e-site.mjs
#    before Ctrl-C, discard a project draft (start one first if the copy has none):
#    step 3 must read past the new status

# 3. The way back, code only: the previous version on the migrated copy.
git switch --detach "$PROD"
pnpm install --frozen-lockfile && env -u DATABASE_URL pnpm build
pnpm exec next start -H 127.0.0.1 -p 5090
#    the same pages open, the projects included; Ctrl-C

# 4. The way back with the data: the pre-deploy dump (here, the copy) into a new
#    database, then the swap, as in "Going back to a pre-deploy dump" below.
docker exec rehearsal-pg createdb -U maarkn maarkn_restore
docker exec -i rehearsal-pg pg_restore -U maarkn -d maarkn_restore --no-owner --no-acl \
  --exit-on-error --single-transaction < /tmp/rehearsal.dump
docker exec rehearsal-pg psql -U maarkn -d postgres -v ON_ERROR_STOP=1 \
  -c 'ALTER DATABASE maarkn RENAME TO maarkn_before_restore' \
  -c 'ALTER DATABASE maarkn_restore RENAME TO maarkn'
docker exec rehearsal-pg psql -U maarkn -d maarkn -tAc \
  'SELECT migration_name FROM _prisma_migrations ORDER BY migration_name DESC LIMIT 1'
#    the newest migration of $PROD (20261124160000_dossier_fields for b838733), none of the four above;
#    then step 3's build, on the restored database
pnpm exec next start -H 127.0.0.1 -p 5090

# The end: the worktree, the Postgres and the dump.
cd <your checkout> && git worktree remove --force /tmp/maarkn-rehearsal
docker rm -f -v rehearsal-pg && rm /tmp/rehearsal.dump   # and ~/db-backups/rehearsal.dump on the droplet
```
The checks in step 2: the e2e suite above (its contact case goes through the form's
action with the bots' trap filled, so it never sends a message, and its assistant case
gets the canned replies), the contact form by hand (the message shows in the server's
log, not in a mailbox), the sign-in, the overview, an application's dossier, the agenda
(the integration off), an MCP call with a key created at `/admin/api-keys`, the projects'
text as it was in both languages, `/sitemap.xml` and a share card. The MCP call:
```bash
curl -s http://127.0.0.1:5090/api/mcp -H "Authorization: Bearer <the key>" \
  -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```
**After the real deploy**, in production: only the e2e cases that read
(`E2E_BASE=https://maarkn.dev node scripts/e2e-site.mjs --only indexação:`, then
`--only identidade:` and `--only endereços:`). The whole suite is for a local server: its
assistant case asks real questions, which spend the OpenAI quota and land among the
backoffice's conversations. Then, by hand: one message from the contact form, which
reaches the mailbox; one question to the assistant; the sign-in; the agenda with Google
connected; an MCP call with the daily key; Lighthouse on the phone profile with
`E2E_BASE=https://maarkn.dev node scripts/lighthouse.mjs` (the home, the projects, a
project and the career); and the previews of a link in the validators of LinkedIn and X.

**The way back in production** is the same as for any deploy: revert the merge on
`main` (`git revert -m 1 <merge>`, through a pull request) and let the deploy run; the
data stays. Restore a dump only if the data itself has to go back
([below](#going-back-to-a-pre-deploy-dump)); the deploy of the redesign took the newest
`pre-deploy-*.dump` before migrating.

## Persistence & backups
- **Uploaded images** → `maarkn-uploads` volume (`/data/uploads` in the app).
- **Database** → `maarkn-pg-data` volume. Back both up (`docker run --rm -v ...`).
- **Sent documents** (the PDF a recruiter received, up to 3 MB each) → in the
  database, table `SentDocument`, not in a volume (ADR 0002). So the dump the deploy
  takes before migrating (`~/db-backups/pre-deploy-*.dump`, the last 5 kept) carries
  them, and it grows with them: a PDF is usually compressed already, so `pg_dump -Fc`
  shrinks it little, and the 5 dumps hold about five copies of every file. Check what
  they weigh before the disk does:
  ```bash
  docker compose -f docker-compose.prod.yml exec -T postgres sh -c \
    'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT count(*), pg_size_pretty(sum(\"sizeBytes\")::bigint) FROM \"SentDocument\""'
  du -sh ~/db-backups
  ```
  At most 10 per application (the database holds it too), so 30 MB per application at
  worst; the total is what the query above measures. The database refuses to change or
  delete a sent document, and an application that has one cannot be deleted. Going back
  to a dump taken before the `sent_documents` migration needs the steps below, not
  `pg_restore --clean`. Moving the files out of the database is a change of its own
  (ADR 0002, Consequences).
- **Claude Remote OTA updates** → `claude-remote-updates` volume
  (`/data/claude-remote-updates`): content-addressed assets and signed manifests served
  under `/api/claude-remote/updates/` (Expo Updates protocol), per channel
  (`expo-channel-name`, default `production`). Publishing needs `CLAUDE_REMOTE_UPDATES_TOKEN`
  (any channel) or `CLAUDE_REMOTE_UPDATES_DEV_TOKEN` (only `development`) in `.env`
  (without either the publish routes answer 404) and
  is done from the Claude Remote repo (`pnpm --filter @claude-remote/mobile update:publish`).
  The manifests arrive already signed: the signing key never lives on the server. Losing
  the volume only means publishing again.
- The prod Postgres image (`pgvector/pgvector:pg17`) ships the `vector` extension
  natively — no manual install needed.

### Going back to a pre-deploy dump
Most bad deploys only need the code back: revert the commit on `main` and let the
deploy run. The migrations are additive, so the previous version works on the newer
database (its `migrate` answers "No pending migrations to apply").

Restore a dump only when the data itself has to go back. Everything written after
the dump is then out of the live database, sent documents included; the steps below
keep it aside instead of dropping it.

**Do not run `pg_restore --clean` over the live database with a dump older than one
of its migrations.** `--clean` drops only the objects the dump knows. A table the
migration created still references the old ones, so the drops fail, the old tables
keep their current rows, and `_prisma_migrations` comes back without the migration
while its table stays: the next deploy stops with `P3018`. Measured with the dump
taken before `sent_documents`: exit 1, 15 errors, `Application` not restored.

Restore into a new database and swap the names. Nothing live changes until the swap,
and a failed restore leaves everything as it was:
```bash
# 1. The code of the dump's version first: revert on main and wait for the deploy.
cd /home/maarkn/maarkn.dev   # the clone (the DEPLOY_APP_DIR secret)
P="docker compose -f docker-compose.prod.yml exec -T postgres"
ls -1t ~/db-backups/pre-deploy-*.dump   # the revert's deploy took the newest one: skip it
DUMP=~/db-backups/pre-deploy-20261201T120000Z.dump   # the one taken before the deploy you undo

# 2. The dump into a new, empty database, all or nothing.
$P sh -c 'createdb -U "$POSTGRES_USER" "${POSTGRES_DB}_restore"'
$P sh -c 'pg_restore -U "$POSTGRES_USER" -d "${POSTGRES_DB}_restore" --exit-on-error --single-transaction' < "$DUMP"
# 3. Swap. The app must be stopped: a database with sessions cannot be renamed.
docker compose -f docker-compose.prod.yml stop app
$P sh -c 'psql -U "$POSTGRES_USER" -d postgres -v ON_ERROR_STOP=1 \
  -c "ALTER DATABASE \"$POSTGRES_DB\" RENAME TO \"${POSTGRES_DB}_before_restore\"" \
  -c "ALTER DATABASE \"${POSTGRES_DB}_restore\" RENAME TO \"$POSTGRES_DB\""'
docker compose -f docker-compose.prod.yml up -d app
```
If step 2 fails, nothing live changed: drop the half-made database and look at the
error. After the swap, `${POSTGRES_DB}_before_restore` holds the database as it was,
with every sent document attached after the dump. Keep them before dropping it, since
it takes as much disk as the live one:
```bash
$P sh -c 'dropdb -U "$POSTGRES_USER" "${POSTGRES_DB}_restore"'   # only after a failed step 2
$P sh -c 'pg_dump -Fc -U "$POSTGRES_USER" -d "${POSTGRES_DB}_before_restore"' \
  > ~/db-backups/before-restore-$(date -u +%Y%m%dT%H%M%SZ).dump
$P sh -c 'dropdb -U "$POSTGRES_USER" "${POSTGRES_DB}_before_restore"'
```
The next deploy of the newer code applies its migration again over the restored
database. Checked on a pgvector/pgvector:pg17 container on 2026-11-29: the dump taken
before `sent_documents`, the migration, a sent document attached, then these steps:
`pg_restore` exit 0, the live database back to the dump (no `SentDocument`, last
migration `dossier_fields`), the attached document in `_before_restore`, and the
migration applied again on the next `migrate`.

## Notes
- **Fonts.** Every face is self-hosted from `src/app/fonts/` via
  `next/font/local`: the build downloads nothing and there is no runtime request
  to Google. They end up in `.next/static/media`, which the Dockerfile
  already copies next to `public/` — there is no `public/fonts` folder to mount
  or copy.
- Local dev uses an isolated pgvector container on host port **5433**
  (`npm run db:up`) + `npm run dev`; the database is `maarkn_website`.
- `TEST_DATABASE_URL=postgresql://maarkn:maarkn@localhost:5433/maarkn_website pnpm test`
  also runs the tests that need a real Postgres (`src/lib/portfolio-db.test.ts`,
  `dossier-db.test.ts`, `sent-documents-db.test.ts`), in a database they create and drop.
- The slim runtime image has no Prisma CLI / tsx by design — migrations, seed and
  ingest run from the `migrate` service (built from the `builder` stage).
- The image builds with **pnpm** (via corepack, pinned by `package.json`
  `packageManager`). The deps stage uses `node-linker=hoisted` so the runtime stage
  can copy the Prisma client/engine without pnpm symlinks.
