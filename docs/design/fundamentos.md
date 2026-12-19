# Fundamentos

O site público tem um visual só, o **N1** (seção abaixo). As seções seguintes, do princípio à acessibilidade, descrevem o holograma e os três temas, que ficam no backoffice (e no site antigo, até a troca de `n1-redesign` terminar).

## N1 (site público)

Fundo escuro, seções de papel e o laranja da marca. Os tokens vivem em `src/app/n1.css`, sob `.n1-root`; fora dele não existem. O `:root` só recebe, enquanto uma página N1 está montada, o fundo do documento, a margem de rolagem (`--head`) e a calha da barra de rolagem. Um pedaço N1 que não pinta o documento em volta (o topo, o rodapé, a prévia do backoffice) leva também `.n1-island`.

- **Superfícies.** O escuro é o padrão. Uma seção de papel declara `data-surface="paper"`, e os tokens que dependem da superfície (texto, linha, borda, acento, preenchimento e foco) mudam ali; um componente lê o mesmo nome nas duas.
- **Laranja sobre papel.** `--orange` dá 2,7:1 sobre o papel: ali o texto laranja é `--accent` (`#b23b09`, 5,2:1) e o ícone laranja é `--accent-2` (`#c3440a`, 4,4:1, só para ícone e borda).
- **Foco.** Contorno de 3 px, a 5 px do elemento, em `--focus`: `#3bcdb3` no escuro e `#0b7a6a` no papel, onde o do protótipo dava 1,7:1. Atinge 3:1 nas duas superfícies, no topo rolado e nas janelas.
- **Movimento reduzido.** Um atributo só, `data-motion="reduce"` no `<html>`, que o script de boot (`src/lib/theme-boot.ts`) põe antes da primeira pintura: a escolha guardada em `localStorage["maarkn-motion"]` (`reduce` ou `full`) vence o sistema nos dois sentidos; sem escolha, vale o sistema, e a página acompanha uma mudança dele. Com o atributo, `n1.css` desliga toda animação e toda transição do N1, e o que entra com a rolagem já está no lugar. Nenhum outro CSS do N1 lê `prefers-reduced-motion`.
- **Entrada pela rolagem.** `data-enter` no HTML, vazio: sem JavaScript, nada espera. O motor de movimento põe `ready` antes de o elemento chegar à tela e `seen` quando ele chega, uma vez por elemento.
- **Fontes.** Anton (títulos, em caixa-alta) e Space Grotesk variável, 300 a 700 (texto), em woff2 latino com `display: optional` e substituta de métrica ajustada (`src/app/n1-fonts.ts`); a monoespaçada é a Cascadia Code, sem pré-carga no site (`src/app/document-fonts.ts`): só desenha rótulos pequenos e não disputa a banda do carro da largada (D28). A Versão CLI e o backoffice pré-carregam a deles (`src/app/fonts.ts`). As imagens de compartilhamento usam Anton e as instâncias 500 e 650 da Space Grotesk.
- **Marca.** O N1 (`MARK`, `src/lib/brand.ts`) em `#ff5919`, que não é o `--orange`. Nos ícones, sobre a placa `#090a0b`.
- **Imagens.** Em `src/assets/n1/`, AVIF e WebP por largura, com o tamanho de cada uma em `src/lib/n1/images.ts` (`scripts/n1-images.ts`).

`src/lib/n1/tokens.test.ts` compara as tabelas abaixo com `n1.css`, e `scripts/check-contrast.ts` mede os pares (`src/lib/n1/contrast.ts`). Um token novo entra nas duas.

### Cores

| Token | Escuro | Papel | Uso |
|---|---|---|---|
| `--deep` | `#090a0c` | — | Página |
| `--deep-0` | `#050608` | — | Fundo mais escuro (Stack) |
| `--deep-1` | `#08090b` | — | Fundo das cenas (largada, Talk+, voo) |
| `--deep-2` | `#0a0b0d` | — | Topo rolado, Sobre mim, barra do navegador |
| `--panel` | `#15171b` | — | Janela |
| `--field` | `#0b0c0f` | — | Campo de formulário numa janela |
| `--paper` | `#eeefeb` | — | Fundo do papel |
| `--white` | `#f6f6f2` | — | Branco do N1 |
| `--orange` | `#ff5b1b` | — | Acento: botão primário, linha de leitura, kicker |
| `--orange-hover` | `#ff793d` | — | Botão primário sob o ponteiro |
| `--on-orange` | `#0b0906` | — | Texto sobre o laranja |
| `--brand` | `#ff5919` | — | A marca N1 |
| `--ice` | `#81efdc` | — | Acento frio: valores e resultados |
| `--select` | `#ff935f` | — | Fundo do texto selecionado |
| `--on-select` | `#0a0908` | — | Texto selecionado |
| `--note` | `#f6f6f2` | — | Fundo do aviso |
| `--on-note` | `#111111` | — | Texto do aviso |
| `--scrim` | `#020305a3` | — | O que fica atrás de uma janela |
| `--text` | `#f6f6f2` | `#131518` | Texto |
| `--text-2` | `#ccced3` | `#515358` | Texto de apoio |
| `--text-3` | `#b2b6bd` | `#515358` | Texto miúdo |
| `--nav` | `#e2e3e6` | `#131518` | Itens do topo |
| `--accent` | `#ff5b1b` | `#b23b09` | Texto laranja |
| `--accent-2` | `#ff5b1b` | `#c3440a` | Ícone laranja |
| `--line` | `#ffffff29` | `#11131730` | Divisória |
| `--edge` | `#ffffff60` | `#11131799` | Borda de controle |
| `--edge-2` | `#ffffff37` | `#11131760` | Borda de chip, que o texto identifica |
| `--fill` | `#f6f6f2` | `#131518` | Preenchimento de controle escolhido ou sob o ponteiro |
| `--on-fill` | `#090a0c` | `#eeefeb` | Texto sobre o preenchimento |
| `--focus` | `#3bcdb3` | `#0b7a6a` | Contorno de foco |

### Medidas, tipos, curvas e camadas

Valores do desktop; até 760 px, `--size-h2` e `--size-h2-column` passam a `clamp(48px, 12.8vw, 80px)`, `--size-mono` a 10 px, `--size-body` a 16 px, `--size-fine` a 13 px, `--size-action` a 14 px e `--size-brand` a 18 px. `--gutter` é 5vw até 1200 px, 6vw até 760 px e 5vw até 390 px; `--head` é 72 px até 1030 px, 68 px a partir de 761 px com até 740 px de altura e 64 px até 760 px.

| Token | Valor | Uso |
|---|---|---|
| `--gutter` | `clamp(28px, 6.1vw, 170px)` | Margem lateral do `.frame` |
| `--head` | `clamp(72px, 9vh, 96px)` | Altura do topo e margem de rolagem |
| `--max` | `1920px` | Largura máxima do `.frame` |
| `--face-display` | `var(--font-anton), Impact, "Arial Narrow", sans-serif` | Títulos, em caixa-alta |
| `--face-text` | `var(--font-space), Arial, sans-serif` | Texto, botões, formulários |
| `--face-mono` | `var(--font-caskaydia), "Cascadia Code Fallback", "SFMono-Regular", Menlo, Consolas, monospace` | Kicker, rótulos, código |
| `--size-h1` | `clamp(110px, min(13.5vw, 18.4svh), 240px)` | O nome na Abertura |
| `--size-h2` | `clamp(65px, min(7.8vw, 13vh), 152px)` | Título de seção |
| `--size-h2-column` | `clamp(58px, min(6.6vw, 11vh), 124px)` | Título de seção em coluna (Engenharia, Desempenho) |
| `--size-mono` | `clamp(11px, 0.84vw, 14px)` | Kicker e rótulos |
| `--size-body` | `clamp(17px, 1.32vw, 23px)` | Texto de seção |
| `--size-lead` | `clamp(16px, min(1.35vw, 2.29vh), 22px)` | Apoio da Abertura |
| `--size-fine` | `14px` | Texto miúdo |
| `--size-role` | `clamp(21px, min(2.03vw, 3.45vh), 36px)` | O cargo na Abertura |
| `--size-action` | `clamp(15px, 1.05vw, 18px)` | Botões e links de ação |
| `--size-nav` | `clamp(14px, 1.02vw, 17px)` | Topo e controles |
| `--size-brand` | `clamp(19px, 1.46vw, 25px)` | O nome ao lado da marca |
| `--radius-pill` | `100px` | Botão |
| `--radius-chip` | `40px` | Chip |
| `--radius-panel` | `22px` | Janela |
| `--radius-note` | `12px` | Aviso |
| `--radius-field` | `10px` | Campo |
| `--ease` | `cubic-bezier(0.2, 0, 0, 1)` | Curva de quase tudo |
| `--ease-launch` | `cubic-bezier(0.18, 0.66, 0.17, 1)` | O carro na largada |
| `--ease-track` | `cubic-bezier(0.05, 0.55, 0.2, 1)` | A pista na largada |
| `--ease-name` | `cubic-bezier(0.17, 0.82, 0.23, 1)` | O nome entrando na Abertura |
| `--ease-inspect` | `cubic-bezier(0.22, 0.77, 0.15, 1)` | A câmera de inspeção do carro |
| `--ease-bench` | `cubic-bezier(0.24, 0.7, 0.19, 1)` | A barra do Desempenho |
| `--dur-press` | `150ms` | Botão pressionado |
| `--dur-color` | `180ms` | Troca de cor |
| `--dur-icon` | `280ms` | Ícone que se move sob o ponteiro |
| `--dur-reveal` | `320ms` | Conteúdo que aparece (janela, resultado) |
| `--dur-slide` | `245ms` | Troca de tela de uma demonstração |
| `--dur-enter` | `820ms` | Entrada pela rolagem (deslocamento) |
| `--dur-enter-fade` | `580ms` | Entrada pela rolagem (opacidade) |
| `--z-skip` | `55` | Link de pular |
| `--z-note` | `24` | Aviso, sem janela aberta |
| `--z-radio-top` | `18` | Botão do Rádio no topo, no celular |
| `--z-mast` | `15` | Topo |
| `--z-radio` | `13` | Botão do Rádio |

Janelas ficam na camada superior do navegador, acima de tudo isso; o aviso aparece dentro da janela aberta, por cima dela.

## Princípio

**Só o que é interativo é holograma; conteúdo é sólido.** Moldura, feixe e varredura aparecem em botão, link, card clicável e tag. Texto, número e rótulo nunca ganham moldura. É assim que uma pessoa leiga aprende onde clicar.

Consequência prática: um elemento com moldura que não responde ao clique é defeito, e um elemento clicável sem tratamento de holograma também. Link dentro de texto corrido usa o **feixe** (sublinhado que engrossa no hover), não a moldura.

## Temas

Três temas valem para site e backoffice. A Versão CLI mantém as paletas `soft` e `classic` e as duas fontes dela; as preferências são guardadas em separado e uma não altera a outra.

Primeira visita: segue a preferência do sistema (claro ou escuro). O tema é aplicado antes da primeira pintura, sem piscar.

| Token | `dusk` (escuro suave) | `light` (claro suave) | `dracula` | Uso |
|---|---|---|---|---|
| `--bg` | `#27303b` | `#dfe4ee` | `#282a36` | Fundo |
| `--bg-2` | `#2e3946` | `#e8ecf4` | `#303341` | Superfície |
| `--bg-3` | `#384554` | `#f3f5fa` | `#44475a` | Superfície em foco |
| `--sunk` | `#222a34` | `#d5dbe8` | `#21222c` | Rebaixado |
| `--ink` | `#e8eef4` | `#282e45` | `#f8f8f2` | Texto |
| `--ink-2` | `#b3c0ce` | `#4c5573` | `#c6c9dd` | Texto de apoio |
| `--ink-3` | `#a0afc0` | `#535c7b` | `#a8b1d4` | Rótulo |
| `--beam` | `#8ed6f0` | `#6238d6` | `#bd93f9` | Feixe: tudo que é clicável |
| `--beam-2` | `#bab6ff` | `#08688a` | `#ff79c6` | Segunda frequência |
| `--beam-3` | `#ffcfa8` | `#a8306a` | `#8be9fd` | Especular: pulso, foco, destaque raro |
| `--on-beam` | `#17222c` | `#ffffff` | `#21222c` | Texto sobre o feixe |
| `--ok` | `#93dcae` | `#186b42` | `#50fa7b` | Estado bom |
| `--warn` | `#f2d08d` | `#7f5200` | `#f1fa8c` | Atenção |
| `--bad` | `#f5a3a0` | `#a92b37` | `#ff7b7b` | Erro |
| `--plate` | `#1f2731` | `#2d3350` | `#1e1f29` | Placa do ícone e dica |
| `--on-plate` | `#e8eef4` | `#f3f5fa` | `#f8f8f2` | Texto da dica |
| `--c1` / `--c2` | `#3f9fc8` / `#c97a3f` | `#6238d6` / `#b83a72` | `#9d6ff0` / `#e0589f` | Séries de gráfico |

`--c1` e `--c2` são validadas para daltonismo, luminosidade e contraste contra `--bg-2`. Trocar uma exige validar o par de novo.

Contraste mínimo: 4.5:1 para texto sobre a superfície em que ele aparece, 3:1 para borda de controle e para texto a partir de 18 px em negrito. Sobre `--bg-3`, `--ink-3`, `--beam`, `--beam-2` e `--bad` ficam abaixo de 4.5:1 em ao menos um tema: ali servem só para texto a partir de 18 px em negrito, ícone e borda. Dentro de card e janela, texto é `--ink` ou `--ink-2`: sobre o preenchimento com luz, nenhuma outra cor atinge 4.5:1 nos três temas. Ali o link é `--ink` com o sublinhado em `--beam`, e a mensagem de erro é `--ink` com o ícone em `--bad`. Um card fica sobre `--bg` ou `--bg-2`. Sobre `--plate` só se escreve em `--on-plate`: no claro a placa é escura, e `--ink` dá 1,09:1. `scripts/check-contrast.ts` mede os pares.

## Tipografia

| Papel | Família | Onde |
|---|---|---|
| Títulos | Hubot Sans, largura 104 a 112%, peso 560 | `h1` a `h3` |
| Texto | Mona Sans | Corpo, botões, formulários |
| Números grandes | Mona Sans, peso 640 | Métricas: o zero da Hubot Sans é cortado |
| Rótulos | Cascadia Code | Tags, trilho, datas, dados tabulares |

Só o subconjunto latino (cobre pt-BR). Hubot Sans e Mona Sans usam `font-display: optional`: a que perde a primeira pintura espera a próxima carga, e nada se desloca. Rótulo em caixa-alta espaçada não é usado.

## Movimento

- Curvas: entrada `cubic-bezier(.2,.8,.2,1)`, ida e volta `cubic-bezier(.65,0,.35,1)`.
- Entrada por rolagem acontece uma vez por elemento.
- Troca de rota e de tema usam View Transitions; sem suporte, a troca é seca.
- Todo retorno de interação é visível em até 100 ms: hover acende, clique pulsa a partir do ponto tocado, foco troca a cor do traço para `--beam-3`.
- Com movimento reduzido nada anima, e o último quadro precisa ser legível.

## Acessibilidade

WCAG 2.1 AA. Alvos de toque de 44 px no celular, foco sempre visível, um `h1` por página, ordem de tabulação igual à visual. Diálogo prende o foco, fecha com `Esc` e devolve o foco. Decoração (HUD, projeção, estilhaços, glifos) é `aria-hidden`.
