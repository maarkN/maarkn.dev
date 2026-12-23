# Verificações de ponta a ponta

O que `scripts/e2e-site.mjs` e os scripts que ele junta cobrem, no site N1, na Versão CLI e no backoffice. Rodam contra um `pnpm start` do próprio checkout, em 1440 × 900 e em 390 × 844; `--only <prefixo>` escolhe um grupo.

**Números.** Uma verificação guarda o número enquanto vale, porque scripts e changes arquivadas a citam. A que deixou de valer é aposentada e o número não volta (a lista está no fim). As do N1 começam em 132. O 91 aparece duas vezes desde antes do N1, uma nos projetos e outra na visão geral do backoffice; as duas valem.

## Site

**Páginas**

13. A experiência abre em janela.
14. As setas trocam de experiência na janela.
15. `Esc` fecha a janela.
16. A busca por tecnologia filtra os projetos.
17. O detalhe do projeto abre.
18. A galeria abre ampliada.
19. Voltar à home restaura a rolagem.
20. `⌘K` abre a busca.
22. O idioma troca.
23. A home em inglês não tem sobra de português.
24. O formulário de mensagem valida.
25. O formulário de mensagem confirma o envio.
26. O Rádio responde.

**Gerais**

32. Nenhum erro no console.
33. Rolagem contínua da home acima de 45 quadros por segundo.

**Topo, busca, idioma e troca de página** (spec `site-chrome`)

50. A página atual aparece como atual, também na árvore de acessibilidade; na home, a seção em leitura.
51. Tab percorre o topo na ordem em que se vê, com o foco à vista e sem rolar a página; o link de pular leva ao conteúdo; o menu do celular abre, fecha com `Esc` e devolve o foco.
52. Com movimento reduzido nada anima no topo, na busca nem na troca de página.
53. Sem JavaScript, as páginas, as seções, o idioma e a Versão CLI são links que funcionam, e o que não responderia não aparece.
56. A busca só é baixada ao abrir; acha por tecnologia, sem acento e em maiúsculas; funciona só com o teclado; sem resultado, leva a frase ao Rádio fora do endereço; escolher onde já se está leva ao topo da página, ou à seção.
57. O idioma leva à página equivalente, com o filtro, vale na próxima visita e não altera a paleta nem a fonte da Versão CLI.
58. Ao trocar de página o foco vai ao título, ou à seção pedida, com uma transição por troca; uma carga não anima; sem suporte a transições tudo funciona. Um link abre a página no topo, com o título à vista, por pouco que a anterior estivesse rolada; voltar e avançar pelo navegador trazem cada uma onde estava; um link para onde já se está leva ao topo dela, ou à seção, outra vez.
59. Voltar à home restaura a rolagem pelo navegador, pela marca, pelo menu do celular e pela Versão CLI.
66. `/career#<slug>` para com a experiência à vista, abaixo do topo, na carga e ao trocar de âncora.

**Projetos** (`scripts/e2e-projects.mjs`, `--only projects:`)

91. A lista mostra a contagem por situação, os destaques, as categorias com a quantidade (inclui "Autorais") e a busca. Categoria e busca ficam no endereço, sem tirar a página do lugar nem o foco do campo; a busca acha pelo nome e pela tecnologia, sem acento e em maiúsculas; sem resultado, a lista diz isso e oferece limpar os filtros.
92. Os destaques passam sozinhos, param na pausa até serem retomados, são escolhidos pelo teclado e, com movimento reduzido, não passam sozinhos e nada anima. A escolha do visitante é lida uma vez, passando ou não; o que passa sozinho não é lido.
93. Sem JavaScript, a categoria e a busca funcionam pelos links e pelo formulário, o primeiro destaque aparece com o link, e escolher, pausar e copiar o link, que não responderiam, não aparecem.
94. Cada projeto, nos dois idiomas: um único `h1`, o caminho de volta, resumo, o que é, função, entregas, perguntas rápidas e ficha técnica, nenhum campo vazio, a metadata com o resumo e só o texto em outro idioma marcado com `lang`. Sem imagens, o ícone numa base e nenhuma galeria.
95. Da lista, o detalhe abre no topo com o foco no título e o caminho à vista; o caminho leva à categoria. Copiar o link confirma; com a cópia bloqueada, o endereço fica selecionado para copiar à mão.
96. Um endereço que não é projeto responde 404, diz isso e oferece a lista.
97. axe sem violação, todo texto a 4.5:1 contra os pixels de trás e nenhuma rolagem horizontal, na lista, na lista vazia e no detalhe, em 390 e 1.440 px.
98. Com `--projects-db` (galeria de `scripts/e2e-projects-fixtures.mjs`): a imagem escolhida abre ampliada, inteira e dentro da tela; as setas percorrem as outras nos dois sentidos e dão a volta; `Esc` fecha e devolve o foco; a imagem do topo abre a primeira. É a verificação 18.

**Carreira, resumo, notas e links** (`scripts/e2e-pages.mjs`)

99. A carreira mostra cada experiência na linha do tempo, com empresa, cargo e período no nome da barra, e na lista, da mais recente à mais antiga, com a âncora `#<slug>`; duas no mesmo período ficam uma sobre a outra; apontar uma acende a outra; a página não rola na horizontal. A janela abre com o endereço da experiência sem tirar a lista do lugar (13), as setas e os botões trocam de experiência e param, desligados, na mais antiga (14), `Esc` fecha e devolve o foco a quem abriu, pelo mouse e pelo teclado (15), voltar fecha com a lista no mesmo lugar, avançar reabre, recarregar mostra a página com o mesmo conteúdo, e um endereço que não é experiência responde 404. Sem JavaScript, cada experiência é o link da sua página.
100. No desktop, `/[lang]/summary` mostra cargo, o que Marco procura e o currículo sem rolar, com os nove fatos, cinco entregas, as três últimas experiências e os casos.
101. Copiar o resumo avisa e leva texto simples, no idioma da página, com os contatos; com a cópia bloqueada, avisa e deixa o texto inteiro selecionado.
102. O resumo impresso cabe numa folha A4, sem o topo nem os botões, em tinta preta, nos dois idiomas.
103. Sem JavaScript, a abertura da home mostra o caminho para o resumo e ele leva ao resumo no idioma da página.
104. As notas vêm da mais recente à mais antiga, com data, tempo de leitura e assuntos; a nota em outro idioma é marcada com `lang` e a lista avisa; a leitura marca o idioma do texto, o código é alcançável pelo teclado e um bloco largo rola sozinho, sem rolar a página. Uma nota que não existe responde 404 e oferece a lista.
105. Os links mostram os seis canais, cada um com 44 px de alvo, e a disponibilidade, sem fotografia, sem rolagem horizontal em 390 px.
106. axe sem violação, todo texto a 4.5:1 contra os pixels de trás e nenhuma rolagem horizontal na carreira, numa experiência, no resumo, nas notas, numa nota, nos links e na janela, em 390 e 1.440 px.

**Ícones de tecnologia** (`scripts/e2e-tech.mjs`, `--only tech:`)

107. Onde uma tecnologia aparece (na home, a Stack e a Trajetória; a lista e o detalhe de projeto; a carreira, uma experiência e a janela dela; o resumo), a que tem logo o mostra antes do nome, desenhado, no meio da primeira linha do nome; a que não tem mostra só o nome, alinhado aos outros da fileira. O logo fica fora da árvore de acessibilidade e não diz nada: cada nome é lido uma vez.
108. O logo tem a cor do texto ao lado e atinge 3:1 contra os pixels atrás dele, no escuro e no papel, na página e na janela.
109. Nenhuma prática tem logo, nem SOLID; "PostgreSQL + pgvector" mostra o logo do PostgreSQL com o nome inteiro.
110. Nada é pedido a outra origem; os logos vêm de um sprite do próprio site, com hash no nome e cache imutável, e aparecem também sem JavaScript.

**Mensagem, Rádio e endereços antigos**

85. O formulário de mensagem diz o erro no campo e leva o foco ao primeiro; na falha, o texto fica e há tentar de novo e o e-mail; o limite de uma mensagem por minuto vale também aqui.
86. O Rádio só é baixado ao abrir, responde aos poucos, pode ser interrompido, diz o limite com a hora e o e-mail, oferece tentar de novo na falha e devolve o foco ao fechar.
87. `/[lang]/chat` abre a home com o Rádio; `/#about`, `/#projects` e `/#contact` abrem a home na seção, e `#experience`, `#cases`, `#solve`, `#process` e `#tech` na seção que os substituiu.

**Identidade e indexação** (`scripts/e2e-seo.mjs`, `--only identidade:` e `--only indexação:`)

126. A barra do navegador tem a cor da página do N1, e a da Versão CLI no endereço dela, nas duas paletas, indo e voltando pelo topo sem recarregar.
127. O título da home traz o nome e o cargo no idioma da rota; todo ícone que a página declara e todo ícone do manifest responde com uma imagem; o manifest abre em `/` e tem um ícone recortável.
128. O sitemap lista home, projetos, carreira, resumo, notas e links nos dois idiomas, com o `hreflang` de cada endereço, sem `/chat` nem a Versão CLI, e todo endereço dele responde 200; o `robots.txt` aponta o sitemap e fecha o backoffice.
129. Cada tipo de página pública, nos dois idiomas e a Versão CLI incluída, entrega ao robô no `<head>`: um endereço canônico, o próprio; `hreflang` dos dois idiomas e o padrão; nada de `noindex`; a prévia com o próprio endereço, título, idioma e imagem de 1200×630 com texto alternativo, a mesma no X; e os dados estruturados de pessoa e site do schema.org, com o cargo no idioma da rota. No navegador, um único `h1`.
130. Os endereços de antes do rebranding chegam: a raiz e os sem idioma pelo idioma do navegador, `?cmd=` na Versão CLI com o mesmo comando, `/chat` na home com o Rádio, filtros dos projetos, experiências e notas, todos por redirecionamento temporário; o que não existe responde 404.

**Auditoria** (`scripts/e2e-audit.mjs`, `--only auditoria:`)

131. axe sem violação e nenhuma rolagem horizontal em cada tipo de página pública (home, projetos, a lista vazia, um projeto, carreira, uma experiência, resumo, notas, uma nota e links), nos dois idiomas; a Versão CLI nas duas paletas é `cli:axe`. O backoffice é `scripts/a11y-admin-axe.mjs --theme <tema> --lang <idioma>`, nas seis combinações.

## N1

**Home, movimento e chrome** (`scripts/e2e-n1.mjs`, `--only n1:`)

132. O JavaScript próprio da home, com o motor e as seções, soma menos de 60 kB comprimidos (lê o `.next/build-manifest.json` do checkout); busca, Rádio, som, Resumo e demonstrações não estão nele.
133. O motor de som não é baixado na carga, só no clique que liga o som.
134. Com a home parada por 5 s depois da carga, nenhum quadro é pedido e o layout e o estilo não são recalculados.
135. Cada página do site pré-carrega só Anton e Space Grotesk, baixa a Cascadia Code uma vez, sem pré-carga, e nenhuma pede Hubot Sans, Mona Sans ou DaddyTimeMono; a Versão CLI pré-carrega e baixa só a Cascadia Code.
136. O botão do Rádio pulsa depois da carga, e não pulsa com movimento reduzido, pelo sistema ou pelo botão do rodapé; rolar troca o botão com o nome pelo círculo e volta, sem deslocar a página.
137. Impressa antes de rolar, a página mostra todo bloco que esperava a rolagem para aparecer.
138. A troca de página passa numa transição, com o topo e o botão do Rádio parados, em menos de 300 ms.
162. Carregada, um link para uma seção rola suave até ela; recarregada no meio da página ou aberta numa seção, chega de uma vez; com movimento reduzido, nada rola suave (`n1:rolagem`).
166. De volta de um projeto pelo botão do navegador, a lista volta à posição de uma vez, sem deslizar, e nada dela entra de novo (`n1:rolagem`).
163. Em 390 px, o rótulo de cada seção tem o espaçamento e a margem do protótipo, a área aberta da Stack mostra um menos, e a janela aberta de uma seção de papel tem as cores da superfície escura (`n1:kit no celular`).
169. Sem o Anton e a Space Grotesk, o nome da Abertura é desenhado pela substituta do Anton, cabe na caixa e na tela, com as linhas e a largura que tem no Anton, sem deslocar nada (`n1:fontes substitutas`).
170. Com as duas fontes atrasadas 1,5 s, o nome e o texto de apoio da Abertura esperam por elas, invisíveis; com 4 s, aparecem nas substitutas até 3,7 s e trocam para as fontes quando elas chegam; o nome nunca é cortado e o CLS fica em até 0,001 (`n1:fontes atrasadas`).
171. Nas páginas internas, de 320 a 430 px e nos dois idiomas, com as fontes atrasadas 1,5 s, nada se desloca quando elas chegam; quando o texto de apoio da capa quebra em outro número de linhas na substituta, só o que vem abaixo dele se move, na vertical e pela diferença de altura, o que a spec aceita só para ele (D30 da `n1-redesign`; `n1:fontes atrasadas nas páginas`).
172. Numa carga, nenhuma folha segura a primeira pintura: o CSS vai em `<style>` no HTML, no site, na Versão CLI e no backoffice; depois de uma navegação pelo roteador, todo arquivo de CSS da página está no documento, e a página se vê como na carga (`n1:css em linha`).
178. A garagem e Como trabalho mostram a passagem com a mesma linha: 2 px, a trilha `--line` e o enchimento `--accent-2` da superfície de cada uma, enchendo da esquerda, sem transição enquanto a rolagem conduz; cheia no passo que passou, em parte no atual e vazia no seguinte; depois da escolha do visitante, só a linha escolhida fica cheia, com a mesma transição curta nas duas, em 1440 e 390 px (`n1:linha da passagem`).

**Corrida: Abertura, Engenharia e Desempenho** (`scripts/e2e-n1-race.mjs`, `--only n1:corrida:`)

139. A largada acontece na carga com a página no topo e em "Repetir largada"; aberta já rolada ou por âncora, não há largada e a arte aparece no quadro da posição quando a rolagem para.
140. A arte fica fixada pelas três seções, o carro sai nítido em cada largura, tocar sobre ele rola a página, e as linhas de ar param depois de 6 s sem entrada.
141. O velocímetro fica no lugar; o túnel de vento responde ao teclado; o Desempenho troca de operação e mostra antes e depois.
142. Com movimento reduzido, sem JavaScript ou sem os scripts das cenas, as três seções ficam legíveis, sem largada e sem nada escondido.
143. Nenhum deslocamento de layout na carga, na largada nem na rolagem, em 390 e 1440 px.
164. Com os scripts bloqueados, em 390 e 1440 px, o carro está na primeira pintura, na pose de saída e opaco, e o LCP é uma imagem da cena pintada logo depois de chegar (o carro em 390 px); 5 s depois, a largada acontece sozinha e o carro para na pista (`n1:corrida:carro na primeira pintura`).
165. A largada parte da pose do HTML do servidor e chega ao repouso sem salto (`n1:corrida:largada da pose do servidor`).

**Projetos e telefone** (`scripts/e2e-n1-garage.mjs`, `--only garagem:`)

144. Nenhuma demonstração é baixada na carga; cada app abre e fecha no telefone, no idioma do produto, e devolve o foco ao ícone sem pôr foco num clique.
145. "Ampliar" leva o app, no mesmo estado, para a janela, também em 390 px; o rótulo cabe em 320 px.
146. Com movimento reduzido, nem diagonal nem inclinação; axe sem violação.
173. Pela rolagem, a garagem fica presa e o telefone abre Remote Harness, Dermagenix e DoctorX, um depois do outro, com o item da lista, o caso (a partir de 1031 px) e a linha de cada app acompanhando; subindo, cada posição mostra o mesmo quadro que descendo, até a tela inicial; nada é dito, o foco fica onde estava, a página não rola sozinha, a altura da seção não muda e nada na tela se desloca quando o app, a lista e o caso trocam; a lista e o telefone ficam inteiros na tela em 1440 × 900, 1440 × 700, 900 × 900 e 390 × 844, e a roda ou o dedo sobre o telefone rolam a página. Com movimento reduzido, nada fica preso, nenhum app abre sozinho e não há linha (`garagem:pela rolagem` nos quatro tamanhos e `garagem:movimento reduzido`).
174. O primeiro clique, toque, tecla ou foco do visitante na lista, no telefone, no caso ou nos links abaixo deles encerra a passagem até a recarga: o app escolhido fica e é dito, com a linha dele cheia, e a garagem solta onde a página está, sem trecho preso sobrando; o foco que entra na lista encerra a passagem sem dizer nada (`garagem:o toque encerra a rolagem`).
175. "Ver todos os projetos (N)" | "Show all projects (N)" fica abaixo da lista e acima de "Explorar a API do Talk+" e leva à lista de projetos no idioma da página, com o número dela, também sem JavaScript e em 390 px (`garagem:todos os projetos`).

**Talk+** (`scripts/e2e-n1-talk.mjs`, `--only n1-talk:`)

147. A documentação filtra as rotas pelos grupos, executa o exemplo com a resposta simulada e copia o JSON, pelo teclado também; o aviso de rotas ilustrativas fica à vista.
148. A introdução fica fixada onde há altura; a documentação se desdobra e o sinal liga o telefone a ela a partir de 1031 px; com movimento reduzido, a documentação está reta e sem sinal.
149. As âncoras abaixo do Talk+ param no lugar certo em 1440 e 390 px; sem JavaScript, a seção fica inteira e legível.

**Como trabalho e Stack** (`scripts/e2e-n1-flight.mjs`, `--only voo:` e `--only stack:`)

176. A rolagem leva o voo, preso, pelas quatro cenas, Processo, Agentes, Liderança e Resiliência, cada uma com a sua imagem (o mergulho no cockpit e a íris da cabine, o interfone, os passageiros), e a linha de cada passo fica cheia nas cenas que passaram, em parte na atual e vazia nas seguintes; subindo, o caminho se desfaz até Processo, com o mesmo quadro em cada posição, e nada é anunciado; a escolha do visitante, pelos passos ou pelas setas, para a coreografia e deixa cheia só a linha escolhida; "Simular falha" e "Restaurar serviço" mostram a réplica assumindo (`voo:rolagem`, `voo:escolha`, `voo:falha simulada`, em 1440 e 390 px).
151. Com movimento reduzido e sem JavaScript, o voo não fixa e cada cena é lida pelos passos; no celular, também em telas baixas.
152. As áreas da Stack são legíveis sem JavaScript e impressas antes da rolagem; o túnel de vento desenha no máximo 30 quadros por segundo, só na tela e com a aba visível.

**Trajetória, Sobre mim e Contato** (`scripts/e2e-n1-career.mjs`, `--only n1-career:`)

153. Os filtros da Trajetória respondem ao teclado, e a lista mostra três itens e cresce em "Ver todas"; a mensagem e a Playlist abrem em janela, prendem o foco e o devolvem ao fechar.
154. Com movimento reduzido e sem JavaScript, a linha da Trajetória está cheia, a foto inteira e sem capacete e o hangar parado; em 390 px, todo alvo das três seções tem 44 px.
177. Em Sobre mim, o capacete fica parado sobre a foto até o retrato estar inteiro na tela, e só então a rolagem o tira, com o retrato inteiro na tela até o capacete sumir; subindo, ele volta pelo mesmo caminho, com o mesmo quadro em cada posição; com movimento reduzido e sem JavaScript, nada fica preso e a foto está inteira, sem capacete (`n1-career:capacete` em 1440 × 900, 1440 × 700, 900 × 900 e 390 × 844, `n1-career:movimento reduzido` e `n1-career:sem JavaScript`).

**Rádio** (`scripts/e2e-n1-radio.mjs`, `--only n1-rádio:`)

155. O Rádio não é baixado na carga; abre pelo botão, por `/[lang]/chat` e pela busca, nos dois idiomas, com a frase já enviada.
156. Funciona só pelo teclado; "Ver seção" leva à seção da home, também a partir de outra página, pelo mouse e pelo `Enter`; com movimento reduzido nada anima; sem rede, o Rádio não abre e o aviso diz por quê, e com a rede de volta o clique seguinte abre; no celular, a janela assenta no pé da tela, inteira, com o campo à vista.
168. No celular, numa página interna, o botão do Rádio fica no topo desde a carga e não cobre nada da página (`n1-rádio:celular`).

**Páginas internas** (`scripts/e2e-n1-pages.mjs`, `--only n1-páginas:`)

157. Nenhuma página pública traz holograma nem os tokens dos três temas; cada uma tem um `h1`; o não encontrado diz onde procurar.
167. Um endereço que não é página do idioma (`/pt-BR/nao-existe`) responde 404 com o topo, o título e o caminho para o início, no idioma do endereço (`n1-páginas:não encontrado`).
158. A janela da carreira e os destaques dos projetos respeitam o movimento reduzido, pelo sistema e pela escolha do rodapé, nos dois sentidos.
159. O resumo impresso cabe numa folha.

**Topo e toque** (`scripts/e2e-chrome.mjs`, `--only topo:` e `--only busca:aparência`)

160. No celular, nenhum alvo do topo é menor que 24 × 24 px e nada transborda na horizontal; nas seções e nas janelas, os controles têm 44 px.
161. Todo texto do topo, do menu, da busca, do rodapé e das janelas atinge 4.5:1 contra os pixels atrás dele, no topo transparente e no sólido, e o foco atinge 3:1 no escuro e no papel.

## Versão CLI

35. Trocar a paleta ou a fonte da Versão CLI não altera o site nem o tema do backoffice.
36. A Versão CLI não baixa as fontes do site.
60. Em `/[lang]/terminal`, com endereço canônico e hreflang próprios, indexável e fora do sitemap; a home não exibe o terminal; idioma desconhecido responde 404.
61. `/[lang]?cmd=…` leva à Versão CLI com o mesmo comando; entrada inválida não executa nada.
62. Executar, navegar e voltar reconstrói a tela e o histórico.
63. Sem JavaScript, os links estão visíveis e nada os cobre.
64. axe sem violação nas paletas `soft` e `classic`.
65. Ida e volta pelo topo, pela busca e pelo rodapé chega à página em que o visitante estava; trocar de idioma lá muda o idioma da volta.

## Backoffice

**Fluxos** (`scripts/smoke-admin-write.mjs` e `--admin`)

27. Mudar o estágio no dossiê.
28. Arrastar no quadro.
29. Criar compromisso.
30. Limite de três casos de sucesso.
31. Vaga promovida vira candidatura.

As verificações 27 e 31 estão em `scripts/smoke-admin-write.mjs`, passos 2a e 1b: escrevem no banco e conferem o que ficou.

**Estrutura** (`--admin`, com Postgres e uma conta)

67. Sem sessão, toda tela vai para o login e nada dela é entregue; a busca também.
68. O login não tem navegação; a recusa é a mesma para e-mail que existe, que não existe e depois do limite por IP.
69. O tema entra antes da primeira pintura: primeira visita, preferência salva, valor inválido e armazenamento bloqueado; a paleta da Versão CLI não o altera.
70. Trocar o tema muda toda cor de todas as telas, menos as exceções escritas, com o menu ainda aberto.
71. O idioma começa pelo do site, e sem ele pelo do navegador; trocar muda textos e datas, não o endereço nem o que foi digitado, e vale nos próximos acessos. Tela não traduzida se diz em português.
72. Com o navegador em outro fuso e outro idioma, servidor e navegador escrevem o mesmo, em todas as telas; o fuso configurado muda as horas e nunca as datas sem hora.
73. Menu com nomes a partir de 1.360 px, com ícones e dica abaixo, e barra na base no celular; recolhido, continua recolhido na próxima tela, desde o que o servidor manda. A tela atual é uma só, e o que não existe é "em breve", sem link nem foco. Sem rolagem horizontal em nenhuma tela.
74. Tab percorre salto, menu, topo e tela na ordem em que se vê e passa por tudo uma vez, com o foco à vista, nos três temas. Em todas as telas, na ida e na volta, o topo e a barra do celular não cobrem o que tem foco: o que cabe entre os dois aparece inteiro. Vale em 390×844, 360×640 e no zoom de 400% de 1440×900.
75. A busca abre com `⌘K`, acha pela empresa e abre o dossiê, diz quando não acha, e `Esc` volta ao que estava. Nenhuma candidatura no HTML inicial; com um diálogo aberto, o atalho espera.
76. "Criar" e a conta por teclado; `Esc` devolve o foco.
77. Todo texto atinge 4.5:1 contra os pixels de trás, e o axe não acha violação, na estrutura e no que ela abre, nos três temas e nos dois idiomas.
78. Sem JavaScript, o menu leva às telas, dá para sair e o que não responderia não aparece. Na impressão sobra o papel. Nenhuma página do site traz texto do backoffice.

**Listas e formulários** (`--admin`)

80. Na coluna de ações de `/admin/api-keys` todo botão está inteiro, à vista e alcançável, em 390 e 1440 px.
81. No quadro, arrastar e `←`/`→` levam a candidatura à coluna ao lado, com o foco junto, recebido uma vez e mantido quando o servidor responde, mesmo com a seta logo depois de um "Desfazer"; "Desfazer" a devolve, e depois de recarregar ela está onde começou (é o caso da verificação 28).

**Visão geral** (`--admin --only admin:visao-geral`, em 390, 1024 e 1440 px)

91. Período e rota ficam no endereço, marcados para a vista e para o leitor de tela, e cada número é um link que leva a rota à lista que ele abre. O gráfico de envios e respostas lê cada semana pelas setas e mostra os mesmos valores numa tabela; as abas do painel ao lado trocam pelas setas. Nos três temas e nos dois idiomas: um `h1`, nenhuma seção que falhou, axe sem violação, todo texto a 4.5:1 contra os pixels de trás e sem rolagem horizontal.

**Telas** (`scripts/smoke-admin-write.mjs` e `scripts/a11y-admin-axe.mjs`)

120. Da lista ou do quadro, o dossiê abre num painel no endereço da candidatura, com a lista por baixo, os filtros e a posição; fechar volta a ela; recarregar mostra a página, com as nove abas, a aba aberta marcada também para o leitor de tela; um endereço que não é candidatura responde 404.
121. No dossiê, cada parte vazia diz o que falta e como preencher; o texto da empresa avisa em quantas candidaturas aparece; as entrevistas são registradas, reordenadas, marcadas e remarcadas no fuso configurado e desmarcadas sem sumir, com a pendência do Google e o "enviar de novo"; o documento enviado abre, mantém os anteriores e recusa o arquivo que não é PDF ou passa de 3 MB dizendo o motivo.
122. A agenda mostra a semana dos calendários escolhidos, o dia inteiro na faixa de cima, dois compromissos simultâneos lado a lado, a hora atual e o fuso; no celular, um dia por vez, sem rolagem horizontal; a meia hora livre é alcançada pelas setas e marca; só "Entrevistas" muda, o resto só abre; desconectada, revogada ou com o Google fora do ar, ela diz o que houve e lista as entrevistas da semana (é a verificação 29, com uma conta Google conectada).
123. O editor de projeto mostra a prévia, desenhada pelas peças do N1, mudando enquanto se digita, igual ao que o site mostra depois de salvar, nos dois idiomas; sair com mudanças pergunta antes; o link que não é http(s) mostra o erro no campo e nada é salvo; a galeria recebe várias imagens de uma vez, recusa a que não é imagem ou passa de 8 MB dizendo o motivo, e ordena, legenda e remove.
124. A lista de projetos escolhe e ordena até três casos e recusa o quarto e o caso sem texto (é a verificação 30); a revisão de um rascunho compara por campo e idioma, diz quem propôs e quando, publica a revisão da tela com o endereço e o desfazer no aviso, recusa quando o rascunho ou o projeto mudou e refaz a comparação, e descarta para o histórico.
125. Entre as telas das candidaturas, por cliques e sem recarregar: "Quadro", na lista, abre o quadro; "Nova candidatura", na lista e no quadro, e "Criar → Candidatura" abrem o formulário; o dossiê abre no painel a partir da lista, também filtrada, e do quadro, e é a página quando se chega a ele pelo caminho do formulário de edição (`--admin --only admin:caminhos`, em 390, 1024 e 1440 px; carregar o endereço nunca mostra o que um clique mostra).

**Referência do holograma** (`--holo`, com `HOLO_REFERENCE=1 pnpm build`)

37. Cada estado responde em até 100 ms e se distingue dos outros sem a cor do traço.
38. Com movimento reduzido nada anima, e os estados continuam distinguíveis.
40. Janela e abas por teclado; uma janela mais alta que a tela rola pelo teclado; todo foco é visível.
41. Trocar o tema muda tudo sem recarregar e não altera a Versão CLI; duas trocas seguidas não deixam erro; trocar de idioma mantém o tema.
42. Sem JavaScript, o tema segue o sistema e os controles têm contorno.
43. Fontes atrasadas: texto legível e CLS 0 na troca.
44. Cem molduras sem tarefa longa, e nada recalculado em repouso.
45. As retas são nítidas em 1x e 2x.
46. Sem rolagem horizontal em 390 e 1.440 px, alvos de 44 px no toque e axe sem violação, nos três temas.
47. Todo holograma responde ao ponteiro, inclusive o campo com erro, e o primário selecionado se distingue do repouso.
48. Todo texto atinge 4.5:1 e todo ícone 3:1 contra os pixels que estão atrás, na página e na janela, nos três temas.
79. A janela que é a página tem nome, moldura e nada que a feche; o campo que o formulário inteiro recusou tem o traço de erro e nenhuma mensagem sua.

## Aposentadas

Não valem mais e o número não volta:

- **1 a 12** (trilho e tags da home de oito seções) e **111 a 119** (a projeção em partículas, ADR 0001): o N1 não tem trilho, tag de seção nem projeção. O que ficou delas (a aba oculta, o que não recebe o ponteiro, o orçamento de 60 kB) está em 132 a 143 e em [movimento.md](./movimento.md).
- **21** (o tema troca pela busca), **34** (o tema do site antes da primeira pintura) e **49** (o topo com tema e entalhe): o site tem um visual só; o tema antes da primeira pintura, no backoffice, é a 69.
- **39** (cartão parado e tela projetada): o cartão e a tela do holograma saíram com a home antiga.
- **54** (44 px em todo alvo do topo) e **55** (contraste do topo nos três temas): substituídas por 160 e 161.
- **150** (a rolagem leva o voo só da primeira cena à segunda): a rolagem passa pelas quatro cenas (D33 da `n1-redesign`); substituída por 176.
- **82 a 84** e **88 a 90** (a home de oito seções: processo, dores, destinos, menu da base, trilho): a home é outra; o que dela continua é 85, 86 e 87.
