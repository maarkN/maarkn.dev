## ADDED Requirements

### Requirement: Projetos no visual do site
A lista e o detalhe dos projetos SHALL usar o visual único do site, o mesmo da home, em português e inglês: cada projeto da lista é um cartão com ícone, nome, resumo, situação, ano e tecnologias, em que o cartão inteiro leva ao detalhe, e o foco do teclado aparece em todo elemento que responde. A página de projeto inexistente SHALL usar o mesmo visual.

#### Scenario: Celular
- **WHEN** a lista ou o detalhe é aberto em 390 px
- **THEN** os cartões ficam em uma coluna, as categorias cabem sem rolagem horizontal da página, e os controles da lista e do detalhe têm alvo de toque de pelo menos 44 px

#### Scenario: Movimento reduzido
- **WHEN** o visitante usa movimento reduzido
- **THEN** cartões, galeria e destaques aparecem sem animação, e os destaques não passam sozinhos

#### Scenario: Sem JavaScript
- **WHEN** a lista é aberta sem JavaScript
- **THEN** categorias, busca e cartões funcionam, porque o filtro e a busca estão no endereço

#### Scenario: Projeto inexistente
- **WHEN** o endereço não corresponde a um projeto
- **THEN** a página responde 404, no visual do site, e oferece a lista

## MODIFIED Requirements

### Requirement: Encontrar um projeto
A lista SHALL mostrar todos os projetos públicos, com categorias e quantidades, busca por nome e tecnologia e a opção de ver só os autorais ("Autorais" | "Personal"), em português e inglês. Os autorais SHALL ser os projetos pessoais: os de código aberto em repositório público, a mesma regra do filtro Autorais da Trajetória, na home; projeto sem repositório ou com código privado não entra. Filtro e busca MUST ficar na URL.

#### Scenario: Filtro por URL
- **WHEN** o visitante abre `/en/projects?cat=ai`
- **THEN** vê só projetos de IA, com a categoria marcada

#### Scenario: Só os próprios
- **WHEN** o visitante abre `/en/projects?cat=own`
- **THEN** vê só os projetos com código aberto em repositório público, com a opção "Personal" marcada
- **AND** nenhum projeto de código privado ou sem repositório aparece

#### Scenario: Mesma lista da home
- **WHEN** o visitante compara a opção Autorais da lista com o filtro Autorais da Trajetória
- **THEN** os dois mostram os mesmos projetos

#### Scenario: Busca por tecnologia
- **WHEN** o visitante busca "kafka"
- **THEN** vê os projetos que usam Kafka

#### Scenario: Nada encontrado
- **WHEN** nenhum projeto corresponde
- **THEN** a lista diz isso e oferece limpar os filtros

### Requirement: Destaques
A lista SHALL abrir com destaques que passam sozinhos e podem ser pausados e escolhidos, em português e inglês. Os destaques SHALL ser os projetos marcados como destaque, até 5: os casos de sucesso primeiro, na ordem escolhida no backoffice, e depois os outros na ordem da lista.

#### Scenario: Quais projetos
- **WHEN** mais de 5 projetos estão marcados como destaque e alguns deles são casos de sucesso
- **THEN** os destaques mostram 5, começando pelos casos de sucesso
- **AND** nenhum projeto sem a marca de destaque aparece

#### Scenario: Pausar
- **WHEN** o visitante pausa os destaques
- **THEN** eles param até ele retomar

#### Scenario: Movimento reduzido
- **WHEN** o visitante usa movimento reduzido
- **THEN** os destaques não passam sozinhos

### Requirement: Galeria
Quando houver imagens, o detalhe SHALL exibi-las com legenda e permitir ampliá-las e percorrê-las por teclado, em português e inglês.

#### Scenario: Ampliar
- **WHEN** o visitante escolhe uma imagem
- **THEN** ela abre ampliada, sem corte, e as setas percorrem as demais

#### Scenario: Sem imagens
- **WHEN** o projeto não tem imagens
- **THEN** o detalhe mostra o ícone do projeto em destaque, ou o monograma quando não há ícone, e não há seção de galeria

#### Scenario: Celular
- **WHEN** o visitante amplia uma imagem em 390 px
- **THEN** a imagem cabe inteira na tela, e os botões de imagem anterior e próxima continuam ao alcance do polegar
