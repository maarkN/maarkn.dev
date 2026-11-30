## 1. Pré-condições

- [x] 1.1 Listar os nomes distintos de tecnologia (toolkit, projetos, experiências) e conferir no LogoForge quais têm logo e com que licença; excluir os marcados só como marca registrada sem licença; registrar a lista no PR
- [x] 1.2 Conferir na mão os falsos positivos de nome (SOLID não é Solid.js) e as variações (PostgreSQL + pgvector, Apache Kafka) (a aprovação das variações que são decisão, listadas em design.md, adiada em 2026-11-30 para o QA final de Marco)

## 2. Logos

- [x] 2.1 Copiar os SVG monocromáticos, normalizados (caixa única, cor herdada, sem estilo nem script); script que falha se houver elemento não permitido
- [x] 2.2 Mapa de nome para logo, com variações; teste que percorre todos os nomes em uso e lista os sem logo
- [x] 2.3 Registro de origem e licença por arquivo; teste de que todo logo tem registro

## 3. Uso

- [x] 3.1 Componente com ícone decorativo e nome em texto, renderizado no servidor; teste de nome acessível e de queda sem logo
- [x] 3.2 Aplicar em tecnologias da home, cards, detalhe, carreira, resumo e nas telas do backoffice já prontas; verificar alinhamento nos três temas (a revisão visual dos logos nos três temas, no celular e com leitor de tela adiada em 2026-11-30 para o QA final de Marco)
- [x] 3.3 Medir o peso acrescentado ao HTML da home e da lista; registrar no PR (meta: até 15 kB comprimidos na lista)

## 4. Fechamento

- [x] 4.1 Gates: `pnpm lint`, `pnpm test` e `pnpm build` (sem `DATABASE_URL`) passam; `openspec validate --all --strict` passa
