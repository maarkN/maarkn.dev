# site-rail Specification

## Purpose

Define como o visitante descobre as seções da home e navega entre elas, de um jeito que também funciona sem ver a animação.

## Requirements

### Requirement: Descoberta que só cresce
Uma seção SHALL entrar no trilho quando o visitante a deixa para trás, rumo à seguinte, ou chega ao fim da página, e MUST NOT sair ao rolar para cima. Enquanto o visitante lê uma seção ainda não descoberta, a tag dela SHALL ficar na seção.

#### Scenario: Rolar de volta
- **WHEN** o visitante chega à quarta seção e volta ao topo
- **THEN** as três que ele deixou para trás continuam no trilho, e a quarta, que ele leu sem deixar para trás, não entra

#### Scenario: Seções puladas
- **WHEN** o visitante vai direto à última seção
- **THEN** as anteriores entram no trilho

#### Scenario: Fim da página
- **WHEN** o visitante chega ao fim da página
- **THEN** a última seção também entra no trilho

#### Scenario: Nova sessão
- **WHEN** o visitante fecha o navegador e volta depois
- **THEN** a descoberta recomeça

### Requirement: Sempre alcançável
Todas as seções MUST estar no HTML e ser alcançáveis por teclado e por leitor de tela, descobertas ou não.

#### Scenario: Leitor de tela no início
- **WHEN** um leitor de tela lista os links da home recém-aberta
- **THEN** as oito seções estão lá

#### Scenario: Foco em seção não descoberta
- **WHEN** o foco chega a uma seção ainda não descoberta
- **THEN** ela fica visível

### Requirement: Mostrar todas
O trilho SHALL oferecer revelar todas as seções de uma vez.

#### Scenario: Revelar
- **WHEN** o visitante escolhe mostrar todas
- **THEN** as oito aparecem e a opção some

### Requirement: Ir e voltar
Cada item do trilho SHALL levar à sua seção, inclusive a partir de páginas internas, e a seção atual SHALL estar marcada.

#### Scenario: A partir de um projeto
- **WHEN** o visitante está no detalhe de um projeto e escolhe "O processo"
- **THEN** vai para a home, nessa seção

### Requirement: Ao lado da página
A partir da largura do trilho, toda página do site SHALL deixar espaço para ele à esquerda, e o trilho MUST NOT cobrir o conteúdo.

#### Scenario: Página interna
- **WHEN** o visitante abre a lista de projetos, um projeto, a carreira, o blog ou os links com 1180 px ou mais, e todas as seções estão no trilho
- **THEN** nenhuma tag fica sobre o texto da página, do topo ao fim

### Requirement: Celular
Abaixo da largura do trilho, as seções descobertas e as páginas SHALL ficar em um menu na base da tela, que mostra o progresso e a seção atual.

#### Scenario: Abrir o menu
- **WHEN** o visitante toca no menu da base
- **THEN** vê páginas e seções, e pode fechar sem escolher
