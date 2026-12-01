## 1. Pré-condições

- [x] 1.1 Medir o tamanho dos PDFs reais de Marco e confirmar que 2 MB cobre todos; registrar no PR. Fechada por decisão: Marco fixou o limite em 3 MB (3 MiB) em 2026-11-29 (design.md)

## 2. Guarda

- [x] 2.1 Criar o documento enviado (candidatura, tipo, nome, tamanho, hash, conteúdo, data de envio); migração aditiva aplicada em banco vazio
- [x] 2.2 Aceitar só PDF, conferindo a assinatura do arquivo e não só a extensão; testes com PDF válido, imagem renomeada, arquivo vazio e acima do limite
- [x] 2.3 Recusar alteração e exclusão depois do envio, no servidor; teste

## 3. Leitura

- [x] 3.1 Rota que exige sessão, com `Cache-Control: private, no-store`, tipo fixo e nome seguro; testes sem sessão (401 ou redirecionamento), com sessão e com id inexistente (404)
- [x] 3.2 Confirmar que a listagem de candidaturas não carrega o conteúdo do arquivo; teste que inspeciona a consulta

## 4. MCP

- [x] 4.1 `attach_sent_document` (escopo `applications:write`), idempotente pelo hash; testes de repetição, arquivo inválido e chave sem escopo
- [x] 4.2 `get_application` devolve só metadados; auditoria registra tamanho e hash, nunca o conteúdo; testes

## 5. Fechamento

- [x] 5.1 Atualizar `DEPLOY.md` (o backup cobre os arquivos e cresce com eles); verificar pela leitura
- [x] 5.2 Gates: `pnpm lint`, `pnpm test` e `pnpm build` (sem `DATABASE_URL`) passam; `openspec validate --all --strict` passa

## 6. Decisões de Marco e revisão (2026-11-29)

- [x] 6.1 Limite de 3 MB (3 MiB) em constante, CHECK, mensagens e documentação; teto do corpo do MCP só o necessário para um PDF de 3 MB em base64 com o envelope; teste no limite pela rota (exatamente 3 MiB entra, um byte a mais é recusado citando 3 MB)
- [x] 6.2 Candidatura com documento enviado: `deleteApplication` e o diálogo dizem que ela não pode ser excluída e por quê; `revert_sync_run` recusa a rodada que a criou, sem desfazer nada nem marcá-la como revertida; testes no banco de mentira e no Postgres
- [x] 6.3 `DEPLOY.md` com o caminho de volta a um dump que funciona, executado numa base própria
- [x] 6.4 Teto de 10 documentos enviados por candidatura, na gravação e no banco, com teste de concorrência; número aprovado por Marco em 2026-11-30
