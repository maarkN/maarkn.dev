## 1. Pré-condições

- [x] 1.1 Guardar o texto renderizado dos 19 detalhes atuais, nos dois idiomas, para comparar no fim (38 páginas e as duas listas, do build de `6185172` sem banco: nome, resumo, ano, categoria, situação, tecnologias, links, nota de código privado, descrição, função, entregas e metadata)

## 2. Lista

- [x] 2.1 Lista no servidor com categoria e busca pela URL, aplicadas também sem JavaScript; testes de filtro, busca sem acento, por tecnologia e vazio ("Meus" como código aberto em repositório público aprovado por Marco em 2026-11-30, decisão de design.md, e escrito no requisito "Encontrar um projeto")
- [x] 2.2 Destaques com pausa, teclado e sem avanço sob movimento reduzido; teste (os destaques como os marcados, casos de sucesso primeiro, até 5, aprovados por Marco em 2026-11-30, decisão de design.md, e escritos no requisito "Destaques"; a escuta da escolha no VoiceOver do iPhone e num Android adiada em 2026-11-30 para o QA final de Marco)
- [x] 2.3 Ícone por projeto, com queda para o monograma; verificar os 19 nos três temas (a aprovação do ícone de cada projeto adiada em 2026-11-30 para o QA final de Marco)

## 3. Detalhe

- [x] 3.1 Estrutura completa a partir do repositório, no idioma pedido; testes de projeto aberto, privado, sem link, sem galeria e inexistente (404) (a revisão dos textos novos de `projects.list` e `projects.detail` e o aviso de copiar o link no VoiceOver do iPhone e num Android adiados em 2026-11-30 para o QA final de Marco)
- [x] 3.2 Perguntas rápidas derivadas dos dados, para cada situação; testes
- [x] 3.3 Galeria com ampliação, setas, legenda e texto alternativo; teste de teclado (a galeria no VoiceOver do iPhone e num Android adiada em 2026-11-30 para o QA final de Marco)
- [x] 3.4 Projetos parecidos por categoria e tecnologia; teste de ordem estável e de projeto sem parecidos

## 4. Fechamento

- [x] 4.1 Comparar o texto com o guardado em 1.1 (nada de conteúdo perdido) e auditar lista e detalhe com axe nos três temas (refeita por inteiro contra o texto do build de `6185172`. Detalhes: 758 de 758 trechos nas 38 páginas, dentro do próprio projeto; do texto antigo sobram só os rótulos da Versão CLI. Listas: o texto guardado se reconstrói exatamente com as 19 entradas, a ordem é a mesma e 191 de 209 campos por idioma estão no card do projeto; faltam os 18 slugs como texto, que ficam só no endereço. Metadata igual nas 40 páginas; axe sem violação nos três temas, em 390 e 1440 px. o slug fora da lista foi aprovado por Marco em 2026-11-30, decisão de design.md)
- [x] 4.2 Ampliar `scripts/e2e-site.mjs`; verificar em 390 e 1440 px
- [x] 4.3 Gates: `pnpm lint`, `pnpm test` e `pnpm build` (sem `DATABASE_URL`) passam; `openspec validate --all --strict` passa
