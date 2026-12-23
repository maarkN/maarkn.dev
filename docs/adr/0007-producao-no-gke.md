---
status: accepted
---

# Produção no GKE Autopilot, com Cloud SQL e Cloudflare Tunnel

Até 23/12/2026 o site rodava num droplet da DigitalOcean: Docker Compose, um Traefik compartilhado e um runner próprio do GitHub Actions na mesma máquina, que também compilava as imagens e guardava os dumps antes de cada migração. Nesse dia todos os droplets do dono foram desligados às 10:14 UTC, e o site respondeu 522 até a troca. Decidimos não depender mais de uma máquina: a produção passa a ser Kubernetes no GKE Autopilot, com o banco no Cloud SQL e a entrada pelo Cloudflare Tunnel. As decisões do dono naquele dia: os dados vêm do backup dele de 23/12 às 02:00 UTC, já que o droplet estava desligado (G1); o Postgres com pgvector fica no Cloud SQL (G2); o Cloudflare chega ao app por um túnel (G3); a região é us-east1 (G4). O projeto do Google Cloud é provisório e vai mudar de conta, então nenhum valor da conta entra no repositório: eles ficam nas variáveis do ambiente Production do GitHub e no cluster, e o `DEPLOY.md` traz a receita para recriar tudo em outro projeto.

## Considered Options

- **Postgres dentro do cluster**, num StatefulSet com pgvector. Custaria menos, mas backup, restauração a um instante e atualização de versão ficariam por nossa conta, num disco zonal como o do app.
- **Gateway do GKE com balanceador de carga.** Daria um IP público e um certificado gerenciado, com um custo fixo mensal da regra de encaminhamento, e abriria uma porta de entrada que o túnel dispensa.
- **Cloud Run.** Sem cluster para operar, mas o app grava uploads e atualizações OTA em disco e os serve de lá; no Cloud Run isso viraria um bucket montado ou uma mudança no código.
- **Continuar numa VM**, religando o droplet ou numa Compute Engine. O caminho mais curto, mas mantém o build, os dumps e o deploy na mesma máquina que serve o site, que foi o que caiu.

## Consequences

- O app é uma réplica com um disco ReadWriteOnce, trocada sem sobreposição (`Recreate`): cada deploy, e cada atualização de nó do Autopilot, deixa o site alguns segundos com a página de erro do Cloudflare.
- Nada do site tem endereço público: o cloudflared sai do cluster para o Cloudflare, e só os pods dele alcançam o app. O Cloudflare acrescenta o IP do visitante ao fim do `X-Forwarded-For` e o cloudflared não acrescenta nada (verificado em 23/12), então `TRUSTED_PROXY_HOPS` segue 1 e os limites por IP continuam no IP real.
- O deploy roda nos runners do GitHub e entra no Google pela federação de identidade, sem chave guardada, aceita só para o `deploy.yml` na `main` deste repositório. No cluster, o que ele pode fazer é o RBAC do namespace, que só um admin aplica. Antes de cada migração ele pede um backup ao Cloud SQL, no lugar do `pg_dump` no droplet; esses backups não vencem sozinhos e precisam ser podados à mão.
- O plano de controle do cluster aceita conexões de qualquer endereço, porque os runners do GitHub não têm IPs fixos: quem entra é decidido pelo IAM do Google e pelo RBAC.
- O cluster de 23/12 foi criado sem `--service-account`, e o pool de nós que já existia ficou com a conta padrão do Compute Engine, que recebeu as mesmas duas permissões da conta dos nós como remendo. Um cluster criado pela receita, com `--service-account`, dispensa o remendo.
- As atualizações OTA do Claude Remote, que não estavam no backup, se perderam com o droplet; publicar de novo as recria.
- Custo aproximado em us-east1: US$ 25 por mês dos pods, US$ 10 do Cloud SQL `db-f1-micro`, US$ 1 de disco e snapshots, centavos do Artifact Registry; a taxa do cluster é coberta pelo crédito gratuito do GKE para um cluster por conta de faturamento.
- Não contraria o ADR 0002 nem o ADR 0003. O contexto do ADR 0002 mudou: o backup antes do deploy deixou de ser um `pg_dump` e o disco de uploads ganhou snapshot diário. O documento enviado continua no banco pelas outras razões de lá, a URL pública e cacheada de `/uploads` e a transação que o registra, e agora entra em todo backup do Cloud SQL.
