# maarkn.dev

Site de portfólio pessoal de **Marco Filho**, com um backoffice privado e um servidor MCP: um app Next.js 16 em português e inglês, que roda em Kubernetes (GKE) na produção.

[![Situação do workflow de deploy](https://github.com/maarkN/maarkn.dev/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/maarkN/maarkn.dev/actions/workflows/deploy.yml)
[![Licença MIT para o código-fonte](https://img.shields.io/badge/license-MIT-blue)](./LICENSE)
[![Site no ar: maarkn.dev](https://img.shields.io/badge/site-maarkn.dev-ff5919)](https://maarkn.dev)
[![Versão do Next.js no package.json](https://img.shields.io/github/package-json/dependency-version/maarkN/maarkn.dev/next?logo=nextdotjs&label=Next.js)](./package.json)

[Read this in English · Leia em inglês →](./README.md)

O [maarkn.dev](https://maarkn.dev) é o cartão de visita digital de [@maarkn](https://github.com/maarkn), engenheiro fullstack sênior e Tech Lead, trabalhando do Brasil com times na Europa, nos EUA e na América Latina. A home diz quem eu sou em dez seções, de um carro de Fórmula 1 no grid de largada a um hangar no contato, com cenas que se movem com a rolagem; projetos, carreira, um resumo de um minuto para quem tria currículos, notas e links têm página própria. O site tem um visual só, o **N1**, e uma assistente no rádio. O mesmo conteúdo também responde como terminal, a Versão CLI, e por trás há um backoffice privado que acompanha candidaturas, a semana de entrevistas e o portfólio, também por um servidor MCP com que agentes conversam.

![A home do maarkn.dev: a abertura, com o carro de Fórmula 1 no grid](./docs/design/screens/n1-home-abertura.webp)

---

## O que tem aqui

Uma aplicação [Next.js 16](https://nextjs.org) em TypeScript, estilizada com tokens CSS e CSS Modules (mais [Tailwind CSS v4](https://tailwindcss.com) no backoffice), toda internacionalizada (português do Brasil e inglês), rodando em Kubernetes (GKE Autopilot, Google Cloud) com Postgres no Cloud SQL, atrás de um Cloudflare Tunnel. O site público e o build funcionam sem banco.

### O site

Toda página tem o mesmo topo (a marca, o Resumo, as seções da home, busca, som, idioma e "Contato"), o mesmo rodapé (a hora em Goiânia, o botão de movimento, as páginas e a Versão CLI) e o botão do Rádio; no celular, as seções vão para um menu. O visual é o N1: fundo escuro, seções de papel e o laranja da marca, com Anton nos títulos, Space Grotesk no texto e Cascadia Code nos rótulos. A busca (`⌘K` / `Ctrl+K`) acha seções, páginas, projetos, experiências e tecnologias sem ligar para acento nem maiúscula, e manda ao Rádio a frase que não casa com nada.

| Rota | O que é |
|---|---|
| `/[lang]` | A home, em dez seções: abertura, engenharia, desempenho, projetos (três apps para testar num telefone), Talk+ (uma referência ilustrativa da API), como trabalho, stack, trajetória, sobre mim e contato |
| `/[lang]/projects` · `/projects/[slug]` | Todos os projetos públicos, com destaques, por categoria e com busca por nome ou tecnologia (as duas no endereço); o detalhe tem resumo, o que é, função, entregas, perguntas rápidas, a ficha técnica, a galeria e projetos parecidos |
| `/[lang]/career` · `/career/[slug]` | Cada experiência numa linha do tempo e numa lista ancorada pelo slug; uma abre em janela com endereço próprio, que aberto direto é a página dela |
| `/[lang]/summary` | O resumo em 1 minuto: cargo, o que procuro, fatos, entregas e o CV. Copia como texto simples e imprime numa folha A4 |
| `/[lang]/blog` · `/blog/[slug]` | Notas do Ghost CMS (ISR, 5 min), com as notas guardadas no repositório quando ele não responde |
| `/[lang]/links` | E-mail, LinkedIn, GitHub, WhatsApp, CV, Instagram e disponibilidade, sem foto |
| `/[lang]/terminal` | A Versão CLI |
| `/[lang]/chat` | A home com o Rádio aberto (redirecionamento temporário, como todos os do redesenho) |

Os endereços de antes do redesenho continuam chegando: `/[lang]?cmd=…` abre a Versão CLI com o mesmo comando, `/#about`, `/#projects` e `/#contact` abrem a home na seção, e as âncoras das seções antigas caem nas que as substituíram.

| | |
|---|---|
| ![Projetos: os três apps num telefone](./docs/design/screens/n1-home-projetos.webp) | ![Como trabalho: o voo a partir do cockpit](./docs/design/screens/n1-home-como-trabalho.webp) |
| ![A página de projetos](./docs/design/screens/n1-projetos-lista.webp) | ![Um projeto](./docs/design/screens/n1-projeto-detalhe.webp) |
| ![A carreira, ano a ano](./docs/design/screens/n1-carreira-linha-do-tempo.webp) | ![O resumo em 1 minuto](./docs/design/screens/n1-resumo.webp) |
| ![O Rádio, no canal do engenheiro de corrida](./docs/design/screens/n1-radio.webp) | ![A home no celular](./docs/design/screens/n1-celular-abertura.webp) |

**O Rádio** é a assistente do site: uma janela com dois canais, a torre de Goiânia e o engenheiro de corrida, que mudam a voz das respostas e nunca os fatos. Oito temas oferecem uma pergunta; toda pergunta vai à mesma assistente RAG do `ask` da Versão CLI, em streaming, e sem chave de modelo o Rádio responde com o texto preparado de cada tema. O nome do visitante fica na memória da página.

**O movimento** é um motor próprio, sem biblioteca e sem WebGL ([ADR 0006](./docs/adr/0006-home-cinematografica-sem-webgl.md)): funções puras transformam a rolagem num quadro, um agendador lê e escreve uma vez por quadro só quando algo pede, e um quadro escreve só `transform` e `opacity`. O HTML do servidor é o quadro final de cada cena, então a home se lê sem JavaScript, na impressão e com movimento reduzido, que o sistema ou o botão do rodapé ligam (o botão vence). As demonstrações do telefone (Remote Harness, Dermagenix, DoctorX) só carregam quando os projetos se aproximam da tela, no idioma de cada produto e com dados fictícios. O todo está em [`docs/design/movimento.md`](./docs/design/movimento.md).

### Visual, temas e paletas

O site tem um visual só. O backoffice mantém os três temas do holograma, e a Versão CLI mantém as duas paletas e as duas fontes dela; nenhuma escolha altera outra.

| `dusk` (escuro suave) | `light` (claro suave) | `dracula` |
|---|---|---|
| ![A visão geral do backoffice no tema dusk](./docs/media/admin/overview-dusk.webp) | ![A visão geral do backoffice no tema light](./docs/media/admin/overview-light.webp) | ![A visão geral do backoffice no tema dracula](./docs/media/admin/overview-dracula.webp) |

As cores do site são os tokens N1 de `src/app/n1.css`, e as do backoffice os três temas de `src/app/site.css`, listados em [`docs/design/fundamentos.md`](./docs/design/fundamentos.md); o `pnpm lint` mede cada par de texto e fundo, no escuro e no papel, e nos três temas (`scripts/check-contrast.ts`). Um script inline de boot por superfície aplica a escolha antes da primeira pintura, e a barra do navegador ganha a cor da página.

### A Versão CLI (`/[lang]/terminal`)

![Versão CLI: boot, help, projects, open 1](./docs/media/terminal-home.gif)

- **Boot**: seis linhas digitadas caractere a caractere na primeira visita da sessão do navegador (3–5 s), puláveis com qualquer tecla ou toque, puladas por inteiro com `prefers-reduced-motion`. `reboot` roda de novo.
- **Shell**: barra de status no estilo tmux (`maarkn@dev · título · tema · fonte · idioma · relógio`), menu de comandos com atalhos numéricos (`1`–`6`, `?`, `⌫`), tela rolável e prompt `maarkn@dev:~$` com cursor sintético. No celular o menu vira uma faixa horizontal embaixo.
- **Motor de comandos**: resolução sem diferenciar maiúsculas, com aliases (`about` → `whoami`, `work` → `projects`, `resume` → `cv`…), histórico com `↑`/`↓`, autocomplete com `Tab` (comandos, `cat <arquivo>`, `cd <pasta>`), `Ctrl+C` / `Ctrl+L`, comandos assíncronos que acrescentam ou redesenham linhas enquanto rodam, e um prompt interativo que um comando pode assumir para fazer perguntas.
- **Comandos de conteúdo**: `whoami`, `experience`, `skills`, `projects` + `open <n>`, `writing` + `read <n>`, `contact`, `cv`, `ls` / `cat <arquivo>`, `neofetch`. Eles só *formatam* o que o resto do site já sabe: projetos e o texto deles vêm do repositório (Postgres, com a semente de reserva), linha do tempo e ferramentas de `lib/`, notas do Ghost (simuladas quando o CMS falta). Nada é duplicado dentro do terminal.
- **`ask <pergunta>`**: a assistente RAG do site dentro do terminal, transmitida token a token, markdown na tipografia do terminal, contexto da conversa mantido na sessão (`ask --new` esquece), `Ctrl+C` interrompe. Usa `/api/chat`, com limite por IP e diário, registro no backoffice e respostas de demonstração quando não há chave de API.
- **`mail`**: o formulário de contato como conversa (nome → e-mail → empresa → mensagem → `send? [Y/n]`), validado com o mesmo schema Zod da server action; uma mensagem por minuto por aba.
- **Navegação**: `cd projects|career|blog|links`, `cd ~`, `pwd`, `lang en|pt` e links diretos como `/pt-BR/terminal?cmd=projects` ou `/en/terminal?cmd=whoami;skills`. A tela é reconstruída na volta de uma página do site, e a barra tem o caminho de volta à página de onde se veio.
- **Paletas e fontes**: duas paletas Dracula, `soft` (padrão) e `classic`, e duas monoespaçadas, Cascadia Code (padrão) e DaddyTimeMono, trocadas pela barra ou com `theme` / `font`. Aplicadas antes da primeira pintura, guardadas no `localStorage`. A Versão CLI nunca baixa as fontes do site, e o site nunca baixa a DaddyTimeMono.
- **Funciona sem JavaScript**: o servidor renderiza o MOTD, a saída de `whoami` e uma linha de mapa do site, então buscadores e visitantes sem JS recebem a bio e todos os links.
- **Acessível**: WCAG 2.1 AA, com landmarks, link de pular para o prompt, um anúncio de boot para leitores de tela, a saída de cada comando agrupada como `saída de <comando>`, contraste 4.5:1 nas duas paletas e alvos de toque de 44 px.

A Versão CLI é indexável, com endereço canônico próprio, e fica fora do sitemap: ela diz o que as páginas dizem.

### Backoffice

`/admin` (sem prefixo de idioma) é um backoffice protegido por NextAuth, de 20 rotas, em três temas e nos dois idiomas: uma visão geral da busca por vaga (o que precisa de mim hoje, taxa de resposta, envios e respostas por semana, até onde as candidaturas chegaram), as candidaturas em lista e em quadro, o dossiê de uma candidatura (vaga, empresa, entrevistas, o documento enviado, o motivo de encerramento), a semana de entrevistas do Google Agenda, vagas, contatos, o editor de projeto com prévia ao vivo nos dois idiomas e a revisão dos rascunhos que os agentes propõem, um gerador de CV / carta que usa a base de conhecimento, chaves de API do MCP e o log de auditoria delas, o log de conversas da assistente e configurações. O login fica em `/admin/login`.

| | |
|---|---|
| ![A visão geral da busca por vaga, no backoffice](./docs/media/admin/overview-dusk.webp) | ![O quadro das candidaturas, no Dracula](./docs/media/admin/r09-board-dracula.webp) |

Uma estrutura envolve todas as telas: menu em quatro grupos que recolhe para ícones, busca (`⌘K` / `Ctrl+K`) por telas, candidaturas e ações, um botão "Criar" e o menu da conta com tema e idioma; no celular, uma barra no pé da tela. O tema se escolhe no menu da conta, e a primeira visita segue o sistema. O idioma começa pelo do site e tem cookie próprio, sem prefixo no endereço; as datas o acompanham, num fuso configurável (São Paulo por padrão). Toda cor vem dos tokens do tema ativo (`src/app/admin/admin.css`).

A acessibilidade também é AA na parte privada, e medida em vez de suposta: `scripts/a11y-admin-axe.mjs` leva o Chrome headless por todas as rotas e pelas camadas que só existem depois de um clique (axe-core por padrão, `--keyboard` para o percurso do foco, `--motion` para movimento reduzido, `--width 390`, `--theme`, `--lang`), e `node scripts/e2e-site.mjs --admin` confere a estrutura. O `pnpm lint` falha quando um utilitário do shadcn vaza para o site público (`scripts/check-admin-utilities.ts`) ou uma cor que não é do tema entra no backoffice (`scripts/check-admin-colors.ts`).

### Skills de agente (plugin do Claude Code)

O backoffice também é operado conversando com um agente. `plugins/maarkn-dev` é um plugin do Claude Code com treze skills (registrar, atualizar, listar e mostrar candidaturas, registrar um evento da candidatura e anexar o documento enviado, marcar entrevistas e mostrar a semana, triar e salvar vagas, gerar currículo, propor e publicar rascunhos dos projetos do site) que só chamam tools do servidor MCP, que confere escopos e limites e audita cada chamada. O que um agente grava nasce privado, e ele só publica um projeto depois da revisão no backoffice ([ADR 0005](./docs/adr/0005-agente-publica-so-o-que-foi-revisado.md)). O repositório é o marketplace dele:

```
/plugin marketplace add maarkN/maarkn.dev
/plugin install maarkn-dev@maarkn-dev
```

O plugin lê o endereço e a chave do ambiente: `MAARKN_MCP_URL` (`https://<domínio>/api/mcp`) e `MAARKN_MCP_KEY`. Instalação, skills e regras estão em [`plugins/maarkn-dev/README.md`](./plugins/maarkn-dev/README.md).

### SEO e desempenho

- **Identidade**: a aba, a tela de início e o app instalado mostram a marca do topo (`src/lib/brand.ts`); `scripts/favicons.tsx` escreve todos os ícones a partir dela, e um teste falha quando um deles se afasta. O manifest abre em `/`, onde o idioma é escolhido, e tem um ícone recortável. O título da home traz o nome e o cargo no idioma da rota.
- **Imagens de compartilhamento**: cada página tem a sua, no N1 (a página escura, a marca, o nome da página e o título em caixa-alta, em Anton) e com as palavras da página no idioma do endereço; a da Versão CLI é o terminal rodando `whoami`. Cada página declara título, descrição e endereço próprios para as prévias.

  ![A imagem da home, em português](./docs/media/readme/n1-share-card-pt-BR.webp)
- **Indexação**: sitemap com home, projetos, carreira, resumo, notas e links nos dois idiomas (sem `/chat` e sem a Versão CLI), `hreflang` e endereço canônico em toda rota pública, JSON-LD de pessoa e site no idioma da rota, um único `h1` por página.
- **Orçamento**: o JavaScript próprio da home fica abaixo de 60 kB comprimidos com o motor de movimento e todas as seções; a busca, o Rádio, o som, a janela do Resumo e cada demonstração do telefone carregam ao abrir, o renderizador de markdown no primeiro `ask`. A home parada não pede nenhum quadro. Só as fontes da primeira tela são pré-carregadas, e cada superfície baixa só as suas.

---

## Comandos da Versão CLI

O que o `help` da Versão CLI imprime, mais os que ele só cita em *also try* e os easter eggs que ele não cita.

| Comando | Aliases | O que faz |
|---|---|---|
| `whoami` | `1`, `about` | Nome, cargo, bio e os quatro números principais |
| `experience` | `2`, `career` | Linha do tempo da carreira, do mais recente ao mais antigo, com link para cada caso |
| `skills` | `3`, `stack` | Grupos de ferramentas e barras de capacidade |
| `projects` | `4`, `work` | Projetos em destaque, numerados; `open <n>` abre um |
| `writing` | `5`, `blog`, `posts` | Últimas notas; `read <n>` abre uma |
| `contact` | `6` | E-mail, LinkedIn, GitHub, WhatsApp, CV, disponibilidade, fuso |
| `cv` | `resume` | Abre o PDF numa aba nova |
| `mail` | | Manda uma mensagem pelo prompt (interativo) |
| `ask <pergunta>` | | Conversa com a assistente; `ask --new` recomeça |
| `open <n>` · `read <n>` | | Abre o n-ésimo projeto / nota da última lista |
| `ls` · `cat <arquivo>` | | O sistema de arquivos de mentira: `whoami.txt`, `skills.sys`, `cv.pdf`… |
| `neofetch` | | Informações do sistema com o monograma e as amostras da paleta |
| `help` | `?`, `h` | A lista |
| `clear` | `cls`, `Ctrl+L` | Limpa a tela (e esquece a conversa do `ask`) |
| `theme [soft\|classic]` | | Troca ou define a paleta |
| `font [caskaydia\|daddytime]` | | Troca ou define a fonte |
| `lang [en\|pt]` | | Troca o idioma (guardado no cookie de idioma) |
| `cd <pasta>` · `pwd` | | Navega para `projects`, `career`, `blog`, `links`; `cd` ou `cd ~` volta ao início |
| `history` · `uptime` · `date` · `echo` · `whereami` | | O de sempre |
| `ping` · `git` · `reboot` | | Latência, remotes, roda o boot de novo |
| `sudo` · `rm` · `exit` · `logout` · `hack` | | Experimente |

A especificação completa de cada comando (argumentos, saída, erros) está em [`docs/design/commands.md`](./docs/design/commands.md).

![A Versão CLI rodando neofetch](./docs/media/neofetch.png)

---

## Stack

| Camada | Escolha |
|---|---|
| Framework | Next.js 16 (App Router, Turbopack, `output: standalone`) sobre React 19 |
| Linguagem | TypeScript 5 |
| Estilo | Custom properties CSS (os tokens N1 do site, os três temas do backoffice, duas paletas da Versão CLI) + CSS Modules; Tailwind CSS v4 e primitivos shadcn só no backoffice |
| Fontes | `next/font/local`, todas hospedadas aqui (OFL): Anton, Space Grotesk e Cascadia Code no site; Hubot Sans, Mona Sans e Cascadia Code no backoffice; Cascadia Code e DaddyTimeMono na Versão CLI |
| Movimento | CSS, View Transitions e um motor de cenas próprio (rolagem, `transform` e `opacity`), sem biblioteca e sem WebGL; Web Audio no som |
| i18n | Padrão de dicionários do Next.js (`getDictionary`), roteamento de idioma em `src/proxy.ts` |
| Dados | Postgres + pgvector via Prisma 6 (projetos, candidaturas, entrevistas, trechos de conhecimento, log de conversas) |
| Autenticação | NextAuth (Auth.js v5) com Credentials |
| IA | OpenAI Chat Completions + embeddings (RAG sobre `knowledge/`), streaming por SSE |
| Agentes | Servidor MCP em `/api/mcp` com chaves por escopo, e um plugin do Claude Code sobre ele |
| Agenda | API do Google Agenda (opcional), para a semana de entrevistas |
| Blog | Content API do Ghost CMS (headless, ISR) |
| E-mail | Resend (opcional) |
| Testes | Vitest (módulos puros e componentes em jsdom); ponta a ponta pelo Chrome DevTools Protocol, sem framework de teste |
| Infra | Imagem Docker multi-stage no GKE Autopilot (Google Cloud), Cloud SQL para PostgreSQL pelo Cloud SQL Auth Proxy, Cloudflare Tunnel, deploy por GitHub Actions com Workload Identity Federation; Docker Compose com Traefik v3 para um servidor Docker |

---

## Rodando localmente

```bash
# instalar dependências (Node 22, pnpm via corepack)
pnpm install

# subir o servidor de desenvolvimento (http://localhost:5050)
pnpm dev

# lint (eslint, paridade dos dicionários, travas do backoffice, contraste, logos), testes, build de produção
pnpm lint
pnpm test
pnpm build && pnpm start

# ponta a ponta: Chrome headless contra o servidor que subiu acima
pnpm test:e2e
```

> A porta `5050` é usada porque a `5000` é do AirPlay Receiver do macOS e a `3000` ficou instável localmente. Troque com `next dev -p <porta>`.

### Verificações de ponta a ponta

`scripts/e2e-site.mjs` leva o Chrome headless pelo site como o `pnpm start` o serve: abre cada página, rola com a roda do mouse de verdade, usa o teclado, emula movimento reduzido, sistema claro e armazenamento bloqueado, e relata cada asserção. O que ele precisa cobrir está listado, numerado, em [`docs/design/verificacoes.md`](./docs/design/verificacoes.md); os casos ficam ao lado, um arquivo por área (`e2e-n1.mjs` e `e2e-n1-*.mjs` para a home, o Rádio e as páginas internas, `e2e-chrome.mjs`, `e2e-projects.mjs`, `e2e-pages.mjs`, `e2e-tech.mjs`, `e2e-seo.mjs`…).

- `--width 390 --height 844` para a tela estreita, `--only <nome>` para parte dos casos (`n1:`, `garagem:`, `n1-rádio:`, `indexação:`…), `--verbose` para listar o que passou, `--json` para o resultado cru.
- `--admin` roda os casos do backoffice (precisa do Postgres, de `ADMIN_EMAIL` e de `ADMIN_PASSWORD`); `--projects-db` acrescenta a galeria, com as fixtures de `scripts/e2e-projects-fixtures.mjs`.
- `--holo` roda os casos da referência do holograma (`/[lang]/holo`), página interna que a produção não tem, como a referência do N1 (`/[lang]/n1`): faça o build com `HOLO_REFERENCE=1 pnpm build`, ou use `pnpm dev`.
- `E2E_BASE` aponta para outro endereço, `CHROME_PATH` para outro Chrome (o padrão é o caminho do macOS), `CDP_PORT` para outra porta de depuração.
- Contra a produção, só os casos que leem: `--only indexação:`, `--only identidade:`, `--only endereços:`. O caso do contato nunca manda mensagem (o envio vai com a armadilha dos robôs preenchida), e os casos do Rádio respondem eles mesmos a `/api/chat`.
- Sai 0 quando tudo passou, 1 quando uma asserção falhou e 2 quando nada pôde ser medido.

`scripts/lighthouse.mjs` roda o Lighthouse no perfil de celular, a mediana de três execuções, na home, nos projetos, num projeto e na carreira, e confere a home contra `site-seo-performance`: contra `localhost` nos dois modos de throttling (o simulado registra a nota sem limite, porque ali infla o LCP), contra qualquer outro endereço no modo padrão, com todos os limites. Os mesmos `E2E_BASE`, `CHROME_PATH` e `CDP_PORT`; `--out <pasta>` guarda os relatórios.

Ele precisa de navegador com GPU, então não faz parte das verificações de pull request (`.github/workflows/pr.yml`: lint, testes, build sem banco, validação do OpenSpec). Rode localmente.

### Variáveis de ambiente

| Variável | Para quê |
|---|---|
| `DATABASE_URL` | String de conexão do Postgres (com pgvector). Obrigatória para o backoffice, a base de conhecimento e o limite por banco; todo caminho público de leitura cai no conteúdo estático sem ela. |
| `AUTH_SECRET` | Obrigatória para o backoffice. Gere com `openssl rand -base64 32`. |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Lidas por `prisma/seed.ts` (`pnpm db:seed`) para criar o usuário do backoffice. |
| `OPENAI_API_KEY` | Opcional. Liga a assistente de verdade (e o gerador do backoffice). Sem ela, a assistente transmite algumas respostas de demonstração. |
| `OPENAI_MODEL` / `OPENAI_EMBEDDING_MODEL` / `OPENAI_GENERATOR_MODEL` | Opcionais. Modelo de chat (`gpt-4o-mini`), de embedding (`text-embedding-3-small`) e o do gerador (cai no `OPENAI_MODEL`). |
| `CHAT_RATE_MAX` / `CHAT_RATE_WINDOW_MS` / `CHAT_DAILY_MAX` | Opcionais. Limites da assistente: mensagens por visitante por janela (10 / 1 h) e por dia no site todo (300). |
| `CHAT_IP_SALT` | **Recomendada em produção**, mín. 16 caracteres. Sal secreto do HMAC que pseudonimiza o IP de quem conversa; o IP cru nunca é gravado. Sem ela, o app sobe com um sal aleatório por processo e um aviso ([`DEPLOY.md` §2](./DEPLOY.md#2-production-environment)). |
| `TRUSTED_PROXY_HOPS` / `LOGIN_TRUSTED_PROXY_HOPS` | Opcionais, padrão `1`. Quantos proxies confiáveis ficam na frente do app; o IP de todo limite por IP é lido desse salto do `X-Forwarded-For`. |
| `NEXT_PUBLIC_TERMINAL_ASK_FALLBACK` | Opcional, padrão `false`. Com `true`, entrada desconhecida de três palavras ou mais na Versão CLI vai para o `ask`. Embutida no build. |
| `RESEND_API_KEY` | Opcional. Com ela, o formulário de contato envia e-mails de verdade; sem ela, o conteúdo vai para o log do servidor. |
| `GHOST_URL` / `GHOST_CONTENT_API_KEY` | Opcionais. A instância do Ghost das notas. Sem elas, saem as notas guardadas no repositório. |
| `GOOGLE_CALENDAR_*` | Opcionais. A semana de entrevistas do backoffice ([`DEPLOY.md` §10](./DEPLOY.md#10-google-calendar-optional)). |
| `MCP_KEY_PEPPER` / `MCP_*` | O `MCP_KEY_PEPPER` (mín. 32 caracteres) é obrigatório: sem ele o `/api/mcp` recusa toda chamada e o backoffice não cria chave de API. Os outros `MCP_*` são opcionais: os limites dele e as origens de navegador que ele aceita (`.env.example`). |
| `CLAUDE_REMOTE_UPDATES_TOKEN` / `CLAUDE_REMOTE_UPDATES_DEV_TOKEN` | Opcionais. Os tokens que deixam um cliente publicar as atualizações OTA do app Claude Remote (protocolo Expo Updates), servidas em `/api/claude-remote/updates/`; o segundo publica só no canal `development`. `CLAUDE_REMOTE_UPDATES_DIR` muda onde elas ficam. |
| `UPLOAD_DIR` | Opcional. Onde os uploads do backoffice são gravados; a imagem Docker usa `/data/uploads`. |
| `HOLO_REFERENCE` | Só no build, nunca em produção: `1` inclui as referências internas do holograma (`/[lang]/holo`) e do N1 (`/[lang]/n1`). |

Copie `.env.example` para `.env.local` e preencha só o que precisar. O `.env.local` é ignorado pelo git. O `.env.example` explica a maioria destas, com as configurações que a tabela deixa de fora (os limites `LOGIN_RATE_*` do login, `KNOWLEDGE_PUBLIC_SOURCES` para os arquivos da base de conhecimento que a assistente pública pode ler e `GENERATOR_OWN_CONTACTS` para os contatos do dono que o gerador pode escrever); o [`DEPLOY.md` §2](./DEPLOY.md#2-production-environment) lista o que a produção define.

### Banco, semente e base de conhecimento

```bash
pnpm db:up        # container pgvector local na porta 5433 (ou aponte DATABASE_URL para o seu Postgres)
pnpm db:migrate   # prisma migrate dev
pnpm db:seed      # usuário do backoffice + projetos iniciais
pnpm db:seed:demo # candidaturas, vagas e contatos fictícios, para ver o backoffice cheio
pnpm db:ingest    # embute knowledge/**/*.md no pgvector (precisa de OPENAI_API_KEY)
pnpm db:studio    # Prisma Studio

pnpm db:sync-projects       # cria os projetos que faltam no banco; nunca mexe no texto
pnpm db:fill-project-text   # copia o texto da semente para colunas vazias, uma vez por banco; nunca sobrescreve
```

**O banco é a fonte do texto dos projetos**, em português e inglês, e `/admin/projects` é onde ele é editado. `lib/projects.ts` e os dicionários são a **semente**: completam o banco uma vez, dão texto aos projetos novos e são o que o site mostra sem banco; então corrigir o texto de um projeto num dicionário não muda um site que tem banco ([ADR 0003](./docs/adr/0003-banco-como-fonte-do-portfolio.md), [`DEPLOY.md` §7](./DEPLOY.md#7-project-text)).

Os testes que precisam de um Postgres de verdade rodam quando `TEST_DATABASE_URL` está definida (para o container acima, `postgresql://maarkn:maarkn@localhost:5433/maarkn_website`); eles criam e apagam um banco próprio. Sem ela, são pulados.

`knowledge/` guarda o CV e os dossiês de projeto de que a assistente responde; só o README dela é versionado (veja [`knowledge/README.md`](./knowledge/README.md)).

### Produção e deploy

A produção roda a imagem Docker do app no GKE Autopilot (Google Cloud), com o banco no Cloud SQL para PostgreSQL com pgvector, alcançado pelo Cloud SQL Auth Proxy ao lado do app. A única entrada do site é um Cloudflare Tunnel: o site não tem balanceador de carga nem IP público ([ADR 0007](./docs/adr/0007-producao-no-gke.md)). Um push na `main` roda o [`deploy.yml`](./.github/workflows/deploy.yml) nos runners do GitHub: lint e build, as imagens no Artifact Registry, um backup do Cloud SQL, as migrações num Job do Kubernetes, o app, o túnel e as políticas de rede de [`deploy/k8s/`](./deploy/k8s) e uma requisição pelo Cloudflare. Ele entra no Google Cloud pela Workload Identity Federation, sem chave guardada.

O [`DEPLOY.md`](./DEPLOY.md) traz a receita que recria a produção em outro projeto do Google Cloud, os backups e o caminho de volta, e um servidor Docker como alternativa.

---

## Forking

O código é seu para reutilizar (MIT); o que é sobre mim, não. Para fazer o site ser seu:

| O quê | Onde |
|---|---|
| **Nome, domínio e links** | `src/lib/site.ts` (nome, apelido, domínio, e-mail, redes, o endereço do CV) e `src/lib/seo.ts` (`SITE_URL`, `SITE_NAME`, `AUTHOR`, palavras-chave e `sameAs`) |
| **Marca** | `MARK` em `src/lib/brand.ts` é a marca do topo, das imagens de compartilhamento e dos ícones; depois de mudá-la, rode `pnpm exec tsx scripts/favicons.tsx` para escrever `public/favicon/` e `src/app/favicon.ico` (o `pnpm test` falha até lá). A prévia social do repositório, `docs/media/social-preview.png`, mostra a marca, o nome e o domínio: depois de mudar um deles, rode `pnpm exec tsx scripts/social-preview.tsx` e envie o arquivo de novo em Settings → General → Social preview (nenhum teste o confere). As cores que o TypeScript pinta (a barra do navegador, as imagens) são `N1_COLORS`, em `src/lib/n1/colors.ts` |
| **Textos** | `src/dictionaries/en.json` e `pt-BR.json`: todo texto visível do site, da Versão CLI e do backoffice, o título e a descrição de cada página (`site.meta`) e os termos extras da busca. O `pnpm lint` falha quando os dois se desencontram |
| **Projetos** | A semente em `src/lib/projects.ts` e nos dicionários; com banco, `/admin/projects` (o `pnpm db:seed` os cria) |
| **Carreira e ferramentas** | `src/lib/timeline.ts` e `src/lib/toolkit.ts`, com o texto nos dicionários |
| **CV** | `public/cv/`, e `cvPath` em `src/lib/site.ts` |
| **Assistente** | `knowledge/` (não versionada) e o prompt em `src/lib/chat-system-prompt.ts`; depois, `pnpm db:ingest` |
| **Visual e temas** | Os tokens N1 do site em `src/app/n1.css` e os três temas do backoffice em `src/app/site.css`, os dois espelhados em [`docs/design/fundamentos.md`](./docs/design/fundamentos.md) (um teste compara as tabelas do N1 com a folha de estilo); o `pnpm lint` mede o contraste de cada par. As imagens das cenas e a fotografia de Sobre mim ficam em `src/assets/n1/`, escritas por `scripts/n1-images.ts` a partir dos seus originais |
| **Domínio e deploy** | Um projeto do Google Cloud, um túnel e variáveis do GitHub seus, pelo [`DEPLOY.md` §3](./DEPLOY.md#3-from-zero-in-a-new-google-cloud-project) (a condição da federação cita o repositório: ponha o seu), ou um servidor Docker ([`DEPLOY.md`](./DEPLOY.md#self-hosting-on-a-docker-host)) |
| **Variáveis** | O `.env.example` e a [tabela acima](#variáveis-de-ambiente), que diz quais são opcionais; as da produção estão no [`DEPLOY.md` §2](./DEPLOY.md#2-production-environment) |

**O que não pode ser reutilizado:** o conteúdo pessoal, isto é, o texto sobre mim nos dicionários e em `src/lib/`, o CV, a base de conhecimento, a minha fotografia (`src/assets/n1/pilot-*`) e as capturas em `docs/`; o nome e a marca "maarkn" / "maarkn.dev"; e qualquer coisa que apresente o seu site como sendo o meu. As fontes (OFL 1.1) e os logos de tecnologia (CC0 1.0, marcas dos donos) seguem as licenças deles, ao lado dos arquivos. O `deploy.yml` precisa das variáveis do ambiente Production do repositório, e o Google só o aceita vindo deste repositório: um fork não faz deploy até montar uma produção sua.

---

## Estrutura do projeto

```
src/
├── app/
│   ├── n1.css · n1-fonts.ts        # os tokens N1 do site, Anton + Space Grotesk
│   ├── site.css · site-fonts.ts    # os três temas do backoffice, Hubot Sans + Mona Sans
│   ├── globals.css · fonts.ts      # as paletas (soft/classic) e as fontes da Versão CLI
│   ├── fonts/                      # todas as fontes, hospedadas aqui, com a licença de cada
│   ├── manifest.ts · robots.ts · sitemap.ts · favicon.ico
│   ├── _actions/                   # server actions: contato, autenticação, CRUD do backoffice, gerador
│   ├── api/                        # chat (assistente em streaming), mcp, auth, uploads do backoffice, retorno do Google Agenda, atualizações do Claude Remote
│   ├── admin/                      # o backoffice (sem [lang]): 20 rotas, veja o AGENTS.md dele
│   └── [lang]/
│       ├── layout.tsx              # html, fontes, o script de boot, metadata, JSON-LD
│       ├── opengraph-image.tsx     # a imagem de compartilhamento da home (cada página tem a sua)
│       ├── (site)/                 # o chrome de toda página; page.tsx é a home
│       │   └── projects/ · career/ · summary/ · blog/ · links/
│       ├── (terminal)/terminal/    # a Versão CLI
│       ├── (dev)/holo/ · (dev)/n1/ # referências internas (*.dev.tsx, nunca em produção)
│       ├── search.json/route.ts    # índice da busca do site
│       └── chat/route.ts           # → /[lang]?ask
├── assets/n1/                      # as imagens das cenas, AVIF e WebP por largura
├── components/
│   ├── n1/                         # o site: kit, chrome, movimento, seções da home, telefone e demonstrações, Rádio, som, páginas internas
│   ├── site/                       # a passagem entre páginas e a chegada a uma seção, que o chrome usa
│   ├── holo/                       # os primitivos do holograma, do backoffice
│   ├── tech/                       # logos de tecnologia (um sprite)
│   ├── terminal/                   # o shell da Versão CLI, veja src/lib/terminal/AGENTS.md
│   ├── admin/ · ui/                # o backoffice e os primitivos shadcn dele (só lá)
│   └── site-theme.tsx · theme-provider.tsx
├── lib/
│   ├── brand.ts · seo.ts · og.tsx · og-route.ts   # identidade, metadata, imagens de compartilhamento
│   ├── n1/                         # a lógica pura do site: movimento, cenas, telefone, Rádio, tokens, imagens
│   ├── frame/                      # a geometria do holograma
│   ├── site/ · terminal/ · admin/  # a lógica pura de cada superfície
│   ├── mcp/ · google-calendar/     # as tools do MCP, a agenda
│   └── projects-repo.ts · timeline.ts · toolkit.ts · site.ts · ghost.ts · rag.ts · …
├── dictionaries/en.json · pt-BR.json
├── i18n/config.ts
└── proxy.ts                        # roteamento de idioma e os endereços antigos com `?cmd=`
docs/                               # ADRs, o design do site e do backoffice, as imagens deste README
deploy/k8s/                         # os manifestos da produção (GKE), veja o DEPLOY.md
openspec/                           # specs e changes (spec-driven)
plugins/maarkn-dev/                 # o plugin do Claude Code sobre o servidor MCP
prisma/ · scripts/ · knowledge/
```

---

## Convenções

- Mudança de comportamento passa pelo [OpenSpec](./openspec): proposta, specs, design e tarefas, validados com `openspec validate --all --strict`. As palavras do domínio estão no [`GLOSSARY.md`](./GLOSSARY.md) e as decisões em [`docs/adr/`](./docs/adr).
- Commits seguem [Conventional Commits](https://www.conventionalcommits.org).
- Todo texto visível vem dos dicionários, nos dois idiomas; nomes de comandos e arquivos da Versão CLI ficam em inglês nos dois. As demonstrações do telefone são a exceção: o texto delas fica no código, no idioma do produto, com dados fictícios.
- Nada de `innerHTML`: cada linha do terminal é um nó React, e tudo o que o visitante digita aparece literalmente.
- Animações respeitam o movimento reduzido em todas as superfícies: no site, por `data-motion` no `<html>` (o sistema, ou o botão do rodapé, que vence); no backoffice e na Versão CLI, por `prefers-reduced-motion`.
- O vocabulário de tokens do shadcn é só do backoffice, e o backoffice só usa as cores do tema; o `pnpm lint` falha caso contrário.

---

## Licença

O código-fonte, e só ele, é distribuído sob a [Licença MIT](./LICENSE). O texto pessoal, o CV, a base de conhecimento, a fotografia, as capturas e o nome e a marca "maarkn" são © Marco Filho; por favor, não reutilize sem permissão (o [`NOTICE.md`](./NOTICE.md) lista cada um e onde fica). Fontes: Anton, Cascadia Code, DaddyTimeMono, Hubot Sans, Mona Sans e Space Grotesk (OFL 1.1), licenças ao lado dos arquivos em `src/app/fonts/`. Logos de tecnologia: do [LogoForge](https://github.com/terravidhal/logoforge), desenhados pelo [Simple Icons](https://github.com/simple-icons/simple-icons) e pelo [gilbarbara/logos](https://github.com/gilbarbara/logos) (CC0 1.0); a origem e a licença de cada arquivo estão em `src/components/tech/logos/sources.json`. As marcas pertencem aos donos e só nomeiam a tecnologia; nenhum endosso está implícito.

---

Feito com cuidado por [Marco Filho · @maarkn](https://linkedin.com/in/maarkn).
