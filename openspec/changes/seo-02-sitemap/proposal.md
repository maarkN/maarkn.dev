## Why

O sitemap dava a todos os endereços o mesmo `lastmod`: a hora em que era gerado, que muda a cada hora. O Google só usa o `lastmod` quando ele é "consistently and verifiably accurate", e o Bing pede a data em que a página mudou, "not when the sitemap is generated". Um `lastmod` que diz que as 80 páginas mudaram na última hora ensina os dois a ignorá-lo, e um projeto ou uma nota editados de verdade deixam de ser relidos mais cedo. O sitemap também trazia `changefreq` e `priority`, que o Google ignora e o Bing quase não lê, e declarava só `en` e `pt-BR`, quando as páginas também declaram o `x-default`.

## What Changes

- O `lastmod` aparece só onde uma data cobre a página inteira:
  - de um projeto, o `updatedAt` mais novo da linha dele e das imagens dele;
  - de uma nota, o último salvamento no Ghost (`updated_at`), ou a publicação, nas notas guardadas no repositório.
- As outras páginas ficam sem `lastmod`:
  - as experiências da carreira e os links são texto dos dicionários e do código, que não guardam data;
  - a home e o resumo misturam projetos com esse texto;
  - uma listagem (`/projects`, `/blog`) muda quando um item sai dela, e nenhuma linha que fica registra isso, então a data mais nova do que ela lista voltaria no tempo.
- Uma data que o Ghost escreva e não seja uma data fica de fora.
- O que muda a página de um projeto sem gravar a linha dele passa a gravá-la:
  - remover uma imagem, mesmo a última, que não deixa linha nenhuma;
  - `db:sync-projects` deixa de regravar o projeto inteiro: escreve só as colunas que mudaram. Antes, cada execução dava a hora dela a todos os projetos.
- O sitemap deixa de ter `changefreq` e `priority`.
- Cada endereço declara o mesmo `hreflang` que a página dele, `x-default` incluído. As páginas e o sitemap passam a ler a mesma lista.
- O `robots.txt` já aponta o sitemap e não muda.

**Fora do escopo:**
- `lastmod` nas páginas que nenhuma data cobre, que pediria uma data de conteúdo que o repositório não guarda;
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
- `src/app/_actions/project-gallery.ts` (`removeProjectImage` grava a hora no projeto), `src/lib/project-seed.ts` (`changedMetadata`) e `scripts/sync-projects.ts`, com os testes deles.
- `scripts/e2e-seo.mjs` (`indexação:sitemap`) e `AGENTS.md`.
- Nenhuma migração: `Project.updatedAt` e `ProjectImage.updatedAt` já existem.
- **Branch:** `feat/seo-sitemap`, criada a partir de `fix/robots-edge-block` (PR #52, já na `main`).
- **Depende de:** `seo-01-robots`, só pela branch; nenhuma das regras dela muda.
