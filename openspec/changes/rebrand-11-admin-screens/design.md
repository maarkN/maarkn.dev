## Context

Ver proposal.md e `docs/design/backoffice.md`. A página atual do dossiê faz uma leitura única e espera a consulta para responder 404 de verdade; isso se mantém.

## Goals / Non-Goals

**Goals:** telas completas sobre as leituras e regras já entregues na `main`; nenhuma regra nova aqui.

**Non-Goals:** regra de negócio na tela.

## Decisions

- **Uma leitura do dossiê para painel e página**, com o painel por rota interceptada, para o endereço ser sempre o mesmo. O Next intercepta mais do que o dossiê: numa navegação a partir de qualquer tela das candidaturas, todo endereço um segmento abaixo delas, `board` e `new` inclusive. Os rewrites `dossierPanelScope` (`next.config.ts`) deixam a interceptação só para o dossiê, a partir da lista e do quadro; nenhum endereço muda.
- **A prévia usa os componentes do site**, com os dados do formulário. Um componente só de prévia divergiria.
- **A agenda desenha a própria grade.** Uma biblioteca de calendário pesaria e brigaria com o desenho; são cinco dias e uma coluna por sobreposição.
- **Marcar é otimista só na tela**: a pendência do Google vem do servidor.

## Risks / Trade-offs

- [Change grande] → Quatro blocos independentes; podem virar quatro PRs para a mesma change.

## Decisões tomadas na implementação

Todas reversíveis e sem perda de dado. Nenhuma foi aprovada por Marco: cada uma é **proposta, a revisar no QA final de Marco** (2026-12-01), e o que ele mudar vira uma rodada nova.

- **Descartar um rascunho é um estado novo, `discarded`**, por uma migração aditiva (`20261201120000_project_draft_discarded`, um valor a mais no enum). O rascunho sai da revisão, guarda quem descartou (`updatedBy`) e quando (`closedAt`), e aparece no histórico da revisão; nada é apagado. Como publicar, descartar exige a revisão mostrada: um rascunho que mudou depois não é jogado fora sem ser visto. A versão do app que não conhece o valor nunca o escreve e lê todo rascunho que não é `open` como fechado.
- **O painel do dossiê mostra o resumo** (situação, próxima entrevista, documento enviado, contatos, notas) e leva ao dossiê completo pelo mesmo endereço, carregado como documento. As nove abas ficam na página; `?tab=` abre uma delas.
- **Entrevista criada no backoffice ganha a chave `<pasta>#interview#admin-<hex>`**, para um agente poder nomeá-la nas tools de agenda sem colidir com as chaves numeradas que o vault usa.
- **A semana vai de segunda a sexta**, e mostra sábado ou domingo só quando há compromisso neles; as horas vão de 07:00 a 21:00 e esticam até o que estiver antes ou depois; o horário livre é a meia hora. No celular, um dia por vez, escolhido por botões acima da grade.
- **Compromisso avulso** (em "Entrevistas", sem entrevista) leva só título, data e duração, e é movido e removido direto no Google, que o guarda na lixeira. **Remover o compromisso de uma entrevista é desmarcá-la**: ela volta a prevista e nunca é excluída. Quem decide qual dos dois é o servidor, pelo vínculo que guarda, não o que o navegador manda; só sem compromisso no Google (a entrevista que a semana mostra do banco) vale a entrevista que a tela nomeia, e ela é procurada antes de qualquer escrita.
- **O documento enviado entra por Server Action**, por isso `experimental.serverActions.bodySizeLimit` passou a `4mb` (o PDF tem até 3 MB, mais o envelope do multipart). A tela recusa antes de enviar o arquivo acima do limite. O teto vale para toda Server Action do app, inclusive as que não pedem sessão, o contato do site e o login: um pedido anônimo pode levar até 4 MB antes de a action recusar. Se isso não servir, o anexo vai para um Route Handler com limite próprio e o teto volta a 1 MB.
- **Remover uma imagem da galeria pede o nome digitado** ("Imagem 2"), como uma exclusão (A11); o arquivo fica em `/uploads`, sem aparecer em lugar nenhum.
- **"Caso na home" é uma chave na coluna de ações da lista**, e os três casos, com a ordem, ficam num quadro acima dela. O quarto e o caso sem texto voltam como aviso de atenção, com o que fazer.
- **A prévia abre em português**, troca de idioma por dois botões e não é clicável (`inert`).
- **Sair sem salvar pergunta** num link do backoffice e no recarregar ou fechar (a pergunta do navegador); o botão de voltar do navegador não é interceptado.
- **As variantes `data-*` dos primitivos de `ui/`** agora casam com o que o Radix escreve; com isso, janelas, menus e o painel ganham a animação de entrada e saída que estava escrita e nunca valia, que a regra global de movimento reduzido continua colapsando.
