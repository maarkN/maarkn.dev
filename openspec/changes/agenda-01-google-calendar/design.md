## Context

Ver proposal.md e o ADR 0004. O site é self-hosted, com uma única pessoa usuária, sem SDK do Google, CSP com `form-action 'self'` e regra de não ter middleware em `/admin`.

## Goals / Non-Goals

**Goals:** ver e marcar com segurança; degradar bem quando o Google falha; não guardar agenda alheia.

**Non-Goals:** webhooks, várias contas, edição de compromissos pessoais, sincronização em segundo plano.

## Decisions

- **Cliente HTTP próprio, sem SDK.** São cinco chamadas; o SDK traria dependência grande ao servidor. Alternativa descartada: `googleapis`.
- **OAuth com PKCE e `state` ligado à sessão**, iniciado por Server Action e concluído em rota que exige sessão. O redirecionamento é navegação, então não esbarra em `form-action`.
- **Três escopos, e a escrita presa também no Google** (decisão de Marco, 2026-11-29): `calendar.calendarlist.readonly` (a lista, para escolher a semana), `calendar.events.readonly` (os compromissos de todos os calendários, só leitura) e `calendar.app.created` (criar "Entrevistas" e escrever só nos calendários que o próprio app criou). A regra do ADR 0004 vale duas vezes: o Google recusa escrita fora do que o app criou, e o servidor só escreve por `asWritableCalendar`. Alternativa descartada: `calendar.events`, que escreve em qualquer calendário da conta, deixava a regra só no servidor e não deixava o app criar o calendário (era preciso fazê-lo à mão). Uma conexão concedida com os escopos de antes pede para reconectar.
- **"Entrevistas" é o calendário que o app criou, reencontrado pelo id, nunca pelo nome.** O id fica na conexão; desconectar apaga a conexão, mas os vínculos das entrevistas guardam o calendário em que cada compromisso foi escrito, então reconectar a mesma conta acha o mesmo calendário em vez de criar um segundo (um "Entrevistas" que nunca recebeu compromisso não deixa rastro depois de desconectar: o app cria outro, e o vazio pode ser apagado no Google). Se nenhum desses ids está mais na conta (o calendário foi apagado no Google), o app cria outro e guarda o id novo: ao conectar, em `[ procurar de novo ]` e ao marcar uma entrevista, quando o Google não acha o calendário. Os compromissos do calendário apagado foram com ele: a conciliação lê cada compromisso no calendário em que ele foi escrito, então a entrevista que tinha compromisso lá volta a prevista na próxima leitura, como qualquer compromisso apagado; remarcada, ganha compromisso no "Entrevistas" novo, e desmarcada, só o vínculo esquece o antigo. Um "Entrevistas" oculto da lista no Google continua sendo o do app: a lista dos calendários inclui os ocultos. Um "Entrevistas" criado à mão, ou compartilhado por outra conta, não é adotado: com `calendar.app.created` o Google recusaria toda escrita nele; ele aparece na lista como qualquer outro calendário, só para leitura. Configurações só olha, nunca cria.
- **App OAuth interno ao Google Workspace de maarkn.dev** (decisão de Marco, 2026-11-29): a conta conectada é a `@maarkn.dev` e o público da tela de consentimento é **Internal**. Sem verificação do Google, sem o aviso de app não verificado e sem a expiração de sete dias do modo de teste. Muda o que o ADR 0004 dizia ("app OAuth em produção sem verificação"), ajustado nesta change. Agendas de uma conta Gmail entram na semana se compartilhadas com a conta `@maarkn.dev` ("Ver todos os detalhes"); escrever continua só em "Entrevistas", que é da conta `@maarkn.dev`.
- **Token cifrado com chave do ambiente**, separada do `AUTH_SECRET`, para poder ser trocada sozinha. Trocar a chave exige reconectar.
- **Conciliação na leitura**, com a marca de versão do compromisso para não reescrever à toa.
- **Pendência em vez de transação:** marcar grava primeiro e tenta o Google depois; a falha vira pendência visível. Uma transação distribuída com o Google não existe.
- **Data vinda de `upsert_interview` vira pendência, não compromisso** (decisão de Marco, 2026-11-30). Com o Google conectado, uma data dada, mudada ou tirada pela sincronização (`upsert_interview`, escopo `applications:write`) não escreve no Google: o que falta lá (criar, atualizar ou remover o compromisso) vira pendência no vínculo, que `schedule_interview` ou `[ tentar de novo ]` envia. Sem o Google conectado, nenhuma pendência. A chave da sincronização continua sem escrever na agenda. O requisito "Compromisso da entrevista" do spec delta `interviews` diz isso nos cenários "Data vinda da sincronização" e "Data vinda da sincronização sem Google".

### Propostas, a revisar no QA final de Marco

Decisões de implementação sem aprovação de Marco. Todas são reversíveis e nenhuma perde dado; cada uma que ele recusar vira uma rodada nova.

- **`list_calendar` concilia antes de responder** (proposta, a revisar no QA final de Marco). Como o dossiê, segue o compromisso que mudou no Google, então não é só leitura: `readOnlyHint: false`, `destructiveHint: false`, `idempotentHint: true`, e o que ela grava leva `lastMcpTool`/`lastApiKeyId`. A auditoria guarda só contagens, nenhum horário da semana. Fica no balde de leitura do limite de chamadas, que vem do escopo (`calendar:read`).
- **Configurações só lê** (proposta, a revisar no QA final de Marco). A tela nunca cria "Entrevistas" ao renderizar; criam conectar, `[ procurar de novo ]` e marcar uma entrevista quando o calendário guardado sumiu da conta.
- **`calendar:read` e `calendar:write` são opt-in** (proposta, a revisar no QA final de Marco). Nenhuma migração os dá a uma chave existente, e o atalho "[ só leitura ]" da tela de chaves os deixa de fora (`MCP_READ_PRESET`).
- **`unschedule_interview` tira a data e remove o compromisso** (proposta, a revisar no QA final de Marco). O Google o guarda na lixeira; nenhum registro do banco é apagado, e a tool tem `destructiveHint: true` para o cliente pedir confirmação.
- **Entrevista apagada por `revert_sync_run`** (proposta, a revisar no QA final de Marco). Se a rodada criou a entrevista e ela ganhou compromisso depois, a reversão apaga a entrevista (e o vínculo, em cascata), o compromisso fica em "Entrevistas", e `ajustes` diz isso.
- **O que um agente vê de um compromisso pessoal** (proposta, a revisar no QA final de Marco): `{ tipo: "ocupado", inicio, fim, diaInteiro }`, sem título, descrição, local, participantes nem nome do calendário. O texto dos compromissos de "Entrevistas" vem cercado como não confiável.
- **"Entrevistas" apagado inteiro no Google** (proposta, a revisar no QA final de Marco). As entrevistas que tinham compromisso nele voltam a previstas na próxima leitura, com o horário antigo no histórico, e precisam ser remarcadas; o mesmo se a conexão passar para outra conta Google. Alternativa, se Marco preferir: manter a data e deixar a pendência de criar no "Entrevistas" novo.

## Risks / Trade-offs

- [Público Internal só aceita contas da organização maarkn.dev] → É a conta que conecta. Um fork sem Google Workspace usa External publicado em produção e vê o aviso de app não verificado (DEPLOY.md §10).
- [Dois calendários chamados "Entrevistas", se Marco tiver feito um à mão] → Só o do app recebe escrita; o outro pode ser apagado ou renomeado no Google.
- [Google recusar escrita no "Entrevistas" reencontrado depois de reconectar] → A pendência mostra a recusa; apagar esse calendário no Google e `[ procurar de novo ]` cria outro.
- [Cota ou lentidão do Google] → Tempo limite curto, leitura só da semana pedida, mensagem com "tentar de novo". O tempo limite de quem chama vale também para renovar o token de acesso: o dossiê faz uma tentativa de 2,5 s por chamada.
- [Token roubado do banco] → Cifrado; revogação pelo próprio Google.

## Migration Plan

Migração aditiva. Sem as variáveis de ambiente, a integração fica desligada e nada muda. Volta: remover as variáveis.
