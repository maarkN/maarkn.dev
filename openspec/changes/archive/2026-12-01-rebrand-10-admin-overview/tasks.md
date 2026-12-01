## 1. Pré-condições

- [x] 1.1 Trazer a `main` com as dependências; confirmar que as leituras agregadas atuais seguem como base (uma consulta por número) (rebrand-08, dossier-01 e agenda-01 arquivadas e já em `feat/rebranding`, trazida por merge; cada loader de `dashboard-data` é um `Promise.all` de `count`/`groupBy`, ou um `findMany` com `take` para lista)

## 2. Dados

- [x] 2.1 Filtro de período e rota aplicado a todas as leituras, na URL; testes de soma com fixtures (`?weeks=6|12&route=`; o período corta o que aconteceu e as filas aparecem inteiras, proposta em design.md; `overview-db.test.ts` com `TEST_DATABASE_URL`: cada rota soma o total, as semanas somam os envios)
- [x] 2.2 Séries semanais de envios e respostas e alcance por estágio, com a regra de evidência atual; testes, incluindo denominador zero
- [x] 2.3 "Precisa de você hoje": prontas para enviar, cobranças, entrevistas sem preparação e pendências do Google; testes de cada origem

## 3. Gráficos

- [x] 3.1 Linhas, barras, colunas e medidor em SVG, com cruz de leitura, foco por teclado e tabela equivalente; testes de escala e de série vazia
- [x] 3.2 Validar as cores de série contra a superfície nos três temas; script que falha abaixo do mínimo (`scripts/check-contrast.ts`, dentro do `pnpm lint`: `--c1` e `--c2` sobre a folha e o painel, sobre a lavagem, a faixa do cursor e o trilho do medidor; o teste prova a recusa abaixo de 3:1)

## 4. Tela

- [x] 4.1 Montar a tela conforme `docs/design/backoffice.md`, por seções independentes; uma leitura lenta não segura as outras (cada seção num `<Suspense>` com a sua leitura; as decisões que o design não fixa estão em design.md como proposta)
- [x] 4.2 Verificar nos três temas, 390, 1024 e 1440 px, teclado, PT e EN, e com banco indisponível (`node scripts/e2e-site.mjs --admin --only admin:visao-geral` em 390, 1024 e 1440 contra `pnpm start`: 105, 93 e 81 asserções, zero falha; `scripts/a11y-admin-axe.mjs --only dashboard` sem violação nos três temas e dois idiomas, em 390, com `--keyboard` e `--motion`; com o Postgres parado, cada seção diz que falhou e nenhuma mostra zero. Leitura dos gráficos e das abas com leitor de tela e a revisão das propostas adiadas em 2026-12-01 para o QA final de Marco)

## 5. Fechamento

- [x] 5.1 Gates: `pnpm lint`, `pnpm test` e `pnpm build` (sem `DATABASE_URL`) passam; `openspec validate --all --strict` passa (lint 0 erro, 3 avisos que já existiam; 163 arquivos e 2716 testes passam, 144 pulados sem banco, e os 144 de banco passam com `TEST_DATABASE_URL`; build sem `DATABASE_URL` passa; 40 itens válidos)
