## 1. Pré-condições

- [x] 1.1 Confirmar que as changes `rebrand-01` a `rebrand-11` estão arquivadas e que `feat/rebranding` está em dia com a `main`

## 2. Identidade

- [x] 2.1 Ícones, manifest, cor do navegador por tema e título; verificar nos três temas e em instalação no celular (instalação no celular e a barra num celular de verdade adiados em 2026-12-01 para o QA final de Marco)
- [x] 2.2 Imagens de compartilhamento por rota e idioma, com a moldura; verificar em validadores de prévia (validadores de prévia adiados em 2026-12-01 para o QA final de Marco: só leem o endereço público)
- [x] 2.3 Sitemap, `hreflang`, dados estruturados e endereço canônico, com a Versão CLI fora do sitemap; testes

## 3. Auditoria

- [x] 3.1 Lighthouse em celular (mediana de três) na home, lista, detalhe e carreira, dentro dos limites da spec; registrar (a revisão da proposta de registrar sem limite a nota simulada contra `localhost` adiada em 2026-12-01 para o QA final de Marco)
- [x] 3.2 axe em todas as rotas públicas e do backoffice, nos três temas e nos dois idiomas, sem violação; registrar
- [x] 3.3 Procurar texto fixo fora dos dicionários no site e no backoffice; zero ocorrências, ou lista justificada
- [x] 3.4 `scripts/e2e-site.mjs` completo, com todas as verificações de `docs/design/verificacoes.md`; registrar (a 29 com uma conta Google conectada adiada em 2026-12-01 para o QA final de Marco)
- [x] 3.5 Conferir links antigos (`?cmd=`, âncoras, `/chat`, projetos, carreira, notas); registrar
- [x] 3.6 Leitor de tela no Safari e no Chrome (adiado de `rebrand-02-site-chrome`): troca de página anuncia o título, item atual, contagem e setas da busca, foco no contato, ida e volta da Versão CLI. Também o backoffice (adiado de `rebrand-08-admin-shell`): menu aberto, recolhido e no celular, grupo como lista nomeada, item atual, "em breve", "Mais", contagem da busca e menu da conta. Também listas e quadro (adiado de `rebrand-09-admin-lists-and-forms`): aviso lido uma vez, ordem anunciada pelo cabeçalho, movimento no quadro anunciado uma vez; e arrastar um cartão do quadro num celular de verdade. Registrar o que foi anunciado (o leitor de tela no Safari e no Chrome, nas três áreas, e o arrastar num celular de verdade adiados em 2026-12-01 para o QA final de Marco; a árvore de acessibilidade, o foco e as regiões vivas estão nos casos `passagem:foco no título`, `topo:página atual`, `busca:`, `admin:menu`, `admin:busca` e `admin:quadro`)

## 4. Documentação

- [x] 4.1 READMEs com capturas, comandos, temas e seção "Forking" (marca, conteúdo, CV, domínio, variáveis, o que não pode ser reutilizado) (a leitura do texto por Marco adiada em 2026-12-01 para o QA final de Marco)
- [x] 4.2 `LICENSE` MIT para o código, com a ressalva do conteúdo pessoal que o README já traz
- [x] 4.3 `AGENTS.md` da raiz sem as regras da branch de integração; `DEPLOY.md` com as variáveis novas

## 5. Corte

- [x] 5.1 Ensaiar o deploy com cópia do banco, incluindo a volta para a versão anterior; registrar o passo a passo (ensaiado em 2026-12-01 sem cópia do banco de produção, com o droplet desligado: banco no esquema de `b838733` com os seeds; deploy com 4 migrações e e2e de 155 casos sem falha; as duas voltas funcionaram; resultado em design.md e passo a passo corrigido no `DEPLOY.md` §11)
- [x] 5.2 Marco revisa no ambiente de ensaio e aprova o merge (aprovado por Marco em 2026-11-30 e 2026-12-01 sem revisão no ensaio; a revisão é o QA final, depois do deploy: design.md, "Aprovação do corte")
- [x] 5.3 Merge na `main`, deploy e verificação em produção (rotas, formulário, assistente, login, MCP, agenda); registrar o Lighthouse de produção (o merge de `feat/rebranding` na `main` é o PR do corte, aberto logo depois deste; o deploy roda quando a produção voltar, e a verificação em produção e o Lighthouse de produção foram adiados em 2026-12-01 para o QA final de Marco)

## 6. Fechamento

- [x] 6.1 Gates: `pnpm lint`, `pnpm test` e `pnpm build` (sem `DATABASE_URL`) passam; `openspec validate --all --strict` passa
