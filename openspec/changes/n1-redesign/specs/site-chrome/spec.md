# Spec Delta

## ADDED Requirements

### Requirement: Estrutura de cada página
Toda página do site SHALL começar por um atalho para o conteúdo e ter uma única área principal com um único título principal, que recebe o foco depois de uma navegação. O topo, o rodapé, os menus e as janelas MUST NOT acrescentar outro título principal.

#### Scenario: Atalho para o conteúdo
- **WHEN** o visitante pressiona `Tab` pela primeira vez em qualquer página, em PT ou EN
- **THEN** aparece o atalho para o conteúdo, no idioma da página, e ativá-lo leva o foco à área principal sem passar pelo topo

#### Scenario: Janela aberta
- **WHEN** uma janela do site está aberta sobre a página
- **THEN** a página continua com um só título principal, e o título da janela é de um nível abaixo

#### Scenario: Projeto que não existe
- **WHEN** o visitante abre o endereço de um projeto que não existe
- **THEN** vê a página de não encontrado com o topo, o rodapé e um só título principal

#### Scenario: Impressão
- **WHEN** uma página é impressa
- **THEN** o topo, o rodapé, o botão do Rádio e os menus não vão para o papel

### Requirement: Seção atual e progresso da leitura
Na home, o item do topo da seção em leitura SHALL aparecer como atual, sublinhado e anunciado como atual por leitor de tela. Uma linha na base do topo SHALL mostrar, em toda página, quanto dela já foi lido.

#### Scenario: Seção atual
- **WHEN** o visitante lê a seção da trajetória na home, em PT ou EN
- **THEN** o item "Trajetória" ("Experience") aparece sublinhado e marcado como atual, e nenhum outro

#### Scenario: Seção sem item próprio
- **WHEN** o visitante passa da seção de projetos para a seguinte, que não tem item no topo
- **THEN** o item "Projetos" continua o atual

#### Scenario: Seção de contato
- **WHEN** o visitante chega à seção de contato
- **THEN** nenhum item das seções aparece como atual

#### Scenario: Página sem rolagem
- **WHEN** a página é mais curta que a tela
- **THEN** a linha de leitura fica vazia; numa página longa, ela fica cheia no fim

#### Scenario: Movimento reduzido
- **WHEN** o visitante usa movimento reduzido e passa de uma seção a outra
- **THEN** o sublinhado muda de item sem transição

### Requirement: Menu do celular
Abaixo de 1031 px, o topo SHALL trocar os itens das seções por um botão de menu que abre, logo abaixo do topo, o Resumo, as seções da home, a busca, as páginas do site e a Versão CLI. O menu SHALL fechar quando o visitante escolhe um item, com `Esc`, que devolve o foco ao botão, e com um toque fora dele.

#### Scenario: Abrir o menu
- **WHEN** o visitante toca no botão do menu em 390 px, em PT ou EN
- **THEN** o botão vira um X, é anunciado como expandido, e o menu mostra os itens, com a seção atual marcada também para leitor de tela e não só pela cor

#### Scenario: Toque dentro do menu
- **WHEN** o visitante toca numa área vazia dentro do menu aberto
- **THEN** o menu continua aberto

#### Scenario: Menu mais alto que a tela
- **WHEN** o menu não cabe na altura da tela, como num celular deitado
- **THEN** ele rola por dentro até o último item, e a página atrás não rola

#### Scenario: Movimento reduzido
- **WHEN** o visitante usa movimento reduzido
- **THEN** o menu abre e fecha sem animação

### Requirement: Botão do Rádio
Toda página do site SHALL ter, no canto inferior direito, o botão do Rádio, com ícone e nome, que abre a janela do Rádio e é anunciado como botão que abre uma janela. Com o topo rolado, o botão SHALL encolher para só o ícone, mantendo o nome para leitor de tela; até 760 px, ele SHALL subir para o topo, ao lado da marca. O botão MUST NOT cobrir texto nem controles.

#### Scenario: Abrir
- **WHEN** o visitante escolhe o botão "Rádio" ("Radio")
- **THEN** a janela do Rádio abre, e ao fechar o foco volta ao botão

#### Scenario: Topo rolado
- **WHEN** o visitante rola a página em 1440 px
- **THEN** o botão vira um círculo só com o ícone, no mesmo canto, e continua anunciado como "Rádio"

#### Scenario: Celular
- **WHEN** o visitante rola a página em 390 px
- **THEN** o botão sai da base e entra no topo, ao lado do N1, cujo nome escrito some para dar lugar a ele, e nada no topo se sobrepõe

#### Scenario: Fim da página
- **WHEN** o visitante chega ao rodapé, em 390 px ou em 1440 px
- **THEN** o botão não cobre nenhum item do rodapé

#### Scenario: Chamada de atenção
- **WHEN** a página carrega
- **THEN** o botão pulsa duas vezes e para; com movimento reduzido, não pulsa

#### Scenario: Sem JavaScript
- **WHEN** a página é aberta com JavaScript desligado
- **THEN** o botão do Rádio não aparece

### Requirement: Rodapé
Toda página do site SHALL terminar no rodapé, com a marca, a hora de Goiânia, o botão de movimento reduzido, as páginas do site, a Versão CLI e o caminho de volta ao início.

#### Scenario: Hora de Goiânia
- **WHEN** um visitante de outro fuso abre o site, em PT ou EN
- **THEN** o rodapé mostra a hora de Goiânia, como "GYN / 14:05 BRT", e ela avança sem recarregar a página

#### Scenario: Voltar ao início
- **WHEN** o visitante escolhe "Voltar ao início" ("Back to top")
- **THEN** a página volta ao topo e o foco vai para o início dela; com movimento reduzido, a volta é imediata

#### Scenario: Sem JavaScript
- **WHEN** a página é aberta com JavaScript desligado
- **THEN** o rodapé mostra a marca e os links, que funcionam, sem a hora e sem o botão de movimento reduzido

#### Scenario: Celular
- **WHEN** o rodapé é visto em 390 px
- **THEN** os itens ficam em duas colunas, sem rolagem horizontal

### Requirement: Janelas do site
Toda janela do site SHALL prender o foco, fechar com `Esc`, com o botão de fechar e com um clique fora dela, e devolver o foco a quem a abriu. Enquanto ela está aberta, a página atrás MUST NOT rolar.

#### Scenario: Fechar com Esc
- **WHEN** uma janela está aberta e o visitante pressiona `Esc`
- **THEN** ela fecha e o foco volta ao elemento que a abriu

#### Scenario: Link para uma seção
- **WHEN** o visitante escolhe, dentro de uma janela, um link para uma seção da home
- **THEN** a janela fecha e a página vai à seção

#### Scenario: Conteúdo mais alto que a tela
- **WHEN** o conteúdo da janela não cabe na tela
- **THEN** ele rola por dentro, e o teclado alcança o fim

#### Scenario: Celular
- **WHEN** uma janela abre em 390 px, em PT ou EN
- **THEN** ela ocupa a largura com margem dos dois lados, e o botão de fechar fica visível sem rolar

#### Scenario: Movimento reduzido
- **WHEN** o visitante usa movimento reduzido
- **THEN** a janela abre e fecha sem animação

### Requirement: Resultado de uma cópia
Copiar um valor no site SHALL ser confirmado por um aviso que some sozinho em poucos segundos, anunciado por leitor de tela, no idioma da página. O aviso MUST aparecer também quando há uma janela aberta.

#### Scenario: Copiar o e-mail
- **WHEN** o visitante copia o e-mail
- **THEN** o aviso "Copiado" ("Copied") aparece e some sozinho

#### Scenario: Dentro de uma janela
- **WHEN** o visitante copia algo dentro de uma janela aberta
- **THEN** o aviso aparece por cima da janela

#### Scenario: Cópia bloqueada
- **WHEN** o navegador impede a cópia
- **THEN** o aviso mostra o próprio valor, que pode ser selecionado

#### Scenario: Celular e movimento reduzido
- **WHEN** o visitante copia um valor em 390 px, com movimento reduzido
- **THEN** o aviso cabe na largura da tela, e aparece e some sem animação

## MODIFIED Requirements

### Requirement: Topo
Toda página do site SHALL exibir no topo a marca N1, o Resumo, os itens das seções da home, a busca, o botão de som, o idioma e o Contato. A partir de 1031 px todos os itens MUST caber no topo; abaixo disso, as seções ficam no menu do celular.

#### Scenario: Página atual
- **WHEN** o visitante está na lista de projetos ou no detalhe de um projeto
- **THEN** o item "Projetos" aparece como atual, também para leitor de tela, e leva à lista de projetos; o item "Trajetória" faz o mesmo nas páginas da carreira, e os demais itens levam à home, na seção

#### Scenario: Resumo
- **WHEN** o visitante escolhe "Resumo" ("Overview") no topo
- **THEN** o Resumo abre numa janela, sem sair da página; com JavaScript desligado, o mesmo item leva à página Resumo em 1 minuto

#### Scenario: Contato
- **WHEN** o visitante escolhe "Contato" ("Contact") numa página interna
- **THEN** chega à seção de contato da home, no mesmo idioma

#### Scenario: Topo rolado
- **WHEN** o visitante rola mais de 48 px
- **THEN** o fundo do topo fica sólido, sem mudar de altura nem deslocar o conteúdo, e volta a ser transparente sobre a abertura quando ele retorna ao início

#### Scenario: Larguras intermediárias
- **WHEN** o site é aberto com qualquer largura entre 1031 e 1500 px
- **THEN** todos os itens aparecem, sem sobreposição e sem rolagem horizontal

#### Scenario: Celular
- **WHEN** o site é aberto em 390 px, em PT ou EN
- **THEN** o topo mostra a marca, o som, o idioma, o Contato e o botão do menu, nenhum alvo de toque é menor que 24 × 24 px, e nada transborda na horizontal

#### Scenario: Tela muito estreita
- **WHEN** o site é aberto com 365 px ou menos
- **THEN** a marca mostra só o N1, com o nome do site para leitor de tela, e o topo continua cabendo numa linha

### Requirement: Busca global
A busca SHALL abrir numa janela pelo botão do topo, ou pelo menu do celular, e por `⌘K` ou `Ctrl+K`, encontrar seções, páginas, projetos, experiências, idioma, CV e a Versão CLI, e ignorar acentos e caixa. Temas MUST NOT aparecer entre os resultados.

#### Scenario: Por tecnologia
- **WHEN** o visitante busca "flutter"
- **THEN** aparecem os projetos e as experiências com Flutter

#### Scenario: Sem resultado
- **WHEN** a busca não encontra nada
- **THEN** oferece enviar a frase à assistente, no Rádio

#### Scenario: Busca por tema
- **WHEN** o visitante busca "tema claro" ou "dark theme"
- **THEN** nenhum resultado troca o visual do site

#### Scenario: Só teclado
- **WHEN** o visitante abre a busca pelo atalho, usa as setas e pressiona `Enter`
- **THEN** vai ao item escolhido sem usar o ponteiro

#### Scenario: Índice indisponível
- **WHEN** a lista do que se pode buscar não carrega
- **THEN** a janela diz que a busca falhou e oferece tentar de novo

#### Scenario: Celular
- **WHEN** o visitante abre a busca pelo menu em 390 px, em PT ou EN
- **THEN** o campo e os resultados cabem na tela, e o teclado do celular não cobre o primeiro resultado

### Requirement: Versão CLI acessível
O site SHALL oferecer a Versão CLI no rodapé, no menu do celular e na busca, e ela SHALL oferecer o caminho de volta ao site.

#### Scenario: Ida e volta
- **WHEN** o visitante abre a Versão CLI e volta
- **THEN** chega à página em que estava

#### Scenario: Sem JavaScript
- **WHEN** o site é aberto com JavaScript desligado
- **THEN** o link do rodapé leva à Versão CLI

### Requirement: Idioma
O topo SHALL oferecer o outro idioma, pela sigla ("EN" em português, "PT" em inglês) e pelo nome completo para leitor de tela. A troca SHALL carregar a página equivalente como um documento novo, manter a busca e o filtro da URL e, na home, a seção em leitura, e valer nas próximas visitas.

#### Scenario: No detalhe de um projeto
- **WHEN** o visitante troca para inglês em `/pt-BR/projects/<slug>`
- **THEN** vai para `/en/projects/<slug>`

#### Scenario: Página com filtro
- **WHEN** há busca ou filtro na URL
- **THEN** eles são mantidos

#### Scenario: No meio da home
- **WHEN** o visitante troca o idioma enquanto lê a seção da trajetória
- **THEN** a home no outro idioma abre nessa mesma seção

#### Scenario: Sem JavaScript
- **WHEN** o visitante troca o idioma com JavaScript desligado
- **THEN** chega à página equivalente no outro idioma

#### Scenario: Celular
- **WHEN** o site é aberto em 390 px
- **THEN** o idioma continua no topo, fora do menu

### Requirement: Passagem entre páginas
Ao trocar de página, o foco SHALL ir ao título principal da página nova, que abre no topo. Chegar a uma seção da home por um link SHALL levar o foco ao título dela. Voltar à home MUST restaurar a posição de rolagem.

#### Scenario: Voltar
- **WHEN** o visitante abre um projeto a partir do meio da home e volta
- **THEN** a home reaparece na mesma posição

#### Scenario: Seção a partir de outra página
- **WHEN** o visitante escolhe "Engenharia" ("Engineering") no topo estando num projeto
- **THEN** a home abre nessa seção e o foco vai ao título dela

#### Scenario: Seção que não existe
- **WHEN** o endereço da home traz uma âncora que não é de nenhuma seção
- **THEN** a home abre no topo, sem erro

#### Scenario: Sem suporte a transições
- **WHEN** o navegador não tem transições de página
- **THEN** a troca é imediata e tudo funciona
