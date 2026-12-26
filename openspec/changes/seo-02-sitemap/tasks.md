## 1. O que a change assume

- [x] 1.1 A branch parte de `fix/robots-edge-block` (PR #52, já na `main`); verificar com `git merge-base --is-ancestor origin/fix/robots-edge-block HEAD` e `git merge-base --is-ancestor origin/fix/robots-edge-block origin/main`
- [x] 1.2 `Project.updatedAt` e `ProjectImage.updatedAt` existem no schema, sem migração; verificar com `grep -n 'updatedAt' prisma/schema.prisma`

## 2. As datas e os idiomas

- [x] 2.1 `getProjectsModifiedAt` em `src/lib/projects-repo.ts`: o `updatedAt` mais novo da linha e das imagens, e nenhuma data quando o site serve a semente; verificar com `pnpm exec vitest run src/lib/projects-repo.test.ts`
- [x] 2.2 `src/lib/ghost.ts` pede `updated_at` e o guarda como `updatedAt`; verificar com `pnpm exec vitest run src/lib/ghost.test.ts`
- [x] 2.3 `hreflangPaths` em `src/lib/seo.ts`, lido por `routeAlternates` e pelo sitemap; verificar com `pnpm exec vitest run src/lib/seo.test.ts src/app/sitemap.test.ts`
- [x] 2.4 `src/app/sitemap.ts` com `lastmod` só nos projetos e nas notas, sem `changefreq` nem `priority`; verificar com `pnpm exec vitest run src/app/sitemap.test.ts`
- [x] 2.5 `removeProjectImage` grava a hora no `updatedAt` do projeto, mesmo quando sai a última imagem; verificar com `pnpm exec vitest run src/app/_actions/project-showcase.test.ts`
- [x] 2.6 `db:sync-projects` grava só as colunas que mudaram (`changedMetadata`); verificar com `pnpm exec vitest run src/lib/project-seed.test.ts`
- [x] 2.7 `AGENTS.md` ("Identity and indexing") diz de onde vem o `lastmod`; verificar com `grep -n 'lastmod' AGENTS.md`

## 3. O que o buscador lê

- [x] 3.1 `indexação:sitemap` confere o `x-default`, as páginas sem `lastmod` e a falta de `changefreq` e `priority`; verificar com `node scripts/e2e-site.mjs --only indexação:` contra o build de produção local
- [ ] 3.2 Em produção, depois do deploy: `curl https://maarkn.dev/sitemap.xml` tem o `x-default` em cada endereço, nenhum `changefreq` nem `priority`, e `lastmod` só nos projetos e nas notas

## 4. Gates

- [x] 4.1 `pnpm lint`, `pnpm test` e `pnpm build` (sem `DATABASE_URL`) passam, e `openspec validate --all --strict` também
