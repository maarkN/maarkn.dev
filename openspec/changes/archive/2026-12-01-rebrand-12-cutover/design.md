## Contexto

A última change do rebranding: a identidade para buscadores e redes, a auditoria final, a documentação e a ida de `feat/rebranding` para a `main`. Nenhuma funcionalidade nova. As escolhas abaixo foram feitas onde os artefatos e `docs/design/` não dizem; nenhuma foi aprovada por Marco, e cada uma está marcada como proposta.

## Decisões

Todas reversíveis e sem perda de dado. **Propostas, a revisar no QA final de Marco.**

- **Marca nos ícones.** A aba, a tela de início e o app instalado mostram o M do topo (`MARK`, `src/lib/brand.ts`), nas cores do tema escuro suave sobre a página dele. Um ícone serve aos três temas: a aba e a tela de início não sabem o tema, e o `#27303b` lê sobre barra clara e escura. `scripts/favicons.tsx` escreve os arquivos a partir da marca com o mesmo renderizador das imagens de compartilhamento, sem dependência nova; um teste falha quando um arquivo se afasta da marca. O ícone da tela de início (Apple e o recortável do Android) ocupa o quadrado inteiro, com a marca dentro do círculo seguro.
- **Manifest.** Um só, para os dois idiomas (o endereço dele não tem idioma): diz só nomes (`Marco Filho · maarkn.dev`, `maarkn.dev`), abre em `/`, onde o proxy escolhe o idioma como em qualquer visita, e pinta a abertura com a página do tema escuro suave.
- **Cor do navegador por tema.** O script de boot, o único (`src/lib/theme-boot.ts`), põe um `theme-color` próprio primeiro no `<head>`, com a cor da página do tema que vale, ou a da Versão CLI no endereço dela, antes da primeira pintura. A troca de tema e a navegação entre o site e a Versão CLI repintam (`paintThemeColor`). Sem JavaScript, o servidor declara duas cores por `prefers-color-scheme` (as páginas do escuro suave e do claro suave), como o site, que segue o sistema. O `colorScheme: dark` fixo saiu: dois temas são escuros e um é claro.
- **Título da home.** "Marco Filho — Engenheiro Fullstack Sênior e Tech Lead" / "Marco Filho — Senior Fullstack Engineer and Tech Lead", em `site.meta` dos dicionários. As outras páginas usam o nome delas no topo (Projetos, Carreira, Resumo em 1 minuto, Notas, Links), no idioma da rota, com o modelo `%s · maarkn.dev`; antes eram textos fixos em inglês ("Selected work", "Writing", "Career — every role at a glance"). A descrição dos links é nova: "Todos os jeitos de achar e falar com Marco Filho…".
- **Prévia de cada página.** Cada página declara o próprio título, descrição e endereço para as redes (`pageMetadata`, `src/lib/seo.ts`): antes, toda página herdava o `og:title` e o `og:url` da home.
- **Imagem de compartilhamento.** A do site é um card da identidade: a marca, a moldura de card do holograma (o mesmo polígono de `src/lib/frame`), o tema escuro suave, o nome da página no canto como a tag de uma seção, o título e o apoio da página no idioma do endereço, e no pé "Marco Filho · cargo" e `maarkn.dev/<idioma>`. A da home traz a disponibilidade e a frase da abertura, "Do briefing vago ao produto no ar."; o nome e o cargo vão no pé. A Versão CLI mantém o terminal rodando `whoami`, que é o que o endereço dela mostra. O texto alternativo é "<título> — maarkn.dev", no idioma da rota. O tema da imagem é fixo: a rede não sabe o tema de quem vê.
- **Fontes da imagem.** O renderizador (Satori) só lê TrueType estático: Hubot Sans entra como instância de largura 108 e peso 560 (o `h2` do site) e Mona Sans no peso 400, feitas com o `fonttools varLib.instancer` a partir dos arquivos que o site já serve, como a Cascadia Code já entrava (as licenças ao lado dizem como).
- **Migrações.** A regra "aditivas enquanto a branch de integração existir" passa a "aditivas porque voltar é reverter o código sobre o schema mais novo" (AGENTS.md e `openspec/config.yaml`). Tirar a regra de vez tornaria a volta de um deploy uma restauração de dump.
- **Licença.** MIT para o código; o `LICENSE` lista o que não cobre: o conteúdo pessoal (textos sobre Marco, CV, base de conhecimento, capturas), o nome e a marca, as fontes e os logos com as licenças deles.
- **READMEs.** Reescritos para o site novo, com capturas novas em `docs/media/readme/` (as antigas ficam onde estão: PRs anteriores apontam para elas) e a seção "Forking".
- **Nota simulada do Lighthouse contra `localhost`.** Contra `localhost`, o modo simulado (Lantern) conta como pré-requisito da pintura todo script que chegou antes dela, e ali todos chegam antes: o LCP sai inflado por construção (3,7 a 3,9 s, contra 1,7 s com o throttling aplicado), e com ele a nota, 88 e 89 em toda página medida, na base e nesta branch. O cenário "Auditoria local antes do merge" pedia 95 nos dois modos, o que a home não cumpre desde a `rebrand-04` (92 antes e 91 depois dela; hoje 88 na base, na mesma máquina), e a `rebrand-04` deixou a decisão para esta change. A proposta muda só a medição local: contra `localhost`, a nota e o LCP da home têm limite no modo `devtools` (95 e 2,0 s); no simulado ficam registrados, sem limite; CLS e elemento LCP valem nos dois. A auditoria de produção ("Core Web Vitals da home") não muda: 95 e 2,0 s no modo padrão. `scripts/lighthouse.mjs` mede as quatro páginas e confere esses limites, os de `localhost` ou os de produção conforme o endereço. Delta em `specs/site-seo-performance`, "Medição local da home".

## Resultados

2026-12-01, `next build` sem `DATABASE_URL` servido por `next start` local; o backoffice com o Postgres desta change (`pgvector/pgvector:pg17`), `pnpm db:seed`, `pnpm db:seed:demo` e as fixtures de `scripts/a11y-fixtures.mjs`.

- **1.1** As onze changes `rebrand-01` a `rebrand-11` estão em `openspec/changes/archive/`; `git rev-list origin/feat/rebranding..origin/main` não lista nenhum commit (a `main` em `e090081`, PR #43, está toda em `feat/rebranding`).
- **2.1 a 2.3** `node scripts/e2e-site.mjs --only identidade:` (5 casos, 46 asserções), `--only indexação:` (2 casos, 359 asserções: dez tipos de página nos dois idiomas, lidos como um robô os lê) e `--only endereços:` (23 asserções), sem falha. Contra a base (`feat/rebranding @ 9917b59`), os dois primeiros falham (14 e 46 asserções): barra sem tema, título antigo, sitemap sem o resumo, prévia com o endereço da home. As imagens de cada rota e idioma respondem 1200×630; vistas a olho a da home, de um projeto e de uma experiência.
- **3.1** `node scripts/lighthouse.mjs` contra `next start` local, sem `DATABASE_URL`: Lighthouse 12.8.2, perfil de celular, Chrome 158 headless, a mediana de três execuções por página e modo.

  | página | nota (simulado) | LCP (simulado) | nota (`devtools`) | LCP (`devtools`) | TBT (`devtools`) | CLS | elemento LCP |
  |---|---|---|---|---|---|---|---|
  | `/en` | 88 (88/88/88) | 3,91 s | 96 (96/96/90) | 1,73 s | 184 ms | 0 | `p` de apoio da abertura |
  | `/en/projects` | 89 | 3,70 s | 98 | 1,79 s | 82 ms | 0 | `h1` (simulado), `p` de apoio (`devtools`) |
  | `/en/projects/remote-harness` | 89 | 3,76 s | 99 | 1,76 s | 36 ms | 0 | `p` da frase de abertura do projeto |
  | `/en/career` | 89 | 3,70 s | 99 | 1,73 s | 46 ms | 0 | `p` do resumo do primeiro cargo |

  Todo elemento LCP é texto que já vem no HTML do servidor, e o CLS é 0 em toda página e modo. A home cumpre a "Medição local da home" proposta (nota 96 ≥ 95 e LCP 1,73 s ≤ 2,0 s com o throttling aplicado; CLS e elemento LCP nos dois modos). Contra a spec de antes, que pedia 95 também no simulado, o mesmo script sai 1, e a base também não passaria: na revisão, na mesma máquina, `feat/rebranding @ 9917b59` deu 88 em `/en` e 89 em `/en/projects` no simulado, os números desta branch. Não é regressão: o simulado contra `localhost` mede o modelo, não a página (ver "Nota simulada do Lighthouse contra `localhost`" em Decisões). O modo `devtools` mede a CPU da máquina, e a home fica perto do limite: uma das três execuções deu 90, e uma execução avulsa com lint e testes rodando ao mesmo tempo deu 94 (TBT 238 ms). A mediana com a máquina quieta é o que vale (96 aqui e 96 na revisão, 97/96/96); a nota de produção, a que importa, é do QA final.
- **3.2** Site: `--only auditoria:` (verificação 131), axe e rolagem horizontal em dez tipos de página × dois idiomas × três temas, 183 asserções, nenhuma violação; a Versão CLI nas duas paletas é `cli:axe`. Backoffice: `scripts/a11y-admin-axe.mjs` nas seis combinações de tema e idioma, 45 superfícies cada (rotas e camadas abertas por clique, a revisão de rascunho incluída), 270 medições com zero violação de qualquer impacto (`c0 s0 m0 m0`), nenhuma rolagem horizontal, nenhum gatilho ausente.
- **3.3** Varredura de texto em JSX e de literais com cara de frase (TypeScript AST) em `src/app/[lang]`, `src/components/{site,holo,tech,terminal}`, `src/lib/{site,terminal}`, `src/app/admin`, `src/components/admin`, `src/app/_actions` e `src/lib/admin`. O que sobrou, justificado:
  - a marca "maarkn.dev" no topo, no login e no menu do backoffice; "LinkedIn" no dossiê; nomes de quadros de vaga no radar (`radar.ts`) e nomes de tecnologias (`where-used.ts`, `system-commands.tsx`): nomes próprios;
  - `/[lang]/holo` (`reference.tsx`): página interna, nunca em produção;
  - Versão CLI: `[ok]` do boot, "linkedin"/"github" e o rótulo `sitemap` da linha de links: nomes da saída do terminal, que ficam em inglês nos dois idiomas como os comandos;
  - exemplos em campos do backoffice (`https://www.linkedin.com/in/…`, `America/Toronto`, `Senior Backend Engineer`, `Acme Inc.`): valores de exemplo de dado, não frases;
  - mensagens do zod em `_actions/applications.ts`: nunca chegam à tela, que mostra a frase do dicionário por campo;
  - "Cargo a definir", "Criada a partir do radar de vagas." e "Promovida do radar": conteúdo gravado no registro ao criá-lo, mostrado como foi escrito, como o que um agente grava;
  - respostas de erro de `/admin/applications/[id]/sent-documents/[documentId]` em português: corpo de uma rota de arquivo, não de uma tela.
- **3.4** O mapa abaixo. As verificações 27 e 31 não tinham script: entraram em `scripts/smoke-admin-write.mjs` (passos 2a e 1b). As novas são 126 a 131. Execuções: site em 1440 px, 144 casos e 2.117 asserções sem falha (antes dos casos novos) mais os 11 casos novos (611 asserções); em 390 px, todos os casos juntos, 154 casos e 2.709 asserções sem falha; backoffice (`--admin`, 1440 px), 20 casos; smoke de escrita, 66 verificações, o banco de volta como estava.
- **3.5** `endereços:antigos`: `/` e endereços sem idioma pelo idioma do navegador, `?cmd=` na Versão CLI com o mesmo comando, `/chat` na home com a assistente, filtros dos projetos, uma experiência e as notas, todos 307; o que não existe, 404. Os slugs de projetos, experiências e notas são os mesmos da `main` (comparados em `src/lib/projects.ts`, `timeline.ts` e no `ghost.ts`), e todo endereço do sitemap responde 200 (`indexação:sitemap`). As âncoras são `home:endereços antigos` e `career-anchor:`.
- **Revisão.** O caso `home:contato` deixava o envio que dá certo chegar à action com a armadilha vazia: contra uma produção com `RESEND_API_KEY`, um e-mail de verdade para `site.email`. Agora esse envio leva a armadilha preenchida, que a action aceita sem chamar a Resend, e o caso confere a armadilha no pedido que chega à action. Sem a correção, essa asserção falha e o log do servidor mostra `[contact] dry-run`; com ela, passa, sem a linha. `indexação:cada página` passou a conferir que a imagem do JSON-LD abre, o único endereço de imagem escrito à mão: escrito como o comentário de `og-route.ts` dizia (`/<idioma>/projects/opengraph-image/card`), o caso falha nos dois idiomas com 404 (com o endereço certo, 361 asserções sem falha). O roteiro do ensaio, conferido no Postgres desta change: o socket responde 0,8 s depois do `docker run` e o TCP só em 1,0 s, quando o servidor da primeira inicialização já parou; depois da espera por TCP, `pg_restore --exit-on-error --single-transaction` sai 0 com as contagens do dump; a volta com o dump (restaurar num banco novo e trocar os nomes) deixa o banco vivo como no dump e o de antes em `_before_restore`, com o que foi escrito depois; a chamada ao MCP do roteiro, com uma chave feita sob o pepper do ensaio, devolve a lista de ferramentas (e 401 com uma chave que não existe); `next start -H 127.0.0.1` escuta só em `127.0.0.1` (sem `-H`, em `0.0.0.0`, pela documentação do Next).

### Onde cada verificação está

| Verificações | Casos |
|---|---|
| 1 a 12, 33, 111 a 119 | `projeção:` (`scripts/e2e-projection.mjs`) |
| 13 a 15, 99 a 106 | `career:`, `summary:`, `notes:`, `links:`, `pages:` (`e2e-pages.mjs`) |
| 16, 17, 18, 91 a 98 (projetos) | `projects:` (`e2e-projects.mjs`; 18 com `--projects-db`) |
| 19, 49 a 59, 66 | `topo:`, `busca:`, `idioma:`, `passagem:`, `career-anchor:` (`e2e-chrome.mjs`, `e2e-site.mjs`) |
| 20 a 23 | `busca:abrir e fechar`, `busca:tema, idioma, seção e assistente`, `idioma:` |
| 24 a 26, 82 a 90 | `home:` (`e2e-home.mjs`) |
| 27, 31 | `smoke-admin-write.mjs`, passos 2a e 1b |
| 28, 81 | `admin:quadro` |
| 29, 122 | `smoke-admin-write.mjs` passo 4 (sem Google); com uma conta Google conectada, no QA final |
| 30, 120, 121, 123 a 125 | `smoke-admin-write.mjs`, `a11y-admin-axe.mjs`, `admin:caminhos` |
| 32 | "nenhum erro no console" em cada caso |
| 34 a 36 | `theme:` (`e2e-theme.mjs`) |
| 37 a 48, 79 | `--holo` (`e2e-holo.mjs`) |
| 60 a 65 | `cli:`, `cli-lang:`, `cmd-deeplink:` |
| 67 a 78, 80, 91 (visão geral) | `--admin` (`e2e-admin.mjs`) |
| 107 a 110 | `tech:` (`e2e-tech.mjs`) |
| 126 a 130 | `identidade:`, `indexação:`, `endereços:` (`e2e-seo.mjs`) |
| 131 | `auditoria:` (`e2e-audit.mjs`) e `a11y-admin-axe.mjs` |

## Aprovação do corte

Marco aprovou o merge de `feat/rebranding` na `main` sem revisão prévia num ambiente de ensaio, com o QA depois do deploy: em 2026-11-30, "Merge ao chegar lá"; e em 2026-12-01, com a produção fora do ar (conta da DigitalOcean bloqueada, droplet desligado), "Tudo na main hoje, um deploy só", sabendo que o ensaio não teria uma cópia fresca do banco. A revisão dele é o QA final, depois do deploy; o que mudar vira uma rodada nova.

## Ensaio do deploy e volta

O passo a passo está em `DEPLOY.md` §11 e no PR: a cópia do banco num Postgres local, a versão de produção sobre ela, o deploy na ordem do `deploy.yml` (migração aditiva e o texto dos projetos), a volta só de código sobre o banco migrado e a volta com o dump, restaurado num banco novo e trocado de nome com o de antes. A única migração da branch acrescenta o valor `discarded` ao enum dos rascunhos; a versão da `main` só lê rascunhos abertos (`status: "open"` em toda consulta de `src/lib/project-drafts.ts`), então funciona sobre o banco migrado.

O ensaio roda num worktree próprio, fora do checkout de trabalho: sem `.env`, o servidor só vê o que os comandos dão, e todo valor é do ensaio (`AUTH_SECRET` e `MCP_KEY_PEPPER` novos). Ficam de fora `RESEND_API_KEY` (o formulário só registra no log), `GOOGLE_CALENDAR_*` (a agenda mostra a integração desligada), `OPENAI_API_KEY` (a assistente responde pelo simulado, que o e2e espera) e o pepper de produção (a chamada ao MCP usa uma chave criada no ensaio). Copiar o `.env` de produção faria a cópia mandar e-mail pela Resend, escrever no Google Calendar real e gastar a cota da OpenAI; o que depende deles se confere em produção, depois do deploy. O servidor escuta só em `127.0.0.1`, porque serve dado pessoal, e a restauração espera o Postgres responder por TCP: o servidor da primeira inicialização da imagem responde pelo socket e depois para.

Depois do deploy, contra a produção, só os casos do e2e que leem (`indexação:`, `identidade:`, `endereços:`): o da assistente faz perguntas de verdade, que gastam a cota e entram nas conversas do backoffice. O do contato não manda mais mensagem em lugar nenhum: o envio que dá certo leva a armadilha dos robôs preenchida, que a action aceita sem chamar a Resend.

**Resultado do ensaio (2026-12-01).** Sem cópia do banco de produção, porque o droplet estava desligado: um banco no esquema de `b838733` (o commit em produção), com `db:seed` e `db:seed:demo`. O deploy até o branch do corte aplicou as quatro migrações (`sent_documents`, `google_calendar`, `project_drafts`, `project_draft_discarded`); o texto dos 19 projetos ficou igual nos dois idiomas; o e2e deu 155 casos, 2731 asserções, 0 falha; login, visão geral, dossiê, agenda (desligada), MCP `tools/list` (25 ferramentas), sitemap (78 endereços), imagens de compartilhamento e redirecionamentos responderam. A volta só pelo código (`b838733` sobre o banco migrado) e a volta com o dump (restaurado num banco novo e trocado de nome) funcionaram. Ficaram sem teste: documentos enviados, Google conectado, gerações, conversas, base de conhecimento, texto editado no backoffice, o build das imagens Docker e o `node server.js` da produção. O §11 do `DEPLOY.md` foi corrigido para partir do commit em produção, que não era a `main`.

## Riscos

- [O deploy junta onze changes] → o ensaio com a cópia do banco antes do merge, e a volta por revert, que não precisa restaurar dado.
- [Navegador que guardou o redirecionamento permanente antigo de `/[lang]/chat`] → cai na Versão CLI com `?cmd=ask`, que responde; os redirecionamentos novos são temporários.
- [Imagem de compartilhamento em cache nas redes] → as redes releem a imagem com o endereço novo, `/<idioma>/opengraph-image/card?<hash>` na home e `/<idioma>/<página>/opengraph-image-<sufixo>/card?<hash>` nas outras (o Next dá um sufixo às rotas de imagem dentro de um grupo, `(site)` ou `(terminal)`; o único endereço escrito à mão é o da home, no JSON-LD, e `indexação:cada página` confere que ele abre); os validadores forçam a releitura.

## Observações

- `docs/design/verificacoes.md` tem dois itens 91 (visão geral do backoffice e lista de projetos); os números não foram trocados porque changes arquivadas os citam.
- `admin:foco` espera a lista sem nenhum `role="status"` no `main`; com um rascunho aberto, o editor do projeto mostra um aviso permanente e o caso espera até o fim. Medido aqui: falha com o rascunho das fixtures aberto, passa com ele fechado. É do script, não da tela.
- `.github/workflows/pr.yml` ainda roda para pull requests em `feat/rebranding`: tirar a branch de lá quebraria a verificação deste PR, que vai para ela. Sai depois do corte, junto com a branch.
