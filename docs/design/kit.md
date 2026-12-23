# Kit do N1

Os controles do site, em `src/components/n1/kit/`, desenhados por `kit.module.css` com os tokens de [fundamentos.md](./fundamentos.md). Todo elemento do site que responde a um clique vem daqui, ou de uma peça que o kit compõe; o que não responde não se parece com nenhum deles. O backoffice usa o holograma ([moldura.md](./moldura.md)), e a única peça N1 dentro dele é a prévia do editor de projetos.

`/[lang]/n1` mostra os tokens, cada controle no escuro e no papel, em cada estado, os ícones e as imagens. Existe em `pnpm dev` e em `HOLO_REFERENCE=1 pnpm build` (`page.dev.tsx`), nunca em produção. Um controle ou estado novo entra lá.

## Regras do kit

- **Nenhum texto próprio.** Rótulos, nomes de ícone, "Fechar" e o aviso de cópia chegam dos dicionários por props (`kit.test.tsx` confere). As demonstrações do telefone são a exceção ao dicionário, não ao kit.
- **As duas superfícies.** Cada controle lê os tokens que mudam no papel (`--text`, `--edge`, `--fill`, `--accent`, `--focus`), então o mesmo componente serve no escuro e no papel sem variante.
- **Foco.** O anel de `n1.css`: 3 px em `--focus`, a 5 px do controle. Nenhum controle o tira.
- **Ponteiro.** O que muda sob o ponteiro fica em `@media (hover: hover)`: no toque, nada fica aceso depois de um toque.
- **Movimento.** Pressionar, acender e abrir são transições curtas (`--dur-press`, `--dur-color`, `--dur-icon`, `--dur-reveal`) que `data-motion="reduce"` desliga. Nenhum controle lê `prefers-reduced-motion` ([movimento.md](./movimento.md)).
- **Alvo.** 44 px no celular, no mínimo, nas seções e nas janelas.

## Controles

| Peça | Arquivo | Uso |
|---|---|---|
| `Button` | `button.tsx` | Uma ação. `variant`: `primary` (laranja, a ação de um lugar), `ghost` (contorno, a que fica ao lado), `light` (sólida, do tamanho do topo: "Contato"), `text` (palavras e ícone, sem caixa). Altura `clamp(51px, 6.4vh, 63px)`; `compact`, 44 px, dentro de cartão ou janela. `icon` depois das palavras, ou antes com `iconBefore` |
| `ButtonLink` | `button.tsx` | Um link para uma página do site com cara de botão |
| `ButtonAnchor` | `button.tsx` | O mesmo, para um arquivo ou outro documento (o currículo, um perfil) |
| `IconButton` | `button.tsx` | Botão redondo só com ícone, 44 px (36 px com `small`). `label` o nomeia; `pressed` o torna alternável (`aria-pressed`) |
| `InlineLink` | `link.tsx` | Link dentro do texto corrido, para uma página do site: sublinhado, no laranja da superfície (`--accent`) |
| `InlineAnchor` | `link.tsx` | Link dentro do texto para outro site: abre em outra aba e diz isso, com a seta e `newTabLabel` lido depois das palavras |
| `Chip` | `chip.tsx` | Um filtro, um tema ou uma opção, pressionado ou não, com pelo menos 40 px de altura (os temas do Rádio, os passos e a falha simulada de Como trabalho). `count` mostra quantos há atrás dele |
| `ChipGroup` | `chip.tsx` | Uma escolha entre poucas (as operações do Desempenho, as rotas do Talk+, os filtros da Trajetória): botões alternáveis num grupo nomeado, sempre um pressionado; pressionar o escolhido não muda nada |
| `Accordion` | `accordion.tsx` | Uma linha que abre: o `<details>` nativo, que abre sem JavaScript, é achado pela busca do navegador e se anuncia aberto ou fechado. Linhas com o mesmo `name` fecham umas às outras. Só a abertura anima; o `+` gira e vira `×`, ou, com `openIcon="minus"` (a Stack), vira `−` sem girar |
| `Field` | `field.tsx` | Campo de texto com rótulo visível, dica e erro ligados por `aria-describedby`; `multiline` para área de texto; `invalid` marca sem mensagem quando o erro é do formulário inteiro. Texto em 16 px, para o celular não aproximar a página |
| `Dialog` | `dialog.tsx` | A janela ([abaixo](#janela)) |
| `notify`, `copyText`, `NoticeOutlet` | `notice.tsx` | O aviso ([abaixo](#aviso)) |
| `Kicker` | `kicker.tsx` | O rótulo curto, com as listras laranja, acima do título de uma seção ou janela. É texto, nunca controle. Até 760 px, o espaçamento (0,065em) e a margem (19 px) do protótipo |
| `Icon` | `icon.tsx` | Um dos 47 ícones de `src/lib/n1/icons.ts`, 1,25em, na cor do texto, sempre `aria-hidden`: o que ele quer dizer está nas palavras ao lado ou no nome do controle |

## Janela

`Dialog` é o `<dialog>` nativo aberto com `showModal()`: a camada superior do navegador deixa a página inerte atrás dele e o mantém dentro de `.n1-root`, sem portal. Dentro de uma seção de papel, a `<dialog>` volta aos tokens escuros (`n1.css`; `tokens.test.ts` os mantém iguais aos do escuro, e a impressão também os cobre), então a janela é escura onde quer que abra. Há uma por uso (Resumo, busca, Rádio, mensagem, Playlist, demonstração ampliada, experiência da carreira, galeria), nunca uma janela única que troca de conteúdo.

- **Abre** com o painel subindo e **fecha** esmaecendo (180 ms), as duas imediatas com movimento reduzido. O `<dialog>` é só a camada; o painel dentro dele é o que aparece e anima.
- **Fecha** com `Esc`, com o botão "Fechar" (`closeLabel`), com um clique fora (uma seleção feita dentro e solta fora não conta) e com um link de dentro que leva a outro lugar; nesse caso o foco segue o link, senão volta a quem abriu.
- **Prende** o `Tab` nos dois sentidos. A página atrás não rola e não se move quando a barra de rolagem some (a calha fica reservada).
- **Nome:** o título (`title`), com o `kicker` acima. Largura máxima de 510 px, ou `width`.
- Quando o painel é mais alto que a tela, ele rola por dentro, e o foco inicial vai ao botão de fechar.
- Uma janela com endereço próprio (a experiência sobre a carreira) é estado do cliente mais `history.pushState`; o endereço aberto direto é a página.

## Aviso

O resultado de uma ação ("Copiado", "Link copiado."), no pé da tela, que some sozinho e é anunciado. Um aviso de cada vez, mostrado pela saída de cima: a da página (`<NoticeOutlet />`, uma no layout do site) ou, com uma janela aberta, a que cada `Dialog` leva, porque a janela deixa o resto da página inerte. Toda saída é uma região viva desde o início. `copyText` copia e avisa; quando o navegador recusa a cópia, o aviso mostra o próprio valor, selecionável, por mais tempo. Um aviso pode ter uma ação ("Recarregar", quando uma parte baixada ao abrir não chega).

## Imagens

`<N1Image>` (`src/components/n1/image/`) desenha uma imagem de `src/lib/n1/images.ts`: `<picture>` com AVIF e WebP em cada largura que `scripts/n1-images.ts` escreveu, `width` e `height` declarados, `loading="lazy"`. Só a arte da Abertura leva `priority` (pré-carga com `fetchpriority="high"`). As imagens são servidas de `/_next/static/media/` com hash no nome, nunca por `public/` (sem cache na CDN) nem por `next/image` (a arte é posicionada por `transform`). A lista é lida só no servidor. Cena é `alt=""`.

## Peças compostas

O que o site monta com o kit e que outras partes reusam:

- **Casca de seção** (`src/components/n1/sections/shell.tsx`): `Section`, com o id de `SECTIONS`, a superfície, os alvos vazios dos endereços antigos e o kicker e o título de `site.n1.<seção>`, e `SectionTitle`, o `h2` que recebe o foco quando um link chega à seção. A ênfase que o dicionário marca num título (`Talk*+*`) é lida por `emphasisParts` (`src/lib/n1/talk.ts`), que nunca renderiza HTML.
- **Capa e páginas internas** (`src/components/n1/pages/`): `PageCover` (`cover.tsx`: o caminho, o kicker, o único `h1`, o apoio e o que a página põe ali, ações ou números) e `Trail`, o caminho de volta, em que cada passo menos o último é link; o `not-found.tsx` que projetos, carreira e notas dividem; tudo em `page.module.css`.
- **Cartão de projeto** (`pages/projects/project-card.tsx`, com `meta.tsx` e `project-icon.tsx`): o mesmo na lista, nos destaques e na prévia do editor do backoffice. O ícone de um projeto é `PROJECT_ICONS`, pelo slug, ou o monograma.
- **Tecnologias:** o nome de uma tecnologia passa por `TechName` ou `TechList` (`src/components/tech/`): o logo, de um sprite só, na cor do texto, antes do nome. No papel e no escuro, a cor é a do texto em volta.
