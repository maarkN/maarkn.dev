# Spec Delta

## ADDED Requirements

### Requirement: Compromisso da entrevista
Marcar uma entrevista com o Google conectado SHALL criar um compromisso ligado a ela, com empresa, vaga, etapa e o endereço do dossiê. Uma data que chega pela sincronização (`upsert_interview`, escopo `applications:write`) MUST NOT escrever no Google: com o Google conectado, SHALL virar pendência do compromisso, e a resposta MUST dizer o que falta e o que o envia.

#### Scenario: Entrevista marcada
- **WHEN** uma etapa recebe data e hora por `schedule_interview`
- **THEN** existe um compromisso em "Entrevistas" no mesmo horário

#### Scenario: Google fora do ar
- **WHEN** o compromisso não pode ser criado
- **THEN** a entrevista fica marcada, com a pendência visível e a opção de tentar de novo

#### Scenario: Data vinda da sincronização
- **WHEN** o Google está conectado e `upsert_interview` dá, muda ou tira a data de uma entrevista, inclusive de uma que nasce com data
- **THEN** a entrevista fica como a chamada disse, nada é escrito no Google, e o que falta lá (criar, atualizar ou remover o compromisso) vira pendência, visível no dossiê e na resposta da tool, até "tentar de novo", `schedule_interview` (criar ou atualizar) ou `unschedule_interview` (remover) enviá-la

#### Scenario: Remoção pendente enviada
- **WHEN** a pendência é remover o compromisso e `unschedule_interview` é chamada
- **THEN** o compromisso sai de "Entrevistas" e a entrevista fica como a sincronização deixou: prevista, ou cancelada com a data

#### Scenario: Data vinda da sincronização sem Google
- **WHEN** o Google não está conectado e `upsert_interview` dá data a uma entrevista que não tem compromisso
- **THEN** a entrevista fica com a data e nenhuma pendência é criada

#### Scenario: Compromisso escrito antes de desconectar
- **WHEN** o Google foi desconectado depois de a entrevista ganhar compromisso, e `upsert_interview` muda ou tira a data dela
- **THEN** nada é escrito no Google, e o que falta lá fica pendente, com a explicação de conectar antes de tentar de novo

### Requirement: Mudança feita no Google
Uma entrevista ligada a um compromisso SHALL acompanhar, na próxima leitura, o horário dele. Se o compromisso foi apagado, a entrevista MUST voltar a prevista e MUST NOT ser excluída.

#### Scenario: Remarcada no celular
- **WHEN** o compromisso muda para outro dia e o dossiê é aberto
- **THEN** a entrevista mostra o novo dia, e o histórico registra a remarcação

#### Scenario: Apagada no Google
- **WHEN** o compromisso é apagado e o dossiê é aberto
- **THEN** a entrevista aparece como prevista, com as anotações preservadas

#### Scenario: Entrevista já realizada
- **WHEN** o compromisso de uma entrevista realizada é apagado
- **THEN** a entrevista não muda
