## ADDED Requirements

### Requirement: robots.txt
O `/robots.txt` que o app escreve MUST conter só diretivas que um leitor de `robots.txt` conhece (`User-Agent`, `Allow`, `Disallow`, `Sitemap`, `Host`); o bloco que a Cloudflare põe na frente dele em produção fica fora desta regra. Ele MUST deixar os buscadores lerem o site fora de `/admin`, `/api/` e `/uploads/`, e MUST fechar o site inteiro para cada crawler de `BLOCKED_CRAWLERS`, os que coletam páginas para treinar modelos de IA.

#### Scenario: Buscador
- **WHEN** um buscador lê `/robots.txt`
- **THEN** o grupo `*` permite `/` e fecha só `/admin`, `/api/` e `/uploads/`

#### Scenario: Crawler de treino
- **WHEN** `GPTBot` lê `/robots.txt`
- **THEN** encontra o próprio nome num grupo com `Disallow: /`

#### Scenario: Diretiva desconhecida
- **WHEN** o app escreve o `/robots.txt`, sem a Cloudflare na frente
- **THEN** nenhuma linha traz uma diretiva fora dessas cinco
