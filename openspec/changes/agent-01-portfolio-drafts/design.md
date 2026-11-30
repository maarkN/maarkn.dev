## Context

Ver proposal.md e o ADR 0005. O servidor MCP já tem escopo por tool, limite, auditoria e recusa de chave `visibility`. A regra "não existe `create_*`" continua: a chave natural é o `slug`.

## Goals / Non-Goals

**Goals:** nenhum caminho em que um agente publique algo que Marco não viu; publicação reversível.

**Non-Goals:** fluxo de aprovação com várias pessoas, rascunho de carreira ou de notas, agendamento.

## Decisions

- **Revisão = hash do rascunho (o id e o conteúdo proposto) mais o hash do projeto publicado.** Um número de versão não detectaria edição feita no backoffice entre a revisão e a publicação. O id entra porque o conteúdo volta: desfazer restaura as colunas de antes, e a mesma proposta de novo daria a revisão antiga, que publicaria sem nada ser mostrado. Um rascunho publicado fica fechado, então a proposta repetida é outro rascunho, com outra revisão.
- **O rascunho guarda o conteúdo completo proposto**, e a comparação é calculada na leitura, para nunca mostrar diferença contra um estado antigo.
- **Escopo separado, sem herança**, em vez de confirmação por texto. Confirmação digitada o próprio agente consegue escrever; posse da chave, não.
- **Estado anterior guardado na publicação**, o bastante para desfazer uma vez. Histórico completo fica para quando houver necessidade.
- **Desfazer não perde nada calado.** Um campo que a publicação mudou e que foi editado depois dela perderia essa edição: a tela diz quais são e os manda junto, e um editado depois de a tela ser desenhada é recusado. Desfazer a criação de um projeto exclui o projeto, então a confirmação é a de uma exclusão: o nome digitado e o eco do comando. Desfazer a criação de um projeto que depois ganhou imagens, capa, posição de caso ou ligação com projeto de carreira é recusado, porque apagaria tudo isso; o caminho é excluir o projeto pela lista.
- **O desfazer mora na página de edição do projeto** do backoffice atual, até a tela de revisão da `rebrand-11-admin-screens` assumi-lo: a publicação entra na `main` com esta change, e o desfazer não pode esperar o cutover.
- **O desfazer leva a publicação que a tela mostrou** (proposta, a revisar no QA final de Marco): a tela manda o id da publicação, e o desfazer é recusado, sem mudar nada, quando ela não é mais a última, como publicar só aceita a revisão vista. Sem isso, um diálogo aberto antes de uma publicação nova desfazia a nova, que a confirmação não mostrou. O cartão e a confirmação dizem qual publicação é (quem publicou, quando e os campos que ela mudou), porque duas publicações da mesma chave no mesmo minuto teriam o mesmo texto. Depois de qualquer recusa, a página é redesenhada: o diálogo passa a nomear o campo editado, e o de uma publicação que deixou de ser a última fecha, porque o controle é chaveado pela publicação. Alternativa descartada: desfazer a nova mesmo assim, que tira do site algo que ninguém viu na confirmação.
- **As duas recusas do desfazer ficam** (decisão de Marco, 2026-11-30): (1) um campo editado no backoffice depois da publicação só é sobrescrito se a confirmação o nomear; (2) desfazer a criação de um projeto que depois ganhou imagem, capa, posição de caso ou ligação com projeto de carreira é recusado. O requisito "Desfazer" do spec delta `portfolio-drafts` ganha os dois cenários.

## Risks / Trade-offs

- [Marco usa a chave de publicar no dia a dia] → A tela de chaves avisa, e a documentação do plugin separa as duas.
- [Injeção em texto de vaga] → O agente que lê vaga usa a chave sem `portfolio:publish`; a skill de publicar não é iniciada pelo modelo.
