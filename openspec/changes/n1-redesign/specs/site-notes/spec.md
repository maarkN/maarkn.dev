## ADDED Requirements

### Requirement: Notas no visual do site
A lista e a leitura das notas SHALL usar o visual único do site, em português e inglês, com a data, o tempo de leitura e os assuntos de cada nota; na lista, cada nota é um cartão em que o cartão inteiro leva à leitura.

#### Scenario: Nota sem imagem
- **WHEN** uma nota não tem imagem de capa
- **THEN** o cartão mostra o monograma da nota, no mesmo tamanho

#### Scenario: Movimento reduzido
- **WHEN** o visitante usa movimento reduzido
- **THEN** a lista e a nota aparecem sem animação

#### Scenario: Sem JavaScript
- **WHEN** a lista ou uma nota é aberta sem JavaScript
- **THEN** o texto aparece inteiro e os links funcionam

## MODIFIED Requirements

### Requirement: Leitura
A nota SHALL ser legível no visual único do site, em português e inglês, com títulos, código, citações, listas e imagens, sem rolagem horizontal da página. O HTML da nota MUST ser limpo antes de chegar à página.

#### Scenario: Código largo
- **WHEN** um bloco de código é mais largo que a tela
- **THEN** só o bloco rola na horizontal, e ele pode ser rolado pelo teclado

#### Scenario: Conteúdo perigoso
- **WHEN** o HTML da nota traz um script ou um atributo de evento
- **THEN** nada disso chega à página, e o resto da nota aparece

#### Scenario: Celular
- **WHEN** a nota é aberta em 390 px
- **THEN** o texto ocupa a largura com margens, e imagens e tabelas não passam da largura da tela

#### Scenario: Nota inexistente
- **WHEN** o endereço não corresponde a uma nota
- **THEN** a página responde 404, no visual do site, e oferece a lista
