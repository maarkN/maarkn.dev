# Movimento

Como o site se move: as cenas guiadas pela rolagem, a revelação, os ciclos, a troca de página e o som, e como o visitante reduz o movimento. A decisão de não usar WebGL nem biblioteca é o [ADR 0006](../adr/0006-home-cinematografica-sem-webgl.md), que substitui o 0001; o comportamento que se cobra é a spec `site-motion`.

![A Abertura, com o carro da largada](./screens/n1-home-abertura.webp)

## Regras

- **Só `transform` e `opacity`.** Uma animação nunca muda o tamanho ou o lugar de nada no fluxo da página: o deslocamento de layout somado pelas animações é zero. Um quadro do motor escreve só `transform`, `opacity` e propriedades customizadas.
- **Quadro só quando algo pede.** A rolagem, uma mudança de tamanho da tela, a volta à aba, o ponteiro sobre uma cena que o lê ou uma ação do visitante. Com a página parada, nada roda; com a aba oculta, nada é desenhado.
- **A posição decide o quadro.** A mesma posição da rolagem mostra o mesmo quadro, descendo ou subindo; chegar por âncora, recarga ou pelo voltar do navegador mostra o quadro daquela posição. A exceção é o velocímetro, que mostra a velocidade da rolagem.
- **O servidor entrega o último quadro legível.** Sem JavaScript, na impressão e com movimento reduzido, nada fica escondido, inclinado ou dobrado; o motor só aplica o estado da rolagem depois de montar.
- **Cena não atrapalha.** O que só ambienta (imagens das cenas, pista, linhas de ar, sinal) é `aria-hidden`, não recebe o ponteiro e não fica entre o visitante e um controle.
- **Fixar é `position: sticky`.** O que fica parado na tela enquanto a rolagem passa (a arte da corrida, a garagem de Projetos, a introdução do Talk+, o voo, o quadro de Sobre mim a partir de 761 px e o retrato dela abaixo disso) usa `sticky`, que para em silêncio se um ancestral tiver `overflow: hidden` ou `auto`. O que precisa cortar usa `overflow: clip` (seções) e `overflow-x: clip` (`.n1-root`), e nem o layout nem `<main id="content">` ganham `overflow`.

## Motor

Próprio, sem dependência, portado do protótipo e corrigido. Duas metades:

- **`src/lib/n1/motion/` e `src/lib/n1/scenes/`, puros.** `clamp`, `lerp`, `ease` (smoothstep) e uma função por cena, que recebe medidas (rolagem, altura da tela, caixas das seções, tempo) e devolve o que pintar. Testados sem DOM.
- **`src/components/n1/motion/`, o agendador** (a API está no topo de `scene.ts`). Uma cena registra `read` e `write` (`registerScene`, ou `useScene` num componente). `requestScene` pede um `requestAnimationFrame`, no máximo um pendente; nele, toda cena perto da tela lê, e depois toda cena escreve. Um `write` que devolve `true` pede o quadro seguinte (um mostrador que ainda assenta); com movimento reduzido esse pedido é cortado, e a cena pinta o quadro parado uma vez.
- **Perto da tela.** Uma cena com elemento só entra no quadro com `data-near`, que um `IntersectionObserver` com meia tela de margem põe e tira. Longe da tela, os ciclos CSS dentro de um `[data-scene]` ficam pausados (`n1.css`), só numa tela com scripts (`@media screen and (scripting: enabled)`), que são quem põe `data-near`: sem eles, e na impressão, toda animação chega ao último quadro.
- **Medidas em cache.** `measure(elemento)` devolve a caixa como a tela a vê, de um cache em coordenadas do documento, relido só quando um `ResizeObserver` diz que um tamanho mudou. Um elemento preso por `sticky` não guarda essas coordenadas: a cena mede o que não prende, ou a distância entre caixas dentro do mesmo elemento preso (o retrato de Sobre mim, `portrait.tsx`). Nenhum `getBoundingClientRect` por quadro, com uma exceção: o sinal do Talk+ (`talk-signal.tsx`) lê o telefone, fixado por `sticky` na garagem e por isso em movimento contra a página, e a própria seção, em `read`, só enquanto o topo da seção está a menos de uma tela.
- **Tempo do quadro.** Suavizações calibradas a 60 Hz andam pelo intervalo entre quadros (`1 - (1 - k)^(dt / 16,67)`), e assentam no mesmo tempo a 60, 120 ou 30 Hz.
- Os ouvintes de rolagem, tamanho, visibilidade e do atributo `data-motion` só existem enquanto há cena registrada.

## Cenas

| Seção | Cena | O que se move | Com movimento reduzido |
|---|---|---|---|
| Topo | `motion/masthead.ts` | O fundo fica sólido depois de 48 px (`html[data-n1-scrolled]`); a linha de leitura, laranja, mostra quanto da página foi lido; o item da seção em leitura fica atual quando o topo dela passa de 46% da tela | Igual, sem transição |
| Abertura, Engenharia, Desempenho | `scenes/race.ts`, `motion/hero.ts`, `motion/speed.ts` | O carro visto de cima, numa arte fixada que atravessa as três seções. O HTML do servidor já traz o carro na pose de saída, opaco e dentro da tela, e ele pinta sem esperar a hidratação: é o LCP da home em 390 px (D28). A **largada** (carro e pista entram, só com `transform`) acontece na carga com a página a menos de 80 px do topo e em "Repetir largada"; sem scripts por 5 s, o CSS larga sozinho (`--race-car`, `--race-ground`, `--race-late`, registradas com `@property`), e `race-stage.tsx` lê `--race-late` para não largar de novo; aberta já rolada ou por âncora, a arte espera a rolagem parar e aparece no quadro da posição. A câmera se aproxima com a rolagem; a câmera de inspeção (a partir de 761 px) percorre o carro; as linhas de ar seguem o túnel de vento (40 a 360 km/h) e param depois de 6 s sem entrada do visitante; o velocímetro mostra 80 km/h em repouso, a velocidade da rolagem por cima e no máximo 327 | O quadro de repouso (o ângulo da grelha), sem largada, sem inspeção e sem linhas de ar; a arte deixa de fixar e sai com a Abertura |
| Projetos | `phone/motion.ts` | A partir de 1031 px, o papel entra numa diagonal que o texto acompanha; o telefone entra deitado, fica reto enquanto é lido e gira ao sair; sob o ponteiro, inclina um pouco. A **passagem pela rolagem** (D32): a garagem fica presa sob o topo (`sticky`, pelo pé quando é mais alta que a tela: em uma coluna, os cartões e o telefone inteiros) por 12 svh de tela inicial e 80 svh por app, e a rolagem abre no telefone o Remote Harness, o Dermagenix e o DoctorX, com o item da lista apertado e o caso acompanhando, em toda largura. Os painéis do caso estão todos no HTML, empilhados na mesma célula, e só o do app mostrado aparece: a altura do caso é a do maior, e trocar de painel não desloca nada (a partir de 1031 px, ao lado do telefone e centrado na altura do quadro; até 1030 px, abaixo do telefone, dentro da parte presa, sem o convite da tela inicial). Antes de a página responder, o CSS já prende o quadro onde ele vai ficar (`--pin-guess`, a altura que o quadro tem em uma e duas colunas), e uma recarga no meio da passagem não o faz pular. Subindo, o caminho se desfaz até a tela inicial. Trocar de app fecha o anterior no ícone e abre o seguinte 340 ms depois. Uma linha por app, a mesma de Como trabalho (ver "A linha da passagem" abaixo), no lugar do fio de cima de cada item (sob cada cartão no celular), enche com a rolagem: cheia para o que passou, parcial para o atual, vazia para o seguinte (D36). Nada é dito, o foco não se move e a página não rola sozinha. O primeiro toque, clique, tecla ou foco do visitante na lista, no telefone, nas ferramentas, no caso ou nos links abaixo deles encerra a passagem até a recarga (D37): o app escolhido fica, com a linha cheia, e o trecho preso sai inteiro (`--rest: 0px`, `restPass` em `sections/pass-rest.ts`), com a página voltando a rolagem já feita nele, sem nada se mover na tela; dali em diante o quadro anda com a página nos dois sentidos. A demo que a rolagem pede chega por um carregador quieto (`passDemo`, `phone/parts.ts`): se não chega, a rolagem não abre nada, não avisa nem tenta de novo, e o telefone, a lista e o caso ficam na tela inicial; só a abertura do visitante avisa. O movimento reduzido escolhido no meio da visita volta à tela inicial, sem nada apertado | Não fixa e não abre nada pela rolagem; sem linhas, diagonal ou inclinação |
| Talk+ | `talk.ts` | A introdução fica fixada com 741 px de altura ou mais; a documentação se desdobra (de lado, inclinada e menor, até reta); a partir de 1031 px, um sinal de três linhas sai do telefone de Projetos, com pacotes que correm por keyframes de `transform` | Documentação reta, sem sinal |
| Como trabalho | `scenes/flight.ts` | O **voo**, fixado por 320 svh (280 svh no celular), cortados em quatro partes iguais, uma por cena, e a rolagem passa pelas quatro: a câmera mergulha no cockpit do carro e a cabine do avião se abre do centro, numa íris que escala, com o sol subindo e o horizonte nivelando (Processo → Agentes); a câmera deixa o para-brisa, a cabine escurece e o interfone entra pela direita (Agentes → Liderança); e o interfone sai para a esquerda enquanto os passageiros aparecem atrás dele (Liderança → Resiliência). Cada troca de imagem começa um pouco antes do fim da parte da cena e termina um pouco depois, e o painel troca no meio dela, quando a linha da cena enche (o mergulho, de 0,4 a 1,4; as outras duas, de 0,35 antes a 0,35 depois da troca do painel). O **indicador** é a linha sobre cada passo, a mesma da garagem: cheia nas cenas que passaram, enchendo com a rolagem na atual, vazia nas seguintes. A primeira escolha de um passo ou de uma seta para a coreografia até a recarga; dali em diante cada cena é uma imagem parada que aparece num esmaecimento, e só a linha do passo escolhido fica cheia. O foco que entra nos passos ou na falha simulada, e o ponteiro sobre ela, também param, na cena mostrada e sem anunciar nada: a rolagem nunca esconde o painel com o foco nem muda o estado do passo focado. Parada, o trecho preso sai como na garagem (`restPass`). O movimento reduzido escolhido no meio da visita volta a Processo | Não fixa; uma cena por vez, pelos passos e pelas setas, com a linha do passo escolhido cheia |
| Stack | `scenes/stack.ts` | O carro atravessa a cena com a rolagem; um feixe percorre o carro até o lugar da área aberta; o túnel de vento, em canvas, desenha no máximo 30 quadros por segundo na tela e nenhum fora dela | Um quadro parado |
| Trajetória | `motion/career.ts` | A linha do lado da lista fica laranja até o fim dela passar de 65% da tela | Linha cheia |
| Sobre mim | `motion/career.ts` | O capacete cobre a foto, parado, até o retrato estar inteiro na tela (abaixo do topo, com um quinto do lado livre acima para o capacete subir, e acima do fim da tela pequena, `100svh`); só então a rolagem o tira: ele sobe, gira e some a 80% do caminho, e a foto se abre em círculo (escala da janela e contraescala da foto). O caminho leva de 0,45 a 0,7 tela e cabe no trecho em que o retrato fica inteiro: a partir de 761 px o quadro da seção fica preso por 50svh, com o retrato centrado abaixo do topo e no máximo 1/1,4 da tela; abaixo, o retrato fica preso na coluna dele por 15svh, e o texto sobe até ele. Subindo, o capacete volta pelo mesmo caminho. Quem chega com o retrato já aberto na tela (por `#about`, uma recarga ali ou a rolagem restaurada) vê a foto inteira, sem o capacete aparecer sobre ela (`arrivedOpen`); ele volta a ser posto quando o retrato sai da tela | A foto inteira, sem capacete, e nada preso |
| Contato | `motion/career.ts` | O hangar se aproxima | Parado |
| Resumo (no topo) | `motion/lap.ts` | O ponto laranja da volta rápida, em keyframes de `transform` que `lapKeyframes()` escreve a partir do mesmo traçado do SVG; nunca `offset-distance`, que o navegador anima na thread principal | Parado |

O que é ciclo fixo (luz traseira, linhas de ar, pacotes do sinal, sol e luzes da cabine, barras do som, pulso do botão do Rádio) é keyframe CSS, pausado longe da tela e desligado com movimento reduzido.

### A linha da passagem

Projetos e Como trabalho mostram o progresso da rolagem com a mesma peça (`PassLine`, `src/components/n1/sections/pass-line.tsx`, D36): uma linha de 2 px por passo, na cor da linha da superfície (`--line`), que o laranja da superfície (`--accent-2`: o laranja da marca no escuro, o laranja de ícone no papel, com 3:1 sobre ele) enche da esquerda, em `scaleX`. As duas leem a mesma conta pura, `passLines` (`src/lib/n1/motion/pass.ts`): cheia nos passos que passaram, a fração da rolagem no atual, vazia nos seguintes. Enquanto a rolagem conduz, a cena escreve `--pass` (de 0 a 1) em cada linha, só quando o valor muda e sem transição, e a linha acompanha a rolagem. Depois da escolha do visitante (`data-rest`), só a linha do passo escolhido fica cheia, numa transição de `--dur-reveal` com `--ease`; com movimento reduzido, sem transição. Na garagem, com movimento reduzido e sem JavaScript, não há linha; em Como trabalho, com movimento reduzido, a linha do passo escolhido é a marca dele. Em cores forçadas, `GrayText` e `Highlight`.

### Uma cena nova

1. A matemática vai numa função pura, testada, em `src/lib/n1/scenes/` ou `src/lib/n1/motion/`.
2. O componente registra a cena com o elemento da seção (`useScene`), lê caixas por `measure` e escreve só `transform`, `opacity` ou propriedades customizadas.
3. O HTML do servidor é o último quadro legível, e o quadro com movimento reduzido é o mesmo ou o de repouso.
4. A arte é `aria-hidden` e `pointer-events: none`; um ciclo CSS fica dentro do `[data-scene]` da seção, para pausar longe da tela.
5. Nenhum CSS de seção lê `prefers-reduced-motion`: só `html[data-motion="reduce"]`.

## Revelação

Um bloco que aparece ao entrar na tela declara `data-enter=""`: o HTML do servidor é o quadro final. Só no cliente, e só para o que está fora da tela, `observeReveal` troca para `ready` (escondido, 10 px abaixo) e, ao entrar, para `seen`, uma vez por elemento (`--dur-enter`, `--dur-enter-fade`). Receber o foco revela na hora. Na impressão, tudo aparece, também o que ainda esperava a rolagem. Com movimento reduzido nada é escondido. `RevealRoot`, no chrome, observa os `[data-enter=""]` de `#content` a cada página.

## Movimento reduzido

- **Uma fonte:** `data-motion="reduce"` no `<html>`, posto pelo script de boot antes da primeira pintura, a partir de `localStorage["maarkn-motion"]` (`reduce` ou `full`) ou, sem escolha salva, do sistema. A escolha salva vence o sistema nos dois sentidos; sem ela, a página acompanha uma mudança do sistema sem recarregar. Com o armazenamento bloqueado, a escolha da visita vale até a recarga (`data-motion-choice`).
- **O botão** "Reduzir movimento" / "Ativar animações" fica no rodapé e chama `setMotionPreference`. O JavaScript pergunta `useReducedMotion` ou `motionReduced()`, nunca a media query.
- **O que muda:** nenhuma largada, nenhuma cena acompanha a rolagem, nenhum ciclo roda, os blocos já estão no lugar, as rolagens por link são imediatas, as cenas que só fixavam para animar deixam de fixar e o conteúdo delas fica no fluxo. Nenhum texto, número ou imagem some.
- Sem JavaScript, o motor não roda: cada cena mostra o quadro do servidor, nada espera a rolagem para aparecer e o voo não fixa (`@media (scripting: none)`).

## Troca de página

A página passa num `<ViewTransition>` do React (`chrome/page-transition.tsx`), só depois da hidratação e nunca na troca de idioma, que recarrega o documento. A que sai esmaece e a que entra sobe alguns pixels enquanto aparece, em menos de 300 ms, com o sentido de ida e volta (`n1-forward`, `n1-back`). O topo e as duas formas do botão do Rádio têm nome próprio e não se movem; o que não tem nome (o rodapé, o fundo) troca de uma vez. Sem suporte no navegador e com movimento reduzido, a troca é imediata. Um clique durante a transição não espera por ela. Abrir uma experiência sobre a carreira muda o endereço sem trocar de página, e não anima. Toda regra `::view-transition` de `n1.css` vale só numa página N1 (`tokens.test.ts` confere cada seletor): o backoffice importa a folha para a prévia e fica com as transições dele.

## Rolagem por link

`globals.css` deixa as páginas N1 fora do `scroll-behavior: smooth` de `html`. O script de boot marca `data-n1-smooth` um quadro depois do `load` (`src/lib/n1/smooth-scroll.ts`), e só então `n1.css` faz a rolagem suave, se o movimento não for reduzido: um link para uma seção desliza, e uma recarga no meio da página ou um endereço com seção chegam de uma vez (`n1:rolagem`).

## Som

Desligado em toda carga, nada guardado. O motor, sintetizado por Web Audio e sem arquivos, chega por `import()` no primeiro clique no botão de som, numa trilha da Playlist ou em "Repetir largada" com o som ligado; o `AudioContext` nasce dentro do clique. Duas trilhas (Eletrônica e Rock clássico) e o efeito da largada. Continua tocando entre páginas, porque o chrome não remonta, e para com a aba oculta e na troca de idioma. Com movimento reduzido, as barras do botão ficam paradas e o texto diz o estado.

## Números

| O quê | Limite | Onde se confere |
|---|---|---|
| JavaScript próprio da home, por gzip, com o motor e as seções | Menos de 60 kB; busca, Rádio, som, Resumo e demonstrações só chegam quando abertos | `node scripts/e2e-site.mjs --only n1:orçamento` |
| Home parada por 5 s depois da carga | Nenhum `requestAnimationFrame` pedido e nenhum layout | `n1:home parada` |
| Deslocamento de layout das animações | Zero, na carga, na largada e na rolagem | `n1:corrida:sem deslocamento`, `n1:rádio sem deslocar a página` |
| Rolagem da home com a CPU 4× mais lenta, em 390 px | Nenhuma tarefa longa (mais de 50 ms) vinda do movimento | Trace de desempenho, no QA |
| Túnel de vento da Stack | No máximo 30 quadros por segundo na tela; nenhum fora dela, com a aba oculta ou com movimento reduzido | `stack:túnel de vento` |
| Troca de página | Menos de 300 ms | `n1:passagem entre páginas` |

As medidas de cada grupo, com os números de cada momento, estão nos resultados da change `n1-redesign`.
