# Verificações de ponta a ponta

O que `scripts/e2e-site.mjs` precisa cobrir ao fim do rebranding. Cada change `rebrand-*` acrescenta as suas.

**Trilho e tags**
1. No início nenhuma tag está descoberta.
2. Ao entrar em "Sobre mim", a tag aparece na seção.
3. Na seção seguinte, a tag anterior foi para o trilho.
4. O lado da tag alterna.
5. Rolar para cima não desfaz.
6. No fim da página, as oito estão no trilho.
7. Depois do fim, voltar a uma seção mantém as oito.
8. Um item do trilho leva à sua seção.
9. O trilho persiste nas páginas internas.
10. "Mostrar todas" revela o trilho.
11. Com movimento reduzido, o trilho funciona sem voo.
12. Sem WebGL, a página e o trilho funcionam.

**Páginas**

13. A experiência abre em janela.
14. As setas trocam de experiência na janela.
15. `Esc` fecha a janela.
16. A busca por tecnologia filtra os projetos.
17. O detalhe do projeto abre.
18. A galeria abre ampliada.
19. Voltar à home restaura a rolagem.
20. `⌘K` abre a busca.
21. O tema troca pela busca.
22. O idioma troca.
23. A home em inglês não tem sobra de português.
24. O formulário valida.
25. O formulário confirma o envio.
26. A assistente responde.

**Backoffice**

27. Mudar o estágio no dossiê.
28. Arrastar no quadro.
29. Criar compromisso.
30. Limite de três casos na home.
31. Vaga promovida vira candidatura.

**Gerais**

32. Nenhum erro no console.
33. Rolagem contínua da home acima de 45 quadros por segundo.

**Temas**

34. O tema entra antes da primeira pintura: primeira visita, preferência salva, valor inválido e armazenamento bloqueado.
35. Trocar a paleta ou a fonte da Versão CLI não altera o tema do site.
36. A Versão CLI não baixa as fontes do site.

**Estrutura do site**

49. Marca, páginas, busca, idioma, tema, Versão CLI e contato no topo (páginas no menu da base abaixo de 1.180 px, entalhe a partir de 1.280 px), sem rolagem horizontal, nos três temas.
50. A página atual aparece como atual, também na árvore de acessibilidade.
51. Tab percorre o topo na ordem em que se vê, com o foco à vista e sem rolar a página; o skip link leva ao conteúdo; o menu da base abre, fecha com `Esc` e devolve o foco.
52. Com movimento reduzido nada anima no topo, na busca nem na troca de página.
53. Sem JavaScript, as páginas, o idioma e a Versão CLI são links que funcionam, e o que não responderia não aparece.
54. No toque, todo alvo do topo, do menu e do rodapé tem 44 px, e nenhum invade outro.
55. Todo texto do topo, do menu, da busca, do rodapé e da abertura atinge 4.5:1 contra os pixels atrás dele, e o axe não acha violação, nos três temas.
56. A busca só é baixada ao abrir; acha por tecnologia, sem acento e em maiúsculas; funciona só com o teclado; sem resultado, leva a frase à assistente fora do endereço; escolher onde já se está leva ao topo da página, ou à seção.
57. O idioma leva à página equivalente, com o filtro, vale na próxima visita e não altera a paleta nem a fonte da Versão CLI.
58. Ao trocar de página o foco vai ao título, ou à seção pedida, com uma transição por troca; uma carga não anima; sem suporte a transições tudo funciona. Um link abre a página no topo, com o título à vista, por pouco que a anterior estivesse rolada; voltar e avançar pelo navegador trazem cada uma onde estava; um link para onde já se está leva ao topo dela, ou à seção, outra vez.
59. Voltar à home restaura a rolagem pelo navegador, pela marca, pelo menu da base e pela Versão CLI.
66. `/career#<slug>` para com a experiência à vista, abaixo do topo, na carga e ao trocar de âncora.

**Versão CLI**

60. Em `/[lang]/terminal`, com endereço canônico e hreflang próprios, indexável e fora do sitemap; a home não exibe o terminal; idioma desconhecido responde 404.
61. `/[lang]?cmd=…` leva à Versão CLI com o mesmo comando; entrada inválida não executa nada.
62. Executar, navegar e voltar reconstrói a tela e o histórico.
63. Sem JavaScript, os links estão visíveis e nada os cobre.
64. axe sem violação nas paletas `soft` e `classic`.
65. Ida e volta pelo topo, pela busca e pelo rodapé chega à página em que o visitante estava; trocar de idioma lá muda o idioma da volta.

**Estrutura do backoffice** (`--admin`, com Postgres e uma conta)

67. Sem sessão, toda tela vai para o login e nada dela é entregue; a busca também.
68. O login não tem navegação; a recusa é a mesma para e-mail que existe, que não existe e depois do limite por IP.
69. O tema entra antes da primeira pintura e é o do site, nos mesmos casos da verificação 34; a paleta da Versão CLI não o altera.
70. Trocar o tema muda toda cor de todas as telas, menos as exceções escritas, com o menu ainda aberto.
71. O idioma começa pelo do site, e sem ele pelo do navegador; trocar muda textos e datas, não o endereço nem o que foi digitado, e vale nos próximos acessos. Tela não traduzida se diz em português.
72. Com o navegador em outro fuso e outro idioma, servidor e navegador escrevem o mesmo, em todas as telas; o fuso configurado muda as horas e nunca as datas sem hora.
73. Menu com nomes a partir de 1.360 px, com ícones e dica abaixo, e barra na base no celular; recolhido, continua recolhido na próxima tela, desde o que o servidor manda. A tela atual é uma só, e o que não existe é "em breve", sem link nem foco. Sem rolagem horizontal em nenhuma tela.
74. Tab percorre salto, menu, topo e tela na ordem em que se vê e passa por tudo uma vez, com o foco à vista, nos três temas. Em todas as telas, na ida e na volta, o topo e a barra do celular não cobrem o que tem foco: o que cabe entre os dois aparece inteiro. Vale em 390×844, 360×640 e no zoom de 400% de 1440×900.
75. A busca abre com `⌘K`, acha pela empresa e abre o dossiê, diz quando não acha, e `Esc` volta ao que estava. Nenhuma candidatura no HTML inicial; com um diálogo aberto, o atalho espera.
76. "Criar" e a conta por teclado; `Esc` devolve o foco.
77. Todo texto atinge 4.5:1 contra os pixels de trás, e o axe não acha violação, na estrutura e no que ela abre, nos três temas e nos dois idiomas.
78. Sem JavaScript, o menu leva às telas, dá para sair e o que não responderia não aparece. Na impressão sobra o papel. Nenhuma página do site traz texto do backoffice.

**Listas e formulários do backoffice** (`--admin`)

80. Na coluna de ações de `/admin/api-keys` todo botão está inteiro, à vista e alcançável, em 390 e 1440 px.
81. No quadro, arrastar e `←`/`→` levam a candidatura à coluna ao lado, com o foco junto, recebido uma vez e mantido quando o servidor responde, mesmo com a seta logo depois de um "Desfazer"; "Desfazer" a devolve, e depois de recarregar ela está onde começou (é o caso da verificação 28).

**Visão geral do backoffice** (`--admin --only admin:visao-geral`, em 390, 1024 e 1440 px)

91. Período e rota ficam no endereço, marcados para a vista e para o leitor de tela, e cada número é um link que leva a rota à lista que ele abre. O gráfico de envios e respostas lê cada semana pelas setas e mostra os mesmos valores numa tabela; as abas do painel ao lado trocam pelas setas. Nos três temas e nos dois idiomas: um `h1`, nenhuma seção que falhou, axe sem violação, todo texto a 4.5:1 contra os pixels de trás e sem rolagem horizontal.

**Telas do backoffice** (`rebrand-11-admin-screens`, em `scripts/smoke-admin-write.mjs` e `scripts/a11y-admin-axe.mjs`)

120. Da lista ou do quadro, o dossiê abre num painel no endereço da candidatura, com a lista por baixo, os filtros e a posição; fechar volta a ela; recarregar mostra a página, com as nove abas, a aba aberta marcada também para o leitor de tela; um endereço que não é candidatura responde 404.
121. No dossiê, cada parte vazia diz o que falta e como preencher; o texto da empresa avisa em quantas candidaturas aparece; as entrevistas são registradas, reordenadas, marcadas e remarcadas no fuso configurado e desmarcadas sem sumir, com a pendência do Google e o "enviar de novo"; o documento enviado abre, mantém os anteriores e recusa o arquivo que não é PDF ou passa de 3 MB dizendo o motivo.
122. A agenda mostra a semana dos calendários escolhidos, o dia inteiro na faixa de cima, dois compromissos simultâneos lado a lado, a hora atual e o fuso; no celular, um dia por vez, sem rolagem horizontal; a meia hora livre é alcançada pelas setas e marca; só "Entrevistas" muda, o resto só abre; desconectada, revogada ou com o Google fora do ar, ela diz o que houve e lista as entrevistas da semana (é a verificação 29, com uma conta Google conectada).
123. O editor de projeto mostra a prévia mudando enquanto se digita, igual ao que o site mostra depois de salvar, nos dois idiomas; sair com mudanças pergunta antes; o link que não é http(s) mostra o erro no campo e nada é salvo; a galeria recebe várias imagens de uma vez, recusa a que não é imagem ou passa de 8 MB dizendo o motivo, e ordena, legenda e remove.
124. A lista de projetos escolhe e ordena até três casos e recusa o quarto e o caso sem texto (é a verificação 30); a revisão de um rascunho compara por campo e idioma, diz quem propôs e quando, publica a revisão da tela com o endereço e o desfazer no aviso, recusa quando o rascunho ou o projeto mudou e refaz a comparação, e descarta para o histórico.
125. Entre as telas das candidaturas, por cliques e sem recarregar: "Quadro", na lista, abre o quadro; "Nova candidatura", na lista e no quadro, e "Criar → Candidatura" abrem o formulário; o dossiê abre no painel a partir da lista, também filtrada, e do quadro, e é a página quando se chega a ele pelo caminho do formulário de edição (`--admin --only admin:caminhos`, em 390, 1024 e 1440 px; carregar o endereço nunca mostra o que um clique mostra).

**Home** (`rebrand-03-home`, em `scripts/e2e-home.mjs`)

82. Sem JavaScript, as oito seções em ordem, com título e texto à vista; as três experiências mais recentes; as etapas do processo e os grupos de tecnologia um depois do outro; a dor abre e fecha a outra, e cada uma leva ao seu projeto; o trilho (ou o menu da base) leva à seção; o formulário, as abas e a assistente, que não responderiam, não aparecem.
83. A partir de uma página interna, um item ainda não descoberto é alcançado pelo teclado e leva à home, na seção; focá-lo o mostra; uma sessão nova começa do zero.
84. O processo avança sozinho à vista, para na primeira interação e nunca avança com movimento reduzido.
85. O formulário diz o erro no campo e leva o foco ao primeiro; na falha, o texto fica e há tentar de novo e o e-mail; o limite de uma mensagem por minuto vale também aqui.
86. A assistente só é baixada ao abrir, responde aos poucos, pode ser interrompida, diz o limite com a hora e o e-mail, oferece tentar de novo na falha e devolve o foco ao fechar.
87. `/[lang]/chat` abre a home com a assistente; `/#about`, `/#projects` e `/#contact` abrem a home na seção.
88. A experiência abre em janela sem sair da home; um destino, pelo teclado ou pelo ponteiro, traça a rota.
89. Com 420 px de altura (o navegador que encolhe a janela quando o teclado abre), nada cobre o campo do formulário que tem o foco, e o menu da base aberto cabe. O teclado de um aparelho, que por padrão só encolhe a parte visível, não se emula: confere-se no iPhone e no Android.
90. A partir de 1180 px, com as oito tags à vista e a página rolada até o fim, o trilho não cobre o conteúdo de nenhuma página do site: a home, os projetos e um projeto, a carreira e uma experiência, o resumo, o blog e um texto, os links, e os projetos também em português.

**Referência do holograma** (`--holo`, com `HOLO_REFERENCE=1 pnpm build`)

37. Cada estado responde em até 100 ms e se distingue dos outros sem a cor do traço.
38. Com movimento reduzido nada anima, e os estados continuam distinguíveis.
39. Card parado não tem transform; a tela projetada só se move com o ponteiro ou o foco.
40. Janela, abas e chave por teclado; uma janela mais alta que a tela rola pelo teclado; todo foco é visível.
41. Trocar o tema muda tudo sem recarregar e não altera a Versão CLI; duas trocas seguidas não deixam erro; trocar de idioma mantém o tema.
42. Sem JavaScript, o tema segue o sistema e os controles têm contorno.
43. Fontes atrasadas: texto legível e CLS 0 na troca.
44. Cem molduras sem tarefa longa, e nada recalculado em repouso.
45. As retas são nítidas em 1x e 2x.
46. Sem rolagem horizontal em 390 e 1.440 px, alvos de 44 px no toque e axe sem violação, nos três temas.
47. Todo holograma responde ao ponteiro, inclusive o campo com erro, e o primário selecionado se distingue do repouso.
48. Todo texto atinge 4.5:1 e todo ícone 3:1 contra os pixels que estão atrás, na página, no card com a luz e na janela, nos três temas.
79. A janela que é a página tem nome, moldura e nada que a feche; o campo que o formulário inteiro recusou tem o traço de erro e nenhuma mensagem sua.

**Carreira, resumo, notas e links** (`rebrand-06-career-and-pages`, em `scripts/e2e-pages.mjs`)

99. A carreira mostra cada experiência na linha do tempo, com empresa, cargo e período no nome da barra, e na lista, da mais recente à mais antiga, com a âncora `#<slug>`; duas no mesmo período ficam uma sobre a outra; apontar uma acende a outra; a página não rola na horizontal. A janela abre com o endereço da experiência sem tirar a lista do lugar (13), as setas e os botões trocam de experiência e param, desligados, na mais antiga (14), `Esc` fecha e devolve o foco a quem abriu, pelo mouse e pelo teclado (15), voltar fecha com a lista no mesmo lugar, avançar reabre, recarregar mostra a página com o mesmo conteúdo, e um endereço que não é experiência responde 404. Sem JavaScript, cada experiência é o link da sua página.
100. No desktop, `/[lang]/summary` mostra cargo, o que Marco procura e o CV sem rolar, com os nove fatos, cinco entregas, as três últimas experiências e os casos.
101. Copiar o resumo avisa e leva texto simples, no idioma da página, com os contatos; com a cópia bloqueada, avisa e deixa o texto inteiro selecionado.
102. O resumo impresso cabe numa folha A4, sem o topo nem os botões, em tinta preta, nos dois idiomas.
103. Sem JavaScript, a abertura da home mostra o caminho para o resumo e ele leva ao resumo no idioma da página.
104. As notas vêm da mais recente à mais antiga, com data, tempo de leitura e assuntos; a nota em outro idioma é marcada com `lang` e a lista avisa; a leitura marca o idioma do texto, o código é alcançável pelo teclado e um bloco largo rola sozinho, sem rolar a página. Uma nota que não existe responde 404 e oferece a lista.
105. Os links mostram os seis canais, cada um com 44 px de alvo, e a disponibilidade, sem fotografia, sem rolagem horizontal em 390 px.
106. axe sem violação, todo texto a 4.5:1 contra os pixels de trás e nenhuma rolagem horizontal na carreira, numa experiência, no resumo, nas notas, numa nota, nos links e na janela, nos três temas, em 390 e 1.440 px.

**Projetos** (`rebrand-05-projects`, em `scripts/e2e-projects.mjs`)

91. A lista mostra a contagem por situação, os destaques, as categorias com a quantidade (inclui "Meus") e a busca. Categoria e busca ficam no endereço, sem tirar a página do lugar nem o foco do campo; a busca acha pelo nome e pela tecnologia, sem acento e em maiúsculas; sem resultado, a lista diz isso e oferece limpar os filtros.
92. Os destaques passam sozinhos, param na pausa até serem retomados, são escolhidos pelo teclado e, com movimento reduzido, não passam sozinhos e nada anima. A escolha do visitante é lida uma vez, passando ou não; o que passa sozinho não é lido.
93. Sem JavaScript, a categoria e a busca funcionam pelos links e pelo formulário, o primeiro destaque aparece com o link, e escolher, pausar e copiar o link, que não responderiam, não aparecem.
94. Cada projeto, nos dois idiomas: um único `h1`, o caminho de volta, resumo, o que é, função, entregas, perguntas rápidas e ficha técnica, nenhum campo vazio, a metadata com o resumo e só o texto em outro idioma marcado com `lang`. Sem imagens, a projeção do ícone e nenhuma galeria.
95. Da lista, o detalhe abre no topo com o foco no título e o caminho à vista; o caminho leva à categoria. Copiar o link confirma; com a cópia bloqueada, o endereço fica selecionado para copiar à mão.
96. Um endereço que não é projeto responde 404, diz isso e oferece a lista.
97. axe sem violação, todo texto a 4.5:1 contra os pixels de trás e nenhuma rolagem horizontal, na lista, na lista vazia e no detalhe, nos três temas, em 390 e 1.440 px.
98. Com `--projects-db` (galeria de `scripts/e2e-projects-fixtures.mjs`): a imagem escolhida abre ampliada, inteira e dentro da tela; as setas percorrem as outras nos dois sentidos e dão a volta; `Esc` fecha e devolve o foco; a tela do topo abre a primeira. É a verificação 18.

**Ícones de tecnologia** (`rebrand-07-tech-icons`, em `scripts/e2e-tech.mjs`)

107. Onde uma tecnologia aparece (na home, as tecnologias, as experiências e os projetos pessoais; a lista e o detalhe de projeto; a carreira, uma experiência e a janela dela; o resumo), a que tem logo o mostra antes do nome, desenhado, no meio da primeira linha do nome; a que não tem mostra só o nome, alinhado aos outros da fileira. O logo fica fora da árvore de acessibilidade e não diz nada: cada nome é lido uma vez.
108. O logo tem a cor do texto ao lado e atinge 3:1 contra os pixels atrás dele, nos três temas, na página e na janela.
109. Nenhuma prática tem logo, nem SOLID; "PostgreSQL + pgvector" mostra o logo do PostgreSQL com o nome inteiro.
110. Nada é pedido a outra origem; os logos vêm de um sprite do próprio site, com hash no nome e cache imutável, e aparecem também sem JavaScript.

**Projeção** (`rebrand-04-projection`, em `scripts/e2e-projection.mjs`; também cobre as verificações 1 a 12 e 33, em 1440 e em 390 px)

111. A projeção só começa a carregar depois do `load` e do maior texto pintado, e com a página ociosa: hidratada antes do `load`, ela espera por ele, e depois dele espera a página ocupada se desocupar. Em rede lenta, o título e os botões da abertura aparecem antes. Desenha no máximo 6.800 pontos, e 3.200 abaixo de 980 px.
112. Cada seção tem a sua forma, descendo e subindo, desenhada no lugar que a seção declara, e a partir de 980 px a forma muda de lado de uma seção para a seguinte; "O que resolvo" começa caos e termina grade; um salto pelo trilho chega à forma da seção.
113. Ao entrar numa seção a tag aparece nela, ligada à projeção pela linha-guia (raso, cotovelo, subida); o texto decodifica só como decoração, a seção mantém o nome, e nada do que voa ou decodifica entra na árvore de acessibilidade. O foco não se move. No fim da página, o trilho e o menu da base têm as oito seções, contato incluído; e as linhas dos números da abertura só saem da projeção na abertura.
114. Com movimento reduzido nada se move e a tag entra no trilho sem voo; com economia de dados o motor nem é baixado; sem WebGL as imagens fixas ficam; em todos, o trilho funciona.
115. Perder o contexto gráfico uma vez para e volta; na segunda, a projeção some sem erro, as imagens fixas voltam e a página segue.
116. Com a aba oculta, nada é desenhado.
117. Com a projeção parada numa seção, no meio da passagem para a seguinte e chegando a cada uma, todo texto da home atinge 4.5:1 contra os pixels atrás dele, nos três temas.
118. Nada da projeção recebe o ponteiro, e rolar tocando sobre ela rola a página.
119. Com a projeção no ar, o JavaScript próprio da home soma menos de 60 kB comprimidos (lê o `.next/build-manifest.json` do checkout).

**Identidade e indexação** (`rebrand-12-cutover`, em `scripts/e2e-seo.mjs`)

126. A barra do navegador tem a cor da página em cada tema, também depois de trocar o tema pelo topo, e a da Versão CLI no endereço dela, nas duas paletas, indo e voltando pelo topo sem recarregar.
127. O título da home traz o nome e o cargo no idioma da rota; todo ícone que a página declara e todo ícone do manifest responde com uma imagem; o manifest abre em `/` e tem um ícone recortável.
128. O sitemap lista home, projetos, carreira, resumo, notas e links nos dois idiomas, com o `hreflang` de cada endereço, sem `/chat` nem a Versão CLI, e todo endereço dele responde 200; o `robots.txt` aponta o sitemap e fecha o backoffice.
129. Cada tipo de página pública, nos dois idiomas e a Versão CLI incluída, entrega ao robô no `<head>`: um endereço canônico, o próprio; `hreflang` dos dois idiomas e o padrão; nada de `noindex`; a prévia com o próprio endereço, título, idioma e imagem de 1200×630 com texto alternativo, a mesma no X; e os dados estruturados de pessoa e site do schema.org, com o cargo no idioma da rota. No navegador, um único `h1`.
130. Os endereços de antes do rebranding chegam: a raiz e os sem idioma pelo idioma do navegador, `?cmd=` na Versão CLI com o mesmo comando, `/chat` na home com a assistente, filtros dos projetos, experiências e notas, todos por redirecionamento temporário; o que não existe responde 404.

**Auditoria final** (`rebrand-12-cutover`, em `scripts/e2e-audit.mjs`)

131. axe sem violação e nenhuma rolagem horizontal em cada tipo de página pública (home, projetos, a lista vazia, um projeto, carreira, uma experiência, resumo, notas, uma nota e links), nos dois idiomas e nos três temas; a Versão CLI nas duas paletas é `cli:axe`. O backoffice é `scripts/a11y-admin-axe.mjs --theme <tema> --lang <idioma>`, nas seis combinações.

As verificações 27 (mudar o estágio no dossiê) e 31 (vaga promovida vira candidatura) estão em `scripts/smoke-admin-write.mjs`, passos 2a e 1b: escrevem no banco e conferem o que ficou.

