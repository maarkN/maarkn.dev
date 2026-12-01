# portfolio-drafts Specification

## Purpose

Permite propor mudanças na vitrine pública sem publicá-las, compará-las com o que está no ar e publicar só o que foi revisado.

## Requirements

### Requirement: Propor sem publicar
Um rascunho SHALL guardar mudanças propostas em um projeto, ou um projeto novo, e MUST NOT aparecer no site, no sitemap, na assistente ou na Versão CLI.

#### Scenario: Rascunho criado por agente
- **WHEN** um agente propõe um novo resumo em português
- **THEN** o site continua com o resumo anterior e existe um rascunho aberto

#### Scenario: Conteúdo inválido
- **WHEN** a proposta traz um link que não é http nem https
- **THEN** é recusada dizendo o campo

### Requirement: Um rascunho por projeto
Cada projeto SHALL ter no máximo um rascunho aberto; uma nova proposta MUST alterar o mesmo rascunho e gerar nova revisão.

#### Scenario: Duas propostas seguidas
- **WHEN** um agente propõe o resumo e depois a função
- **THEN** há um rascunho com as duas mudanças e a revisão é outra

#### Scenario: Projeto inexistente
- **WHEN** a proposta cita um projeto que não existe, sem indicar que é novo
- **THEN** é recusada

### Requirement: Comparar com o que está no ar
Um rascunho SHALL poder ser visto lado a lado com o conteúdo publicado, por campo e por idioma, com a identificação da revisão.

#### Scenario: Mudança em um idioma
- **WHEN** o rascunho altera só o inglês
- **THEN** a comparação destaca o inglês e mostra o português como igual

#### Scenario: Rascunho sem diferença
- **WHEN** o conteúdo proposto é igual ao publicado
- **THEN** a comparação informa que não há o que publicar

### Requirement: Publicar a revisão vista
Publicar MUST exigir a identificação da revisão e MUST recusar se o rascunho, ou o projeto publicado, mudou depois que ela foi mostrada.

#### Scenario: Publicação normal
- **WHEN** a revisão informada é a atual
- **THEN** o site passa a mostrar o conteúdo e o rascunho é encerrado

#### Scenario: Rascunho mudou depois da revisão
- **WHEN** o rascunho foi alterado depois de mostrado
- **THEN** a publicação é recusada pedindo nova revisão

#### Scenario: Projeto mudou no backoffice
- **WHEN** o projeto publicado foi editado depois de o rascunho ser mostrado
- **THEN** a publicação é recusada e a comparação é refeita

#### Scenario: A mesma proposta depois de desfazer
- **WHEN** Marco desfaz uma publicação, ou volta à mão o texto que ela publicou, e um agente propõe de novo o mesmo conteúdo
- **THEN** o rascunho novo tem outra revisão, e a revisão mostrada antes não o publica

### Requirement: Permissão própria para publicar
Publicar por agente MUST exigir uma permissão separada da de propor, desligada por padrão em toda chave.

#### Scenario: Chave do dia a dia
- **WHEN** uma chave que pode propor tenta publicar
- **THEN** é recusada e a tentativa fica na auditoria

### Requirement: Desfazer
A última publicação de um projeto SHALL poder ser desfeita no backoffice, restaurando o conteúdo anterior. O desfazer MUST ser recusado, sem mudar nada, quando outra publicação veio depois da que a confirmação mostrou, quando um campo editado depois dela não foi nomeado na confirmação, ou quando ela criou o projeto e ele ganhou algo depois. Depois de uma recusa, a tela MUST mostrar o estado de agora antes de outra confirmação.

#### Scenario: Desfazer
- **WHEN** Marco desfaz uma publicação
- **THEN** o site volta ao conteúdo anterior e o histórico registra quem publicou e quem desfez

#### Scenario: Nada a desfazer
- **WHEN** o projeto não tem publicação por rascunho
- **THEN** a opção não é oferecida

#### Scenario: Campo editado depois da publicação
- **WHEN** um campo que a publicação mudou foi editado depois dela
- **THEN** a confirmação diz o campo e que essa edição se perde, e só depois de confirmar o campo volta ao que era antes da publicação

#### Scenario: Recusa por campo editado que a confirmação não nomeou
- **WHEN** um campo que a publicação mudou foi editado depois dela e a confirmação não o nomeou, por exemplo porque a edição veio depois de a confirmação ser mostrada
- **THEN** o desfazer é recusado dizendo o campo, nada muda e a edição continua no site, e a confirmação passa a nomear o campo, de modo que confirmar de novo desfaz sem recarregar a página

#### Scenario: Outra publicação depois de a confirmação ser mostrada
- **WHEN** o projeto recebe outra publicação depois de a confirmação do desfazer ser mostrada, e Marco confirma
- **THEN** o desfazer é recusado, nenhuma das duas publicações é desfeita e a tela passa a mostrar a publicação nova, que só se desfaz com uma confirmação que a mostre

#### Scenario: Desfazer a criação de um projeto
- **WHEN** Marco desfaz a publicação que criou o projeto
- **THEN** a confirmação pede o nome do projeto digitado, como uma exclusão, e o projeto sai do site

#### Scenario: Recusa por projeto criado que ganhou algo depois
- **WHEN** a publicação criou o projeto e ele depois ganhou imagens, capa, posição de caso de sucesso ou ligação com projeto de carreira
- **THEN** o desfazer não é oferecido e, pedido mesmo assim, é recusado dizendo o que o projeto ganhou; nada muda, e a tela indica excluir o projeto pela lista
