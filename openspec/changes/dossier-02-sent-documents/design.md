## Context

Ver proposal.md. O lugar do arquivo já está decidido no ADR 0002: no Postgres, servido por rota com sessão, imutável depois do envio. Este documento registra o resto, que envolve migração e segurança. As decisões abaixo foram tomadas na implementação e esperam a aprovação de Marco no PR.

## Goals / Non-Goals

**Goals:** guardar, servir com sessão e travar a imutabilidade no banco; anexo por agente sem que o arquivo passe pela auditoria nem volte para um agente.

**Non-Goals:** tela de anexar e de histórico (`rebrand-11-admin-screens`, tarefa 2.4); medir os PDFs reais (tarefa 1.1, de Marco).

## Decisions

- **Imutabilidade no banco.** Um gatilho recusa UPDATE, DELETE e TRUNCATE em `SentDocument`, e um CHECK confere tamanho (1 byte a 2 MB), hash, a assinatura `%PDF-` e o `.pdf` do nome. O código checa antes, com a explicação em pt-BR; o banco segura quem escrever sem passar por ele (SQL à mão, uma tela futura). Alternativa descartada: só a camada de aplicação, que um `update` esquecido atravessaria.
- **A candidatura que tem documento enviado não pode ser apagada.** A chave estrangeira é `ON DELETE RESTRICT`. Com `CASCADE` o documento sairia junto, contra o "não pode ser excluído" do spec; com `SET NULL` ele ficaria órfão, e o gatilho recusaria o próprio `SET NULL`. A exclusão de candidatura existente (`deleteApplication`) passa a falhar com a mensagem genérica dela quando há documento enviado.
- **Sem sessão, 401, antes de ler o banco.** A tarefa aceita 401 ou redirecionamento. O login não tem volta para o endereço pedido, então redirecionar não abriria o documento depois de entrar. A resposta é igual exista o documento ou não.
- **Endereço sob `/admin/applications/[id]/sent-documents/[documentId]`, sem `.pdf` no fim.** Documento de outra candidatura no endereço é 404. Sem a extensão, uma CDN que guarda por extensão não trata o arquivo como estático; `private, no-store` cobre o resto.
- **Idempotência pelo par candidatura e sha256**, com `@@unique`. Duas chamadas simultâneas do mesmo arquivo dão uma linha: a segunda bate na unicidade e lê a primeira. Uma repetição com outro tipo, nome ou data não muda nada, e a resposta diz quais campos foram ignorados.
- **A auditoria guarda tamanho e hash.** O resumo genérico guardaria os primeiros 2.000 caracteres do base64. Cada tool pode declarar `auditArgs`, e o servidor o usa em toda linha da chamada, a da recusa por escopo inclusive; se o resumo falhar, fica um marcador, nunca os argumentos crus.
- **Fora da rodada de sincronização.** `attach_sent_document` não aceita `syncRunId`, e a proveniência que grava não tem rodada: `revert_sync_run` não tenta apagar o que o banco recusaria.
- **Metadados no dossiê, sem tela.** `get_application` e a carga do dossiê do backoffice trazem nome, tipo, tamanho, hash, data e endereço, do mais recente ao mais antigo de cada tipo; a tela é da `rebrand-11`. Até lá, o endereço vem por `get_application`.
- **Limite de 2 MB = 2.097.152 bytes.** O corpo de `/api/mcp` (4 MiB) cabe um PDF de 2 MB em base64 (~2,8 MB); acima de ~3 MB o corpo é recusado antes da tool, com a mensagem dizendo o limite do documento.

## Risks / Trade-offs

- [O dump antes do deploy cresce com os arquivos, e são 5 guardados] → `DEPLOY.md` mostra como medir; mover para fora do banco é change própria (ADR 0002).
- [Candidatura com documento enviado não se apaga, nem por engano corrigido] → Decisão a confirmar no PR. Se Marco preferir que o documento saia junto com a candidatura, o gatilho pode deixar passar o DELETE quando a candidatura já não existe e a chave vira `CASCADE`, numa migração aditiva.
- [O CSP do site (`object-src 'none'`, `frame-ancestors 'none'`) vale também para o PDF] → Verificado: o Chrome abre o PDF. Embutir o PDF num quadro do dossiê (`rebrand-11`) vai exigir outro `frame-ancestors` nessa rota.

## Migration Plan

`20261129100000_sent_documents` é aditiva: tipo, tabela, CHECK e gatilhos novos. Aplicada pelo `migrate` do deploy depois do dump. Voltar o código não exige voltar o banco: a versão anterior ignora a tabela, mas não apaga candidatura que tenha documento enviado.
