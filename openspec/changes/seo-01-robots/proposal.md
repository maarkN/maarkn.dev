## Why

O `robots.txt` que o visitante recebe não é só o do app: a Cloudflare põe na frente dele o seu `robots.txt` gerenciado, com uma linha `Content-Signal` que nenhum leitor de `robots.txt` conhece. O Lighthouse chama o arquivo de inválido por causa dela, e a nota de SEO da home fica em 92. O bloqueio dos crawlers que coletam páginas para treinar modelos de IA, que era o que importava naquele bloco, vive fora do repositório e muda sem ninguém ver.

## What Changes

- O `robots.ts` do app passa a fechar o site inteiro para a lista de crawlers que o `robots.txt` gerenciado bloqueava em 23/12/2026 (`BLOCKED_CRAWLERS`), e continua deixando os buscadores lerem o site como antes.
- O `robots.txt` gerenciado da Cloudflare é desligado depois que o app passa a servir essa lista, de modo que nenhum crawler ganha acesso na troca.
- Um teste garante que o arquivo só tem diretivas conhecidas, que a regra geral não mudou e que cada crawler da lista recebe `Disallow: /`.

**Fora do escopo:** a regra de bots de IA no firewall da Cloudflare, que não depende do `robots.txt`; mudar quais buscadores leem o site.

## Capabilities

### New Capabilities
- Nenhuma.

### Modified Capabilities
- `site-seo-performance`: um requisito novo diz o que o `robots.txt` contém.

## Impact

- `src/app/robots.ts`, `src/app/robots.test.ts`.
- Fora do repositório: a configuração de `robots.txt` gerenciado da zona no Cloudflare.
- **Branch:** `docs/readme-seo` (PR #51), que também traz o README e a prévia social.
