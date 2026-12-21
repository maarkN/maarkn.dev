# Spec Delta

## ADDED Requirements

### Requirement: Um visual só no site
O site público SHALL ter um visual só, em todas as páginas e nos dois idiomas: fundo escuro, com seções claras de papel, e o laranja da marca N1. Não há seletor de tema no site. O esquema de cores do sistema e um tema salvo em visitas anteriores MUST NOT mudar esse visual.

#### Scenario: Sistema em modo claro
- **WHEN** alguém abre o site com o sistema em modo claro, em PT ou EN
- **THEN** vê o mesmo visual de quem usa o modo escuro

#### Scenario: Tema salvo antes
- **WHEN** um visitante que escolheu claro suave no site antigo volta
- **THEN** vê o visual do site, sem erro e sem piscar outro tema

#### Scenario: Celular
- **WHEN** o site é aberto em 390 px
- **THEN** as seções escuras e as de papel são as mesmas do desktop, e o topo continua escuro sobre o papel

#### Scenario: Movimento reduzido
- **WHEN** o visitante usa movimento reduzido
- **THEN** o visual é o mesmo; só o movimento para

### Requirement: Interativo reconhecível
No site, tudo o que responde a clique SHALL parecer clicável, como botão ou como link com seta ou sublinhado, e responder ao ponteiro, ao toque e ao foco do teclado em até 100 ms, de um jeito que não dependa só da cor. O foco do teclado SHALL ser visível nas seções escuras, nas de papel e nas janelas. O que não responde a clique MUST NOT parecer botão.

#### Scenario: Foco por teclado
- **WHEN** um controle recebe o foco do teclado numa seção escura ou numa de papel, em PT ou EN
- **THEN** o contorno de foco aparece e atinge 3:1 contra a superfície

#### Scenario: Número em destaque
- **WHEN** uma seção mostra um número que não é clicável
- **THEN** ele não tem forma de botão nem reage ao ponteiro

#### Scenario: Alvo de toque
- **WHEN** o site é usado em 390 px
- **THEN** nenhum alvo de toque é menor que 24 × 24 px

#### Scenario: Movimento reduzido
- **WHEN** o visitante usa movimento reduzido
- **THEN** passar o ponteiro, pressionar e focar continuam distinguíveis, sem animação

## MODIFIED Requirements

### Requirement: Primeira visita segue o sistema
Sem escolha salva, o backoffice SHALL usar claro suave quando o sistema prefere claro e escuro suave nos demais casos. O site público não segue o sistema: tem um visual só.

#### Scenario: Sistema em modo claro
- **WHEN** Marco abre o backoffice pela primeira vez com o sistema em modo claro
- **THEN** vê o tema claro suave

#### Scenario: Preferência inválida
- **WHEN** o valor salvo não é um tema conhecido
- **THEN** o backoffice usa a preferência do sistema, sem erro

### Requirement: Sem troca visível ao carregar
O visual do site e o tema do backoffice MUST estar aplicados na primeira pintura.

#### Scenario: Retorno com tema salvo
- **WHEN** Marco, com Dracula salvo, recarrega uma tela do backoffice
- **THEN** o primeiro quadro já está em Dracula

#### Scenario: Site com tema antigo salvo
- **WHEN** o navegador guarda um tema escolhido antes, e o visitante abre o site
- **THEN** o primeiro quadro já está no visual do site

#### Scenario: Armazenamento bloqueado
- **WHEN** o navegador bloqueia o armazenamento
- **THEN** o site aparece no seu visual e o backoffice segue a preferência do sistema

### Requirement: Preferências independentes
O tema do backoffice e a paleta da Versão CLI MUST NOT alterar um ao outro, e nenhum dos dois MUST alterar o visual do site.

#### Scenario: Ida e volta
- **WHEN** Marco usa claro suave no backoffice, abre a Versão CLI em `classic` e depois o site
- **THEN** o site está no seu visual, a Versão CLI continua em `classic` e o backoffice em claro suave

#### Scenario: Armazenamento bloqueado
- **WHEN** o navegador bloqueia o armazenamento e Marco troca o tema do backoffice
- **THEN** a Versão CLI e o site não mudam, e nenhum erro aparece no console

### Requirement: Contraste
Todo texto MUST atingir 4.5:1 sobre a superfície em que aparece, ou 3:1 a partir de 18 px em negrito: no site, nas seções escuras, nas de papel e sobre as imagens das cenas; no backoffice, nos três temas.

#### Scenario: Auditoria
- **WHEN** as telas do site e as do backoffice, estas nos três temas, são auditadas
- **THEN** nenhuma violação de contraste é reportada

#### Scenario: Rótulo laranja no papel
- **WHEN** um rótulo pequeno em laranja aparece numa seção de papel
- **THEN** ele atinge 4.5:1 contra o papel

#### Scenario: Texto sobre uma cena
- **WHEN** o texto da abertura passa sobre a cena do carro, em qualquer ponto da rolagem, em 1440 px ou em 390 px
- **THEN** ele mantém o contraste mínimo

### Requirement: Tipografia legível
O site SHALL usar fontes proporcionais para títulos e textos, e monoespaçada só para rótulos e dados. As fontes MUST cobrir os acentos do português e MUST NOT mover o conteúdo ao carregar, com uma exceção: numa página interna, o texto de apoio da capa MAY quebrar em outro número de linhas na fonte substituta e mudar de altura quando a fonte chega. O texto nas fontes de títulos e de texto do site MAY esperar por elas até o fim do bloqueio do navegador.

#### Scenario: Rede lenta
- **WHEN** as fontes de títulos e de texto demoram a chegar
- **THEN** o texto nelas espera até o fim do bloqueio do navegador, aparece depois numa fonte substituta com a largura e a altura de linha delas, sem nada cortado, e nada se desloca quando elas chegam, salvo o texto de apoio de uma página interna (cenário abaixo)

#### Scenario: Texto de apoio de uma página interna
- **WHEN** uma página interna carrega com as fontes atrasadas, numa largura em que o texto de apoio da capa quebra em outro número de linhas na substituta
- **THEN** quando a Space Grotesk chega, o texto de apoio muda de altura, e o que vem abaixo dele anda só essa diferença, na vertical; nada mais se desloca

#### Scenario: Fonte que não chega
- **WHEN** o arquivo de uma dessas fontes falha
- **THEN** o texto aparece na hora na fonte substituta, sem nada cortado e sem deslocar nada

## REMOVED Requirements

### Requirement: Três temas
**Reason**: O site público passa a ter um visual só, o do N1, sem seletor de tema (decisão D1 desta change).
**Migration**: Os três temas continuam no backoffice, em `admin-theme` ("Backoffice nos três temas") e nos requisitos "Primeira visita segue o sistema" e "Sem troca visível ao carregar" desta capability. O site segue "Um visual só no site". Um tema salvo no navegador continua valendo para o backoffice e é ignorado pelo site, sem erro.
