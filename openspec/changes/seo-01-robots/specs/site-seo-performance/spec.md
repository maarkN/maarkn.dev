## ADDED Requirements

### Requirement: robots.txt
O `/robots.txt` MUST conter só diretivas que um leitor de `robots.txt` conhece (`User-Agent`, `Allow`, `Disallow`, `Sitemap`, `Host`). Ele MUST deixar os buscadores lerem o site fora de `/admin`, `/api/` e `/uploads/`, e MUST fechar o site inteiro para cada crawler de `BLOCKED_CRAWLERS`, os que coletam páginas para treinar modelos de IA.

#### Scenario: Buscador
- **WHEN** um buscador lê `/robots.txt`
- **THEN** o grupo `*` permite `/` e fecha só `/admin`, `/api/` e `/uploads/`

#### Scenario: Crawler de treino
- **WHEN** `GPTBot` lê `/robots.txt`
- **THEN** encontra o próprio nome num grupo com `Disallow: /`

#### Scenario: Diretiva desconhecida
- **WHEN** o Lighthouse audita o `/robots.txt` em produção
- **THEN** nenhuma linha é marcada como diretiva desconhecida
