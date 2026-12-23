# maarkn.dev — ops shortcuts. Run from the repo root.
#
# Production runs on GKE and deploys itself: .github/workflows/deploy.yml, on
# every push to main (DEPLOY.md, "Kubernetes on GKE"). The k8s-* targets are for
# looking at it and for the way back; they need only kubectl, pointed at the
# cluster, and envsubst, and none of them deletes anything.
#
# The other targets run the whole stack with Docker Compose on any Docker host
# (docker-compose.prod.yml): how a fork can host it without Kubernetes.
#
#   make help                list all targets
#   make k8s-status          pods, rollouts and recent events on GKE
#   make k8s-logs S=proxy    follow the Cloud SQL Auth Proxy's logs
#   make bootstrap           first-time setup on a Docker host
#
# Override the service for `logs`:  make logs S=traefik

COMPOSE := docker compose -f docker-compose.prod.yml

# Every k8s-* target works in this namespace, with whatever context kubectl has.
KUBECTL ?= kubectl
K8S := $(KUBECTL) -n maarkn

.DEFAULT_GOAL := help
.PHONY: help up down restart logs ps deploy migrate seed ingest bootstrap build pull prune \
	k8s-render k8s-status k8s-logs k8s-rollback

help: ## Show this help
	@grep -E '^[a-zA-Z0-9_-]+:.*?## .*$$' $(MAKEFILE_LIST) \
		| awk 'BEGIN{FS=":.*?## "}{printf "  \033[36m%-13s\033[0m %s\n", $$1, $$2}'

# --- lifecycle ---
up: ## Build & start postgres + app (TLS: a Traefik already on the host's `web` network)
	$(COMPOSE) up -d --build

down: ## Stop & remove containers (volumes/data are kept)
	$(COMPOSE) down

restart: ## Restart the app container
	$(COMPOSE) restart app

logs: ## Tail logs (make logs S=app | S=traefik | S=postgres)
	$(COMPOSE) logs -f $(S)

ps: ## Show container status
	$(COMPOSE) ps

# --- deploy / database ---
deploy: ## Docker host: sync main, migrate, rebuild app
	git fetch --prune origin
	git reset --hard origin/main
	$(COMPOSE) build migrate # `run` reuses the image of the previous deploy
	$(COMPOSE) up -d postgres
	$(COMPOSE) run --rm migrate
	$(COMPOSE) up -d --build app
	docker image prune -f

migrate: ## Apply Prisma migrations and fill in the projects' text
	$(COMPOSE) build migrate
	$(COMPOSE) up -d postgres
	$(COMPOSE) run --rm migrate

seed: ## Seed admin user + starter projects (first deploy only)
	$(COMPOSE) run --rm --entrypoint sh migrate -c "pnpm run db:seed"

ingest: ## (Re)index the knowledge base into pgvector
	$(COMPOSE) run --rm --entrypoint sh migrate -c "pnpm run db:ingest"

bootstrap: ## First-time full setup: migrate -> seed -> ingest -> up
	$(MAKE) migrate
	$(MAKE) seed
	$(MAKE) ingest
	$(COMPOSE) up -d --build

# --- maintenance ---
build: ## Rebuild images without starting them
	$(COMPOSE) build

pull: ## Pull the latest base images (postgres, traefik)
	$(COMPOSE) pull

prune: ## Remove dangling images
	docker image prune -f

# --- GKE (kubectl + envsubst) ---
# The variables a manifest names come from the environment (deploy/k8s/render.sh).
k8s-render: ## Print manifests as kubectl gets them (FILE="deploy/k8s/app.yaml ...")
	@test -n "$(FILE)" || { echo 'usage: make k8s-render FILE="deploy/k8s/<file>.yaml ..."' >&2; exit 2; }
	@deploy/k8s/render.sh $(FILE)

# `-`: a rollout still in progress must not hide the events below it.
k8s-status: ## GKE: pods, rollouts, migration Jobs and recent events
	-$(K8S) get pods -o wide
	-$(K8S) rollout status deployment/maarkn-app --watch=false
	-$(K8S) rollout status deployment/cloudflared --watch=false
	-$(K8S) get jobs
	$(K8S) events | tail -n 25

K8S_LOGS_app := deployment/maarkn-app -c app
K8S_LOGS_proxy := deployment/maarkn-app -c cloud-sql-proxy
K8S_LOGS_cloudflared := -l app.kubernetes.io/name=cloudflared --prefix
k8s-logs: ## GKE: follow logs (make k8s-logs S=app | S=proxy | S=cloudflared)
	@test -n "$(K8S_LOGS_$(or $(S),app))" || { echo "S is app, proxy or cloudflared" >&2; exit 2; }
	$(K8S) logs -f --tail=200 $(K8S_LOGS_$(or $(S),app))

# The code goes back, the schema stays: migrations are additive (DEPLOY.md).
k8s-rollback: ## GKE: undo the app's last rollout, then wait for it
	$(K8S) rollout undo deployment/maarkn-app
	$(K8S) rollout status deployment/maarkn-app --timeout=10m
