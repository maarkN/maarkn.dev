# Spec Delta

## Purpose

Define como o site se move (cenas guiadas pela rolagem, revelações, troca de página e som) sem custar leitura, acessibilidade ou desempenho, e como o visitante reduz o movimento.

## ADDED Requirements

### Requirement: Movimento sob demanda
O movimento do site SHALL desenhar um quadro só quando algo pede: a rolagem, uma mudança de tamanho da tela, a volta à aba, o ponteiro sobre a abertura ou uma ação do visitante. Com a página parada ou a aba oculta, as cenas MUST NOT desenhar, e uma animação contínua SHALL rodar só enquanto está visível na tela.

#### Scenario: Página parada
- **WHEN** o visitante para de rolar e não interage
- **THEN** as cenas param de desenhar assim que assentam

#### Scenario: Aba oculta
- **WHEN** o visitante troca de aba e volta depois de rolar em outro lugar
- **THEN** nada foi desenhado enquanto a aba estava oculta, e ao voltar a cena aparece no estado da posição atual, sem pular

#### Scenario: Fora da tela
- **WHEN** uma animação contínua, como a luz traseira do carro, sai da tela ou fica invisível
- **THEN** ela para até voltar a aparecer

#### Scenario: Celular lento
- **WHEN** a home é rolada do início ao fim em 390 px, com a CPU 4× mais lenta
- **THEN** nenhuma tarefa longa (mais de 50 ms) vem do movimento

### Requirement: Cenas guiadas pela rolagem
As cenas da home SHALL seguir a posição da rolagem nos dois sentidos: a mesma posição mostra o mesmo quadro, rolando para baixo ou para cima, exceto o que mostra a velocidade da rolagem. Chegar a uma posição por âncora, recarga ou pelo voltar do navegador SHALL mostrar o quadro daquela posição.

#### Scenario: Rolar para cima
- **WHEN** o visitante passa da abertura para a seção seguinte e volta, em 1440 px ou em 390 px
- **THEN** a cena desfaz o caminho e volta ao quadro inicial

#### Scenario: Recarga no meio
- **WHEN** o visitante recarrega a home no meio de uma cena
- **THEN** a cena aparece no quadro daquela posição, sem mostrar antes o quadro inicial

#### Scenario: Salto por âncora
- **WHEN** o visitante vai do topo direto à seção da trajetória por um link
- **THEN** as cenas do caminho não tocam em sequência, e a da trajetória está no quadro da posição de chegada

#### Scenario: Movimento reduzido
- **WHEN** o visitante usa movimento reduzido e rola a home
- **THEN** cada cena fica no quadro de repouso, qualquer que seja a posição da rolagem

### Requirement: Cena não atrapalha a leitura
O que só se move para ambientar, como as imagens das cenas, a pista e as linhas de ar, MUST NOT capturar toque, clique ou rolagem, MUST NOT ser lido por tecnologia assistiva e MUST NOT ficar entre o visitante e um controle.

#### Scenario: Toque sobre a cena
- **WHEN** o visitante rola tocando sobre a cena do carro em 390 px
- **THEN** a página rola normalmente

#### Scenario: Leitor de tela
- **WHEN** um leitor de tela percorre a abertura, em PT ou EN
- **THEN** lê o nome, o cargo e os botões, e nada das imagens da cena

#### Scenario: Controle sobre a cena
- **WHEN** um botão da abertura fica sobre uma parte da cena
- **THEN** o clique chega ao botão

### Requirement: Movimento sem deslocar a página
O movimento MUST mudar só a posição, a escala, a rotação e a opacidade dos elementos, e MUST NOT mudar o tamanho ou o lugar de nada no fluxo da página. Nenhuma animação SHALL somar deslocamento de layout.

#### Scenario: Rolagem da home
- **WHEN** a home é rolada do início ao fim, em PT ou EN
- **THEN** nenhum quadro recalcula o layout por causa do movimento, e o deslocamento de layout somado pelas animações é zero

#### Scenario: Revelação
- **WHEN** um bloco aparece ao entrar na tela
- **THEN** o espaço dele já estava reservado, e o texto em volta não se move

#### Scenario: Entrada da abertura
- **WHEN** a home carrega e o nome entra animado
- **THEN** os textos e botões ao redor já estão no lugar final, e nada se desloca quando a entrada termina

#### Scenario: Tela girada no meio de uma animação
- **WHEN** o visitante gira o celular enquanto um bloco está aparecendo
- **THEN** o bloco termina no lugar dele no novo layout, sem deslocamento que sobre

### Requirement: Cenas fixadas
Uma cena fixada SHALL ficar parada na tela enquanto a rolagem a percorre e soltar-se no fim, sem salto. O texto dela MUST continuar legível e alcançável por teclado enquanto ela está fixada.

#### Scenario: Abertura
- **WHEN** o visitante rola as primeiras telas da home
- **THEN** a cena do carro fica parada atrás do texto e sai junto com o fim dessas telas

#### Scenario: Celular
- **WHEN** o visitante rola em 390 px e a barra de endereço do navegador aparece ou some
- **THEN** a cena fixada não pula nem muda de tamanho de repente

#### Scenario: Tela baixa
- **WHEN** a home é aberta em 1440 × 700 px
- **THEN** nenhum título fixado cobre o texto que rola por baixo dele

#### Scenario: Movimento reduzido
- **WHEN** o visitante usa movimento reduzido
- **THEN** as cenas que se fixam só para animar deixam de fixar, e o conteúdo delas fica no fluxo da página, completo

### Requirement: Revelação ao entrar na tela
Blocos de texto SHALL aparecer uma vez, subindo e esmaecendo até o lugar, quando entram na tela. O conteúdo MUST estar visível sem JavaScript, com movimento reduzido, na impressão e quando recebe o foco antes de ser revelado.

#### Scenario: Primeira passagem
- **WHEN** o visitante rola até um bloco ainda não revelado, em PT ou EN
- **THEN** ele sobe e aparece uma vez; ao rolar de volta, não anima de novo

#### Scenario: Foco antes da revelação
- **WHEN** o foco do teclado chega a um link dentro de um bloco ainda não revelado
- **THEN** o bloco aparece na hora

#### Scenario: Impressão
- **WHEN** a home é impressa antes de ser rolada até o fim
- **THEN** todos os blocos saem no papel

#### Scenario: Movimento reduzido
- **WHEN** o visitante usa movimento reduzido, em 1440 px ou em 390 px
- **THEN** os blocos já estão no lugar desde a primeira pintura, sem animar

### Requirement: Movimento reduzido
O site SHALL reduzir o movimento quando o sistema pede ou quando o visitante escolhe "Reduzir movimento" ("Reduce motion") no rodapé. A escolha do rodapé SHALL valer nas próximas visitas, nos dois sentidos, e vencer a do sistema. A preferência MUST estar aplicada na primeira pintura. Com movimento reduzido, nenhum elemento SHALL se mover sozinho nem acompanhar a rolagem, e toda informação MUST continuar presente.

#### Scenario: Sistema pede
- **WHEN** o sistema do visitante está em movimento reduzido e ele abre a home, em 1440 px ou em 390 px
- **THEN** não há largada, as cenas ficam paradas, nenhuma animação contínua roda, os blocos já estão visíveis, as rolagens por link são imediatas, e todo texto, número e imagem continua lá

#### Scenario: Escolha no rodapé
- **WHEN** o visitante escolhe "Reduzir movimento" no rodapé
- **THEN** o movimento para sem recarregar, o botão passa a dizer "Ativar animações" ("Enable motion"), e ao recarregar o primeiro quadro já está sem movimento

#### Scenario: Ativar contra o sistema
- **WHEN** o sistema está em movimento reduzido e o visitante escolhe "Ativar animações"
- **THEN** as animações voltam, e continuam ativas ao recarregar e nas próximas visitas

#### Scenario: Troca de idioma
- **WHEN** o visitante reduz o movimento e troca o idioma
- **THEN** a página no outro idioma abre com movimento reduzido

#### Scenario: Sistema muda durante a visita
- **WHEN** o visitante não escolheu nada no rodapé e muda a preferência do sistema com a página aberta
- **THEN** o site segue a nova preferência sem recarregar

#### Scenario: Armazenamento bloqueado
- **WHEN** o navegador bloqueia o armazenamento
- **THEN** o site segue o sistema, o botão do rodapé funciona até a página recarregar, e nenhum erro aparece no console

#### Scenario: Sem JavaScript
- **WHEN** a página é aberta com JavaScript desligado e o sistema em movimento reduzido
- **THEN** nada se move

### Requirement: Som desligado por padrão
O som SHALL começar desligado em toda visita e só tocar depois que o visitante o liga, no botão do topo ou numa trilha da Playlist; o site MUST NOT tocar som sem um desses gestos. O botão do topo SHALL mostrar se o som está ligado, para a vista e para leitor de tela, no idioma da página, também quando foi a Playlist que o ligou.

#### Scenario: Recarga
- **WHEN** o visitante liga o som e recarrega a página
- **THEN** a página volta com o som desligado

#### Scenario: Ligar
- **WHEN** o visitante liga o som
- **THEN** a música começa, o botão aparece pressionado e passa de "Som off" para "Som on" ("Sound off" para "Sound on"), e as barras do botão se movem; com movimento reduzido, as barras ficam paradas e o texto mostra o estado

#### Scenario: Aba oculta
- **WHEN** o visitante troca de aba com o som ligado
- **THEN** o som para e o botão volta a mostrar desligado

#### Scenario: Troca de página
- **WHEN** o visitante abre outra página do site com o som ligado
- **THEN** o som continua; ao trocar de idioma, que recarrega a página, ele para

#### Scenario: Sem áudio
- **WHEN** o navegador não consegue tocar som
- **THEN** o botão diz "Sem áudio" ("No audio") e não se mostra ligado

#### Scenario: Celular
- **WHEN** o topo é visto em 390 px
- **THEN** o botão mostra só as barras, com o nome completo para leitor de tela

### Requirement: Transição entre páginas
Onde o navegador oferece transições de página, trocar de página dentro do site SHALL ter uma transição do conteúdo de menos de 300 ms, com o topo e o botão do Rádio parados. Sem esse suporte, com movimento reduzido e na troca de idioma, a troca SHALL ser imediata. A transição MUST NOT atrasar o foco nem a resposta a um clique.

#### Scenario: Com suporte
- **WHEN** o visitante vai da home a um projeto, em PT ou EN
- **THEN** o conteúdo troca numa transição curta, e o topo e o botão do Rádio não se movem nem piscam

#### Scenario: Sem suporte
- **WHEN** o navegador não tem transições de página
- **THEN** a troca é imediata e tudo funciona

#### Scenario: Movimento reduzido
- **WHEN** o visitante usa movimento reduzido e troca de página
- **THEN** a troca é imediata

#### Scenario: Clique durante a transição
- **WHEN** o visitante escolhe outro link antes de a transição terminar
- **THEN** chega à última página escolhida, sem travar

#### Scenario: Janela com endereço próprio
- **WHEN** o visitante abre uma experiência numa janela, que muda o endereço sem trocar de página
- **THEN** não há transição de página

### Requirement: Conteúdo sem JavaScript
Com JavaScript desligado, todo o conteúdo do site SHALL estar visível e legível, com as cenas paradas no quadro de repouso. Um controle que depende de JavaScript MUST NOT aparecer como se funcionasse.

#### Scenario: Home sem JavaScript
- **WHEN** a home é aberta com JavaScript desligado, em PT ou EN, em 1440 px ou em 390 px
- **THEN** todos os textos, imagens e links estão visíveis, nada espera uma revelação, e os links funcionam

#### Scenario: Controles que dependem de JavaScript
- **WHEN** a página é aberta com JavaScript desligado
- **THEN** o botão de som, a busca, o botão do Rádio e o botão de movimento reduzido não aparecem
