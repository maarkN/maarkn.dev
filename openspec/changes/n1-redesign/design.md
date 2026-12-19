## Contexto

O site público (`src/app/[lang]/(site)`) saiu do rebranding de 2026-11 com o visual do holograma: três temas com seletor, os primitivos de `src/components/holo`, a projeção de partículas em WebGL atrás da home (ADR 0001), o trilho que se monta com a rolagem e uma home de oito seções. Marco aprovou um protótipo novo, o v5 (Fórmula 1 e aviação, que não fica no repositório), e decidiu (D1 a D4, abaixo) que o site público inteiro passa a ele: um visual só, a marca N1, as imagens do protótipo e todas as páginas. O protótipo é HTML, CSS e JavaScript sem módulos: o conteúdo é gerado no cliente, o idioma troca sem recarregar, o Rádio responde com textos prontos e o contato abre o aplicativo de e-mail. Nada disso entra como está.

O que limita a change:

- **O backoffice e a Versão CLI não mudam, mas dependem de peças do site.** O backoffice importa os primitivos holo, `src/app/site.css` com os três temas, `SiteThemeSync`, `site-fonts.ts`, `Mark` e, na prévia do editor, o cartão e os metadados dos projetos (`src/components/site/projects`). A Versão CLI divide o layout de `[lang]`, o script de boot, as fontes, a volta para o site (`rememberPlace`, `placeToReturn`) e as âncoras `#about`, `#projects` e `#contact` da home.
- **Invariantes do AGENTS.md.** O build e toda página pública funcionam sem banco. Toda string visível vem dos dicionários, nos dois idiomas, exceto o texto dos projetos, que vem do banco (ADR 0003). Há um único script inline de boot. Cada página tem `pageMetadata`, imagem de compartilhamento e lugar no sitemap.
- **Desempenho** (`site-seo-performance`): 60 kB gzip de JavaScript próprio na home, Lighthouse ≥ 95 no celular, LCP ≤ 2,0 s com o elemento LCP vindo do HTML do servidor (hoje, só texto; esta change aceita também a imagem da cena da abertura, ver "Riscos"), CLS ≤ 0,02. O JavaScript do protótipo soma 38 kB gzip, com os dados, e a maior imagem tem 837 kB.
- **`browserslist`:** Chrome e Edge 111, Firefox 111, Safari 16.4.
- **O repositório é público:** entram as imagens que D3 libera, otimizadas, e nada de cliente sob NDA.

Este design existe porque há alternativa real (o motor de movimento, ADR 0006), migração (o site novo nasce ao lado do antigo, e o antigo sai sem quebrar backoffice e Versão CLI) e desempenho (orçamento de JavaScript, LCP com imagem grande, fixação de seções). As decisões de produto estão em "Decisões"; as técnicas (T1 a T18) vêm depois do comentário que fecha aquela seção.

**Objetivos:** a home fiel ao protótipo e as páginas internas na mesma linguagem; movimento fluido, feito só de `transform` e `opacity`; nenhuma perda de acessibilidade, indexação ou desempenho; backoffice e Versão CLI funcionando como hoje.

**Fora de objetivo:** o visual do backoffice e o da Versão CLI, o modelo de dados dos projetos e o provedor do modelo da assistente.

## Decisões

Esta seção foi escrita pela sessão principal. As decisões D1 a D4 vieram de Marco em 2026-12-18, por pergunta direta (AskUserQuestion). As outras são propostas da sessão principal: reversíveis, sem perda de dado, a revisar no QA final de Marco.

### De Marco (2026-12-18)

- **D1. Um visual só no site público.** O site segue o protótipo v5: fundo escuro e seções claras ("papel"). Não há seletor de tema no site. Pergunta: "Temas do site público: o protótipo v5 tem um visual único (escuro com seções claras tipo "paper"). O site atual tem 3 temas (dusk, light, dracula) com seletor. O que fazer?" Resposta: "Visual único do v5 (Recomendado)". O backoffice e a Versão CLI continuam como estão.
- **D2. N1 é a marca.** Pergunta: "Marca: o protótipo usa o logo laranja "N1". O site atual usa o "M" holográfico (MARK) no topo, nos favicons e nos cartões de compartilhamento (OG). Trocar?" Resposta: "N1 em tudo (Recomendado)". O N1 vai para o topo, os favicons, os ícones de tela de início e os cartões de compartilhamento do site. A Versão CLI mantém o visual dela.
- **D3. Imagens.** Pergunta: "O repositório é público. As imagens do protótipo (carro visto de cima, cockpits de F1 e de avião, cabine, interfone, hangar, capacete, wallpaper do iPhone, carro na pista) e a sua foto (pilot.jpg) podem ser publicadas nele? Elas foram geradas por você/IA ou são suas?" Resposta: "Sim, todas podem". Entram otimizadas.
- **D4. Todas as páginas públicas no novo visual.** Pergunta: "O protótipo cobre a home. Quais páginas públicas entram no redesign? […]" Resposta: "Todas no novo visual (Recomendado)". A home segue fiel ao v5. Projetos, carreira, resumo, notas, links e a página de não encontrado usam a mesma linguagem.

### Propostas da sessão principal (a revisar no QA final)

- **D5. Rádio.** O Rádio é a assistente que já existe (`/api/chat`, mesmos limites e mesmo formato de resposta), com duas personas. Cada conversa sorteia uma: o controlador de voo da central de Goiânia ou o engenheiro de corrida. A saudação muda com a hora do dia, o nome do visitante é opcional, e a linguagem é a de quem não conhece aviação nem automobilismo. Sem chave de modelo, cada persona tem a própria resposta simulada. Origem: pedido de Marco na sessão de 2026-12-18 que gerou o protótipo ("Quero manter meu chatbot/agente no site […] Ele deve ter duas personalidades que ativam aleatoriamente quando a pessoa inicia o chat"). O protótipo usa respostas locais só por ser protótipo.
- **D6. Contato.** O formulário de verdade (`submitContact`, com o limite de uma mensagem por minuto que a Versão CLI também usa) abre numa janela "Escrever mensagem". O e-mail continua visível e copiável. Não há rascunho por `mailto:`.
- **D7. Idioma e endereços.** O idioma continua na rota, e a troca recarrega o documento (`LanguageLink`). As âncoras da home usam ids em inglês nas duas línguas. `#about`, `#projects` e `#contact` continuam resolvendo.
- **D8. Movimento.** O motor de movimento não tem dependências. É o `motion.js` do protótipo portado: um quadro por `requestAnimationFrame` só quando algo pede, e só `transform` e `opacity`. As demos do telefone, o Rádio e o áudio chegam por `import()` dinâmico. O limite de 60 kB gzip para o JavaScript da home continua. A troca de página usa View Transitions onde o navegador suporta. A projeção WebGL sai, e o ADR 0006 substitui o ADR 0001.
- **D9. Namespace.** O site novo vive em `src/components/n1/**` e `src/lib/n1/**`, com os tokens em `src/app/n1.css` sob a classe `.n1-root`. `src/components/holo/**`, os três temas e `src/app/site.css` ficam para o backoffice, que os importa.
- **D10. Demos do telefone.** As telas de Remote Harness, Dermagenix e DoctorX ficam no código, com dados fictícios, no idioma de cada app: Remote Harness em inglês, Dermagenix e DoctorX em português. O texto em volta (a lista e o painel do caso) vem dos dicionários, e cada app leva à página do projeto. O AGENTS.md registra essa exceção.
- **D11. Talk+.** As rotas são ilustrativas e ficam nos dicionários, em PT e EN. "Executar exemplo" só simula a resposta, e a seção avisa que aquilo não é o contrato oficial da API.
- **D12. Trajetória.** "Carreira" vem de `src/lib/timeline.ts`. "Consultoria" e "Autorais" vêm dos projetos (banco, ou o seed quando não há banco).
- **D13. Textos.** A copy pode melhorar, mas não pode inventar fatos nem números. As fontes são o repositório, o material de carreira de Marco (fora do repositório) e o protótipo.
- **D14. Som e movimento reduzido.** O som começa desligado (Web Audio). O movimento reduzido segue o sistema e o botão do rodapé. O script de boot, que continua único, aplica a preferência antes da primeira pintura.
- **D15. Busca.** A busca do site continua, com um botão no cabeçalho e o atalho de teclado, numa janela no visual N1.

### Propostas da sessão principal depois da fundação (2026-12-18, a revisar no QA final)

Respostas às perguntas abertas da especificação e dos grupos 2 e 3.

- **D16. Ícones das demos.** Os ícones de Remote Harness, Dermagenix e DoctorX e o logo do DoctorX entram no repositório. Remote Harness é produto de Marco. Para Dermagenix e DoctorX, Marco já tinha decidido em 2026-12-01 que telas e logos podem ir para o portfólio.
- **D17. Topo nas páginas internas.** "Projetos" leva à lista de projetos e "Trajetória" à página da carreira, e cada um fica marcado como atual ali. Os outros itens levam às seções da home.
- **D18. Rodapé e Versão CLI.** O rodapé lista também as páginas (Resumo em 1 minuto, Notas, Links) e a Versão CLI. O link da Versão CLI sai do topo e fica no rodapé, no menu do celular e na busca.
- **D19. Consultoria.** Não há migração nesta change. O filtro vem dos dados que já existem: projetos para clientes que não estão ligados a uma experiência como funcionário. Se isso não separar os projetos de forma confiável, o filtro fica de fora e o ponto vai ao QA.
- **D20. Rádio.** O nome do visitante fica só na memória da página e nunca vai ao modelo. Uma persona desconhecida cai na voz neutra, sem erro. As respostas simuladas de cada persona ficam nos dicionários; a simulação neutra de hoje continua no código.
- **D21. Fonte mono.** O site usa a Cascadia Code, que a Versão CLI já carrega, no lugar da mono do sistema do protótipo.
- **D22. Nomes.** "Autorais" / "Personal" substitui "Meus" / "Mine" na lista de projetos. O detalhe técnico das rotas do Talk+ também sai em inglês.
- **D23. LCP.** Se o carro da largada for o elemento LCP e passar de 2,0 s, a decisão (atrasar a entrada do carro ou reduzir a arte) vai ao QA com os números.

### Propostas da sessão principal depois das seções (2026-12-19, a revisar no QA final)

- **D24. Idiomas.** "Português nativo · Inglês intermediário alto · Alemão iniciante", igual em todo o site (passo Liderança, Rádio, janela Resumo). Fonte: o briefing que Marco escreveu para o redesign, que pede para falar de "Portugues (Nativo), Inglês (Intermediario Alto), Alemão (Iniciando)".
- **D25. Forward Deployed Engineer.** O passo Processo continua com os dois últimos anos como Forward Deployed Engineer. Fonte: o mesmo briefing ("experiência prática de FDE nos últimos 2 anos alocado em projetos de maneira estratégica").
- **D26. ROOST.** A ROOST entra em "Carreira" como contribuição voluntária de código aberto, de setembro de 2026 até hoje, com os fatos do material de carreira de Marco. Ela entra em `timeline.ts` e no que lê esse arquivo (página da experiência, Versão CLI, prompt da assistente).
- **D27. Consultoria.** O filtro mostra os projetos para clientes menos os feitos como funcionário (o mapa `EMPLOYER_PROJECTS` em `src/lib/n1/career.ts`).
- **D28. LCP sem mudar a largada.** Antes de levar o D23 a Marco, a integração tenta manter a largada na carga: o carro pinta já no HTML do servidor, na pose de saída e dentro da tela, e a largada anima só `transform`. O primeiro quadro do carro passa a ser o LCP, e os estilos e fontes que bloqueiam a pintura diminuem. Os números são medidos com a máquina quieta e vão ao QA.

<!-- Os agentes de especificação acrescentam abaixo as decisões técnicas (alternativas, migração, desempenho), sem alterar esta seção. -->

### Técnicas (da especificação)

Escritas pelos agentes de especificação a partir de D1 a D15. Também são propostas, reversíveis e sem perda de dado, a revisar no QA final de Marco.

- **T1. Motor de movimento: o do protótipo, portado, sem dependência** (D8; o ADR 0006 substitui o 0001). As alternativas, medidas nas versões atuais, contra o orçamento de 60 kB gzip da home:
  - **GSAP com ScrollTrigger** (3.15): 28,5 + 18,0 = 46,5 kB gzip antes de qualquer seção. A fixação dele (`pin`) refaz o que `position: sticky` já faz.
  - **Motion:** o pacote completo, para uso fora do React, tem 72 kB gzip; o ADR 0001 mediu 47 kB no uso do protótipo anterior. A parte leve (`animate` sobre WAAPI) não compõe câmera, pista e carro no mesmo quadro, nem lê a velocidade da rolagem.
  - **Animações guiadas por rolagem em CSS** (`animation-timeline`): sem suporte no Safari anterior ao 26 nem no Chrome anterior ao 115, os dois no `browserslist` (`safari >= 16.4`, `chrome >= 111`). Seriam duas implementações da mesma cena (CSS onde há suporte, JavaScript onde não há), e o velocímetro depende da velocidade da rolagem, que o CSS não lê.
  - **Lenis** (6,9 kB gzip): suaviza a rolagem trocando a nativa por uma interpolada, o que conflita com âncoras e `scroll-padding`, com a rolagem que a home restaura, com o teclado e com o movimento reduzido. O protótipo não o usa: a fluidez dele vem de escrever só `transform` e `opacity`.

  O motor portado tem duas metades. `src/lib/n1/motion/` é puro: `clamp`, `lerp`, `ease` (smoothstep) e uma função por cena, que recebe medidas (rolagem, altura da tela, posição das seções, tempo) e devolve estilos; é testado sem DOM. `src/components/n1/motion/` é o cliente: um registro de cenas por seção, um `requestAnimationFrame` agendado só quando há pedido (rolagem, tamanho da tela, interação, assentamento de uma cena) e nunca com a aba oculta, todas as leituras antes de todas as escritas. O `motion.js` do protótipo tem 5,8 kB gzip. Três correções sobre o protótipo: a suavização do velocímetro passa a depender do intervalo entre quadros (lá, a 120 Hz ele assenta duas vezes mais rápido que a 60 Hz); a posição das seções fica em cache e só é relida por `ResizeObserver` (lá, cerca de 15 `getBoundingClientRect` por quadro); e só as cenas perto da tela, segundo um `IntersectionObserver`, entram no quadro. A entrada por rolagem é um `IntersectionObserver` com transição CSS, uma vez por elemento. Ciclos fixos (luz traseira, fluxo de ar, pacotes do sinal, onda do som) são keyframes CSS, pausados fora da tela e desligados com movimento reduzido.

- **T2. Um visual no site, três temas no backoffice** (D1, D9, D14). Os tokens N1 ficam em `src/app/n1.css`, sob `.n1-root`, importado pelo layout do site: o escuro (`--deep`, `--white`, `--orange`, `--ice`, `--line`) e o papel (`.paper` troca a cor do texto, `--line` e `color-scheme`). Fora de `.n1-root` os tokens N1 não existem, como os do site antigo fora de `.site-root`. `src/app/site.css`, os três temas, `src/components/holo/**`, `src/lib/site-theme.ts`, `SiteThemeSync` e `site-fonts.ts` continuam, para o backoffice.
  - **Script de boot.** Continua um só (`src/lib/theme-boot.ts`, no layout de `[lang]`): mantém a paleta e a fonte da Versão CLI e, no lugar do tema do site, aplica a preferência de movimento e o `theme-color`. A preferência é `data-motion="reduce"` no `<html>`, a partir de `localStorage['maarkn-motion']` (`reduce` ou `full`) e, sem escolha salva, de `prefers-reduced-motion`. A escolha salva vence o sistema nos dois sentidos (no protótipo, "Ativar animações" não sobrevivia a uma recarga com o sistema em "reduzir"), e sem escolha salva a página acompanha uma mudança do sistema. O `theme-color` é a cor da página N1, ou a da Versão CLI no endereço dela. O backoffice tem o próprio script (`src/app/admin/layout.tsx`, com `siteThemeBootScript`) e não muda.
  - **Uma fonte de verdade para o movimento reduzido.** Todo CSS do N1 desliga animação e transição por `html[data-motion="reduce"]`, que o script já calcula a partir do sistema. Um teste lê os CSS de `src/components/n1/**` e reprova `prefers-reduced-motion` fora de `n1.css`: uma seção que só ouvisse o sistema ignoraria o botão do rodapé.
  - **Contraste.** `scripts/check-contrast.ts` ganha a auditoria N1 (`src/lib/n1/contrast.ts`): lê `n1.css` e mede cada par de texto e superfície onde ele aparece (escuro, papel, topo rolado, janelas, aviso), inclusive os laranjas escuros que o protótipo usa para texto no papel (`#c3440a`, `#b23b09`), porque o `--orange` não passa de 4,5:1 sobre o papel. As medidas do backoffice nos três temas continuam como estão.

- **T3. Marca N1** (D2). `MARK` (`src/lib/brand.ts`) passa a descrever o N1: `viewBox` 76×32 e um caminho preenchido em `#ff5919`, a cor do arquivo da marca (diferente do `--orange`). `iconSvg` desenha o N1 sobre a placa `#090a0b`, como o ícone do protótipo, e `scripts/favicons.tsx` reescreve `public/favicon/*` e `src/app/favicon.ico`; `brand.test.ts` continua garantindo que os arquivos seguem a marca. `Mark` continua em `src/components/site/icons.tsx`, porque o backoffice o importa (topo, menu, login): ele passa a desenhar o N1, e o backoffice herda a marca nos três temas. `ICON_COLORS` deixa as cores de `dusk`; o manifest e o `theme-color` usam a página N1.

- **T4. Imagens pré-processadas e servidas com hash** (D3). Um script (`scripts/n1-images.ts`, com `sharp` como dependência de desenvolvimento; ele já está na árvore pelo Next) lê os originais e escreve AVIF e WebP em larguras fixas (640, 960, 1440 e 1920 px, nunca acima da original). O alfa do carro visto de cima e do capacete é calculado ali, uma vez, pelo mesmo preenchimento a partir das bordas que o protótipo fazia no navegador a cada carga (pixels com `max(r, g, b) < 14` ligados à borda ficam transparentes; o preto de dentro fica). O resultado é commitado, e o script só roda quando uma imagem muda.
  - **Onde ficam.** Em `src/assets/n1/`, por `import` estático: o bundler publica cada arquivo em `/_next/static/media/` com hash no nome, cache imutável e fora da regra `no-store` da CDN (`cdnCacheRule`, `next.config.ts`). Em `public/`, o Next serve com `Cache-Control: public, max-age=0` e a CDN não guarda: o carro da largada seria revalidado na origem a cada visita. `next/image` também fica de fora da arte: recodificaria em tempo de execução no droplet, com cache de 4 h, e a arte é posicionada por `transform`, não por caixa.
  - **Como entram.** `<picture>` com `srcset` e `sizes`, ou `image-set()` quando a imagem é fundo em CSS, sempre com `width` e `height` declarados. Só o carro da largada tem `fetchpriority="high"` e preload (`ReactDOM.preload` com `imageSrcSet`); as outras são `loading="lazy"` e `decoding="async"`. A foto de Marco (`pilot.jpg`, 460 px) entra em AVIF e WebP na largura original.

- **T5. Fontes** (`src/app/n1-fonts.ts`, `next/font/local`). Anton 400 e Space Grotesk variável (300 a 700), em woff2 com o subconjunto latino feito por `pyftsubset` a partir dos arquivos do protótipo, com a licença OFL ao lado (`Anton-LICENSE.md`, `SpaceGrotesk-LICENSE.md`, como as demais). `display: "optional"` com substituta de métrica ajustada, como as fontes de hoje (`rebrand-01-foundation`: com `swap`, textos mudavam de número de linhas no celular): nada se desloca, e quem perde a primeira pintura vê a fonte na carga seguinte. As duas são da primeira tela (o nome e o apoio) e são pré-carregadas.
  - **Monoespaçada.** A do N1 é a Cascadia Code que o layout de `[lang]` já carrega e pré-carrega para a Versão CLI, seguida da pilha do protótipo (`SFMono-Regular`, Menlo, Consolas). Nenhum arquivo a mais e o mesmo desenho em todo sistema; o protótipo usava a fonte do sistema. As páginas N1 não importam `site-fonts.ts`, então Hubot Sans e Mona Sans deixam de chegar ao site e ficam só no backoffice.
  - **Imagens de compartilhamento.** O renderizador (Satori) só lê TrueType estático: Anton já é estática; Space Grotesk entra como instâncias 500 e 650 feitas com `fonttools varLib.instancer` (`*.og.ttf`, como as atuais).

- **T6. Dicionários.** Uma subárvore por área em `site.n1`: `chrome`, `start`, `engineering`, `performance`, `projects`, `talk`, `method`, `stack`, `career`, `about`, `contact`, `radio`, `overview` (a janela Resumo), `pages` (páginas internas) e `notFound`. Um commit de esqueleto (grupo 3) cria todas nos dois idiomas antes de os grupos 4 a 10 começarem, e cada grupo escreve só dentro da sua: os dois JSON são o maior ponto de conflito entre grupos em paralelo. Os arquivos continuam dois (`check-dictionaries.ts` compara a árvore inteira de cada JSON; dividir por arquivo mudaria o script e `getDictionary`). Componentes cliente recebem só o recorte que usam (`n1Labels`, no estilo de `chromeLabels`). Ênfase dentro de uma frase (o "+" do Talk+, o `em` de um título) é marcação mínima no dicionário, lida por um componente que só entende ênfase e nunca renderiza HTML. Ficam as chaves que a Versão CLI, o backoffice, a semente e os scripts leem (`terminal.*`, `bigNumbers`, `about.timeline`, `toolkit.metrics`, `projects.*`, `blog.*`, `career.details`, `site.meta`); as do site antigo saem no grupo 11, cada uma só depois de uma busca confirmar que ninguém mais a lê.

- **T7. Demos do telefone, ilhas baixadas na abertura** (D10). O aparelho, a tela inicial e a lista ao lado saem do servidor, legíveis sem JavaScript, e cada item leva à página do projeto. Cada demo (`src/components/n1/phone/demos/{remote-harness,dermagenix,doctorx}`) é um `import()` disparado pelo primeiro toque no ícone, pelo foco por teclado ou pela garagem chegando perto da tela (`IntersectionObserver` com margem, para a abertura parecer imediata); até lá não conta no orçamento. O estado da demo vive acima do aparelho e do visor ampliado: a demo é renderizada por `createPortal` num contêiner estável, que muda de pai entre o aparelho e a janela do visor, e por isso tela, texto digitado e rolagem sobrevivem à troca, como no protótipo. O texto das demos fica no código, com dados fictícios, no idioma do produto (`lang="en"` no Remote Harness, `lang="pt-BR"` no Dermagenix e no DoctorX); datas e horas são calculadas no cliente, depois da abertura. O "Copiado" de dentro do visor é um aviso renderizado na própria janela (no protótipo ele ficava atrás da camada da janela e não aparecia).

- **T8. Rádio: a persona vai no pedido, o nome fica no navegador** (D5; spec `site-assistant`).
  - **Contrato de `POST /api/chat`.** O corpo ganha `persona`, com os valores `tower` (a Torre de Goiânia) e `engineer` (o Engenheiro de corrida). Sem `persona`, ou com um valor fora da lista, a resposta é a da voz neutra, a da assistente de hoje, sem erro; o `ask` da Versão CLI não manda `persona` e não muda. Limites, eventos do stream, erros e o registro no backoffice continuam os mesmos.
  - **Prompt.** `SYSTEM_PROMPT` (`src/lib/chat-system-prompt.ts`) continua a fonte única dos fatos; cada persona acrescenta um bloco curto de voz (`src/lib/chat-personas.ts`): o tom e a regra de dizer tudo em palavras do dia a dia, para quem não conhece aviação nem automobilismo. Os fatos não mudam com a persona.
  - **Abertura da resposta, no cliente.** A confirmação que abre cada resposta ("Rota confirmada" na Torre, "Recebido" no Engenheiro, com o nome do visitante quando ele deu um) vem do dicionário e é escrita pelo Rádio antes do texto que chega; o bloco de voz pede ao modelo que não abra com confirmação. Assim o nome nunca precisa ir ao servidor, e a persona aparece igual com modelo e sem modelo. Quando a pergunta veio de uma sugestão, o Rádio fecha a resposta com "Ver seção" ou "Baixar currículo", pelo tema escolhido.
  - **Respostas simuladas.** Sem chave de modelo, a persona responde com as respostas preparadas dos oito temas das sugestões, no idioma do pedido, escolhidas pelas palavras da pergunta, e a lista do que o Rádio sabe quando nenhum tema é reconhecido. O texto delas e as palavras de cada tema ficam nos dicionários (`site.n1.radio`), lidos pela rota, porque são texto visível do site; sem persona, a simulação continua a de hoje.
  - **Sorteio e saudação, no cliente.** A persona é sorteada na primeira abertura do Rádio em cada carga de página, nunca no servidor (não há o que hidratar); "Trocar canal" interrompe a resposta que estiver chegando, passa à outra persona e apaga a conversa e o nome. A saudação é montada na abertura com as palavras do dicionário e a hora local do visitante ("Bom dia" das 5h às 11h59, "Boa tarde" das 12h às 17h59, "Boa noite" no resto), sem pedido ao modelo e sem gastar o limite.
  - **Nome.** É opcional. A resposta à saudação que é só um nome (o critério do protótipo: só letras, até 24 caracteres, menos de cinco palavras, e não é um cumprimento) é confirmada localmente, sem nenhuma requisição, e guardada só na memória do módulo do Rádio: nunca em `localStorage`, `sessionStorage` ou cookie, e nunca enviada ao servidor. Uma pergunta no lugar do nome vai à assistente, e nenhum nome é guardado.
  - O painel é baixado por `import()` na primeira abertura, e o renderizador das respostas na primeira resposta, como hoje. `/[lang]/chat` continua levando a `/[lang]?ask`, que abre o Rádio e tira o pedido do endereço.

- **T9. Troca de página com View Transitions do React** (D8). No Next 16.4.5 as View Transitions funcionam no App Router sem configuração: `<ViewTransition>` do React anima as navegações, que já são transições, e `Link` aceita `transitionTypes` (guia "View transitions" e referência de `Link` da documentação do Next 16.4.5). O chrome N1 envolve só a página num `<ViewTransition>` ativo depois da hidratação, como `page-transition.tsx` faz hoje (no HTML do servidor, a classe faria o navegador animar a primeira carga). A página que sai se apaga e a que entra sobe alguns pixels enquanto aparece, só com `transform` e `opacity`, em menos de 300 ms; o topo e o botão do Rádio têm `view-transition-name` próprio e não se movem. `transitionTypes` marca ida (lista para detalhe) e volta (o caminho de volta), para o deslocamento ter direção. Com `data-motion="reduce"`, os pseudo-elementos `::view-transition-*` não animam; sem suporte do navegador, a troca é imediata. Um clique durante a transição não espera por ela: o React interrompe a transição em curso e a navegação nova vence. A troca de idioma continua sendo carga de documento (D7, `LanguageLink`) e é imediata, como pede a spec `site-motion`: nenhuma página declara `@view-transition`, a transição entre documentos. A janela de uma experiência, que muda o endereço por `history.pushState` sem trocar de página, continua avisando `page-passage.tsx` por `route-window.ts` e não anima.

- **T10. Fixação sem quebrar `sticky`.** O que fica fixo na rolagem (a arte da largada, o voo, a introdução do Talk+, o título da Trajetória, o telefone entre 761 e 1030 px) usa `position: sticky`, que para de funcionar em silêncio se um ancestral tiver `overflow: hidden` ou `auto`. Por isso o que precisa cortar usa `overflow: clip` (seções) e `overflow-x: clip` (em `.n1-root`), como o protótipo, e nem o layout nem `<main id="content">` ganham `overflow`. Um caso do e2e confere, para cada elemento fixado, que nenhum ancestral rola e que ele fica parado durante a rolagem.

- **T11. Hidratação.** Hora, data, sorteio e preferências nunca saem do servidor com valor. O relógio de Goiânia (Abertura e rodapé) sai vazio, com a largura reservada, e é preenchido no cliente por `useSyncExternalStore` com instantâneo de servidor vazio. A preferência de movimento é lida do atributo que o script de boot pôs, com instantâneo de servidor `full`. O estado inicial de toda cena guiada por rolagem, no HTML, é o último quadro legível: sem JavaScript nada fica escondido, inclinado ou dobrado, e o motor só aplica o estado da rolagem depois de montar. O que o protótipo gerava em JavaScript (benchmark, lista das demos, rotas do Talk+, cenas do voo, stack, linha do tempo, barras do velocímetro, linhas do fluxo de ar) sai do servidor; as linhas do fluxo de ar e as barras do velocímetro são determinísticas e saem prontas.

- **T12. Âncoras** (D7). Ids em inglês nas duas línguas, na ordem da página: `start`, `engineering`, `performance`, `projects`, `talk`, `method`, `stack`, `career`, `about`, `contact`. `#about`, `#projects` e `#contact` são os ids de antes; os outros endereços da home antiga (`#experience`, `#cases`, `#solve`, `#process`, `#tech`, spec `site-home`, "Endereços antigos da home") viram alvos vazios no começo da seção equivalente, com a mesma margem de rolagem, e funcionam sem JavaScript. `SECTIONS` (`src/lib/site/pages.ts`) passa à lista nova, e quem a lê (busca, topo, links de seção) acompanha. `scroll-padding-top` é a altura do topo; `#engineering` e `#method` param no início exato da seção, por baixo do topo, como no protótipo. Um link para a seção em que o visitante já está continua respondendo (`arriveAgain`), e o link de pular continua levando a `#content`.

- **T13. Busca** (D15). O índice (`buildSearchIndex`) perde o tipo `theme` e passa às seções novas; a janela continua baixada só ao abrir, com `⌘K` e `Ctrl+K`, no visual N1. `rank` e `fold` (`src/lib/site/search.ts`) continuam, porque a busca do backoffice os usa.

- **T14. Som** (D14). O motor do protótipo, sintetizado por Web Audio, sem arquivos de áudio, chega por `import()` no primeiro clique no botão de som, numa trilha da Playlist ou em "Repetir largada" com o som ligado; ele tem as duas trilhas da Playlist (Eletrônica e Rock clássico) e o efeito de aceleração da largada, e o botão do topo mostra o mesmo estado que a Playlist. Começa desligado em toda carga (a escolha não é guardada), continua tocando entre páginas do site, porque o chrome não remonta numa navegação, e para quando a aba é escondida ou o idioma troca, que recarrega o documento.

- **T15. Kit de primitivos N1** (`src/components/n1/kit/`). Botão em pílula (primário e contorno), botão circular, link de texto com ícone, chip com `aria-pressed`, kicker, janela (`<dialog>` aberto com `showModal()`: prende o foco, fecha com `Esc`, com o botão e com clique fora, e devolve o foco; uma por uso, e não o diálogo único do protótipo), campo, aviso (`role="status"`) e os ícones do protótipo num só módulo, em SVG na página e `aria-hidden`. Nenhum primitivo tem texto próprio: os nomes chegam dos dicionários por props. A referência fica em `/[lang]/n1` (`page.dev.tsx`, como `/[lang]/holo`), fora de produção. O site não importa mais `src/components/holo`, que fica para o backoffice.

- **T16. Prévia do editor do backoffice.** A spec `admin-portfolio-editor` exige que a prévia seja igual ao que o site mostra. Quando a lista e o detalhe dos projetos passam ao N1 (grupo 10), `src/components/admin/project-editor/preview.tsx` passa a renderizar o cartão e os metadados N1 dentro de um `.n1-root`, importando `n1.css`. É a única peça N1 no backoffice.

- **T17. Imagens de compartilhamento.** `siteOgImage` (`src/lib/og.tsx`) é redesenhada no N1: fundo `#090a0b`, a marca N1, o kicker com as listras laranja, o título em Anton em caixa alta e o apoio em Space Grotesk, no idioma da rota. Os nove `opengraph-image.tsx` continuam chamando `siteCard`, e a moldura do holograma sai do card (`src/lib/frame` fica para o backoffice). A Versão CLI mantém `terminalOgImage`.

- **T18. Parte baixada ao abrir que não chega** (spec `site-delivery`). Demos, Rádio, som e busca chegam por `import()`. Um só ajudante do chrome (`src/components/n1/chrome/`) envolve esses `import()`: quando um falha (rede caída ou chunk de um build que saiu do ar), mostra um aviso no idioma da página, com "Recarregar", e deixa o controle que pediu pronto para tentar de novo; nada de recarregar sozinho. Os grupos 5 e 9 usam o mesmo ajudante.

### Implementação da base (grupo 2)

Decisões técnicas tomadas ao construir a base, onde ela difere ou detalha T2 a T5, T15 e T17.

- **Imagens sem `sharp`.** O `sharp` não é importável direto com o pnpm (está só sob o Next) e a base não acrescenta dependências: `scripts/n1-images.ts` usa as ferramentas de linha de comando `dwebp`, `cwebp` (libwebp, a mesma decodificação do navegador para o recorte), `avifenc` (libavif) e `ffmpeg` (redimensionamento lanczos), e para com uma mensagem quando falta uma. O recorte é uma função pura (`src/lib/n1/cut.ts`), testada. Além do carro visto de cima e do capacete, o carro do túnel de vento também é recortado (o protótipo o misturava com `screen`). Larguras: 640, 960, 1440 e 1920 abaixo da original, mais a própria original quando passa de 1,15× a maior delas; os ícones das demos em 128 e 256 (o do agente em 144) e a foto em 460. Trocar por `sharp` em `devDependencies` é reversível e fica para Marco decidir.
- **AVIF no Turbopack.** O Turbopack 16.4.5 avisa "AVIF image not supported" e publica o arquivo como está, com hash, sem prévia borrada: é o que se quer. O aviso aparece no build quando uma rota de produção importar `src/lib/n1/images.ts`. A lista é lida só no servidor: cada `import` estático de imagem leva uma prévia que iria no JavaScript de um componente cliente.
- **Movimento reduzido.** `full` é a ausência do atributo (o CSS só lê `[data-motion="reduce"]`). O script de boot também escuta a mudança do sistema enquanto não há escolha salva; uma escolha feita na visita marca `data-motion-choice` no `<html>`, para valer mesmo com o armazenamento bloqueado. O `<html>` do layout de `[lang]` não recebe mais `data-site-theme`: até o grupo 11 tirar o site antigo, as páginas antigas recebem o tema salvo só depois da hidratação (`SiteThemeSync`), e os casos `theme:` do e2e que medem o tema do site no primeiro quadro falham por isso; eles passam a medir o movimento e a barra do N1 quando o chrome N1 chegar (grupo 3).
- **Janela.** O `<dialog>` é só a camada; o painel dentro dele é o que aparece e anima. Assim o aviso que a janela carrega fica fixo na tela (um `transform` no `<dialog>` o prenderia à janela) e um clique no próprio elemento é um clique fora. O fechamento espera a animação do painel (180 ms) e é imediato com movimento reduzido. O aviso é uma pilha de saídas: a do layout e a de cada janela aberta, e só a de cima mostra o texto.
- **Acordeão** é `<details>`/`<summary>`: abre sem JavaScript e é achado pela busca do navegador. Só a abertura anima; o fechamento é imediato.
- **Botão `light`** usa `--fill`/`--on-fill`: claro no escuro e escuro no papel, onde o branco do protótipo sumiria.
- **Imagem de compartilhamento.** O fundo é `--deep-2` (`#0a0b0d`, o mesmo da barra do navegador), e não `#090a0b`, a placa dos ícones; o título longo quebra em até três linhas com o corpo por comprimento (120, 96, 76 ou 60 px). As instâncias Hubot Sans e Mona Sans `*.og.ttf` saíram; os woff2 ficam para o backoffice.
- **Referências de desenvolvimento sem layout próprio.** `holo/` e `n1/` se vestem na própria página: um layout que só existe em `*.dev.tsx` quebra a checagem de tipos de um `pnpm build` rodado depois de um `pnpm dev` (os tipos de rota gerados divergem).
- **Fontes.** Os subconjuntos foram feitos com `fonttools subset` 4.69.1 (o mesmo `pyftsubset`), o Anton sem hinting (14,8 KB; só aparece grande) e a Space Grotesk com o eixo de peso inteiro (27,4 KB). Nenhuma das duas tem ✓, e o Anton não tem ↗: o texto em Anton não usa esses símbolos.

### Implementação do chrome e do motor (grupo 3)

Decisões técnicas tomadas ao construir o chrome, o motor e o esqueleto da home, onde elas diferem ou detalham T1, T2, T6, T9, T12 a T14 e T18.

- **Pastas.** As cascas da home ficam em `src/components/n1/sections/<área>/` (`race/` para largada, engenharia e desempenho; `garage/` para projetos; `talk/`; `flight/` para como trabalho e stack; `career/` para trajetória, sobre mim e contato), uma pasta por grupo dono, e não em `src/components/n1/home/`. A casca comum é `sections/shell.tsx`. O som fica em `src/components/n1/sound/` (`sound.ts`, o estado; `engine.ts`, o Web Audio, só por `import()`). A janela do Resumo é `sections/career/overview-window.tsx`, que o grupo 8 preenche. As listas de arquivos dos grupos 4 a 10 em `tasks.md` seguem essas pastas.
- **Motor.** A matemática é pura em `src/lib/n1/motion/` (`math.ts`, `hero.ts`, `speed.ts`, `masthead.ts`); o agendador é `src/components/n1/motion/scene.ts`. Uma cena registra `read` e `write`; `requestScene` pede um único `requestAnimationFrame`, em que todas as cenas perto da tela leem e depois todas escrevem; uma escrita que devolve `true` pede o quadro seguinte, o que o movimento reduzido corta. Os ouvintes de rolagem, redimensionamento, visibilidade e do atributo `data-motion` só existem enquanto há cena. `measure` guarda a caixa em coordenadas do documento e só a lê de novo depois de um `ResizeObserver`. Cena com elemento só roda com `data-near` (um `IntersectionObserver` com meia tela de margem), e os ciclos CSS de um `[data-scene]` sem `data-near` ficam pausados (`n1.css`). A suavização do velocímetro é a do protótipo (0,21 por quadro de 60 Hz) normalizada pelo intervalo: `1 - (1 - 0,21)^(dt / 16,67)`.
- **Revelação.** O HTML do servidor traz `data-enter=""`, o quadro final. Só no cliente, e só para o que está fora da tela, `observeReveal` troca para `ready` (escondido) e, ao entrar, para `seen`. Receber o foco revela na hora. Com movimento reduzido nada é escondido. `RevealRoot` no chrome observa os `[data-enter=""]` de `#content` a cada página.
- **Topo.** Entre 1031 e 1260 px as palavras do som ficam só para o leitor de tela e os espaços encolhem, para que Engenharia caiba até 1031 px (medido em toda largura de 1031 a 1500 px, em PT e EN: nenhuma sobreposição, tudo numa linha, folga mínima de 12 px). O botão do menu e os controles que dependem de JavaScript (som, Rádio, hora, "Reduzir movimento") têm `data-js` e só aparecem com `data-ready`. A busca entra no topo, ao lado do som, com `aria-keyshortcuts`, e no menu do celular; o protótipo não tinha busca.
- **Resumo.** Antes da hidratação e sem JavaScript, é um link para `/summary`; depois, um botão que abre a janela.
- **Botão do Rádio.** Fica fora do `<header>`: o `backdrop-filter` do topo prenderia um filho `position: fixed` à caixa dele. O estado rolado chega ao botão por `html[data-n1-scrolled]`, que o topo escreve. Até o grupo 9, o botão abre o painel da assistente do site antigo, baixado no primeiro clique e vestido por um `.site-root site-island` próprio; enquanto ele está montado, as regras `:root:has(.site-root)` de `site.css` valem para o documento.
- **Janelas e escolhas.** A janela do kit fecha sem esperar a animação quando um link dentro dela leva a outro lugar (capturado antes do clique do próprio link) e quando a busca escolhe um resultado: a página deixa de ser inerte antes de o destino receber o foco.
- **Rodapé.** Na home, ele se deita sobre o fim do contato, como no protótipo: o rodapé mede a própria altura (`--foot-room`, com um valor de CSS antes da medida) e a última seção reserva esse espaço. A linha do rodapé para antes do lugar do botão do Rádio.
- **Páginas antigas.** Ficam dentro do chrome N1 até o grupo 10, sem `siteFontVars` (2.3: nenhuma página do site baixa Hubot Sans nem Mona Sans): os títulos e textos delas caem nas fontes substitutas declaradas em `site.css`. O `.shell` do layout zera `--site-rail` e `--site-base`, dá a `--site-top` a altura do topo N1 e empurra o `main.site-root` para baixo dele.
- **Busca.** O índice perde os temas e ganha as seções novas (`SEARCHED_SECTIONS`, todas menos a largada, com os nomes de `site.n1.chrome.sections`); o tipo `theme` de `SearchTarget` fica até o grupo 11. Como a seção Projetos agora tem o nome da página, uma seção com o nome de uma página vem logo depois dela (`search.ts`). A frase sem resultado vai ao Rádio (`openAssistant`).
- **Som.** O `AudioContext` nasce e chama `resume()` dentro do clique, antes do `import()` do motor, para valer como gesto do visitante. Desligado em toda carga, nada salvo; para com a aba oculta.
- **Movimento reduzido.** `arrival.ts` e o botão "Voltar ao início" leem só `html[data-motion="reduce"]`. Limite conhecido até o grupo 11: o `@media (prefers-reduced-motion: reduce)` de `site.css` ainda corta as transições de página com `!important` quando o sistema pede movimento reduzido, mesmo que o visitante tenha escolhido "Ativar animações".
- **Transição entre páginas.** `<ViewTransition default="none">` envolve só a página, com `update` por tipo (`n1-forward`, `n1-back` e, sem tipo, `n1-page`) e `"none"` antes da hidratação. O topo (`n1-top`) e o botão do Rádio (`n1-radio`) têm nome próprio e não animam. Com movimento reduzido, nenhuma animação de `::view-transition-*`.

Correções da revisão do grupo 3:

- **Botão do Rádio sem deslocamento.** Encolher mudando largura, altura e lugar do botão deslocava a página ao passar de 48 px (0,109 de CLS num celular). Agora são dois botões de caixa fixa, o completo e o compacto (o círculo, que no celular sobe para o topo), e `html[data-n1-scrolled]` mostra um e esconde o outro só por opacidade, escala e `visibility`, que não contam como deslocamento. Os dois têm o mesmo nome e o mesmo `aria-expanded`; o foco passa para o que aparece. Cada forma tem seu `view-transition-name` (`n1-radio`, `n1-radio-compact`).
- **Pulso com movimento reduzido.** O pulso é o `::after` do próprio botão, que é `.n1-root`: a regra de `n1.css` que corta animações passa a valer também para `.n1-root::before` e `.n1-root::after`.
- **Volta rápida no compositor.** O ponto da volta rápida do Resumo andava por `offset-distance`, que o navegador calcula na thread principal a cada quadro, para sempre. Agora é um `transform: translate()` em keyframes de 61 passos a distâncias iguais ao longo do traçado, escritos por `lapKeyframes()` (`src/lib/n1/motion/lap.ts`, a partir do mesmo `LAP` que o SVG desenha); `lap.test.ts` reprova quando o CSS e o traçado se desencontram. A volta continua infinita, como no protótipo, e para com movimento reduzido e fora da tela.
- **Fontes do backoffice.** O build junta folhas de estilo pequenas às vizinhas, e as faces de `site-fonts.ts` (Hubot Sans e Mona Sans) entravam no mesmo arquivo de `globals.css`, compartilhado com o site e a Versão CLI: as duas eram pré-carregadas em toda página. O layout do backoffice importa `site-fonts` logo depois de `admin.css`, e as faces ficam só na folha do backoffice. `n1:fontes` confere o pré-carregamento e as requisições em quatro páginas do site. Se a ordem deixar de bastar num build futuro, a saída é `preload: false` nessas duas fontes.
- **Menu do celular.** Os itens do menu vêm antes do botão no DOM (o topo é uma linha só acima de 1031 px). Ao abrir, o foco vai ao primeiro item; quando o foco sai do topo, o menu fecha, para o `Tab` não andar por baixo do menu sobre a página.
- **Raiz da transição.** O que não tem nome (o rodapé, o fundo) troca de uma vez: `::view-transition-*(root)` sem animação e a imagem antiga da raiz escondida, para a página antiga não aparecer por baixo da nova.
- **Impressão.** O papel mostra todos os blocos: `@media print` zera opacidade e deslocamento de `[data-enter]`, também dos que ainda esperavam a rolagem.
- **Foco nas ilhas.** O anel de foco do N1 vale também quando a ilha é o próprio controle (o link de pular, o botão do Rádio): `:where(.n1-island):focus-visible`. O `main`, que é `.n1-root`, continua sem anel.
- **Alvos de toque e nome visível.** As marcas do topo e do rodapé têm 44 px de altura (24 px no rodapé do celular), e o link de idioma 24 px de largura. O nome do link de idioma começa pela sigla visível: "EN, English".
- **Barra do navegador.** Voltando da Versão CLI por uma navegação no cliente para uma página antiga, a barra ficava com a cor da Versão CLI: as páginas antigas são `.site-root`, não `.n1-root`. O chrome pinta `N1_BAR` ao montar (`chrome/bar.ts`).
- **Folha do holograma na home.** A home não usa `0shbxs7yw0chw.css` (58,9 kB, os primitivos do holograma), mas a pré-busca das páginas antigas linkadas pelo topo e pelo rodapé a pede e o navegador avisa que ela não foi usada. Fica para o grupo 10, que leva essas páginas ao N1: tirar a pré-busca agora deixaria a navegação até elas mais lenta.

## Migração

O site N1 é construído ao lado do antigo, em `src/components/n1/**`, `src/lib/n1/**` e `src/app/n1.css`, e troca só os pontos de montagem:

1. **Fundação (grupos 2 e 3).** O grupo 3 troca o chrome em `src/app/[lang]/(site)/layout.tsx` e a home por cascas de seção com os ids de T12. As páginas internas antigas continuam funcionando dentro do chrome novo até o grupo 10: o layout ainda importa `site.css`, e elas seguem com `.site-root`, sem `siteFontVars` (ver "Implementação do chrome e do motor").
2. **Seções e páginas (grupos 4 a 10), em paralelo.** Cada grupo tem os seus diretórios e a sua subárvore do dicionário (T6), e não edita `src/components/site/**`, que o backoffice e a Versão CLI ainda importam.
3. **Integração (grupo 11).** Apaga o que só o site antigo usava e reescreve documentação e e2e. Cada remoção espera uma busca por importadores voltar vazia, e os gates rodam depois de cada bloco removido.

**Sai no grupo 11:**

- A projeção: `src/components/site/stage/**`, `src/lib/projection/**`, `src/lib/site/shapes.ts` e os testes deles; `scripts/e2e-projection.mjs`, com o orçamento da home movido para um caso N1.
- O trilho e a descoberta: `src/components/site/{rail.tsx,rail-state.ts,base-menu.tsx}`, `src/lib/site/discovery.ts`, `home/home-tracker.tsx` e os testes deles.
- O chrome e a home antigos: `src/components/site/{site-top.tsx,site-footer.tsx,theme-control.tsx,page-transition.tsx}`, `src/components/site/home/**`, `home-scroll.tsx` se a home N1 restaurar a própria rolagem de outro jeito, e os `*.module.css` do site antigo. De `src/lib/site/home.ts` e `where-used.ts`, só o que ninguém mais lê (`DESTINATION_KEYS`, `RECENT_EXPERIENCES` e `formatPeriod` ficam enquanto o resumo e a carreira os usarem).
- Os primitivos que só o site usava: `HoloTag`, `HoloCard`, `HoloScreen`, `HoloSwitch`, `BeamLink` e `HoloAnchor`, com as classes deles em `holo.module.css` e em `WRITTEN` (`src/lib/theme-audit.ts`). `/[lang]/holo` e `e2e-holo.mjs` passam a cobrir só o que o backoffice usa.
- O tema do site: o tipo `theme` da busca, os casos de tema do site no e2e (`theme:` fica para o que o backoffice e a Versão CLI ainda verificam), as chaves `site.rail`, `site.theme` e `site.home.*` sem leitor.
- A documentação do site antigo: `docs/design/projecao.md`, a seção "Projection" e as regras de trilho, tag, tema e primitivos holo do site no AGENTS.md, os verbetes do glossário marcados como do site antigo, os parágrafos sobre a projeção em `README.md` e `README.pt-BR.md`.

**Fica (backoffice, Versão CLI ou infraestrutura):**

- `src/components/holo/**` (o que o backoffice usa), `src/lib/frame/**`, `src/app/site.css`, `src/app/site-fonts.ts`, `src/lib/site-theme.ts`, `src/components/site-theme.tsx`, `src/lib/theme-boot.ts`, `src/lib/site-tokens.ts`, `src/lib/theme-audit.ts`, `src/lib/contrast.ts`, `scripts/check-contrast.ts`, `src/components/theme-provider.tsx`.
- `src/components/site/icons.tsx` (`Mark` e `Swatch`, do backoffice); `src/components/site/back-to-site.tsx` e `src/lib/site/place.ts` (a volta da Versão CLI, que depende de o chrome N1 continuar chamando `rememberPlace`).
- `src/components/site/{links.tsx,arrival.ts,page-passage.tsx,route-window.ts}`: o que não depende de holo é extraído para o chrome N1, e cada arquivo sai quando ninguém mais o importar.
- `src/lib/site/{projects,career,summary,search,search-index,pages,place}.ts`, `src/lib/site.ts`, `src/lib/brand.ts`, `scripts/favicons.tsx`, `src/lib/og.tsx`, `src/lib/og-route.ts`, `src/components/terminal/{route-focus,use-clock}`, `src/lib/terminal/{locale,address}`, o cliente da assistente (`src/lib/chat-client.ts`, `assistant-state.ts`) e o renderizador das respostas, se o Rádio o reusar.
- `src/components/site/projects/{detail.tsx,project-card.tsx,project-icon.tsx,projects.module.css}`, só até a prévia do editor passar ao N1 (T16).

## Riscos / Trade-offs

- **[O carro da largada vira o elemento LCP]** Numa imagem de 1024×1536 girada e ampliada, o carro pode pintar uma área maior que o nome. A spec `site-seo-performance` aceita como elemento LCP o texto da abertura ou a imagem da cena, desde que venha do HTML do servidor e no tamanho da tela. → AVIF na largura certa (640 px no celular), `width` e `height` declarados, preload com `fetchpriority="high"` só dele, pedido antes de toda imagem abaixo da primeira tela, e o nome em Anton com `display: optional`; medir com `scripts/lighthouse.mjs` (mediana de três, modo `devtools`) desde o grupo 4. Se o LCP passar do limite com o carro, a escolha entre atrasar a entrada dele e reduzir a arte volta a Marco no QA, com os números.
- **[`sticky` desligado por um `overflow`]** Um `overflow: hidden` em qualquer ancestral desliga a fixação sem erro. → T10 e o caso do e2e que confere ancestrais e posição.
- **[Movimento reduzido com duas fontes]** Sistema e botão do rodapé. → Uma só fonte, `data-motion` (T2), o teste que reprova `prefers-reduced-motion` nos CSS de seção e um caso do e2e que liga o botão e confere que nenhuma animação roda, nenhuma seção fica fixa no voo e o último quadro é legível.
- **[Hidratação de hora e sorteio]** Valores que mudam entre servidor e cliente geram aviso de hidratação. → T11; o e2e já reprova erro no console em todo caso.
- **[Orçamento de 60 kB]** Cada seção acrescenta código e o total cresce sem ninguém ver. → O caso de orçamento passa ao N1 no grupo 3, com o motor e o chrome, e cada grupo de seção roda ele antes de terminar; demos, Rádio, áudio e busca só entram por `import()`.
- **[Custo de pintura no celular]** Imagens grandes giradas e ampliadas a cada quadro. → Larguras de 640 e 960 px no celular, `will-change` só na câmera e só enquanto a cena está ativa, nenhuma propriedade além de `transform` e `opacity` escrita por quadro.
- **[Conflitos entre grupos em paralelo]** Os dois JSON de dicionário e o layout do site. → O esqueleto do grupo 3 (T6) e um dono por diretório; o layout e `SECTIONS` são do grupo 3 e do grupo 11.
- **[Imagens de terceiros num repositório público]** D3 libera as imagens do protótipo. Os ícones das demos e o logo do DoctorX são marcas de produtos de clientes, que a pergunta de D3 não listou por nome. → Entram por D3 ("todas"); a confirmação explícita de Marco fica para o QA final, e trocá-los por monogramas é reversível.
- **[Safari 16.4]** `inert`, `:has()`, container queries, `svh`/`dvh` e `color-mix()` têm suporte; `text-wrap: balance` e `pretty` só a partir do 17.5, e sem eles o texto só quebra de outro jeito. → Nada de essencial depende do que falta; verificar no Safari mais antigo disponível no QA.
- **[A troca de idioma perde o estado]** No protótipo o idioma trocava sem recarregar; aqui é carga de documento (D7). → A home no outro idioma abre na seção em leitura (spec `site-chrome`, "Idioma"), levada na âncora do endereço; a posição exata, a demo aberta, a conversa do Rádio e o som se perdem, e isso é aceito.

## Resultados

<!-- Preenchido no QA (grupo 12) e nos gates (grupo 13): medidas, capturas e o que ficou para o QA final de Marco. -->

### Ponto de partida (grupo 1, antes de qualquer mudança)

Medido em `7f68af0` + artefatos da change, com `next start` local.

- `pnpm lint`: passa (843 pares de contraste em três temas; o mais justo, `--beam-2` sobre `--sunk` no claro, 4,51). `pnpm build` sem `DATABASE_URL`: passa. `pnpm test`: 2.919 testes passam e 1 falha por tempo, `boot-overlay.test.tsx` ("first visit: types the six lines over 3–5s"), que passa sozinho em 10 de 10 execuções.
- JavaScript próprio da home com a projeção no ar (`projeção:orçamento`): 49,8 kB gzip, de 60.
- Lighthouse 12.8.2, celular, mediana de 3 (`scripts/lighthouse.mjs`):

| Página | Modo | Nota | LCP | FCP | TBT | CLS |
|---|---|---|---|---|---|---|
| `/en` | simulate | 87 | 3,92 s | 1,37 s | 96 ms | 0 |
| `/en` | devtools | 96 | 1,71 s | 1,71 s | 184 ms | 0 |
| `/en/projects` | simulate | 89 | 3,70 s | 1,21 s | 17 ms | 0 |
| `/en/projects` | devtools | 98 | 1,76 s | 1,76 s | 92 ms | 0 |
| `/en/projects/remote-harness` | simulate | 88 | 3,85 s | 1,21 s | 16 ms | 0 |
| `/en/projects/remote-harness` | devtools | 98 | 1,81 s | 1,81 s | 44 ms | 0 |
| `/en/career` | simulate | 89 | 3,70 s | 1,21 s | 16 ms | 0 |
| `/en/career` | devtools | 99 | 1,74 s | 1,74 s | 42 ms | 0 |

O elemento de LCP é texto do HTML em todas.

### Base visual (grupo 2)

- JavaScript próprio da home depois da base: 50,1 kB gzip (o script de boot e a cor da barra).
- `check-contrast`: 913 pares, 70 deles do N1, todos no mínimo; no N1 o mais justo é `--edge` sobre `--deep-0`, 3,42 (mínimo 3), e, entre textos, `--accent` sobre o papel, 5,16.
- O CV do protótipo é o mesmo arquivo de `public/cv/marco-filho.pdf` (MD5 igual): nada a trocar.
- Imagens em `src/assets/n1/`: 1.649 KB em AVIF e 2.422 KB em WebP, somando todas as larguras. O carro da largada no celular é `top-640.avif`, 43,8 KB (o original, sem perdas, tem 837 KB).

| Imagem | Largura | AVIF | WebP |
|---|---|---|---|
| agent | 144 | 2,2 KB | 2,1 KB |
| app-dg | 128 | 1,2 KB | 1,6 KB |
| app-dg | 256 | 1,8 KB | 3,0 KB |
| app-dx | 128 | 1,9 KB | 2,5 KB |
| app-dx | 256 | 2,7 KB | 4,9 KB |
| app-rh | 128 | 1,6 KB | 2,1 KB |
| app-rh | 256 | 2,3 KB | 4,2 KB |
| cabin | 640 | 15,1 KB | 22,2 KB |
| cabin | 960 | 26,7 KB | 39,4 KB |
| cabin | 1440 | 47,2 KB | 66,1 KB |
| cabin | 1817 | 65,7 KB | 87,1 KB |
| cockpit | 640 | 22,0 KB | 37,6 KB |
| cockpit | 960 | 40,8 KB | 66,3 KB |
| cockpit | 1440 | 72,0 KB | 111,4 KB |
| cockpit | 1672 | 89,1 KB | 134,3 KB |
| flightdeck | 640 | 16,9 KB | 24,6 KB |
| flightdeck | 960 | 32,4 KB | 45,7 KB |
| flightdeck | 1440 | 60,3 KB | 81,8 KB |
| flightdeck | 1774 | 81,1 KB | 104,4 KB |
| hangar | 640 | 17,8 KB | 27,7 KB |
| hangar | 960 | 33,9 KB | 52,9 KB |
| hangar | 1440 | 65,5 KB | 98,2 KB |
| hangar | 1817 | 96,4 KB | 138,1 KB |
| helmet | 640 | 31,3 KB | 53,1 KB |
| helmet | 960 | 58,0 KB | 96,5 KB |
| helmet | 1402 | 97,5 KB | 146,8 KB |
| intercom | 640 | 20,0 KB | 24,5 KB |
| intercom | 960 | 38,4 KB | 47,4 KB |
| intercom | 1122 | 48,3 KB | 59,1 KB |
| phones | 640 | 23,1 KB | 37,1 KB |
| phones | 960 | 46,0 KB | 73,5 KB |
| phones | 1402 | 84,2 KB | 128,1 KB |
| pilot | 460 | 11,7 KB | 12,5 KB |
| racer | 640 | 22,5 KB | 36,3 KB |
| racer | 960 | 39,7 KB | 65,9 KB |
| racer | 1440 | 72,3 KB | 116,3 KB |
| tarmac | 640 | 35,7 KB | 44,6 KB |
| tarmac | 960 | 99,3 KB | 120,9 KB |
| top | 640 | 43,8 KB | 71,5 KB |
| top | 960 | 80,8 KB | 130,4 KB |
| doctorx.svg | — | — | 3,8 KB (SVG) |

### Chrome e motor (grupo 3)

- JavaScript próprio da home com o chrome N1 e as cascas de seção (`n1:orçamento`, `pnpm build` sem `DATABASE_URL` e `next start`, 1440×900): 19,2 kB gzip em 5 arquivos, abaixo dos 60 kB. Busca, som, Resumo e Rádio não entram: só descem quando abertos.
- `n1:som no clique`: nenhum script novo antes do clique no som; o clique baixa o motor de áudio, e a carga seguinte começa desligada.
- `n1:home parada`: com a home parada por 5 s depois da carga, nenhum `requestAnimationFrame` pedido; a rolagem volta a pedir.
- Depois da revisão, contra `next start`, em 1440×900 e em 390×844, 8 casos e 38 asserções sem falha em cada largura: `n1:orçamento` com 19,5 kB gzip em 5 arquivos; `n1:home parada` com 0 layouts em 5 s (a volta rápida no compositor); `n1:fontes` com só Anton, Space Grotesk e Cascadia Code pré-carregadas e nenhuma requisição a Hubot Sans, Mona Sans ou DaddyTimeMono em `/pt-BR`, `/en/projects`, `/en/career` e `/pt-BR/summary`; `n1:rádio parado com movimento reduzido` (pelo sistema e pelo rodapé); `n1:rádio sem deslocar a página` (CLS 0 passando de 48 px e voltando, duas vezes); `n1:impressão antes da rolagem`; `n1:passagem entre páginas` (nenhuma animação da raiz). `identidade:` e `cli:` em 1440×900 sem falha, com os casos apontados para o rodapé e a barra do N1.
- Topo medido em toda largura de 1031 a 1500 px, em PT e EN: nenhuma sobreposição, tudo numa linha, folga mínima de 12 px (em 1031 px).
- Âncoras: `/pt-BR#about`, `/en#projects`, `/en#contact`, `/pt-BR#experience` (trajetória), `/en#cases` (projetos) e `/en#solve` (como trabalho) chegam à seção; `/en#tech` chega ao stack sem JavaScript; `/en#nowhere` abre no topo; sem JavaScript, a home mostra as dez cascas em ordem.

### Corrida (grupo 4)

Contra `pnpm build` sem `DATABASE_URL` e `next start`, com os casos `n1:corrida:*` de `scripts/e2e-n1-race.mjs` (13 casos e 110 asserções, sem falha; cada caso escolhe a viewport) e os do grupo 3 (8 casos, sem falha em 1440×900 e em 390×844).

- JavaScript próprio da home com a corrida (`n1:orçamento`): 25,1 kB gzip em 5 arquivos, de 60 (19,5 kB com o grupo 3), em 1440 e em 390 px.
- Lighthouse 12.8.2, celular, mediana de três (`scripts/lighthouse.mjs`). A máquina rodava ao mesmo tempo os servidores dos outros grupos, e as páginas que o grupo 4 não toca também mediram mais lentas que o ponto de partida (`/en/projects` em `devtools`: 2,44 s, contra 1,76 s): os números absolutos estão inflados, a relação entre eles não. `/en/career` em `devtools` ficou sem medida (a execução passou do tempo que lhe dei).

| Página | Modo | Nota | LCP | FCP | TBT | CLS | Elemento LCP |
|---|---|---|---|---|---|---|---|
| `/en` | devtools | 77 | 4,43 s | 2,42 s | 227 ms | 0 | o carro (`img` da arte), nas três |
| `/en` | simulate | 84 | 4,14 s | 1,28 s | 84 ms | 0 | o carro, nas três |
| `/en/projects` | devtools | 79 | 2,44 s | 2,44 s | 618 ms | 0 | texto |
| `/en/projects` | simulate | 97 | 2,50 s | 1,41 s | 102 ms | 0 | texto |
| `/en/projects/remote-harness` | devtools | 82 | 3,57 s | 3,57 s | 115 ms | 0 | texto |
| `/en/projects/remote-harness` | simulate | 91 | 3,44 s | 1,47 s | 53 ms | 0 | texto |
| `/en/career` | simulate | 90 | 3,51 s | 1,42 s | 68 ms | 0 | texto |

- **Para D23 (o carro é o elemento LCP e passa de 2,0 s).** Decomposição da execução mediana em `devtools`: TTFB 569 ms, espera para pedir 88 ms, download 1.902 ms, espera para pintar 1.867 ms. O carro (`top-640.avif`, 44,8 kB, o único com `fetchpriority="high"`) é pedido aos 652 ms junto com as três fontes e as cinco folhas de estilo e chega aos 2.553 ms; a espera para pintar é a largada: o carro fica com opacidade 0 até a hidratação e a decodificação da imagem (os scripts terminam perto de 3,9 s), como no protótipo. Sem esperar pela largada, o carro pintaria quando chega, perto de 2,55 s nesta máquina, ainda acima do limite; com o carro pintando menos área que o nome, o LCP volta ao texto (no `next dev`, o nome foi candidato aos 852 ms, com 15 mil px² contra 294 mil do carro). A escolha fica para o QA, com estes números.
- CLS 0 nas seis execuções da home e em `n1:corrida:sem deslocamento` (carga, largada e rolagem até o fim do desempenho, em 1440 e 390 px, PT e EN).
- O teto do velocímetro pela rolagem passou de 245 a 250 km/h (`SCROLL_KMH`, `src/lib/n1/motion/speed.ts`, do grupo 3): com 245 o número parava em 325 e a spec pede 327 só com a rolagem. A âncora rola suave (`scroll-behavior: smooth`); a corrida não lê essa rolagem como a do visitante (ver "Correções da revisão").
- No celular, o carro se encaixa entre o apoio e as ações por `transform` (deslocamento e escala da pista), medido por `ResizeObserver` quando o texto ou a tela mudam, nunca a cada quadro. Em 390×844 o encaixe é de +2 px e escala 0,9989 sobre o protótipo.
- Com movimento reduzido a arte é o quadro de repouso da abertura (o ângulo da grelha), sem largada, sem câmera de inspeção e sem linhas de ar, e deixa de se fixar: sai com a abertura (spec `site-motion`).
- As linhas de ar animam `stroke-dashoffset`, que repinta em vez de compor (vem do protótipo): só rodam com o fluxo visível (`data-flow`, na engenharia e no desempenho), a arte perto da tela (`data-near`) e o visitante ativo (param depois de 6 s sem entrada), e nunca com movimento reduzido.
- Carregada já rolada (posição devolvida pelo navegador), a arte espera escondida por uma animação ligada à rolagem (`--race-wait`, `animation-timeline: scroll(root)`, de 0 a 81 px) até o JavaScript escrever o quadro da posição, e então aparece; sem esse suporte, espera como no topo, com o carro escondido. Aberta por uma âncora, espera escondida (`:target`) até a rolagem suave parar.
- Em 390 px, a volta do desempenho mede 908 px, contra 897 no protótipo: as escolhas de operação usam o botão do kit, com 40 px de altura mínima.
- Fica para o QA (grupo 12): leitor de tela de verdade (VoiceOver) na abertura, no túnel e no desempenho, e o Safari mais antigo disponível.

#### Correções da revisão (grupo 4)

Contra `next start` do build sem `DATABASE_URL`: `n1:corrida:*` com 16 casos e 137 asserções, sem falha (três casos novos: `scripts que não chegam`, `carro nítido`, `linhas de ar paradas`).

- **"Resumo" no pé do celular.** As regras do protótipo (`responsive.css`) entraram: 13 px, espaço de 6 px e volta de 34 px até 605 px; 12 px e 27 px até 350 px. Em 320×640 EN, "Overview" vai de 16 a 101 px e o velocímetro começa em 111, os mesmos números do protótipo recarregado nessa largura. `n1:corrida:larguras` confere que os itens do pé não se tocam em todas as larguras.
- **Carro nítido de perto.** A primeira pintura continua com o arquivo leve (`CAR_SIZES.rest`, `top-640` em 1440 px e DPR 1): o LCP não muda. Depois da decisão da largada, com a página ociosa, uma cópia fora do documento pede e decodifica o `sizes` de perto (`CAR_SIZES.near`, `top-960`); na primeira rolagem o carro da página troca de `sizes` e o navegador mantém o leve até o nítido estar pronto, sem quadro vazio. Com economia de dados não há troca. No celular de DPR 2 os dois `sizes` escolhem o mesmo arquivo, e nada é baixado a mais. Na inspeção, em 1440 px e DPR 1, a trama do carbono volta a aparecer, como no protótipo.
- **Carga por âncora.** Aberta em `#engineering`, a arte fica escondida (`:target`, antes dos scripts) e o velocímetro em repouso desde a montagem, enquanto a rolagem suave do navegador corre; quando ela para (`scrollend`, ou 160 ms sem rolagem, no máximo 2,5 s), o carro estaciona e a arte aparece já no quadro da seção. Amostra quadro a quadro em 1440 px: a página rola de 0 a 900 px entre 138 e 591 ms com a arte em opacidade 0 e o velocímetro em 080; estaciona em 631 ms e aparece em 0° a 900 px. A alternativa (a primeira rolagem até o fragmento ser instantânea) é do grupo 3 e não foi preciso pedir.
- **Scripts que não chegam.** O carro e a arte não dependem mais só do JavaScript para aparecer: `--race-late` (uma propriedade registrada, animada na corrida e não dentro da arte, cujas animações esperam `data-near`) mostra o carro parado e a arte 5 s depois da primeira pintura se `data-ready` não chegou. Se os scripts chegam depois disso, encontram o carro visível e não largam (`data-launch="late"`). No desempenho, o primeiro resultado e as barras já são lidos antes dos scripts (só as escolhas têm `data-js`), e sem scripts em 5 s a lista das três operações toma o lugar do banco. Conferido com os pedaços de JavaScript bloqueados (`n1:corrida:scripts que não chegam`).
- **Resultado do desempenho.** Ao escolher uma operação, a linha do resultado sobe e esmaece (0,1 → 1, 10 px, `--dur-reveal` e `--ease`) junto com a barra, como o `reveal` do protótipo; nada anima com movimento reduzido.
- **Linhas de ar paradas.** Com o visitante sem entrada por 6 s (`STILL_MS`: ponteiro, toque, roda, tecla ou rolagem), as linhas de ar param (`data-still`); a próxima entrada as retoma de onde estavam. Parada, a engenharia não repinta nada.
- **Movimento reduzido.** A arte deixa de se fixar e sai com a abertura (`position: relative`), em todas as larguras. Em 390 px a engenharia fica sem carro atrás do túnel, como pede `site-motion`.
- **LCP (D23), de novo depois das correções.** `/en`, Lighthouse 12.8.2, `devtools`, celular, três execuções, mediana: nota 82, LCP 4,26 s, FCP 2,23 s, TBT 105 ms e CLS 0, e o elemento LCP é o carro nas três. Decomposição da mediana: TTFB 565 ms, espera para pedir 81 ms, download 1.905 ms, espera para pintar 1.708 ms. A troca pelo carro nítido não entra na medida: com DPR 1,75 em 412 px, os dois `sizes` escolhem o `top-640`. Continua acima do limite (nota ≥ 95, LCP ≤ 2,0 s). A decisão fica com o QA, por D23, e tem duas partes:
  - **O carro.** Ele espera a hidratação. Uma opção é pintá-lo parado pelo HTML do servidor e largar só em "Repetir largada"; outra é largar só se a imagem já estiver decodificada antes da primeira pintura. Com uma delas, o LCP cai para a chegada da imagem, perto de 2,0 a 2,5 s nesta máquina. Também dá para reduzir a área pintada do carro, e então o elemento LCP volta ao texto.
  - **O FCP.** Mesmo pintando na hora, o carro fica preso ao FCP, que é de banda. Os 5 CSS que bloqueiam a pintura somam 28 kB gzip, e a parte da corrida é cerca de metade de um pedaço de 9,9 kB que ela divide com o chrome e o kit. Eles saem aos 600 ms junto com as três fontes pré-carregadas (Anton 14,8 kB, Cascadia Code 40,6 kB, Space Grotesk 27,4 kB, todas `swap`) e com o carro (44,8 kB), e disputam 1,6 Mbps: o último CSS termina entre 1,9 e 2,25 s. A fonte mono, a maior, só aparece em rótulos pequenos da primeira tela. Tirar o pré-carregamento dela é a primeira medida a considerar, e é do grupo 2.

### Garagem (grupo 5)

- JavaScript próprio da home com a garagem e nenhuma demo aberta (`n1:orçamento`, `pnpm build` sem `DATABASE_URL` e `next start`, 1440×900): 25,1 kB gzip em 5 arquivos (19,5 kB antes da garagem). As três demos e a janela ampliada descem por `loadPart` (`src/components/n1/phone/parts.ts`) no toque, no foco, no ponteiro sobre um app ou com a garagem a meia tela; `garagem:nenhuma demo na carga` procura nos scripts da carga uma frase de cada demo e não acha nenhuma.
- Contra `next start`, `garagem:` (`scripts/e2e-n1-garage.mjs`) passa em 1440×900 e em 390×844: 6 casos e 36 asserções sem falha em cada largura (nenhuma demo na carga; abrir pelo teclado, `Esc`, foco de volta ao ícone e a demo recomeçada; a janela ampliada com o texto digitado, a rolagem, o foco preso e devolvido; 390 px sem transbordar; movimento reduzido; axe na tela inicial, em cada app e na janela). `n1:` segue com 8 casos sem falha nas duas larguras, e `auditoria:axe dusk` sem falha.
- Contra o protótipo em 1440×900: a seção mede 819 px nos dois, o título começa em 148 px (147 no protótipo) e a lista em 397 px (396); o telefone ocupa o mesmo lugar e o mesmo tamanho. Em 768 px, duas colunas como o protótipo; em 390 px, os três cartões e o telefone, e o caso só aparece com um app aberto.
- Inclinação: os números de `src/lib/n1/phone/motion.ts` vêm do protótipo. Em 1440 px, 540 px antes da seção, `translate3d(0, 7,69%, 0) rotateY(-24,52°) rotate(6,25°) scale(0,913)` nos dois, descendo e subindo; saindo, o telefone gira para o outro lado (12,26°). Só `transform`, escrito pelo motor; com movimento reduzido, nem inclinação, nem cunha, nem subida do título.
- Fluxos no navegador, em 1440 e 390 px, com a página em PT e em EN: Remote Harness (Allow mostra "✓ 6 tests passed · 42 ms", Deny "Permission denied. Command skipped.", Work deixa duas sessões, uma busca sem resultado mostra "No sessions found"); Dermagenix (revisar pelo alerta, o trecho de origem, editar para "Exemplo", "Edição salva", e o alerta passa a "Revisão concluída · Edição salva"; aceitar direto mostra "Sugestão aceita"); DoctorX (favorito em "Plantões favoritos", proposta de R$ 1.200,00 em "Meus plantões" com "Proposta enviada", compartilhar avisa "Copiado", também por cima da janela).
- A janela ampliada recebe o mesmo elemento da demo, que volta depois ao telefone (`moveDemo`), com tela, estado e texto digitado. Uma janela fechada não tem layout, então a rolagem é guardada enquanto o visitante rola (`keepScroll`) e posta de volta depois que a janela abre e quando a demo volta (`restoreScroll`). Uma parte que na janela rola menos vai até onde dá e guarda o lugar que tinha. A janela vai para o `.n1-root` da página, fora do papel da seção, que redefine `--text` e os tokens vizinhos e deixaria a janela com as cores do papel.
- O `Dialog` do kit, montado já aberto, perde em desenvolvimento a trava da página e o fechamento: o StrictMode monta duas vezes, a limpeza do primeiro efeito destrava a página, e o segundo vê o `<dialog>` aberto e sai sem travar de novo. Depois disso nem `Esc` nem "Fechar" fecham, e `data-n1-modal` some. Em produção não acontece. A garagem monta a janela fechada (`flushSync`) e só então a abre. O kit não mudou; a janela "Visão geral" do topo tem o mesmo problema em desenvolvimento.
- Até 760 px, um toque num campo de uma demo segura a altura dele e sobe o texto a 16 px antes do foco (`keepFieldsStill`), para o telefone não ampliar a página; nada em volta se move (o campo de busca do Remote Harness em 390 px fica com 26,94 px de altura, 26,95 antes). Mouse e teclado deixam os campos como estão. Na janela ampliada os campos já têm 16 px.
- A linha de início do telefone fica fora do Tab e do leitor de tela, porque é o gesto do ponteiro (clique ou deslizar para cima); o teclado e o leitor de tela usam "Tela de início", logo abaixo do telefone.
- Sem JavaScript (o HTML do `next start` sem os scripts): a lista leva às páginas dos projetos que têm página e mostra o tipo, o texto e as tecnologias de cada um; o telefone mostra a tela inicial; o caso e os botões do telefone somem. Em 390 px, uma coluna.
- Hora e data do telefone só no cliente (`usePhoneClock`): o HTML do servidor não tem hora, e o console não mostra aviso de hidratação.
- O texto das demos fica no código (exceção a D10, no AGENTS.md), na língua do produto: Remote Harness em inglês, Dermagenix e DoctorX em português, qualquer que seja a língua da página. Todos os nomes, números e sessões são fictícios. O texto de cada app no caso segue o do protótipo, ajustado só onde a carreira (`~/workspaces/Career`) diz outra coisa.
- Revisão da garagem. Até 480 px a janela ampliada ocupa a tela e todo controle dela tem ao menos 44 × 44 px: uma regra em `demos/kit.module.css` e, em cada demo, o que guarda a aparência dela (o avatar do DoctorX pintado na caixa do conteúdo, "Filtrar", os ícones dos cartões e o botão de voltar que passam da linha sem aumentá-la, os grupos do Remote Harness com menos espaço em volta). O "Fechar" do kit volta a 44 px nessa largura (36 px acima, como no protótipo). `garagem:visor ampliado em 390 px` mede as três demos em 12 telas, e o centro e o meio de cada lado de cada controle respondem a ele. Acima de 480 px nada muda.
- "Tela de início" e "Ampliar" têm 44 px de alvo até 760 px; o palco aproxima os botões do telefone 2 px, e as palavras ficam onde os 40 px do protótipo as punham. O rótulo da garagem, até 760 px, usa o espaçamento (0,065em) e a margem (19 px) do protótipo e cabe numa linha em 320 px; título e lista ficam a 98 e 238 px do topo da seção em 390 px, como no protótipo, e a 98 e 260 px em 320 px (97 e 260). O rótulo do kit (`Kicker`) não tem essa variante de telefone; as outras seções que precisarem dela a pedem ao kit.
- "Ampliar" recebe o foco antes de a janela abrir: a janela devolve o foco a quem o tinha, e no Safari e no Firefox do macOS um clique não foca o botão, então com o foco num campo da demo ele caía no `body`. `garagem:foco devolvido sem foco no clique` falha sem a correção.
- A inclinação pelo ponteiro lê a caixa do telefone antes do giro (o palco, que não gira, mais as distâncias do telefone nele), no primeiro movimento sobre o telefone e de novo depois de uma rolagem. Não usa `measure` porque entre 761 e 1030 px o palco é `sticky`, e a posição guardada pelo motor não o acompanharia. Em 30 movimentos, uma leitura.
