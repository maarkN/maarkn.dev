## 1. Pré-condições

- [x] 1.1 Trazer a `main` com as dependências e aplicar as migrações no banco de desenvolvimento; `pnpm db:seed:demo` sem erro

## 2. Dossiê

- [x] 2.1 Página e painel a partir da mesma leitura, com as abas de `docs/design/backoffice.md`; 404 real para id inexistente; testes, também pelos cliques entre lista, quadro, criação e edição (`admin:caminhos`)
- [x] 2.2 Editar empresa, contexto e motivo, com aviso de que o texto da empresa vale para outras candidaturas; testes
- [x] 2.3 Entrevistas previstas e marcadas, reordenar, marcar, remarcar e pendência do Google; testes (o compromisso criado, movido e removido de verdade no calendário “Entrevistas” do Google conectado adiado em 2026-12-01 para o QA final de Marco)
- [x] 2.4 Anexar, ver e consultar o histórico do documento enviado; testes de arquivo inválido e acima do limite (anexar e abrir um PDF real de uma candidatura adiado em 2026-12-01 para o QA final de Marco: o documento enviado não se apaga, e o smoke não grava um)
- [x] 2.5 Aba ativa do dossiê marcada, também para leitor de tela; corrigir as variantes `data-*` das primitivas que o Radix não emite; teste (a leitura da aba ativa com um leitor de tela de verdade adiado em 2026-12-01 para o QA final de Marco)

## 3. Agenda

- [x] 3.1 Semana com calendários escolhidos, dia inteiro, sobreposição, hora atual e fuso; testes de layout com fixtures (a semana com os calendários reais da conta conectada adiado em 2026-12-01 para o QA final de Marco)
- [x] 3.2 Marcar, mover e remover só em "Entrevistas"; demais calendários só leitura; testes (marcar, mover e remover pela grade com a conta Google conectada, e um compromisso pessoal aberto só para leitura adiado em 2026-12-01 para o QA final de Marco)
- [x] 3.3 Desconectado, acesso revogado e Google fora do ar; testes (o acesso revogado na conta Google de verdade adiado em 2026-12-01 para o QA final de Marco)

## 4. Projetos

- [x] 4.1 Editor em PT e EN com prévia ao vivo pelos mesmos componentes do site; teste de que prévia e site têm o mesmo texto
- [x] 4.2 Galeria com envio, ordem, legendas e remoção; testes
- [x] 4.3 Texto do caso e escolha dos três, com recusa do quarto e do caso sem texto; testes
- [x] 4.4 Revisão do rascunho com comparação por idioma, publicar, descartar e desfazer, e os dois conflitos; testes

## 5. Fechamento

- [x] 5.1 Percorrer todas as telas nos três temas, 390 e 1440 px, teclado, PT e EN; `scripts/a11y-admin-axe.mjs` e `scripts/smoke-admin-write.mjs` ampliados passam (o percurso a olho, num celular de verdade, com a conta Google conectada e um leitor de tela adiado em 2026-12-01 para o QA final de Marco)
- [x] 5.2 Atualizar o inventário do `AGENTS.md` do backoffice; verificar pela leitura
- [x] 5.3 Gates: `pnpm lint`, `pnpm test` e `pnpm build` (sem `DATABASE_URL`) passam; `openspec validate --all --strict` passa
