## Why

O `robots.txt` que o visitante recebe não é só o do app: a Cloudflare põe na frente dele o seu `robots.txt` gerenciado, com uma linha `Content-Signal` que nenhum leitor de `robots.txt` conhece. O Lighthouse chama o arquivo de inválido por causa dela, e a nota de SEO da home fica em 92. A lista dos crawlers que coletam páginas para treinar modelos de IA, que é o que importa naquele bloco, vive só fora do repositório e muda sem ninguém ver.

## What Changes

- O `robots.ts` do app passa a fechar o site inteiro para a lista de crawlers que o `robots.txt` gerenciado bloqueava em 23/12/2026 (`BLOCKED_CRAWLERS`), e continua deixando os buscadores lerem o site como antes.
- O bloco que a Cloudflare põe na frente do arquivo continua. Ele vem da Bot Preference Sync com o treino de IA em *Disallow*, que também bloqueia esses crawlers na borda, mesmo os que ignoram o `robots.txt`. Desligá-lo deixaria o arquivo servido válido para o Lighthouse, mas tiraria esse bloqueio; o dono preferiu manter o bloqueio (23/12/2026). A lista no app guarda a política no repositório e vale sem a Cloudflare (um fork, a execução local).
- Um teste garante que o arquivo só tem diretivas conhecidas, que a regra geral não mudou e que cada crawler da lista recebe `Disallow: /`.

**Fora do escopo:** a configuração de bots da Cloudflare, que fica como está; mudar quais buscadores leem o site.

## Capabilities

### New Capabilities
- Nenhuma.

### Modified Capabilities
- `site-seo-performance`: um requisito novo diz o que o `robots.txt` contém.

## Impact

- `src/app/robots.ts`, `src/app/robots.test.ts`.
- Fora do repositório: nada muda. A configuração de bots da zona no Cloudflare fica como estava.
- **Branch:** `docs/readme-seo` (PR #51), que também traz o README e a prévia social; a decisão de manter o bloco da Cloudflare entrou depois, em `fix/robots-edge-block`.
