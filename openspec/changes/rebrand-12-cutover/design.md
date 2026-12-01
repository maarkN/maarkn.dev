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

## Resultados

2026-12-01, `next build` sem `DATABASE_URL` servido por `next start` local; o backoffice com o Postgres desta change (`pgvector/pgvector:pg17`), `pnpm db:seed`, `pnpm db:seed:demo` e as fixtures de `scripts/a11y-fixtures.mjs`.

- **1.1** As onze changes `rebrand-01` a `rebrand-11` estão em `openspec/changes/archive/`; `git rev-list origin/feat/rebranding..origin/main` não lista nenhum commit (a `main` em `e090081`, PR #43, está toda em `feat/rebranding`).
- **2.1 a 2.3** `node scripts/e2e-site.mjs --only identidade:` (5 casos, 46 asserções), `--only indexação:` (2 casos, 359 asserções: dez tipos de página nos dois idiomas, lidos como um robô os lê) e `--only endereços:` (23 asserções), sem falha. Contra a base (`feat/rebranding @ 9917b59`), os dois primeiros falham (14 e 46 asserções): barra sem tema, título antigo, sitemap sem o resumo, prévia com o endereço da home. As imagens de cada rota e idioma respondem 1200×630; vistas a olho a da home, de um projeto e de uma experiência.
- **3.1** Não medido: a chamada `npx -y lighthouse@12.8.2` foi negada pela permissão da sessão. O que o e2e mede no lugar não substitui o Lighthouse: o JavaScript próprio da home abaixo de 60 kB com a projeção no ar (`projeção:orçamento`), a rolagem acima de 45 quadros por segundo (`projeção:quadros`) e CLS 0 na troca de fontes (`holo:fontes`). Fica pendente, com os comandos no PR.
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

## Ensaio do deploy e volta

O passo a passo está em `DEPLOY.md` §11 e no PR: a cópia do banco num Postgres local, a versão de produção sobre ela, o deploy na ordem do `deploy.yml` (migração aditiva e o texto dos projetos), a volta só de código sobre o banco migrado e a volta com o dump. A única migração da branch acrescenta o valor `discarded` ao enum dos rascunhos; a versão da `main` só lê rascunhos abertos (`status: "open"` em toda consulta de `src/lib/project-drafts.ts`), então funciona sobre o banco migrado.

## Riscos

- [O deploy junta onze changes] → o ensaio com a cópia do banco antes do merge, e a volta por revert, que não precisa restaurar dado.
- [Navegador que guardou o redirecionamento permanente antigo de `/[lang]/chat`] → cai na Versão CLI com `?cmd=ask`, que responde; os redirecionamentos novos são temporários.
- [Imagem de compartilhamento em cache nas redes] → as redes releem a imagem com o endereço novo (`/opengraph-image/card?<hash>`); os validadores forçam a releitura.

## Observações

- `docs/design/verificacoes.md` tem dois itens 91 (visão geral do backoffice e lista de projetos); os números não foram trocados porque changes arquivadas os citam.
- `admin:foco` espera a lista sem nenhum `role="status"` no `main`; com um rascunho aberto, o editor do projeto mostra um aviso permanente e o caso espera até o fim. Medido aqui: falha com o rascunho das fixtures aberto, passa com ele fechado. É do script, não da tela.
- `.github/workflows/pr.yml` ainda roda para pull requests em `feat/rebranding`: tirar a branch de lá quebraria a verificação deste PR, que vai para ela. Sai depois do corte, junto com a branch.
