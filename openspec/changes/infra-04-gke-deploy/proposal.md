## Why

Em 23/12/2026 todos os droplets do dono na DigitalOcean foram desligados às 10:14 UTC, e o site respondeu 522 até a troca. A produção inteira dependia daquela máquina: o app, o Postgres, o Traefik, o runner do GitHub Actions que compilava as imagens e os dumps antes de cada migração. No mesmo dia a produção passou para o GKE Autopilot no Google Cloud, com o banco no Cloud SQL e a entrada pelo Cloudflare Tunnel ([ADR 0007](../../../docs/adr/0007-producao-no-gke.md)). Falta o resto: o deploy por push na `main` ainda aponta para o droplet, a documentação descreve a máquina que não existe mais, e o projeto do Google Cloud é provisório, porque vai mudar de conta.

## What Changes

- O `deploy.yml` passa a compilar as imagens nos runners do GitHub, publicá-las no Artifact Registry, pedir um backup ao Cloud SQL, rodar as migrações num Job e só então aplicar o app no cluster. Ele entra no Google pela federação de identidade, sem chave guardada, e só o `deploy.yml` na `main` deste repositório é aceito.
- Os manifestos de `deploy/k8s/` são renderizados por `deploy/k8s/render.sh`, com os valores da conta vindos das variáveis do ambiente Production do GitHub. O RBAC do deployer no namespace é aplicado por um admin, e o deployer não lê Secret nem abre shell.
- O runner próprio deixa de existir (`scripts/setup-deploy-runner.sh` sai), e o `Makefile` ganha os alvos `k8s-*` para olhar a produção e voltar.
- `DEPLOY.md` descreve o que existe hoje: a arquitetura, a receita completa e em ordem para recriar a produção em outro projeto, o fluxo do deploy, a operação, os backups e o caminho de volta. A hospedagem num servidor Docker continua como alternativa para forks.
- `AGENTS.md`, os READMEs, o `CHANGELOG.md`, os comentários que descreviam o droplet ou o Traefik como a topologia de produção e o texto do projeto maarkn.dev nos dicionários passam a dizer a verdade.

**Fora do escopo:** mudar o comportamento do app (o cálculo do IP do cliente continua igual, só o comentário muda); mover a produção para a conta definitiva do dono, que segue a receita do `DEPLOY.md` quando ele decidir; alta disponibilidade do app (segue uma réplica); apagar o droplet, os segredos antigos e o registro do runner no GitHub, que são decisões do dono.

## Capabilities

### New Capabilities
- `infra-deploy`: como um commit da `main` chega à produção, por onde o visitante chega ao app e de onde sai o IP do cliente.

### Modified Capabilities
- Nenhuma.

## Impact

- `.github/workflows/deploy.yml` e `pr.yml` (comentários), `deploy/k8s/` (manifestos, `render.sh`, `rbac.yaml`), `Makefile`, `scripts/setup-deploy-runner.sh` (removido).
- `DEPLOY.md`, `AGENTS.md`, `README.md`, `README.pt-BR.md`, `CHANGELOG.md`, `docs/adr/0007-producao-no-gke.md`, `docs/roteiro.md`, `.env.example`, `knowledge/README.md`.
- Só comentários: `Dockerfile`, `docker-compose.prod.yml`, `next.config.ts`, `src/lib/trusted-client-ip.ts`, `src/lib/login-throttle.ts`, `src/lib/mcp/rate-limit.ts`, `src/lib/claude-remote-updates/store.ts`, `scripts/sync-projects.ts`, `scripts/fill-project-text.ts`, `scripts/align-english-text.mjs`.
- Texto visível: a descrição, o papel e uma funcionalidade do projeto maarkn.dev em `src/dictionaries/en.json` e `pt-BR.json`. O dicionário é semente (ADR 0003): o texto publicado muda no backoffice.
- Fora do repositório: o cluster, o Cloud SQL, o Artifact Registry, as contas de serviço, a federação, o túnel e o DNS no Cloudflare, as variáveis do ambiente Production.
- **Branch:** main (pelo pull request de `feat/gke-deploy`)
- **Depende de:** infra-01-pr-checks
