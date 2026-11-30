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
- **A tag entra no trilho ao sair da seção.** `reach` passa a achar as seções antes da lida; enquanto a seção é lida, a tag fica nela (`data-tag="here"`), e o fim da página acha a última. Na `rebrand-03-home` a tag entrava no trilho ao entrar na seção, porque não havia voo. Isso muda o cenário "Rolar de volta" de `site-rail`: chegar à quarta seção e voltar ao topo deixa três no trilho, não quatro. O delta de `site-rail` nesta change descreve o comportamento novo, que é proposta (abaixo); `src/components/site/rail.test.tsx` e `scripts/e2e-home.mjs` mudaram junto.
- **Linha-guia e anel só com a forma no lugar**: raso, cotovelo e subida a 45° até a borda da tag (`guide`); na passagem para a seção seguinte a linha se apaga, e nada atravessa o texto.
- **Linhas dos números só na abertura**: saem da projeção enquanto a abertura é lida (`railNow().current === null`) e, fora dela, do lugar da lente, que já saiu da tela. A primeira versão usava "nenhuma tag numa seção" (`!here`), que também vale com todas as seções descobertas: de volta à página, as linhas saíam da forma de outra seção e cruzavam o texto dela (achado ao ampliar a verificação de contraste, R04-1).
- **Montagem e decodificação**: os traços da moldura se desenham um a um (`pathLength` e `stroke-dashoffset`), depois o preenchimento; o texto continua no lugar, para quem lê a página, e um `span` `aria-hidden` mostra os glifos por cima até chegar a ele.
- **Voo**: um clone `aria-hidden` da tag, por `transform`, num arco que não passa por trás do topo; se a tag já tinha saído da tela, ele entra pela borda por onde ela saiu. O item do trilho espera (`data-landing`), e ao pousar pisca duas vezes (`data-landed`); abaixo de 1180 px o destino é a marca da seção no menu da base. Seções puladas só piscam. Nada disso move o foco.
- **Carga**: `Stage` (no pacote da home) decide; depois do `load` e com a página ociosa (`requestIdleCallback`), baixa `runtime.ts` (linha-guia, tags, estilhaços), que só baixa o motor (`projection.ts`, `forms`, `continents`, `renderer`) sem movimento reduzido e sem economia de dados. As marcas `projection:load` e `projection:live` aparecem no painel de desempenho.
- **Aparelho**: 6.800 pontos no desktop e 3.200 abaixo de 980 px ou com ponteiro grosso; densidade de pixels limitada a 2 (1,5 no celular). Se a mediana dos 40 primeiros quadros à vista passa de 50 ms, volta a imagem fixa. Com a aba oculta nada é desenhado.
- **Contexto gráfico**: a primeira perda para e reconstrói quando o contexto volta; a segunda devolve as imagens fixas, sem erro.
- **Estilhaços e HUD**: dois estilhaços em cada forma, um pouco fora do ritmo da rolagem; um anel tracejado em volta da forma lida; cantos do HUD na base da janela, o esquerdo sob o trilho e o direito na margem. Tudo `aria-hidden` e sem ponteiro.

### Propostas, a revisar no QA final de Marco

- **Números da abertura ao lado da lente.** `docs/design/site.md` pede "três números ligados à projeção por linhas-guia"; embaixo da lente as linhas cruzavam o texto. A partir de 1180 px eles ficam ao lado dela, um sobre o outro, cada um com a sua linha; abaixo disso, como estavam, sem linha.
- **HUD contido**: o anel só a partir de 980 px e os cantos só a partir de 1180 px, e o canto direito curto, porque o protótipo os desenha onde o texto passa, e por baixo dele o contraste caía abaixo de 4.5:1.
- **Decisão do ponto 4.2**: fica o WebGL puro, sem Three.js; o ADR 0001 continua `accepted` como está, e o "Ponto de decisão" dele registra a proposta. A comparação com o protótipo em movimento é de Marco; se ele preferir o Three.js, isso vira uma rodada nova, com o orçamento de `site-seo-performance` revisto nela.
- **A descoberta ao sair da seção** (delta de `site-rail`): uma seção entra no trilho quando o visitante a deixa para trás, rumo à seguinte, ou chega ao fim da página; enquanto ela é lida, a tag fica nela, que é onde a linha-guia a liga à projeção e de onde ela voa. O cenário "Rolar de volta" passa a dizer que chegar à quarta seção e voltar ao topo deixa as três que ficaram para trás, e não a quarta. É reversível e não perde dado (a descoberta vive no `sessionStorage` da aba): se Marco preferir a regra antiga, a tag entra no trilho ao entrar na seção e o voo começa ali.

## Resultados (2026-11-30, `next start` local, sem `DATABASE_URL`)

Lighthouse 12.8.2 mobile, mediana de 3 execuções, Chrome 158 headless; "JS próprio" é o gzip -6 dos scripts que a home baixa, fora `rootMainFiles` e `polyfillFiles` do `build-manifest.json`, medido com a projeção no ar.

| | nota (simulate) | LCP (simulate) | nota (devtools) | LCP (devtools) | TBT (devtools) | CLS | JS próprio |
|---|---|---|---|---|---|---|---|
| antes (`feat/rebranding @ b53f9b5`) | 92 | 3,31 s* | 98 | 1,63 s | 105 ms | 0 | 33,4 kB |
| depois (com a `rebrand-05` trazida da base) | 91 | 3,46 s* | 98 | 1,64 s | 133 ms | 0 | 46,8 kB |
| depois, movimento reduzido | | | | | | | 38,6 kB |

\* o modelo Lantern contra `localhost` infla o LCP por construção (`site-seo-performance`, "Medição local da home"); a nota simulada da base já estava abaixo de 95 antes desta change (92), e esta change a deixa em 91. O LCP é o texto de apoio da abertura nos dois casos.

- **Nota simulada abaixo de 95 em `localhost`**: o cenário "Auditoria local antes do merge" de `site-seo-performance` pede 95 nos dois modos, e a base já não chegava lá. Não segura o merge desta change, que vai para `feat/rebranding`: a auditoria que vale é a de produção, "Core Web Vitals da home", que é da `rebrand-12-cutover` (3.1 e 5.3, Lighthouse no celular e o de produção).

- O motor custa 8,1 kB e o laço da página 4,3 kB, os dois baixados depois do `load`; a decisão, no pacote da home, menos de 1 kB.
- Trace (painel de desempenho, por CDP): no desktop, texto pintado em 97 ms, `load` em 116 ms, `projection:load` em 181 ms e `projection:live` em 237 ms, sem tarefa longa. Em 390 px com a CPU 4× mais lenta: 168, 371, 696 e 873 ms; três tarefas de 58 a 76 ms (o código chegando e as duas primeiras formas), todas depois do texto.
- Rolagem contínua da home com a projeção no ar: acima de 45 quadros por segundo (`projeção:quadros`).
- INP não é medido no laboratório; fica para a medição no celular (4.1), junto com os números de campo.
- Rolagem contínua com a projeção no ar (`projeção:quadros`, Chrome headless com GPU): 58,1 quadros por segundo em 1440 px e 58,6 em 390 px.

### O que cada verificação distingue (revisão, 2026-11-30)

Cada caso abaixo foi rodado também contra um build com o defeito plantado, e falhou:

- **Carga (2.3)**, `projeção:espera o load e a página ociosa`: uma imagem segurada faz a página hidratar antes do `load`, e depois dele a página fica 1,5 s ocupada em tarefas seguidas. Hidratada e sem `load`, nada carrega; `projection:load` vem depois do `load` e do fim da ocupação. Falha com `start()` já na hidratação e com `start()` no `load`, sem esperar a página ociosa; `projeção:carga tardia` sozinho passava nos dois.
- **Formas (3.1)**, `projeção:formas`: o centro dos pixels que o canvas acende cai no lugar que a seção declara, descendo e subindo, e de sobre mim para experiências e para os casos muda de lado a partir de 980 px (medido em 1440 px: 1163, 565 e 1150; abaixo de 980 px o lugar é o mesmo, no meio). Falha com a forma presa a um lugar só.
- **Contraste (3.3)**, `projeção:contraste *`: além da parada em cada seção e do meio da passagem, 15% de seção antes de cada uma e 30% antes de "O que resolvo", nos três temas, em 1440 e 390 px. Falha sem as zonas de leitura (`setZones([])`), nos três temas e nas duas larguras. Foi essa ampliação que achou as linhas dos números saindo da forma de outra seção (acima).
- **Fim da página (3.2)**, `projeção:tag e linha-guia`: o trilho, a lista do menu da base e as marcas do botão dele têm as oito seções descobertas, contato incluído. Falha quando o fim da página não acha a última; a contagem antiga (8 ou mais `li` descobertos) passava, porque trilho e menu da base estão no DOM em qualquer largura.

### Comparação com as capturas (4.2)

Capturas da change nos mesmos lugares de `docs/design/screens` (abertura, tag e linha-guia, voo da tag e trilho completo no `dusk`, "O que resolvo" no claro, experiências no `dracula`, abertura e sobre mim no celular), lado a lado com elas:

- **Iguais**: a forma de cada seção e a troca pela rolagem, a linha-guia (raso, cotovelo, subida) com a mira no ponto da forma, a tag que se monta e decodifica, o voo em arco até o trilho, o anel do HUD, os estilhaços, os cantos da janela, o degradê do `--beam-2` ao `--beam` e a mistura normal no claro.
- **Diferentes, de propósito**: a lente da abertura não passa por trás do título e os três números ficam ao lado dela (proposta acima); o globo não gira, para as rotas da imagem fixa caírem na terra; o voo não deixa rastro pontilhado; o HUD não passa sob o texto.
- Nada disso pede Three.js: a proposta é ficar com o WebGL puro. Falta a comparação com o protótipo em movimento, que é de Marco.

## Risks / Trade-offs

- [Não igualar a referência visual] → Ponto de decisão 4.2; volta a Three.js prevista no ADR.
- [Celular fraco] → Menos pontos e queda para a imagem estática quando os primeiros quadros forem lentos.
- [Perda de contexto gráfico] → Recuperar uma vez; na segunda, alternativa estática.

## Open Questions

- Qual aparelho intermediário será a referência da medição; não muda a abordagem. A medição no aparelho está adiada para o QA final de Marco.
