# application-dossier Specification

## Purpose

Define o que o dossiê de uma candidatura guarda sobre a vaga, a empresa, o projeto e o desfecho, além do estágio no funil, e como ele se abre, em painel ou em página, com o documento enviado à mão.

## Requirements

### Requirement: Sobre a empresa
O texto sobre a empresa SHALL pertencer à empresa e aparecer em todas as candidaturas feitas nela.

#### Scenario: Duas candidaturas na mesma empresa
- **WHEN** o texto da empresa é alterado em uma candidatura
- **THEN** a outra candidatura da mesma empresa mostra o texto novo

#### Scenario: Empresa sem texto
- **WHEN** nada foi escrito sobre a empresa
- **THEN** o dossiê indica que ainda não há informação, sem esconder a seção

### Requirement: Contexto do projeto
A candidatura SHALL aceitar um texto sobre o produto ou time em que se trabalharia, independente do texto da empresa e da descrição da vaga.

#### Scenario: Vagas diferentes na mesma empresa
- **WHEN** duas candidaturas da mesma empresa têm contextos diferentes
- **THEN** cada dossiê mostra o seu

#### Scenario: Campo omitido pelo agente
- **WHEN** um agente atualiza a candidatura sem informar o contexto do projeto
- **THEN** o contexto existente permanece

### Requirement: Motivo de encerramento
Candidatura recusada ou retirada SHALL aceitar um motivo entre: salário, visto, aderência técnica, senioridade, idioma, local, vaga fechada, candidato interno, desistência, não informado e outro. O texto livre continua disponível.

#### Scenario: Recusa registrada
- **WHEN** uma candidatura é recusada com o motivo "visto"
- **THEN** o dossiê mostra o motivo e o texto livre, e o motivo pode ser somado em relatórios

#### Scenario: Estágio sem motivo
- **WHEN** se tenta registrar motivo em candidatura sem resposta ou com ghosting
- **THEN** o registro é recusado, porque o estágio já diz o que houve

#### Scenario: Candidatura reaberta
- **WHEN** uma candidatura recusada volta para um estágio aberto
- **THEN** o motivo é removido e a mudança fica no histórico

#### Scenario: Candidatura reaberta mais de uma vez
- **WHEN** a mesma candidatura é recusada e reaberta de novo, ainda que no mesmo dia
- **THEN** cada reabertura fica no histórico com o motivo que removeu, e nenhuma substitui a anterior

### Requirement: Descrição da vaga no dossiê
O dossiê SHALL exibir a descrição da vaga associada à candidatura.

#### Scenario: Candidatura sem vaga
- **WHEN** a candidatura não tem vaga associada
- **THEN** o dossiê informa que não há vaga ligada, sem erro

### Requirement: Registro por agente
Agentes autorizados SHALL ler e gravar esses campos, e tudo o que gravarem MUST nascer privado.

#### Scenario: Chave sem escopo
- **WHEN** uma chave só de leitura tenta gravar o contexto do projeto
- **THEN** a chamada é recusada e registrada na auditoria

### Requirement: Dossiê em painel e em página
O dossiê SHALL abrir em um painel a partir da lista e do quadro, e em página própria pelo endereço, com vaga, empresa, contexto do projeto, entrevistas, documento enviado, histórico, requisitos, triagem, observações e checklist.

#### Scenario: Da lista ao dossiê
- **WHEN** Marco escolhe uma candidatura na lista
- **THEN** o painel abre sem perder filtros e posição

#### Scenario: Endereço inexistente
- **WHEN** o endereço não corresponde a uma candidatura
- **THEN** a página responde 404

#### Scenario: Candidatura recém-criada
- **WHEN** a candidatura ainda não tem nada além da empresa e da vaga
- **THEN** cada parte vazia diz o que falta e como preencher

### Requirement: Texto compartilhado é avisado
Ao editar o texto da empresa, o dossiê SHALL informar em quantas candidaturas ele aparece.

#### Scenario: Empresa com duas candidaturas
- **WHEN** Marco edita o texto da empresa
- **THEN** é avisado de que a mudança vale para as duas

### Requirement: Ver o documento enviado
O dossiê SHALL permitir abrir o documento enviado e consultar os anteriores.

#### Scenario: Antes da entrevista
- **WHEN** Marco abre o currículo enviado
- **THEN** vê o PDF exato que o recrutador recebeu, com a data

#### Scenario: Nada enviado
- **WHEN** nenhum documento foi anexado
- **THEN** o dossiê oferece anexar
