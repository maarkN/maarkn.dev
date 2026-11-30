## Context

Ver proposal.md, ADR 0001 e `docs/design/projecao.md`. Na referência visual, Three.js serve só para pontos, um grupo e uma câmera: cerca de 141 kB para um programa de sombreamento.

## Goals / Non-Goals

**Goals:** igualar a referência visual dentro do orçamento; degradar sem perder função.

**Non-Goals:** motor 3D genérico; sombras, luzes ou modelos.

## Decisions

- **WebGL puro com um programa**, atributos de origem e destino por ponto e mistura no sombreador. As formas são calculadas sob demanda e guardadas.
- **Um laço de quadros** para projeção, linha-guia, tags e parallax, lendo os marcadores só da seção atual e das vizinhas.
- **Movimento da tag por `transform`, parada em pixel inteiro** (`docs/design/moldura.md`).
- **Alternativa estática gerada do mesmo código**, em tempo de construção, para não divergir.
- **Sem dependência de movimento:** curvas próprias, poucas linhas.

### Como ficou

- **Formas e imagem fixa vêm das mesmas linhas.** `src/lib/projection/forms.ts` descreve cada forma como linhas (que a imagem fixa desenha e os pontos percorrem) e nuvens (só pontos). `src/lib/site/shapes.ts` desenha a imagem fixa a partir delas, no servidor; a saída ficou idêntica, byte a byte, à da `rebrand-03-home`. `formPoints(forma, n)` é pura e determinística, devolve exatamente `n` pontos e os embaralha, para a troca de forma mover cada ponto para qualquer lugar da seguinte.
- **Globo**: a projeção ortográfica é uma só (`globe.ts`), e a terra vem de contornos desenhados à mão para este site (`continents.ts`, em décimos de grau, sem dados de terceiros). O globo não gira: as rotas e os destinos da imagem fixa ficam por cima das partículas, no mesmo lugar. Goiânia e os nós da hélice são pontos de destaque (`--beam-3`).
- **Estações**: cada seção declara o lugar (`data-projection-slot`), a forma (`data-form` na imagem fixa) e as zonas de leitura (`data-reading`). Uma estação manda a partir de quando o topo dela passa de 40% da tela; a seguinte toma conta durante a meia tela antes disso, misturando forma e lugar, então subir desfaz e um salto cai na estação alcançada. "O que resolvo" tem duas: caos no começo, grade na metade. `follow` termina a mistura que leva ao destino e, quando um salto chega no meio de uma mistura que não leva a ele, copia o que está na tela e parte dali.
- **Cores**: do `--beam-2` no alto ao `--beam` embaixo, com poucos pontos em `--beam-3`; soma no escuro e mistura normal no claro (`docs/design/projecao.md`). Lidas dos tokens, e relidas quando o tema troca.
- **Zona de leitura**: até seis retângulos `[data-reading]` da seção lida e das vizinhas vão para o sombreador, e os pontos se apagam dentro deles (com 28 px de borda). O texto e a tag de cada seção são zonas.
- **A tag entra no trilho ao sair da seção.** `reach` passa a achar as seções antes da lida; enquanto a seção é lida, a tag fica nela (`data-tag="here"`), e o fim da página acha a última. Na `rebrand-03-home` a tag entrava no trilho ao entrar na seção, porque não havia voo; o requisito "Descoberta que só cresce" de `site-rail` continua valendo ("quando o visitante passa por ela"), e `scripts/e2e-home.mjs` mudou junto.
- **Linha-guia e anel só com a forma no lugar**: raso, cotovelo e subida a 45° até a borda da tag (`guide`); na passagem para a seção seguinte a linha se apaga, e nada atravessa o texto.
- **Montagem e decodificação**: os traços da moldura se desenham um a um (`pathLength` e `stroke-dashoffset`), depois o preenchimento; o texto continua no lugar, para quem lê a página, e um `span` `aria-hidden` mostra os glifos por cima até chegar a ele.
- **Voo**: um clone `aria-hidden` da tag, por `transform`, num arco que não passa por trás do topo; se a tag já tinha saído da tela, ele entra pela borda por onde ela saiu. O item do trilho espera (`data-landing`), e ao pousar pisca duas vezes (`data-landed`); abaixo de 1180 px o destino é a marca da seção no menu da base. Seções puladas só piscam. Nada disso move o foco.
- **Carga**: `Stage` (no pacote da home) decide; depois do `load` e com a página ociosa (`requestIdleCallback`), baixa `runtime.ts` (linha-guia, tags, estilhaços), que só baixa o motor (`projection.ts`, `forms`, `continents`, `renderer`) sem movimento reduzido e sem economia de dados. As marcas `projection:load` e `projection:live` aparecem no painel de desempenho.
- **Aparelho**: 6.800 pontos no desktop e 3.200 abaixo de 980 px ou com ponteiro grosso; densidade de pixels limitada a 2 (1,5 no celular). Se a mediana dos 40 primeiros quadros à vista passa de 50 ms, volta a imagem fixa. Com a aba oculta nada é desenhado.
- **Contexto gráfico**: a primeira perda para e reconstrói quando o contexto volta; a segunda devolve as imagens fixas, sem erro.
- **Estilhaços e HUD**: dois estilhaços em cada forma, um pouco fora do ritmo da rolagem; um anel tracejado em volta da forma lida; cantos do HUD na base da janela, o esquerdo sob o trilho e o direito na margem. Tudo `aria-hidden` e sem ponteiro.

### Propostas, a revisar no QA final de Marco

- **Números da abertura ao lado da lente.** `docs/design/site.md` pede "três números ligados à projeção por linhas-guia"; embaixo da lente as linhas cruzavam o texto. A partir de 1180 px eles ficam ao lado dela, um sobre o outro, cada um com a sua linha; abaixo disso, como estavam, sem linha.
- **HUD contido**: o anel só a partir de 980 px e os cantos só a partir de 1180 px, e o canto direito curto, porque o protótipo os desenha onde o texto passa, e por baixo dele o contraste caía abaixo de 4.5:1.
- **Decisão do ponto 4.2**: fica o WebGL puro, sem Three.js (ADR 0001, "Ponto de decisão"). A comparação com o protótipo em movimento é de Marco.

## Risks / Trade-offs

- [Não igualar a referência visual] → Ponto de decisão 4.2; volta a Three.js prevista no ADR.
- [Celular fraco] → Menos pontos e queda para a imagem estática quando os primeiros quadros forem lentos.
- [Perda de contexto gráfico] → Recuperar uma vez; na segunda, alternativa estática.

## Open Questions

- Qual aparelho intermediário será a referência da medição; não muda a abordagem.
