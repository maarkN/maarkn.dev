## Context

Ver proposal.md. O lugar do arquivo já está decidido no ADR 0002: no Postgres, servido por rota com sessão, imutável depois do envio. Este documento registra o resto, que envolve migração e segurança. As decisões abaixo foram tomadas na implementação; as três que esperavam Marco ele tomou em 2026-11-29 (seção própria), e o teto de documentos por candidatura espera a revisão dele no PR.

## Goals / Non-Goals

**Goals:** guardar, servir com sessão e travar a imutabilidade no banco; anexo por agente sem que o arquivo passe pela auditoria nem volte para um agente.

**Non-Goals:** tela de anexar e de histórico (`rebrand-11-admin-screens`, tarefa 2.4). A medição dos PDFs reais (tarefa 1.1) foi substituída pela decisão de Marco sobre o limite.

## Decisões de Marco (2026-11-29)

1. **O limite do documento enviado é 3 MB, contados em MiB: 3.145.728 bytes.** Substitui os 2 MB da proposta e fecha a tarefa 1.1. Está em `SENT_DOCUMENT_MAX_BYTES`, no CHECK `SentDocument_file` (a migração ainda não foi aplicada em produção, então mudou no lugar) e nas mensagens.
2. **Mantém-se `ON DELETE RESTRICT`:** a candidatura que tem documento enviado não pode ser excluída.
3. **Mantém-se 401 sem sessão** na rota do PDF, em vez de redirecionar para o login.

## Decisions

- **Imutabilidade no banco.** Um gatilho recusa UPDATE, DELETE e TRUNCATE em `SentDocument`, e um CHECK confere tamanho (1 byte a 3 MB), hash, a assinatura `%PDF-` e o `.pdf` do nome. O código checa antes, com a explicação em pt-BR; o banco segura quem escrever sem passar por ele (SQL à mão, uma tela futura). Alternativa descartada: só a camada de aplicação, que um `update` esquecido atravessaria.
- **A candidatura que tem documento enviado não pode ser apagada.** A chave estrangeira é `ON DELETE RESTRICT`. Com `CASCADE` o documento sairia junto, contra o "não pode ser excluído" do spec; com `SET NULL` ele ficaria órfão, e o gatilho recusaria o próprio `SET NULL`. Quem tentar excluir ouve o motivo: `deleteApplication` conta os documentos enviados antes (e de novo se o DELETE falhar, para o anexo que chega no meio) e responde "Esta candidatura tem 1 documento enviado e por isso não pode ser excluída…"; a listagem conta os documentos (`_count`, sem carregar o arquivo) e o diálogo de exclusão mostra a mesma frase, sem o campo do nome nem o botão de excluir. O backoffice só existe em pt-BR (A4), então a frase só tem essa língua. O diálogo dizia que "documentos, eventos e checklist vão junto": os textos do vault já ficavam (`SetNull`) e o documento enviado segura a candidatura; o texto passou a dizer o que vai (eventos, entrevistas, checklist) e o que fica.
- **Sem sessão, 401, antes de ler o banco.** A tarefa aceita 401 ou redirecionamento. O login não tem volta para o endereço pedido, então redirecionar não abriria o documento depois de entrar. A resposta é igual exista o documento ou não.
- **Endereço sob `/admin/applications/[id]/sent-documents/[documentId]`, sem `.pdf` no fim.** Documento de outra candidatura no endereço é 404. Sem a extensão, uma CDN que guarda por extensão não trata o arquivo como estático; `private, no-store` cobre o resto.
- **Idempotência pelo par candidatura e sha256**, com `@@unique`. Duas chamadas simultâneas do mesmo arquivo dão uma linha: a segunda bate na unicidade e lê a primeira. Uma repetição com outro tipo, nome ou data não muda nada, e a resposta diz quais campos foram ignorados.
- **A auditoria guarda tamanho e hash.** O resumo genérico guardaria os primeiros 2.000 caracteres do base64. Cada tool pode declarar `auditArgs`, e o servidor o usa em toda linha da chamada, a da recusa por escopo inclusive; se o resumo falhar, fica um marcador, nunca os argumentos crus.
- **Fora da rodada de sincronização.** `attach_sent_document` não aceita `syncRunId`, e a proveniência que grava não tem rodada: `revert_sync_run` não tenta apagar o documento.
- **A rodada que criou uma candidatura que depois recebeu documento enviado não se reverte.** Reverter apagaria a candidatura, e o `RESTRICT` recusa. Antes, a reversão desfazia o resto, deixava a recusa crua do Prisma (com o caminho do servidor) em `falhas` e marcava a rodada como revertida, e uma segunda chamada respondia "já foi revertida". Agora, antes de desfazer qualquer fato, ela procura as candidaturas que a rodada criou e que hoje têm documento enviado; se houver, recusa dizendo quais, não desfaz nada e a rodada continua como estava. O `dryRun` mostra o mesmo em `plano.bloqueios`. Se o documento chegar entre a checagem e o DELETE, a falha diz o motivo e a rodada não é marcada como revertida, e a chamada seguinte para na checagem. Alternativa descartada: desfazer o resto e pular a candidatura, que deixaria uma rodada "revertida" com uma criação de pé.
- **Metadados no dossiê, sem tela.** `get_application` e a carga do dossiê do backoffice trazem nome, tipo, tamanho, hash, data e endereço, do mais recente ao mais antigo de cada tipo; a tela é da `rebrand-11`. Até lá, o endereço vem por `get_application`.
- **Limite de 3 MB = 3.145.728 bytes, e o corpo de `/api/mcp` cresce só o que ele pede.** Um PDF de 3 MiB em base64 tem 4.194.304 caracteres, exatamente os 4 MiB que eram o teto do corpo; com o envelope JSON-RPC, não cabia. O padrão de `MCP_MAX_BODY_BYTES` passa a 4.210.688 bytes, o base64 do maior documento mais 16 KiB (`src/lib/mcp/body-limit.ts`). O envelope comum tem 216 bytes; o maior que as tools aceitam (chave e nome de 300 caracteres escapados em `\uXXXX`, data com fuso, prefixo `data:`, JSON indentado) tem 3.816, e sobram 12.568. Um byte acima de 3 MB ainda cabe no corpo e chega à tool, que recusa dizendo o limite e os dois tamanhos em bytes (na borda, "3,0 MB" sozinho parecia caber); o zod do `contentBase64` deixa passar o corpo inteiro pelo mesmo motivo. Um corpo maior que o teto é 413, e a mensagem cita os 3 MB. Base64 com quebra de linha não cabe perto do limite (110 a 220 KB a mais), e a tool pede o base64 numa linha só. Se a produção define `MCP_MAX_BODY_BYTES`, o valor tem de ser pelo menos 4.210.688.

## Risks / Trade-offs

- [O dump antes do deploy cresce com os arquivos, e são 5 guardados] → `DEPLOY.md` mostra como medir; mover para fora do banco é change própria (ADR 0002).
- [Candidatura com documento enviado não se apaga, nem por engano corrigido] → Decidido por Marco em 2026-11-29: fica assim. Se um dia o documento tiver de sair junto com a candidatura, o gatilho passa a deixar o DELETE quando a candidatura já não existe e a chave vira `CASCADE`, numa migração aditiva.
- [O CSP do site (`object-src 'none'`, `frame-ancestors 'none'`) vale também para o PDF] → Verificado: o Chrome abre o PDF. Embutir o PDF num quadro do dossiê (`rebrand-11`) vai exigir outro `frame-ancestors` nessa rota.

## Migration Plan

`20261129100000_sent_documents` é aditiva: tipo, tabela, CHECK e gatilhos novos. Aplicada pelo `migrate` do deploy depois do dump. Voltar o código não exige voltar o banco: a versão anterior ignora a tabela, mas não apaga candidatura que tenha documento enviado.
