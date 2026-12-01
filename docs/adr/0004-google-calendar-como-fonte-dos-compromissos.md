---
status: accepted
---

# O Google Calendar é a fonte dos compromissos; o backoffice só escreve em um calendário

Marco já organiza o dia no Google Calendar, inclusive pelo celular, então uma cópia no banco nasceria desatualizada. Os compromissos são lidos ao vivo, e o backoffice só grava em um calendário dedicado, "Entrevistas". A Entrevista guarda a ligação com o compromisso e se ajusta na próxima leitura: se o horário mudou no Google, ela acompanha; se o compromisso foi apagado lá, ela volta a ficar sem data, e nunca é excluída.

## Considered Options

- **Sincronizar tudo para o banco, com webhook.** Traria o dia inteiro, com dados de terceiros, para um banco que não precisa deles, e um endpoint público a mais.
- **Só mostrar a agenda embutida do Google.** Não liga a entrevista à candidatura nem serve às skills.

## Consequences

- Nenhum participante é adicionado e nenhum convite sai do sistema, para que marcar uma entrevista jamais avise o recrutador sem querer.
- Agentes veem compromissos pessoais apenas como "ocupado".
- O próprio Google prende a escrita: o app cria "Entrevistas" e só tem permissão de escrever nos calendários que criou; os outros, ele só lê.
- O app OAuth é interno ao Google Workspace de maarkn.dev (público Internal), e a conta conectada é a `@maarkn.dev`: sem verificação do Google e sem a expiração de sete dias do modo de teste.
- Uma entrevista só percebe a mudança quando alguém abre a agenda, o dossiê ou consulta pelo MCP.
