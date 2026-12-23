## 1. Pré-condições

- [x] 1.1 Branch `feat/gke-deploy` a partir da `main` em `7f68af0`, que é o commit em produção; verificar com `git log --oneline main..feat/gke-deploy` e com a tag da imagem `app` no Deployment
- [x] 1.2 `infra-01-pr-checks` arquivada e o `pr.yml` rodando nos pull requests; verificar em `openspec/changes/archive` e na aba Checks do PR
- [x] 1.3 `deploy.yml` sem `pull_request` nem `pull_request_target`, e nenhum workflow com `self-hosted`; verificar com `grep -rn "pull_request\|self-hosted" .github/workflows`

## 2. Produção no Google Cloud (feito em 23/12/2026)

- [x] 2.1 APIs, repositório `maarkn` no Artifact Registry com a limpeza (10 mais novas, apaga depois de 30 dias); verificar com `gcloud artifacts repositories describe maarkn --location=<region>`
- [x] 2.2 Conta dos nós `maarkn-gke-nodes` e cluster Autopilot `maarkn` em us-east1, com o remendo na conta padrão do Compute Engine para o pool antigo; verificar a conta de cada pool em `gcloud container clusters describe maarkn --region=<region>`
- [x] 2.3 Cloud SQL `maarkn-pg` com as opções de D2, banco e usuário `maarkn`; verificar com `gcloud sql instances describe maarkn-pg` (`connectorEnforcement: REQUIRED`, `sslMode: ENCRYPTED_ONLY`, backups e PITR)
- [x] 2.4 GSA `maarkn-app`, `cloudsql.client` condicionado à instância e o vínculo de Workload Identity com `maarkn/maarkn-app`; verificar com `gcloud projects get-iam-policy` e `gcloud iam service-accounts get-iam-policy`
- [x] 2.5 Restauração do backup de 23/12 às 02:00 UTC pelo procedimento de D11; verificar: `pg_restore` com saída 0 e as 48 tabelas com as mesmas contagens da produção
- [x] 2.6 Imagens `app` e `migrate` de `7f68af0` pelo Cloud Build, publicadas no repositório; verificar com `gcloud artifacts docker images list`
- [x] 2.7 Manifestos aplicados e o Job de migração rodado; verificar no log: "No pending migrations to apply" e "[fill-project-text] already ran on this database, nothing to do"
- [x] 2.8 PVC `maarkn-data`, as 12 imagens enviadas restauradas e o agendamento `maarkn-data-daily` no disco; verificar com `gcloud compute disks describe` (política anexada) e abrindo uma imagem de projeto no site
- [x] 2.9 Túnel gerenciado remotamente, rotas, Secret `cloudflared` e o apex como CNAME com proxy para o túnel; verificar que toda página responde 200 por `https://maarkn.dev`
- [x] 2.10 `X-Forwarded-For` atrás do túnel; verificar com um eco de cabeçalhos: chega como `<o que o cliente mandou>,<IP real>`
- [x] 2.11 Pool `github`, provedor `maarkn-dev` com a condição de D8, GSA `maarkn-deployer` e os papéis dele; verificar com `gcloud iam workload-identity-pools providers describe` e `gcloud projects get-iam-policy`

## 3. Pipeline e manifestos

- [x] 3.1 `deploy/k8s/`: namespace `restricted`, NetworkPolicies, app com o proxy como sidecar nativo, cloudflared com PDB, Job de migração; verificar com `kubectl apply --dry-run=server` de cada arquivo renderizado
- [x] 3.2 `deploy/k8s/render.sh` troca só as variáveis permitidas e falha se uma citada faltar; verificar renderizando `app.yaml` sem `APP_IMAGE` (falha, nada no stdout) e com ela
- [x] 3.3 `deploy/k8s/rbac.yaml`: o Role do deployer, sem Secret, `exec`, `port-forward` nem `delete`; verificar com `kubectl auth can-i --as=<deployer> get secrets -n maarkn` (no) e `create jobs.batch` (yes), depois de aplicado
- [x] 3.4 `deploy.yml` com a federação, as imagens por commit, o backup, o Job, o rollout e o teste pelo Cloudflare; `id-token: write` só no job `deploy`; verificar na revisão do PR e no primeiro deploy (5.3)
- [x] 3.5 `Makefile` com `k8s-render`, `k8s-status`, `k8s-logs` e `k8s-rollback`, e `scripts/setup-deploy-runner.sh` removido; verificar com `make help` e `git ls-files scripts`

## 4. Documentação e fatos do site

- [x] 4.1 `DEPLOY.md`: arquitetura, receita do zero em ordem, primeiros dados, deploy, operação, backups e caminho de volta, alternativa em servidor Docker; verificar seguindo a receita de cabeça contra o que existe (seções 2 e 3 desta lista)
- [x] 4.2 ADR 0007; verificar que cita G1 a G4 e diz o que muda no contexto do ADR 0002
- [x] 4.3 `AGENTS.md`: a regra do `deploy.yml`, os manifestos, as variáveis do ambiente Production, a topologia e o IP do cliente; verificar com `git grep -n -i -E "droplet|self-hosted runner|traefik" AGENTS.md` (nada)
- [x] 4.4 READMEs, `CHANGELOG.md`, `docs/roteiro.md`, `.env.example`, `knowledge/README.md` e os comentários que descreviam o droplet ou o Traefik como a produção; verificar com `git grep -n -i -E "droplet|digitalocean|db-backups|EC2_"` fora das changes arquivadas: o que sobra fala do passado
- [x] 4.5 Descrição, papel e uma funcionalidade do projeto maarkn.dev nos dois dicionários; verificar com `pnpm lint` (paridade) e lendo `/en/projects/maarkn-dev` e `/pt-BR/projects/maarkn-dev` sem banco
- [x] 4.6 Nenhum valor da conta nos arquivos da change; verificar com `git grep` pelo id e pelo número do projeto, pelos ids do repositório e do dono, pelo id do túnel e por `iam.gserviceaccount.com` com um projeto real

## 5. Depois do merge e decisões do dono

- [x] 5.1 Um admin aplica `namespace.yaml` e `rbac.yaml` renderizados com `DEPLOYER_GSA`; verificar com `kubectl auth can-i --as=<deployer> create jobs.batch -n maarkn` (yes) e `get secrets` (no)
- [x] 5.2 As variáveis do ambiente Production (D12); verificar com `gh variable list --env Production`
- [ ] 5.3 Primeiro deploy pelo pipeline, no merge; verificar: execução verde, um backup `pre-deploy <commit>` em `gcloud sql backups list`, o Job com "No pending migrations to apply", a imagem do commit do merge no Deployment e o teste pelo Cloudflare com 200
- [ ] 5.4 Atualizar no backoffice o texto publicado do projeto maarkn.dev, que o dicionário não muda (ADR 0003); verificar em `/en/projects/maarkn-dev` e `/pt-BR/projects/maarkn-dev`
- [ ] 5.5 Republicar as atualizações OTA do Claude Remote, perdidas com o droplet; verificar com um pedido de manifesto em `/api/claude-remote/updates/` que responde com a atualização
- [ ] 5.6 Remover os segredos `DEPLOY_APP_DIR` e `EC2_*` e o registro do runner próprio, que está offline; verificar com `gh secret list` e em Settings → Actions → Runners
- [ ] 5.7 Decidir o destino do droplet desligado; verificar que nada mais aponta para ele (`cf dns records list -z maarkn.dev`)
- [ ] 5.8 Decidir `Retain` no volume do disco, a poda dos backups sob demanda e a proteção do ambiente Production; registrar a decisão no `DEPLOY.md`
- [ ] 5.9 Na mudança para a conta definitiva: recriar pela receita do `DEPLOY.md` §3, com `--service-account` no `create-auto` e sem o remendo da conta padrão; verificar que todo pool de nós usa `maarkn-gke-nodes`

## 6. Fechamento

- [ ] 6.1 Gates: `pnpm lint`, `pnpm test` e `pnpm build` (sem `DATABASE_URL`) passam; `openspec validate --all --strict` passa
