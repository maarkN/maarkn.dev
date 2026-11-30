## 1. Pré-condições

- [x] 1.1 Confirmar que `portfolio-01-content-in-db` está em produção e que o banco é a fonte do texto (editar um resumo e ver no site). Em produção desde 2026-11-26 (PR #16, deploy de `2fa0f03` com sucesso, 40 de 40 páginas iguais às de antes); num banco local, o resumo de um projeto do seed editado no backoffice aparece no detalhe e some quando volta ao anterior (editar um resumo no backoffice de produção e ver no site adiado em 2026-11-30 para o QA final de Marco)

## 2. Rascunho

- [x] 2.1 Criar o rascunho (projeto ou projeto novo, conteúdo proposto, revisão, situação, autor) com um aberto por projeto garantido no banco; migração aditiva e teste de concorrência
- [x] 2.2 Validar o rascunho com as mesmas regras do formulário (links só http ou https, categoria e situação conhecidas); testes
- [x] 2.3 Calcular a comparação por campo e idioma, contra o que está no ar naquele momento; testes de campo novo, alterado, removido e igual

## 3. Publicar e desfazer

- [x] 3.1 Publicar exige a revisão vista e que o projeto no ar não tenha mudado desde então, e a revisão mostrada antes de um desfazer não publica a mesma proposta feita de novo; testes dos dois conflitos e do desfazer
- [x] 3.2 Guardar o estado anterior e desfazer a última publicação; teste de publicar, desfazer e conferir a igualdade
- [x] 3.3 Revalidar lista, detalhe, home e sitemap nos dois idiomas; teste. Verificada de novo por inteiro: o teste do desfazer limpa o que a publicação revalidou antes e confere as sete páginas, no desfazer comum e no que exclui o projeto (sem a chamada, os dois falham)
- [x] 3.4 Oferecer o desfazer na página de edição do projeto, só quando há publicação a desfazer, dizendo os campos editados depois dela, pedindo o nome digitado quando desfazer exclui o projeto criado e sem apagar o que ele ganhou depois; testes da página, do controle e no banco. As duas recusas (campo editado que a confirmação não nomeou; criação de projeto que ganhou algo depois) aprovadas por Marco em 2026-11-30 e escritas como cenários do requisito "Desfazer". O desfazer leva a publicação que a tela mostrou e é recusado quando houve outra depois, e uma recusa redesenha a página, para a confirmação seguinte nomear o que mudou (proposta registrada em design.md; a revisão dessa proposta e o teste à mão no backoffice adiados em 2026-11-30 para o QA final de Marco)

## 4. MCP

- [x] 4.1 Escopos `portfolio:write` e `portfolio:publish`, sem herança entre si; testes de cada combinação
- [x] 4.2 `list_projects`, `get_project` e `upsert_project_draft`, idempotentes pela chave `slug`; testes
- [x] 4.3 `publish_project_draft` com `destructiveHint`, revisão obrigatória e auditoria sem retenção de texto; testes de revisão errada, rascunho alterado e chave sem escopo
- [x] 4.4 Atualizar os comentários que dizem "o MCP não escreve na vitrine" e o `AGENTS.md`; verificar por busca

## 5. Fechamento

- [x] 5.1 Gates: `pnpm lint`, `pnpm test` e `pnpm build` (sem `DATABASE_URL`) passam; `openspec validate --all --strict` passa
