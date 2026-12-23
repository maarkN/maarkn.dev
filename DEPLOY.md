# Deploying maarkn.dev

Production runs on **Kubernetes on GKE** (Google Cloud, GKE Autopilot), since
2026-12-23 ([ADR 0007](./docs/adr/0007-producao-no-gke.md)). A push to `main`
deploys it through GitHub Actions ([§5](#5-the-deploy-github-actions)). The same
image also runs on any Docker host with `docker-compose.prod.yml`, the
alternative for forks ([at the end](#self-hosting-on-a-docker-host)).

Nothing that belongs to a Google Cloud or Cloudflare account is in the
repository: the project, its number, the service accounts, the instance, the
tunnel and the zone come from the variables of the GitHub environment
**Production** at deploy time, and the secrets live only in the cluster. The
commands below use placeholders (`<project>`, `<region>`, `<tunnel id>`...) or the
shell variables of [§3](#3-from-zero-in-a-new-google-cloud-project). Moving
production to another account is that section, from the top.

## Kubernetes on GKE

```
visitor ──HTTPS──▶ Cloudflare (TLS at the edge, cache rule of §9)
                      │
                      │ Cloudflare Tunnel: cloudflared dials out, nothing dials in
                      ▼
 GKE Autopilot cluster `maarkn` (<region>), namespace `maarkn` (Pod Security "restricted")
 ┌──────────────────────────────────────────────────────────────────────────────┐
 │  Deployment cloudflared ×2 ──▶ Service maarkn-app:5050 (ClusterIP)           │
 │                                   │ NetworkPolicy: only cloudflared, on 5050 │
 │                                   ▼                                          │
 │  pod maarkn-app (1 replica, Recreate)                                        │
 │    ├─ app :5050 (Dockerfile `runner`) ── 127.0.0.1:5432 ─┐                   │
 │    └─ cloud-sql-proxy (native sidecar) ◀─────────────────┘                   │
 │         │                                                                    │
 │    PVC maarkn-data (10 Gi pd-balanced, zonal): uploads, claude-remote-updates│
 │         └─ snapshot schedule maarkn-data-daily (07:00 UTC, 14 days)          │
 └─────────┼────────────────────────────────────────────────────────────────────┘
           │ Workload Identity: KSA maarkn/maarkn-app acts as the GSA maarkn-app
           ▼
 Cloud SQL `maarkn-pg`: PostgreSQL 17 + pgvector, only through connectors
   (daily backups at 06:00 UTC kept 7, point-in-time recovery 7 days)

 GitHub Actions: deploy.yml on main ──OIDC, Workload Identity Federation──▶ GSA maarkn-deployer
   ├─▶ Artifact Registry <region>-docker.pkg.dev/<project>/maarkn: app, migrate (by commit)
   ├─▶ Cloud SQL: an on-demand backup before every migration
   └─▶ GKE: the migrate Job, then the manifests, then a request through Cloudflare
```

No load balancer, no public IP and no inbound port for the site: the only way to
the app is Cloudflare's edge, through the tunnel, to the two cloudflared pods.

| Piece | Where it lives | Who creates it |
|---|---|---|
| Manifests | `deploy/k8s/` in the repository | rendered by `deploy/k8s/render.sh`, applied by `deploy.yml` |
| `namespace.yaml`, `rbac.yaml` | the cluster | an admin, once ([§3](#3-from-zero-in-a-new-google-cloud-project)); the deployer cannot change Roles |
| Secrets `maarkn-env` and `cloudflared` | the cluster only | an admin, by hand ([§2](#2-production-environment)) |
| Tunnel routes and the DNS record | Cloudflare | an admin, with the `cf` CLI |
| Account values | variables of the GitHub environment **Production** | an admin, with `gh` |
| Images | Artifact Registry | `deploy.yml` |
| Database, backups | Cloud SQL | an admin, with `gcloud`; the deploy adds a backup |

`deploy/k8s/render.sh <manifest>...` (or `make k8s-render FILE=...`) replaces only
`APP_IMAGE`, `MIGRATE_IMAGE`, `MIGRATE_JOB`, `CLOUDSQL_INSTANCE`, `APP_GSA` and
`DEPLOYER_GSA`, from the environment, and fails, printing nothing, when a manifest
names one that is unset. The rest of a manifest passes untouched.

## 1. Prerequisites

On the admin's machine: `gcloud` with `gke-gcloud-auth-plugin`, `kubectl`, the
Cloudflare CLI `cf` (npm package `cf`), `gh`, `cloud-sql-proxy` v2, `envsubst`
(gettext), and Postgres 17 client tools for [§4](#4-first-data) and
[§11](#11-checking-production-after-a-deploy). A Google account that owns the
project (or holds the roles that create what [§3](#3-from-zero-in-a-new-google-cloud-project)
creates), a billing account, and the domain's zone in Cloudflare.

`cf` finds a zone or a tunnel by name only when the login sees a single account:
otherwise export `CLOUDFLARE_ACCOUNT_ID`, or pass the zone id that `cf zones list`
shows.

## 2. Production environment
The app reads its environment from the Secret `maarkn-env`, in the namespace
`maarkn`. It exists only in the cluster. Write the values in a file **outside any
repository**, one `KEY=value` per line, with no quotes and no comment after a value
(`--from-env-file` keeps both as part of the value; a comment goes on a line of its
own), create the Secret from it and delete the file:

```dotenv
# --- database: the Cloud SQL Auth Proxy beside the app (never the instance's IP) ---
DATABASE_URL=postgresql://maarkn:<database password>@127.0.0.1:5432/maarkn?schema=public

# --- auth / admin ---
AUTH_SECRET=<openssl rand -base64 32>

# --- AI (the assistant, the CLI version's `ask` and the résumé/job generator) ---
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o-mini
OPENAI_EMBEDDING_MODEL=text-embedding-3-small
# optional: nicer generator output
# OPENAI_GENERATOR_MODEL=gpt-4o
# optional: messages per visitor per window, and that window (1 h)
# CHAT_RATE_MAX=10
# CHAT_RATE_WINDOW_MS=3600000
# optional: messages per day, site-wide
# CHAT_DAILY_MAX=300
# strongly recommended: see the note below
CHAT_IP_SALT=<openssl rand -base64 32>

# --- MCP server (/api/mcp) ---
MCP_KEY_PEPPER=<openssl rand -base64 48>

# --- client IP (the key of every per-IP limit): leave unset, see the note below ---
# TRUSTED_PROXY_HOPS=1
# LOGIN_TRUSTED_PROXY_HOPS=1

# --- optional: Google Calendar in the backoffice (see §10) ---
# GOOGLE_CALENDAR_CLIENT_ID=<id>.apps.googleusercontent.com
# GOOGLE_CALENDAR_CLIENT_SECRET=<secret>
# GOOGLE_CALENDAR_TOKEN_KEY=<openssl rand -base64 32>
# GOOGLE_CALENDAR_REDIRECT_URI=https://maarkn.dev/api/admin/google-calendar/callback

# --- optional ---
# publishes Claude Remote OTA updates to any channel
# CLAUDE_REMOTE_UPDATES_TOKEN=<openssl rand -base64 32>
# only the `development` channel (kept in GitHub Actions)
# CLAUDE_REMOTE_UPDATES_DEV_TOKEN=<openssl rand -base64 32>
RESEND_API_KEY=
GHOST_URL=
GHOST_CONTENT_API_KEY=
```

```bash
kubectl -n maarkn create secret generic maarkn-env --from-env-file=<that file>
```

`ADMIN_EMAIL` and `ADMIN_PASSWORD` are not here: only `pnpm db:seed` reads them, and
it runs from your machine ([§4](#4-first-data)). `UPLOAD_DIR`,
`CLAUDE_REMOTE_UPDATES_DIR` and `PORT` come from the image.

To change one value later, without the file and without the value in the shell's
history, then restart the app so it reads it (a few seconds of errors, as in
every restart, [§6](#6-operations)):
```bash
read -rs VALUE   # paste the value, Enter
kubectl -n maarkn patch secret maarkn-env --type merge \
  -p "{\"stringData\":{\"RESEND_API_KEY\":\"$VALUE\"}}"
unset VALUE
kubectl -n maarkn rollout restart deployment/maarkn-app
```

`NEXT_PUBLIC_TERMINAL_ASK_FALLBACK` (`true` forwards unknown input in the CLI version
with three or more words to the assistant) is not in the Secret: Next inlines
`NEXT_PUBLIC_*` into the client bundle at **build** time, so it is a variable of the
Production environment that `deploy.yml` passes to the image build. It takes effect
on the next deploy, not on a restart. Leave it `false` (the default when it is unset)
unless you want typos to spend the assistant's quota.

`CHAT_IP_SALT` (min. 16 chars) is the salt of the HMAC that pseudonymises the chat
visitor's IP — the raw IP is never written to the database. **Leaving it out does
not fail the deploy**, and that is the point to watch: the app logs a single
warning and falls back to a random per-process salt, so the hashes stop being
comparable across restarts. The per-visitor limit (`CHAT_RATE_MAX`) then resets on
every restart and every deploy, and `/admin` stops grouping one visitor's sessions;
only `CHAT_DAILY_MAX`, which does not depend on the hash, still caps the spend. Set
it once and keep it — rotating it re-pseudonymises everyone (old rows stop matching
new ones), which is also the emergency move if the salt leaks.

`TRUSTED_PROXY_HOPS` is a property of **the topology**, not of the code. Every
per-IP limit (the login throttle, the pre-auth 60/min on `/api/mcp`, the
assistant's) keys on the IP taken from the *last* trusted `X-Forwarded-For` hop;
the leftmost element is written by the client, and using it would give an attacker
a fresh bucket per request. In production the only way to the app is Cloudflare →
tunnel → cloudflared: nothing has a public address, and the NetworkPolicy lets only
the cloudflared pods reach port 5050. Cloudflare appends the visitor's real IP to
whatever `X-Forwarded-For` the visitor sent, and cloudflared adds nothing. Checked
on 2026-12-23 with a header echo behind the tunnel: the header arrives as
`<what the client sent>,<real client IP>`. So the last element is the visitor's
IP, the default `1` is correct, and the variable stays unset. If anything that
appends to the header ever goes between Cloudflare and the app (a proxy in the
cluster, a Gateway), raise it **in the same change**, or every visitor lands in
that hop's bucket (ten failed logins from anyone would lock the owner out); if a
Cloudflare rule ever rewrites the header, the limits would key on what the client
writes, and quietly stop limiting. `LOGIN_TRUSTED_PROXY_HOPS` overrides it for the
login path only and falls back to `TRUSTED_PROXY_HOPS`, then to `1`.

`HOLO_REFERENCE` is never set here: `1` builds the internal reference of the
hologram primitives (`/[lang]/holo`), which only `pnpm dev` and local checks use.

Everything else the app reads at runtime — the rest of the `/api/mcp` variables
(`MCP_ALLOWED_ORIGINS`, the `MCP_RATE_*` limits, `MCP_MAX_BODY_BYTES`,
`MCP_MAX_BATCH_MESSAGES`) included — is documented in `.env.example`.

## 3. From zero, in a new Google Cloud project
The whole production, in order. Run it to move to another account: nothing in the
repository changes, only the variables of [step 3.13](#313-the-github-variables).
Each step is idempotent enough to repeat after a failure, except where it says so.

```bash
PROJECT=<project>      # the project id
REGION=us-east1
gcloud config set project "$PROJECT"
NUMBER=$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')
TMP=$(mktemp -d)       # the files below that hold ids or secrets; delete it at the end
```

### 3.1 APIs
```bash
gcloud services enable container.googleapis.com sqladmin.googleapis.com \
  artifactregistry.googleapis.com compute.googleapis.com iam.googleapis.com \
  iamcredentials.googleapis.com sts.googleapis.com cloudresourcemanager.googleapis.com \
  cloudbuild.googleapis.com   # Cloud Build only for building by hand (§5)
```

### 3.2 Artifact Registry
One Docker repository, `maarkn`, with the two packages the deploy pushes (`app` and
`migrate`, tagged by the full commit). The cleanup keeps the 10 most recent versions
of each and deletes the others once they are 30 days old (a Keep rule wins over a
Delete rule):
```bash
gcloud artifacts repositories create maarkn --repository-format=docker --location="$REGION"
cat > "$TMP/cleanup.json" <<'JSON'
[
  {"name": "keep-latest-10", "action": {"type": "Keep"}, "mostRecentVersions": {"keepCount": 10}},
  {"name": "delete-older-than-30d", "action": {"type": "Delete"}, "condition": {"tagState": "any", "olderThan": "30d"}}
]
JSON
gcloud artifacts repositories set-cleanup-policies maarkn --location="$REGION" --policy="$TMP/cleanup.json"
```

### 3.3 The nodes' service account
Autopilot's nodes pull the images as this account. Without it they use the
Compute Engine default account, which has far more than it needs.
```bash
gcloud iam service-accounts create maarkn-gke-nodes --display-name="maarkn.dev GKE nodes"
NODES="maarkn-gke-nodes@$PROJECT.iam.gserviceaccount.com"
gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$NODES" \
  --role=roles/container.defaultNodeServiceAccount --condition=None
gcloud artifacts repositories add-iam-policy-binding maarkn --location="$REGION" \
  --member="serviceAccount:$NODES" --role=roles/artifactregistry.reader
```

### 3.4 The cluster
```bash
gcloud container clusters create-auto maarkn --region="$REGION" \
  --release-channel=regular --service-account="$NODES"
gcloud container clusters get-credentials maarkn --region="$REGION"
```
Autopilot brings Workload Identity and Dataplane V2 (which enforces the
NetworkPolicies) on its own. The control plane keeps its public endpoint: the
GitHub runners have no fixed addresses, and who gets in is decided by IAM and the
cluster's RBAC.

**`--service-account` is the step that the cluster of 2026-12-23 missed.** It was
created without it, so its first node pool kept the Compute Engine default account;
the default for new nodes was switched to `maarkn-gke-nodes` afterwards, and as a
stopgap the default account received the same two grants of [3.3](#33-the-nodes-service-account)
(`roles/container.defaultNodeServiceAccount` and `artifactregistry.reader` on the
repository). A cluster created with the flag needs no stopgap: never grant those two
to the default account in a new project.

### 3.5 Cloud SQL
Enterprise edition (PostgreSQL 16 and later default to Enterprise Plus, which has
no shared-core tier), shared core, 10 GB SSD that grows by itself, daily backups at
06:00 UTC kept 7, point-in-time recovery for 7 days, deletion protection,
encrypted connections only, and **connector enforcement**: only the Cloud SQL Auth
Proxy and the connectors get in, so the public IP that the instance gets has no
authorized network and needs none. Takes several minutes.
```bash
gcloud sql instances create maarkn-pg --region="$REGION" \
  --database-version=POSTGRES_17 --edition=ENTERPRISE --tier=db-f1-micro \
  --storage-type=SSD --storage-size=10 --storage-auto-increase \
  --backup-start-time=06:00 --retained-backups-count=7 \
  --enable-point-in-time-recovery --retained-transaction-log-days=7 \
  --maintenance-window-day=SUN --maintenance-window-hour=7 \
  --deletion-protection --ssl-mode=ENCRYPTED_ONLY --connector-enforcement=REQUIRED
gcloud sql databases create maarkn --instance=maarkn-pg
DB_PASSWORD=$(openssl rand -hex 32)   # hex: nothing to escape in DATABASE_URL
gcloud sql users create maarkn --instance=maarkn-pg --password="$DB_PASSWORD"
```
`maarkn` is a built-in user, member of `cloudsqlsuperuser`, **not a superuser**: it
can `CREATE EXTENSION vector` (pgvector, supported by Cloud SQL), which the first
migration does, but a dump that creates the extension itself does not restore as is
([§4](#4-first-data)). `$DB_PASSWORD` goes into `DATABASE_URL` in
[3.11](#311-the-secrets).

### 3.6 The app's identity
The app reaches Cloud SQL as the Google service account `maarkn-app`, through
Workload Identity: no key file anywhere. `roles/cloudsql.client` carries a
condition that limits it to this one instance.
```bash
gcloud iam service-accounts create maarkn-app --display-name="maarkn.dev app (GKE)"
APP_GSA="maarkn-app@$PROJECT.iam.gserviceaccount.com"
SQL_ONLY="expression=resource.name == \"projects/$PROJECT/instances/maarkn-pg\" && resource.type == \"sqladmin.googleapis.com/Instance\",title=maarkn-pg-only"
gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$APP_GSA" \
  --role=roles/cloudsql.client --condition="$SQL_ONLY"
gcloud iam service-accounts add-iam-policy-binding "$APP_GSA" --role=roles/iam.workloadIdentityUser \
  --member="serviceAccount:$PROJECT.svc.id.goog[maarkn/maarkn-app]"
```

### 3.7 The deployer's identity and the federation
`deploy.yml` becomes the Google service account `maarkn-deployer` by trading
GitHub's OIDC token, through a Workload Identity Pool. GitHub keeps no key. The
provider's condition accepts a token only from `deploy.yml` on `refs/heads/main` of
this repository, by its numeric id and its owner's (a renamed or recreated
repository with the same name does not pass). A fork changes `maarkN/maarkn.dev`.
```bash
REPO_ID=$(gh api repos/maarkN/maarkn.dev --jq .id)
OWNER_ID=$(gh api repos/maarkN/maarkn.dev --jq .owner.id)
gcloud iam workload-identity-pools create github --location=global --display-name="GitHub Actions"
gcloud iam workload-identity-pools providers create-oidc maarkn-dev \
  --location=global --workload-identity-pool=github \
  --issuer-uri=https://token.actions.githubusercontent.com \
  --attribute-mapping="google.subject=assertion.sub,attribute.repository_id=assertion.repository_id,attribute.repository_owner_id=assertion.repository_owner_id,attribute.ref=assertion.ref,attribute.workflow_ref=assertion.job_workflow_ref" \
  --attribute-condition="assertion.repository_id == '$REPO_ID' && assertion.repository_owner_id == '$OWNER_ID' && assertion.ref == 'refs/heads/main' && assertion.job_workflow_ref == 'maarkN/maarkn.dev/.github/workflows/deploy.yml@refs/heads/main'"

gcloud iam service-accounts create maarkn-deployer --display-name="maarkn.dev deploy (GitHub Actions)"
DEPLOYER="maarkn-deployer@$PROJECT.iam.gserviceaccount.com"
gcloud iam service-accounts add-iam-policy-binding "$DEPLOYER" --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/$NUMBER/locations/global/workloadIdentityPools/github/attribute.repository_id/$REPO_ID"
```
What the deployer may do, and nothing more:
```bash
# push the images
gcloud artifacts repositories add-iam-policy-binding maarkn --location="$REGION" \
  --member="serviceAccount:$DEPLOYER" --role=roles/artifactregistry.writer
# fetch the cluster's credentials; what it may do inside is rbac.yaml's (3.9)
gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$DEPLOYER" \
  --role=roles/container.clusterViewer \
  --condition="expression=resource.name == \"projects/$PROJECT/locations/$REGION/clusters/maarkn\",title=maarkn-cluster-only"
# the backup before every migration, on this instance only
gcloud iam roles create maarknSqlBackup --project="$PROJECT" --title="maarkn.dev SQL backup" --stage=GA \
  --permissions=cloudsql.backupRuns.create,cloudsql.backupRuns.get,cloudsql.backupRuns.list,cloudsql.instances.get
# Cloud SQL checks a backup's permissions on the backup run, a resource under the
# instance (`.../instances/maarkn-pg/backupRuns/<id>`), so this condition takes the
# instance and what lives under it; `$SQL_ONLY` would refuse every backup.
SQL_TREE="expression=resource.name == \"projects/$PROJECT/instances/maarkn-pg\" || resource.name.startsWith(\"projects/$PROJECT/instances/maarkn-pg/\"),title=maarkn-pg-only"
gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$DEPLOYER" \
  --role="projects/$PROJECT/roles/maarknSqlBackup" --condition="$SQL_TREE"
```
The deployer cannot delete a backup, an image or anything in the cluster, read a
Secret through the API, or open a shell in a pod. It can create Jobs and Deployments
in the namespace, and a pod can mount a Secret: what keeps the Secrets in is that
the deployer's credentials exist only inside a run of `deploy.yml` on `main`, which
applies only what `render.sh` renders from the repository.

### 3.8 The tunnel
A remotely managed tunnel: its routes live in Cloudflare, and the pods need only
its token.
```bash
cf tunnels create --name maarkn --config-source cloudflare   # prints the tunnel's id
TUNNEL=<tunnel id>
cat > "$TMP/ingress.json" <<'JSON'
[
  {"hostname": "maarkn.dev", "service": "http://maarkn-app.maarkn.svc.cluster.local:5050"},
  {"service": "http_status:404"}
]
JSON
cf tunnels config update "$TUNNEL" --tunnel-config-ingress @"$TMP/ingress.json"
```
The last rule answers 404 to any other hostname that reaches the tunnel.

### 3.9 Namespace, RBAC and the app's Kubernetes account
`namespace.yaml` (Pod Security "restricted") and `rbac.yaml` (the deployer's Role
in the namespace) are applied by an admin, never by the deploy, which cannot change
its own rights:
```bash
DEPLOYER_GSA="$DEPLOYER" deploy/k8s/render.sh deploy/k8s/namespace.yaml deploy/k8s/rbac.yaml \
  | kubectl apply -f -
```
The deploy runs the migrations as the Kubernetes service account `maarkn-app`
**before** it applies `app.yaml`, which declares that account. On a new cluster,
create it now, with the annotation `app.yaml` gives it (the first deploy's `apply`
then adopts it):
```bash
kubectl -n maarkn create serviceaccount maarkn-app
kubectl -n maarkn annotate serviceaccount maarkn-app iam.gke.io/gcp-service-account="$APP_GSA"
```

### 3.10 The data
**Moving from a production that is running** (another project or account): take its
data out first, with the old cluster's credentials, into a folder outside any
repository, and delete the copies once the new production answers. The database,
read only, through [§4.4](#44-from-your-machine-seed-knowledge-base-projects)'s
proxy pointed at the old instance (a `pg_dump` 17; libpq refuses `?schema=public`):
```bash
pg_dump -Fc -d "${DATABASE_URL%%\?*}" > <folder>/maarkn.dump
```
and what the app wrote on its disk, the uploaded images and the Claude Remote OTA
updates:
```bash
kubectl -n maarkn exec deploy/maarkn-app -c app -- \
  tar -C /data -cf - uploads claude-remote-updates > <folder>/maarkn-data.tar
```
The dump goes in below; the images go in by [§4.3](#43-the-uploaded-images) (and
the updates the same way, into `/data/claude-remote-updates`) once the first deploy
has mounted the disk.

Restore the dump into the empty database now, before the first deploy
([§4.1](#41-restoring-a-dump)): the migrate Job of an empty database creates the
schema, and a dump does not restore over it. For a new site with no data, skip this
step; the first deploy creates the schema and [§4.2](#42-an-empty-database) the rest.

### 3.11 The secrets
`maarkn-env` as in [§2](#2-production-environment), with `$DB_PASSWORD` in
`DATABASE_URL`. Then the tunnel's token, without printing it:
```bash
kubectl -n maarkn create secret generic cloudflared --from-literal=token="$(cf tunnels token get "$TUNNEL")"
kubectl -n maarkn get secret cloudflared -o jsonpath='{.data.token}' | base64 -d | cut -c1-3   # eyJ
```
A token is base64 of a JSON object, so it starts with `eyJ`; anything else (an
error message, JSON around it) means the Secret holds the wrong thing.

### 3.12 The first deploy
Set the variables ([3.13](#313-the-github-variables)), then run the workflow on
`main` (Actions → CI / Deploy → Run workflow, or `gh workflow run deploy.yml --ref main`).
It builds the images, backs up the database, runs the migrate Job (after a restore:
"No pending migrations to apply" and "[fill-project-text] already ran on this
database, nothing to do"), and applies the app, the tunnel and the policies. Its
smoke test goes through Cloudflare, so before [3.15](#315-dns) it fails while the
domain still points elsewhere: check the pods instead (`kubectl -n maarkn get pods`,
three running, the app `2/2`).

Then the uploaded images, into the disk the app now mounts
([§4.3](#43-the-uploaded-images)).

### 3.13 The GitHub variables
In the environment **Production** (Settings → Environments; `deploy.yml` says
`production`: the names are case-insensitive). Variables, not secrets: none of them
is a credential.
```bash
v() { gh variable set "$1" --env Production --repo maarkN/maarkn.dev --body "$2"; }
v GCP_PROJECT_ID "$PROJECT"
v GCP_REGION "$REGION"
v GKE_CLUSTER maarkn
v GAR_REPOSITORY "$REGION-docker.pkg.dev/$PROJECT/maarkn"
v CLOUDSQL_INSTANCE "$PROJECT:$REGION:maarkn-pg"
v GCP_WIF_PROVIDER "projects/$NUMBER/locations/global/workloadIdentityPools/github/providers/maarkn-dev"
v GCP_DEPLOYER_SA "$DEPLOYER"
v APP_GSA "$APP_GSA"
# optional: NEXT_PUBLIC_TERMINAL_ASK_FALLBACK (default false), SITE_URL (default https://maarkn.dev)
# only main may deploy to the environment, a third lock beside the job's `if` and the federation
gh api -X PUT repos/maarkN/maarkn.dev/environments/Production --input - <<<'{"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}'
gh api -X POST repos/maarkN/maarkn.dev/environments/Production/deployment-branch-policies -f name=main -f type=branch
```
Every push to `main` deploys, with no one to approve it. Add *required reviewers* to
the environment for a manual gate before each release.

### 3.14 The disk's snapshots
`standard-rwo` creates the disk only when the first pod mounts it, so this comes
after the first deploy. A daily snapshot at 07:00 UTC, kept 14 days, and kept even
if the disk is deleted:
```bash
gcloud compute resource-policies create snapshot-schedule maarkn-data-daily --region="$REGION" \
  --daily-schedule --start-time=07:00 --max-retention-days=14 \
  --on-source-disk-delete=keep-auto-snapshots --storage-location="$REGION"
PV=$(kubectl -n maarkn get pvc maarkn-data -o jsonpath='{.spec.volumeName}')
ZONE=$(gcloud compute disks list --filter="name=$PV" --format='value(zone.basename())')
gcloud compute disks add-resource-policies "$PV" --zone="$ZONE" --resource-policies=maarkn-data-daily
```
The class's reclaim policy is `Delete`: deleting the PVC, or the namespace, deletes
the disk (its snapshots stay). To keep the disk in that case too:
`kubectl patch pv "$PV" -p '{"spec":{"persistentVolumeReclaimPolicy":"Retain"}}'`.

### 3.15 DNS
Last, once the pods are up: the apex becomes a proxied CNAME to the tunnel
(Cloudflare flattens it). Until this step visitors still reach the old origin.
```bash
cf dns records list -z maarkn.dev          # the apex record's id, and the zone's
cat > "$TMP/apex.json" <<JSON
{"type": "CNAME", "name": "maarkn.dev", "content": "$TUNNEL.cfargotunnel.com", "proxied": true, "ttl": 1}
JSON
cf dns records update <record id> -z <zone id> --body @"$TMP/apex.json"
#  no record yet: cf dns records create -z <zone id> --body @"$TMP/apex.json"
rm -rf "$TMP"
```
Then [§11](#11-checking-production-after-a-deploy), and run the workflow once more:
its smoke test now passes. The cache rule of [§9](#9-cdn-cache-cloudflare) belongs
to the zone and carries over.

## 4. First data

### 4.1 Restoring a dump
The procedure that put the backup of 2026-12-23 02:00 UTC (a `pg_dump` archive of
the droplet's Postgres 17, pgvector 0.8.7, the version Cloud SQL has) into
production: a temporary pod in the namespace with the Postgres 17 tools and the
proxy, the extension created by `maarkn` first, then `pg_restore` without the dump's
own extension entries, because `maarkn` is not a superuser. Result: exit 0, the 48
tables with the same row counts as the source.

The dump holds personal data: keep it out of any repository, and delete every copy
at the end.
```bash
cat > "$TMP/restore.yaml" <<YAML
apiVersion: v1
kind: Pod
metadata:
  name: restore
  namespace: maarkn
spec:
  serviceAccountName: maarkn-app
  restartPolicy: Never
  securityContext:
    runAsNonRoot: true
    runAsUser: 999      # postgres, in the pgvector image
    runAsGroup: 999
    seccompProfile: {type: RuntimeDefault}
  initContainers:
    - name: cloud-sql-proxy
      image: gcr.io/cloud-sql-connectors/cloud-sql-proxy:2.28.2
      restartPolicy: Always
      args: ["--port=5432", "$PROJECT:$REGION:maarkn-pg"]
      securityContext:
        runAsUser: 65532
        allowPrivilegeEscalation: false
        readOnlyRootFilesystem: true
        capabilities: {drop: ["ALL"]}
  containers:
    - name: pg
      image: pgvector/pgvector:pg17
      command: ["sleep", "7200"]
      env: [{name: HOME, value: /tmp}]
      securityContext:
        allowPrivilegeEscalation: false
        capabilities: {drop: ["ALL"]}
YAML
kubectl apply -f "$TMP/restore.yaml"
kubectl -n maarkn wait --for=condition=Ready pod/restore --timeout=5m
kubectl -n maarkn cp <the dump> restore:/tmp/backup.dump -c pg
kubectl -n maarkn exec -it restore -c pg -- bash
```
Inside the pod:
```bash
export PGHOST=127.0.0.1 PGUSER=maarkn PGDATABASE=maarkn
read -rs PGPASSWORD && export PGPASSWORD      # the database password
psql -v ON_ERROR_STOP=1 -c 'CREATE EXTENSION IF NOT EXISTS vector'
pg_restore -l /tmp/backup.dump \
  | grep -v -E 'EXTENSION - vector|COMMENT - EXTENSION vector' > /tmp/toc.list
pg_restore -d maarkn --no-owner --no-acl --exit-on-error --single-transaction \
  -L /tmp/toc.list /tmp/backup.dump; echo "exit $?"
```
`--single-transaction` with `--exit-on-error`: a failure leaves the database as
empty as it was. Compare the row counts with the source's (the same query on a
local restore of the dump):
```sql
SELECT table_name, (xpath('/row/c/text()', query_to_xml(
  format('SELECT count(*) AS c FROM %I.%I', table_schema, table_name), false, true, '')))[1]::text::int AS rows
FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY 1;
```
Then `exit`, `kubectl -n maarkn delete pod restore`, and delete the dump.

### 4.2 An empty database
The first deploy's migrate Job creates the schema (the first migration creates the
extension). The admin user and the seed projects come from your machine, through a
local proxy ([4.4](#44-from-your-machine-seed-knowledge-base-projects)):
`ADMIN_EMAIL=... ADMIN_PASSWORD=... pnpm db:seed`. It creates the admin user and the
projects of the seed, with their text in both languages and the three success cases
(without projects the public site falls back to the built-in list). **Change the
admin password after the first login.**

### 4.3 The uploaded images
They live on the disk, under `uploads/`, and the app serves them from
`/data/uploads`. From a copy on your machine into the running pod:
```bash
COPYFILE_DISABLE=1 tar -C <the uploads folder> -cf - . \
  | kubectl -n maarkn exec -i deploy/maarkn-app -c app -- tar -C /data/uploads -xf -
kubectl -n maarkn exec deploy/maarkn-app -c app -- ls /data/uploads
```
(`COPYFILE_DISABLE=1` keeps macOS's `tar` from adding `._` files.) The 12 images of
the backup were restored on 2026-12-23. The Claude Remote OTA updates
(`/data/claude-remote-updates`) were not in the backup and were not recovered:
publishing again recreates them ([§8](#8-backups-and-the-way-back)).

### 4.4 From your machine: seed, knowledge base, projects
`db:seed`, `db:ingest` and `db:sync-projects` run from a checkout on your machine,
against production, through a local Cloud SQL Auth Proxy:
```bash
gcloud auth application-default login        # the proxy connects as you
cloud-sql-proxy --port 5434 <project>:<region>:maarkn-pg   # leave it running
# in another terminal, from the checkout (pnpm install done):
export DATABASE_URL="$(kubectl -n maarkn get secret maarkn-env -o jsonpath='{.data.DATABASE_URL}' \
  | base64 -d | sed 's/127.0.0.1:5432/127.0.0.1:5434/')"
OPENAI_API_KEY=<key> pnpm db:ingest      # the knowledge base, again after every edit of knowledge/
pnpm db:sync-projects                    # a project added to src/lib/projects.ts (§7)
unset DATABASE_URL                       # then Ctrl-C the proxy
```
Port 5434 keeps clear of the local development database (5433) and of a local
Postgres (5432).

**`db:ingest` only from the checkout that holds the corpus.** `knowledge/` (the CV and
the project dossiers, [`knowledge/README.md`](./knowledge/README.md)) is git-ignored
and lives only on the owner's machine: neither the pipeline's checkout nor its
images have it. The script deletes the curated chunks before inserting what it
read, so run anywhere else it leaves the assistant with nothing but that README.
The corpus in the database today is the one in the backup of 2026-12-23.

## 5. The deploy (GitHub Actions)
`.github/workflows/deploy.yml` runs on every push to `main`, and by hand from
*Run workflow*. No runner of ours is involved: both jobs run on GitHub's
`ubuntu-latest`.
1. **`ci`**: `pnpm install` → `pnpm lint` → `pnpm build` without a database, which
   is also the type check.
2. **`deploy`**, only after `ci` passes, only on `main`, in the environment
   **Production**, one at a time (`concurrency`, never cancelled):
   1. checks out **the commit `ci` tested** (`github.sha`), not whatever `main` points
      at by then, and checks that the environment's variables are set;
   2. trades the job's OIDC token for the deployer (`google-github-actions/auth`,
      the federation of [3.7](#37-the-deployers-identity-and-the-federation));
   3. builds and pushes `migrate` (the Dockerfile's `builder` stage, which has the
      Prisma CLI and tsx) and `app` (the `runner` stage) to `GAR_REPOSITORY`, tagged
      by the full commit, with `NEXT_PUBLIC_TERMINAL_ASK_FALLBACK` as a build arg;
   4. fetches the cluster's credentials and checks that `rbac.yaml` is applied;
   5. **backs up the database**: an on-demand Cloud SQL backup, and the job stops if
      it fails: nothing migrates without a way back;
   6. **migrates**: a Job `migrate-<commit>-<run>-<attempt>` from the `migrate` image,
      with the proxy as a sidecar, runs `prisma migrate deploy` and then
      `fill-project-text.ts` ([§7](#7-project-text)), and the step prints its logs. If it
      fails, the deploy stops there with the previous version still serving. The step
      prints the logs, the pod's description and the Job's events: a Job that reached
      its 15-minute deadline has no pod left to read, and a finished Job is removed
      after a week;
   7. applies `network-policy.yaml`, `app.yaml` and `cloudflared.yaml`, with the
      images pinned by digest, and waits for both rollouts;
   8. asks for `/robots.txt` through Cloudflare, as a visitor would.

The app is one replica with a ReadWriteOnce disk, so its strategy is `Recreate`:
the old pod stops before the new one starts, and every deploy has **a few seconds**
in which Cloudflare answers with its 502 page. An app that never gets ready leaves
the site down until the way back ([§6](#6-operations)), which the workflow never
takes on its own.

The type check runs once, in `ci`: the Dockerfile sets `SKIP_TYPECHECK=1`
(`next.config.ts`). It moved there after the droplet that built the images until
2026-12 was OOM-killed 22 minutes into the check, which the GitHub runner does in
seconds. Never set `SKIP_TYPECHECK` where a type check has not already run.

The security of this file, which the repository being public makes load-bearing:
- no `pull_request` nor `pull_request_target` trigger, ever: nobody else's code runs
  where the deployer's token can be minted;
- `permissions: {}` at the top, and each job narrows it: `contents: read` for both,
  `id-token: write` only on `deploy`;
- the second lock is in Google Cloud: the provider accepts only `deploy.yml` on `main`
  of this repository and its owner, by numeric id, so another workflow, a branch or a
  fork cannot become the deployer even with `id-token: write`;
- inside the cluster the deployer has only `rbac.yaml`: no Secret, no `exec`, no
  `port-forward`, no `delete`.

**Building by hand**, when GitHub Actions cannot (the images of 2026-12-23 were built
this way): Cloud Build, as the service account `maarkn-build` (`roles/logging.logWriter`,
`artifactregistry.writer` on the repository, and a private staging bucket
`gs://<project>-maarkn-build`), about 3 minutes on `E2_HIGHCPU_8`. The upload skips
what `.gitignore` skips, so `knowledge/` and any `.env` stay on your machine. Then
apply the manifests as in step 7 above, with `APP_IMAGE`, `MIGRATE_IMAGE` and
`MIGRATE_JOB` exported.
```bash
SHA=$(git rev-parse HEAD); REPO=<region>-docker.pkg.dev/<project>/maarkn
cat > "$TMP/cloudbuild.yaml" <<'YAML'
steps:
  - name: gcr.io/cloud-builders/docker
    args: [build, --target, builder, --build-arg, NEXT_PUBLIC_TERMINAL_ASK_FALLBACK=false, -t, "${_REPO}/migrate:${_SHA}", .]
  - name: gcr.io/cloud-builders/docker
    args: [build, --build-arg, NEXT_PUBLIC_TERMINAL_ASK_FALLBACK=false, -t, "${_REPO}/app:${_SHA}", .]
images: ["${_REPO}/app:${_SHA}", "${_REPO}/migrate:${_SHA}"]
options: {machineType: E2_HIGHCPU_8, logging: CLOUD_LOGGING_ONLY}
YAML
gcloud builds submit --region=<region> --config="$TMP/cloudbuild.yaml" \
  --substitutions="_REPO=$REPO,_SHA=$SHA" \
  --service-account="projects/<project>/serviceAccounts/maarkn-build@<project>.iam.gserviceaccount.com" \
  --gcs-source-staging-dir="gs://<project>-maarkn-build/source" .
```

## 6. Operations
As an admin (`gcloud container clusters get-credentials maarkn --region=<region>`).
The deployer can read pods and logs but not open a shell: a shell in production is
an admin's.
```bash
make k8s-status                       # pods, rollouts, migration Jobs, recent events
make k8s-logs S=app                   # or S=proxy, S=cloudflared
kubectl -n maarkn get pods,deploy,jobs,pvc                    # app 2/2, cloudflared 1/1 ×2
kubectl -n maarkn logs job/<migrate job> -c migrate           # a deploy's migrations
kubectl -n maarkn rollout restart deployment/maarkn-app       # a few seconds of 502
kubectl -n maarkn exec -it deploy/maarkn-app -c app -- sh     # admins only
```

**Rollback**: `make k8s-rollback`, or `kubectl -n maarkn rollout undo deployment/maarkn-app`,
puts the previous image back in a minute (the Deployment keeps five revisions). It is
the way back for the minutes in between: the next push to `main` deploys `main`
again, so the lasting way back is reverting the commit on `main` through a pull
request and letting the deploy run. Neither undoes a migration, and neither needs
to: they are additive, and the previous version works on the newer schema.

**What else restarts the app**: the cluster's node upgrades (Autopilot, release
channel *regular*) move the pod, with the same seconds of 502 as a deploy. Cloud SQL's
maintenance window is Sunday at 07:00 UTC.

**Cost**, approximately, in us-east1: the pods about US$ 25 a month (the app's
500m / 1 GiB, the proxy and two small cloudflared), Cloud SQL `db-f1-micro` with 10 GB
about US$ 10, the disk and its snapshots about US$ 1, Artifact Registry cents. The
cluster's fee is covered by GKE's free-tier credit, which covers one Autopilot or
zonal cluster per billing account. No load balancer.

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

`db:fill-project-text` runs on every deploy, in the migrate Job, and acts on one: the
first run leaves a row in `DataMigration`, and the next ones stop there. A field
cleared or a success case unmarked in the backoffice stays that way. A database that
had no projects when the table was created starts with the row: there is nothing to
complete.

The order of a deploy ([§5](#5-the-deploy-github-actions)): the backup, then the
migrate Job (the additive migration, then `db:fill-project-text`; if the script fails,
the deploy stops with the previous version still serving), then the new app. The
text is already there, so no page is ever without it.

A project added to `src/lib/projects.ts` reaches the database with `pnpm db:sync-projects`
from your machine ([§4.4](#44-from-your-machine-seed-knowledge-base-projects)).

The CLI version (`/[lang]/terminal`) is prerendered at build time, without a database:
its `projects` command shows the seed until the page revalidates (up to one hour after
the build, or at the first save in `/admin/projects`). Listing, detail pages and social
cards read the database on every request.

## 8. Backups and the way back
- **Database**: Cloud SQL's automated backups (daily at 06:00 UTC, the last 7),
  point-in-time recovery for 7 days, and an **on-demand backup before every
  deploy's migrations**, described `pre-deploy <commit>`. The on-demand ones are not
  pruned: they stay until someone deletes them, and the deployer cannot. List and
  prune now and then:
  ```bash
  gcloud sql backups list --instance=maarkn-pg --filter="type=ON_DEMAND"
  gcloud sql backups delete <backup id> --instance=maarkn-pg
  ```
  Deletion protection keeps the instance itself from being deleted by mistake.
- **Sent documents** (the PDF a recruiter received, up to 3 MB each) → in the
  database, table `SentDocument`, not on the disk (ADR 0002). So every Cloud SQL
  backup carries them, and the database grows with them: at most 10 per application
  (the database holds it too), 30 MB per application at worst. The storage grows by
  itself and never shrinks. Measure it through the local proxy of
  [§4.4](#44-from-your-machine-seed-knowledge-base-projects):
  ```bash
  # libpq refuses Prisma's ?schema=public, hence the cut
  psql "${DATABASE_URL%%\?*}" -c 'SELECT count(*), pg_size_pretty(sum("sizeBytes")::bigint) FROM "SentDocument"'
  ```
  The database refuses to change or delete a sent document, and an application that
  has one cannot be deleted. Moving the files out of the database is a change of its
  own (ADR 0002, Consequences).
- **Uploaded images** → the disk `maarkn-data` (`uploads/`), with a daily snapshot
  kept 14 days ([3.14](#314-the-disks-snapshots)); restoring one is
  [below](#restoring-the-disk-from-a-snapshot).
- **Claude Remote OTA updates** → the same disk (`claude-remote-updates/`, mounted at
  `/data/claude-remote-updates`): content-addressed assets and signed manifests served
  under `/api/claude-remote/updates/` (Expo Updates protocol), per channel
  (`expo-channel-name`, default `production`). Publishing needs
  `CLAUDE_REMOTE_UPDATES_TOKEN` (any channel) or `CLAUDE_REMOTE_UPDATES_DEV_TOKEN`
  (only `development`) in `maarkn-env` (without either the publish routes answer 404)
  and is done from the Claude Remote repo (`pnpm --filter @claude-remote/mobile update:publish`).
  The manifests arrive already signed: the signing key never lives on the server.
  Losing them only means publishing again, which is what the move of 2026-12-23
  requires: they were not in the backup.

### Going back to a backup
Most bad deploys only need the code back ([§6](#6-operations)): the migrations are
additive, so the previous version works on the newer database (its migrate Job answers
"No pending migrations to apply").

Bring data back only when the data itself has to go back. **Never restore over the
live instance**: `gcloud sql backups restore` onto `maarkn-pg` replaces everything
written since the backup, sent documents included, and keeps no copy of it. Restore
into a new instance, look at it, then point the app at it:
```bash
# 1. If the backup predates a migration, the code of its version first: revert on
#    main and wait for the deploy.
# 2. A new instance with the data of a moment (up to 7 days back)...
gcloud sql instances clone maarkn-pg maarkn-pg-<date> --point-in-time=<2026-12-23T05:00:00Z>
#    ...or of one backup, into an instance created first with the flags of §3.5:
gcloud sql backups list --instance=maarkn-pg
gcloud sql backups restore <backup id> --backup-instance=maarkn-pg --restore-instance=maarkn-pg-<date>
# 3. Look at it from your machine: §4.4's proxy, with the new instance's name.
```
Both copy the users and their passwords, so `DATABASE_URL` stays as it is. With the
proxy, **switching instance means changing `CLOUDSQL_INSTANCE` and redeploying**, after
the two IAM grants that name the instance follow it:
```bash
NEW=maarkn-pg-<date>
NEW_ONLY="expression=resource.name == \"projects/$PROJECT/instances/$NEW\" && resource.type == \"sqladmin.googleapis.com/Instance\",title=$NEW-only"
gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$APP_GSA" \
  --role=roles/cloudsql.client --condition="$NEW_ONLY"
NEW_TREE="expression=resource.name == \"projects/$PROJECT/instances/$NEW\" || resource.name.startsWith(\"projects/$PROJECT/instances/$NEW/\"),title=$NEW-only"
gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$DEPLOYER" \
  --role="projects/$PROJECT/roles/maarknSqlBackup" --condition="$NEW_TREE"
gh variable set CLOUDSQL_INSTANCE --env Production --repo maarkN/maarkn.dev --body "$PROJECT:$REGION:$NEW"
gh workflow run deploy.yml --ref main
```
The old instance then holds everything written after the backup: copy what must stay
(through the proxy) before removing its grants and deleting it, which needs
`--no-deletion-protection` first. When only a few rows have to come back, skip the
switch: copy them from the clone to the live database through the proxy, and delete
the clone.

**Do not run `pg_restore --clean` over a live database with a dump older than one
of its migrations.** `--clean` drops only the objects the dump knows. A table the
migration created still references the old ones, so the drops fail, the old tables
keep their current rows, and `_prisma_migrations` comes back without the migration
while its table stays: the next deploy stops with `P3018`. Measured with the dump
taken before `sent_documents`: exit 1, 15 errors, `Application` not restored. A dump
goes into an empty database, as in [§4.1](#41-restoring-a-dump).

### Restoring the disk from a snapshot
Never over the live disk: a new disk from the snapshot, mounted by a temporary pod,
and the files you need copied back into the app. As an admin:
```bash
gcloud compute snapshots list --filter="sourceDisk~$PV" --sort-by=~creationTimestamp
gcloud compute disks create maarkn-data-restore --zone="$ZONE" --type=pd-balanced \
  --source-snapshot=<snapshot>
cat > "$TMP/disk-restore.yaml" <<YAML
apiVersion: v1
kind: PersistentVolume
metadata: {name: maarkn-data-restore}
spec:
  storageClassName: standard-rwo
  capacity: {storage: 10Gi}
  accessModes: ["ReadWriteOnce"]
  persistentVolumeReclaimPolicy: Retain
  claimRef: {namespace: maarkn, name: maarkn-data-restore}
  csi: {driver: pd.csi.storage.gke.io, volumeHandle: "projects/$PROJECT/zones/$ZONE/disks/maarkn-data-restore", fsType: ext4}
  nodeAffinity:
    required:
      nodeSelectorTerms:
        - matchExpressions: [{key: topology.gke.io/zone, operator: In, values: ["$ZONE"]}]
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata: {name: maarkn-data-restore, namespace: maarkn}
spec:
  storageClassName: standard-rwo
  volumeName: maarkn-data-restore
  accessModes: ["ReadWriteOnce"]
  resources: {requests: {storage: 10Gi}}
---
apiVersion: v1
kind: Pod
metadata: {name: disk-restore, namespace: maarkn}
spec:
  restartPolicy: Never
  automountServiceAccountToken: false
  securityContext: {runAsNonRoot: true, runAsUser: 1001, runAsGroup: 1001, seccompProfile: {type: RuntimeDefault}}
  containers:
    - name: files
      image: busybox:1.37
      command: ["sleep", "3600"]
      securityContext: {allowPrivilegeEscalation: false, capabilities: {drop: ["ALL"]}}
      volumeMounts: [{name: data, mountPath: /restore, readOnly: true}]
  volumes: [{name: data, persistentVolumeClaim: {claimName: maarkn-data-restore, readOnly: true}}]
YAML
kubectl apply -f "$TMP/disk-restore.yaml"
kubectl -n maarkn wait --for=condition=Ready pod/disk-restore --timeout=5m
kubectl -n maarkn exec disk-restore -- tar -C /restore/uploads -cf - <files or .> \
  | kubectl -n maarkn exec -i deploy/maarkn-app -c app -- tar -C /data/uploads -xf -
kubectl delete -f "$TMP/disk-restore.yaml"
gcloud compute disks delete maarkn-data-restore --zone="$ZONE"
```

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
  script from the origin, through the tunnel.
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

**Once, after the first deploy that sends the header** (or in a zone that cached the
site before it). What the CDN already holds stays there until it expires, up to a year.
Purge the zone once (`--dry-run` shows the request first) and check:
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
   API is already enabled; not the one production runs in). It must belong to the
   maarkn.dev organization, or *Internal* is not offered in step 2. In a fork: create one
   and enable *Google Calendar API* under *APIs & Services → Library*.
2. **Consent screen** (*Google Auth Platform*):
   - *Branding*: app name (e.g. `maarkn.dev backoffice`), support e-mail and developer
     contact.
   - *Audience*: user type **Internal**. Only accounts of the organization can consent,
     there is no *Testing* status to publish from, and Google asks for no verification.
   - *Data access → Add or remove scopes*: add the three scopes of the table above, and
     nothing else.
3. **Client** (*Clients → Create client*): type **Web application**. Under *Authorized
   redirect URIs* add the two return addresses above. No JavaScript origin is needed.
   Copy the client id and secret into `maarkn-env` as `GOOGLE_CALENDAR_CLIENT_ID` and
   `GOOGLE_CALENDAR_CLIENT_SECRET` ([§2](#2-production-environment)). They never go into
   the repository.
4. **Encryption key.** `openssl rand -base64 32` into `GOOGLE_CALENDAR_TOKEN_KEY`. It seals
   the refresh token in the database (AES-256-GCM) and is separate from `AUTH_SECRET` so
   either can be rotated alone; rotating it means connecting again. Without it the
   connection stays unavailable, with the reason, instead of storing the token in clear.
   Optionally pin `GOOGLE_CALENDAR_REDIRECT_URI` to the production address; without it the
   app uses the origin of the request plus `/api/admin/google-calendar/callback`.
5. **Restart the app** so it reads the new variables:
   `kubectl -n maarkn rollout restart deployment/maarkn-app`.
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

## 11. Checking production after a deploy
The workflow's smoke test only proves that a page answers through Cloudflare. After a
deploy that changes more than copy, in production: only the e2e cases that read
(`E2E_BASE=https://maarkn.dev node scripts/e2e-site.mjs --only indexação:`, then
`--only identidade:` and `--only endereços:`). The whole suite is for a local server: its
assistant case asks real questions, which spend the OpenAI quota and land among the
backoffice's conversations. Then, by hand: one message from the contact form, which
reaches the mailbox; one question to the assistant; the sign-in; the agenda with Google
connected; an MCP call with the daily key; Lighthouse on the phone profile with
`E2E_BASE=https://maarkn.dev node scripts/lighthouse.mjs` (the home, the projects, a
project and the career); and the previews of a link in the validators of LinkedIn and X.
The MCP call:
```bash
curl -s https://maarkn.dev/api/mcp -H "Authorization: Bearer <the key>" \
  -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

**Rehearse a risky deploy first, on a copy of the data, on your machine.** The copy
holds personal data: keep it out of any repository, and delete it at the end. Run it
in a worktree of its own, never in the checkout you work in: a fresh worktree has no
`.env`, so the server sees only what the lines below give it, and every value is the
rehearsal's. Left out on purpose, and checked in production after the deploy instead:
`RESEND_API_KEY` (the contact form logs the message on the server), `GOOGLE_CALENDAR_*`
(the agenda shows the integration off; the copy's Google token stays encrypted with the
production key, unread), `OPENAI_API_KEY` (the assistant gives its canned replies, which
the e2e suite expects) and the production `MCP_KEY_PEPPER` (the copy's keys do not
validate under the rehearsal's pepper, so the MCP check uses a key created in the
rehearsal). Do not copy production's environment to make a check pass: the copy would
then send email through Resend, write to the real Google Calendar and spend the OpenAI
quota.
```bash
# The copy, read only, through §4.4's proxy (a pg_dump 17; libpq refuses ?schema=public).
D=$(mktemp -d)
pg_dump -Fc -d "${DATABASE_URL%%\?*}" > "$D/copy.dump"
# A worktree at the commit production runs (the image's tag), and a Postgres, both new.
PROD=$(kubectl -n maarkn get deploy maarkn-app -o jsonpath='{.spec.template.spec.containers[0].image}' \
  | sed -E 's#.*/app:([0-9a-f]{40}).*#\1#')
git fetch origin && git worktree add --detach "$D/worktree" "$PROD" && cd "$D/worktree"
docker run -d --name rehearsal-pg -e POSTGRES_USER=maarkn -e POSTGRES_PASSWORD=rehearsal \
  -e POSTGRES_DB=maarkn -p 127.0.0.1:5499:5432 pgvector/pgvector:pg17
# Ready over TCP, not the socket: the image's first-boot server answers on the socket and then stops.
until docker exec rehearsal-pg pg_isready -h 127.0.0.1 -U maarkn -d maarkn -q; do sleep 1; done
docker exec -i rehearsal-pg pg_restore -U maarkn -d maarkn --no-owner --no-acl \
  --exit-on-error --single-transaction < "$D/copy.dump"
export DATABASE_URL="postgresql://maarkn:rehearsal@127.0.0.1:5499/maarkn?schema=public"
export AUTH_SECRET="$(openssl rand -base64 32)" MCP_KEY_PEPPER="$(openssl rand -base64 48)"

# 1. The version in production, as it is.
pnpm install --frozen-lockfile && env -u DATABASE_URL pnpm build
pnpm exec next start -H 127.0.0.1 -p 5090   # 127.0.0.1: the copy is not served to your network
#    open /en, /pt-BR/projects and /admin (your real password: the copy has your user); Ctrl-C

# 2. The deploy: the commit it takes, in its order.
git switch --detach origin/main
pnpm install --frozen-lockfile && env -u DATABASE_URL pnpm build
pnpm exec prisma migrate deploy && pnpm db:fill-project-text   # what the migrate Job runs
pnpm exec next start -H 127.0.0.1 -p 5090
#    E2E_BASE=http://127.0.0.1:5090 CDP_PORT=9400 node scripts/e2e-site.mjs, in another terminal

# 3. The way back, code only: the version in production, on the migrated copy.
git switch --detach "$PROD"
pnpm install --frozen-lockfile && env -u DATABASE_URL pnpm build
pnpm exec next start -H 127.0.0.1 -p 5090   # the same pages open; Ctrl-C

# The end: the worktree, the Postgres and the dump.
cd - && git worktree remove --force "$D/worktree"
docker rm -f -v rehearsal-pg && rm -rf "$D"
```
The local container's `maarkn` is a superuser, so the dump's own extension entries
restore there as they are; only Cloud SQL needs [§4.1](#41-restoring-a-dump)'s filter.

## Self-hosting on a Docker host
The alternative for forks, and how maarkn.dev ran until 2026-12-23: **Next.js
(standalone) + Postgres/pgvector + Traefik v3.6 (TLS)**, via `docker-compose.prod.yml`,
from the repository root. `deploy.yml` does not deploy there: a Docker host is updated
by hand. The comments in the compose file hold the Traefik notes (the DNS-01 challenge
on Cloudflare, the optional dashboard, the Docker socket).

Network topology: Traefik and the app share the public `web` network; the app and
Postgres share a private `internal` network (`internal: true`), so the database is
never reachable from Traefik or the public entrypoints.

1. **Host**: Docker + Docker Compose v2; a DNS **A record** for the domain → the host's
   public IP; inbound **80** and **443** (80 serves the HTTP→HTTPS redirect), **22**
   only from your own IP. With less than 2 GB of RAM, add swap before building on the
   host (`next build` is memory-hungry):
   ```bash
   sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile
   sudo mkswap /swapfile && sudo swapon /swapfile
   echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
   ```
2. **`.env`** next to `docker-compose.prod.yml` (git-ignored): the variables of
   [§2](#2-production-environment), plus the ones of this stack. Use the **same**
   password in `POSTGRES_PASSWORD` and inside `DATABASE_URL`;
   `NEXT_PUBLIC_TERMINAL_ASK_FALLBACK` goes here too, and the compose file forwards it
   to the build as an arg (it takes effect on the next `up --build`).
   ```dotenv
   POSTGRES_USER=maarkn
   POSTGRES_PASSWORD=<strong-random-password>
   POSTGRES_DB=maarkn
   DATABASE_URL=postgresql://maarkn:<strong-random-password>@postgres:5432/maarkn?schema=public
   APP_DOMAIN=maarkn.dev
   ACME_EMAIL=you@example.com
   # Cloudflare API token for the DNS-01 challenge (Zone > DNS > Edit + Zone > Zone > Read
   # on the zones served here, limited to this server's IP)
   CF_DNS_API_TOKEN=<token>
   ADMIN_EMAIL=you@example.com
   ADMIN_PASSWORD=<strong-admin-password>
   ```
3. **Database, seed, knowledge base, app**:
   ```bash
   docker compose -f docker-compose.prod.yml up -d postgres
   docker compose -f docker-compose.prod.yml run --rm migrate    # prisma migrate deploy + project text
   docker compose -f docker-compose.prod.yml run --rm --entrypoint sh migrate -c "npm run db:seed"     # first time only
   docker compose -f docker-compose.prod.yml run --rm --entrypoint sh migrate -c "npm run db:ingest"   # knowledge/ must be on the host
   docker compose -f docker-compose.prod.yml up -d --build
   # with no other Traefik on the host: --profile standalone-traefik up -d
   ```
   Traefik obtains a Let's Encrypt certificate for `APP_DOMAIN` through the DNS-01
   challenge on Cloudflare (`CF_DNS_API_TOKEN`), so it works with the Cloudflare proxy
   on, and the zone can use SSL mode "Full (strict)". `knowledge/` is git-ignored: copy
   it into the clone on the host (`git reset --hard` never touches ignored files), and
   re-run the ingest after every edit.
4. **Updating**:
   ```bash
   git pull
   docker compose -f docker-compose.prod.yml build migrate      # `run` reuses an old image
   docker compose -f docker-compose.prod.yml exec -T postgres \
     sh -c 'pg_dump -Fc -U "$POSTGRES_USER" -d "$POSTGRES_DB"' > <backups>/pre-deploy-$(date -u +%Y%m%dT%H%M%SZ).dump
   docker compose -f docker-compose.prod.yml run --rm migrate   # apply new migrations, fill project text
   docker compose -f docker-compose.prod.yml up -d --build app  # rebuild + restart
   ```
   Build `migrate` **before** migrating: it is the `builder` stage, and `docker compose
   run` reuses an existing image, so migrating first applies the *previous* version's
   migrations and reports "No pending migrations" with new ones waiting. Build `migrate`
   and `app` in two commands, not one: one `build` builds both in parallel, two
   `next build` at once on a small host. The dump before every migration is the only
   undo for one: go no further if it fails. The `Makefile`'s targets without `k8s-`
   wrap these commands (`make bootstrap`, `make deploy`), without the dump: take it
   first.
5. **Client IP**: this Traefik trusts no forwarded header by default, so it rewrites
   `X-Forwarded-For` with the address that connected to it. With Cloudflare's proxy in
   front, that address is Cloudflare's, and every per-IP limit would key on an edge's
   address: trust Cloudflare's ranges in `--entrypoints.websecure.forwardedHeaders.trustedIPs`
   and set `TRUSTED_PROXY_HOPS=2` in the same change, or keep the proxy off.
6. **Persistence**: the uploads in the `maarkn-uploads` volume (`/data/uploads`), the
   database in `maarkn-pg-data`, the Claude Remote updates in `claude-remote-updates`.
   Back up the volumes (`docker run --rm -v ...`) and keep the dumps off the host too.
   The `pgvector/pgvector:pg17` image ships the `vector` extension.

**Going back to a dump** on the Docker host: into a new database, then swap the names.
Nothing live changes until the swap, and a failed restore leaves everything as it was:
```bash
P="docker compose -f docker-compose.prod.yml exec -T postgres"
DUMP=<backups>/pre-deploy-20261201T120000Z.dump   # the one taken before the deploy you undo
$P sh -c 'createdb -U "$POSTGRES_USER" "${POSTGRES_DB}_restore"'
$P sh -c 'pg_restore -U "$POSTGRES_USER" -d "${POSTGRES_DB}_restore" --exit-on-error --single-transaction' < "$DUMP"
# The app must be stopped: a database with sessions cannot be renamed.
docker compose -f docker-compose.prod.yml stop app
$P sh -c 'psql -U "$POSTGRES_USER" -d postgres -v ON_ERROR_STOP=1 \
  -c "ALTER DATABASE \"$POSTGRES_DB\" RENAME TO \"${POSTGRES_DB}_before_restore\"" \
  -c "ALTER DATABASE \"${POSTGRES_DB}_restore\" RENAME TO \"$POSTGRES_DB\""'
docker compose -f docker-compose.prod.yml up -d app
```
If the restore fails, nothing live changed: `dropdb` the half-made `_restore` and look
at the error. After the swap, `${POSTGRES_DB}_before_restore` holds the database as it
was, with every sent document attached after the dump: dump it before dropping it, since
it takes as much disk as the live one. The next deploy of the newer code applies its
migration again over the restored database. Checked on a pgvector/pgvector:pg17
container on 2026-11-29, with the dump taken before `sent_documents`: `pg_restore`
exit 0, the live database back to the dump, the attached document in
`_before_restore`, and the migration applied again on the next `migrate`.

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
- The slim runtime image has no Prisma CLI / tsx by design — migrations run from the
  `migrate` image (the `builder` stage): the migrate Job on GKE, the `migrate` service
  on a Docker host.
- The image builds with **pnpm** (via corepack, pinned by `package.json`
  `packageManager`). The deps stage uses `node-linker=hoisted` so the runtime stage
  can copy the Prisma client/engine without pnpm symlinks.
