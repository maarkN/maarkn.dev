## Why

O sitemap dava a todos os endereços o mesmo `lastmod`: a hora em que era gerado, que muda a cada hora. O Google só usa o `lastmod` quando ele é "consistently and verifiably accurate", e o Bing pede a data em que a página mudou, "not when the sitemap is generated". Um `lastmod` que diz que as 80 páginas mudaram na última hora ensina os dois a ignorá-lo, e um projeto ou uma nota editados de verdade deixam de ser relidos mais cedo. O sitemap também trazia `changefreq` e `priority`, que o Google ignora e o Bing quase não lê, e declarava só `en` e `pt-BR`, quando as páginas também declaram o `x-default`.

## What Changes

- O `lastmod` vem só de uma data guardada:
  - de um projeto, o `updatedAt` mais novo da linha dele e das imagens dele;
  - de uma nota, o último salvamento no Ghost (`updated_at`), ou a publicação, nas notas guardadas no repositório;
  - de `/projects` e `/blog`, a data mais nova do que listam.
- A home, a carreira, as experiências, o resumo e os links vêm dos dicionários e do código, que não guardam data, e ficam sem `lastmod`.
- Uma data que o Ghost escreva e não seja uma data fica de fora.
- O sitemap deixa de ter `changefreq` e `priority`.
- Cada endereço declara o mesmo `hreflang` que a página dele, `x-default` incluído. As páginas e o sitemap passam a ler a mesma lista.
- O `robots.txt` já aponta o sitemap e não muda. A correção do comentário dele e da `seo-01-robots` (PR #52) entra no mesmo deploy.

**Fora do escopo:**
- `lastmod` nas páginas feitas dos dicionários e do código, que pediria uma data de conteúdo que o repositório não guarda;
- dividir o sitemap ou acrescentar imagens a ele;
- quais páginas entram no sitemap, que não muda.

## Capabilities

### New Capabilities
- Nenhuma.

### Modified Capabilities
- `site-seo-performance`: um requisito novo diz as datas e os idiomas de cada endereço do sitemap.

## Impact

- `src/app/sitemap.ts` e o teste dele.
- `src/lib/seo.ts` (`hreflangPaths`, que `routeAlternates` passa a usar).
- `src/lib/ghost.ts` (pede `updated_at`) e `src/lib/projects-repo.ts` (`getProjectsModifiedAt`), com os testes deles.
- `scripts/e2e-seo.mjs` (`indexação:sitemap`) e `AGENTS.md`.
- Nenhuma migração: `Project.updatedAt` e `ProjectImage.updatedAt` já existem.
- **Branch:** `feat/seo-sitemap`, criada a partir de `fix/robots-edge-block` (PR #52) para que as duas mudanças entrem num deploy só.
- **Depende de:** `seo-01-robots`, só pela branch; nenhuma das regras dela muda.
