## Context

Ver proposal.md, `docs/design/site.md` e `docs/design/projecao.md`. As fontes de dados já existem no servidor; o texto novo vai para os dicionários.

## Goals / Non-Goals

**Goals:** página completa sem JavaScript; interação progressiva; trilho acessível.

**Non-Goals:** partículas e voo (`rebrand-04-projection`), edição de textos pelo backoffice.

## Decisions

- **Servidor renderiza as seções; ilhas pequenas no cliente** para o trilho, as dores, o processo, as tecnologias e o contato. Uma ilha única levaria o texto inteiro para o JavaScript.
- **O trilho é uma lista de âncoras reais**, com a aparência de "não descoberta" só em CSS. A alternativa, esconder do teclado até a descoberta, contraria a spec de acessibilidade.
- **Cada seção declara dois marcadores de posição**, para a projeção e para a tag. A `rebrand-04-projection` só os lê; assim a home fica pronta e testável antes.
- **A assistente reusa o cliente de chat existente**, carregado ao abrir.
- **O trilho fica sobre a página, e toda página abre espaço para ele.** Ele é fixo à esquerda a partir de 1180 px e transparente; `--site-rail` (`src/app/site.css`) é a margem que a home, as páginas internas e o rodapé deixam. Sem ela, as páginas internas tinham o texto embaixo das tags.
- **Abas à mão no processo e nas tecnologias.** `HoloTabs` só põe no HTML o painel escolhido e guarda a escolha para si; aqui todo painel precisa estar no HTML, lido um depois do outro sem JavaScript, e o processo escolhe sozinho. As duas montam `role="tab"` sobre `HoloButton`; a exceção está no `AGENTS.md` da raiz.
- **O limite da assistente dura até a hora que a rota deu** (proposta, a revisar no QA final de Marco). Enquanto dura, nada é enviado, nem pelo botão, nem pelo Enter, nem pela pergunta vinda da busca, que espera no campo; na hora, o aviso some e a pergunta pode ir. A alternativa, manter o aviso até um novo envio, deixaria o botão parecendo desligado sem estar.

## Risks / Trade-offs

- [Layout muda quando a projeção chegar] → Os marcadores já reservam o espaço, então não há salto.
