## ADDED Requirements

### Requirement: Duas personas
Cada conversa do Rádio SHALL ter uma de duas personas, sorteada quando o visitante abre o Rádio pela primeira vez na página: a Torre de Goiânia, um controlador de voo (Goiânia Tower), ou o Engenheiro de corrida (Race engineer), em português e inglês. O nome da persona SHALL aparecer na janela e no rótulo de cada resposta. "Trocar canal" | "Switch channel" SHALL passar à outra persona e começar uma conversa nova, sem as mensagens e sem o nome do visitante.

#### Scenario: Sorteio
- **WHEN** muitos visitantes abrem o Rádio
- **THEN** cada persona aparece em cerca de metade das conversas

#### Scenario: Mesma página
- **WHEN** o visitante fecha e reabre o Rádio sem recarregar a página
- **THEN** a persona e a conversa continuam as mesmas

#### Scenario: Recarregar
- **WHEN** o visitante recarrega a página e abre o Rádio
- **THEN** a persona é sorteada de novo, e a conversa começa do zero

#### Scenario: Trocar canal
- **WHEN** o visitante troca de canal no meio de uma conversa
- **THEN** a outra persona cumprimenta, e as mensagens e o nome anteriores somem

#### Scenario: Troca com resposta chegando
- **WHEN** uma resposta ainda está chegando e o visitante troca de canal
- **THEN** a resposta é interrompida antes da troca

### Requirement: Saudação e nome
A primeira mensagem de toda conversa SHALL ser a saudação da persona, em português e inglês, com o cumprimento pela hora do relógio do visitante, perguntando como chamá-lo. O nome SHALL ser opcional. Quando a resposta à saudação é só um nome, o Rádio SHALL guardá-lo na memória da página e responder sem consultar a assistente; o nome MUST NOT ser enviado ao servidor nem gravado no navegador.

#### Scenario: Torre à tarde
- **WHEN** a Torre abre a conversa às 15h, em português
- **THEN** a saudação é "Boa tarde, aqui é da central de comandos de Goiânia, Brasil. Vou conduzir seu voo até o destino desejado. Pode me confirmar seu nome?"

#### Scenario: Cumprimento pela hora
- **WHEN** o relógio do visitante marca 9h, 15h ou 20h
- **THEN** o cumprimento é "Bom dia", "Boa tarde" ou "Boa noite" | "Good morning", "Good afternoon" ou "Good evening": manhã das 5h às 11h59, tarde das 12h às 17h59, noite no resto do dia

#### Scenario: Madrugada
- **WHEN** o relógio do visitante marca 0h30
- **THEN** o cumprimento é "Boa noite" | "Good evening"

#### Scenario: Visitante diz o nome
- **WHEN** o visitante responde "Me chamo Ana"
- **THEN** o Rádio responde, na Torre, "Certo, Ana, estou aqui para te auxiliar. Há alguma informação que deseja saber?" e, no Engenheiro, "Prazer, Ana. Quer um resumo da carreira do Marco ou prefere conhecer um projeto?", nenhuma requisição sai do navegador, e as respostas seguintes chamam a visitante de Ana

#### Scenario: Pergunta no lugar do nome
- **WHEN** o visitante responde à saudação com uma pergunta
- **THEN** a pergunta vai à assistente, e nenhum nome é guardado

#### Scenario: Cumprimento não é nome
- **WHEN** o visitante responde "Oi"
- **THEN** "Oi" não vira o nome do visitante

#### Scenario: Concordar ou rir não é nome
- **WHEN** o visitante responde "Beleza", "Legal", "Cool", "kkk" ou "hmm"
- **THEN** a resposta não vira o nome do visitante

#### Scenario: Nome de um tema, apresentado
- **WHEN** o visitante responde "Me chamo Marco"
- **THEN** o Rádio guarda "Marco" como o nome, e "Marco" sozinho continua uma pergunta sobre Marco

#### Scenario: Nome esquecido
- **WHEN** o visitante recarrega a página ou troca de canal
- **THEN** o Rádio não lembra o nome

### Requirement: Linguagem simples
As respostas do Rádio SHALL ser escritas, em português e inglês, para quem não conhece aviação nem automobilismo: a persona aparece no tom da saudação e na abertura das respostas ("Rota confirmada" | "Course confirmed" na Torre, quando a pergunta é uma sugestão ou suas palavras apontam um tema, e "Na escuta" | "Loud and clear" quando não apontam; "Recebido" | "Copy" no Engenheiro), e a informação vem em palavras do dia a dia, no idioma da página.

#### Scenario: Pergunta técnica
- **WHEN** o visitante pergunta qual é a stack de Marco
- **THEN** a resposta nomeia as tecnologias e o que Marco faz com elas, sem jargão de aviação ou de corrida no lugar da informação

#### Scenario: Fora do assunto
- **WHEN** o visitante pergunta algo que não é sobre Marco nem sobre o trabalho dele
- **THEN** o Rádio diz com o que pode ajudar e sugere os temas, e a Torre abre com "Na escuta" | "Loud and clear", sem confirmar uma rota

### Requirement: Sugestões
O Rádio SHALL oferecer como sugestões os temas Resumo, Liderança, Projetos, Talk+, Stack, Idiomas, Contato e Currículo (Overview, Leadership, Projects, Talk+, Stack, Languages, Contact, CV). Escolher uma SHALL enviar a pergunta dela, em português e inglês; a resposta de um tema que tem seção na home SHALL terminar com "Ver seção" | "Go to section", que leva a ela, e a de Currículo, com "Baixar currículo" | "Download CV".

#### Scenario: Ir à seção
- **WHEN** o visitante escolhe Talk+ e a resposta termina
- **THEN** "Ver seção" leva ao Talk+ na home, e o Rádio fecha

#### Scenario: Ir à seção de outra página
- **WHEN** o visitante, numa página interna, ativa "Ver seção" com um clique ou com `Enter`
- **THEN** a home abre na seção sem recarregar o documento, o foco vai ao título da seção, e a conversa continua lá na próxima abertura

#### Scenario: Currículo
- **WHEN** o visitante escolhe Currículo
- **THEN** a resposta oferece o download do mesmo PDF de "Baixar currículo" da home

#### Scenario: Resposta em andamento
- **WHEN** uma resposta ainda está chegando
- **THEN** as sugestões e o envio ficam indisponíveis até ela terminar ou ser interrompida

#### Scenario: Teclado
- **WHEN** o visitante escolhe uma sugestão pelo teclado
- **THEN** o foco volta ao campo da pergunta

### Requirement: Mesma assistente e mesmos limites
O Rádio SHALL usar a assistente que já existe, com os mesmos limites, o mesmo registro no backoffice e a mesma resposta aos poucos do `ask` da Versão CLI. A persona da conversa SHALL acompanhar cada pergunta e ser conferida no servidor: sem persona, ou com uma persona desconhecida, a resposta MUST seguir a voz neutra, a mesma do `ask`.

#### Scenario: Limite compartilhado
- **WHEN** o visitante esgotou o limite de mensagens pelo `ask` da Versão CLI
- **THEN** o Rádio mostra o limite, com a hora de voltar a perguntar e o e-mail

#### Scenario: Persona desconhecida
- **WHEN** chega ao servidor uma pergunta com uma persona que não existe
- **THEN** a resposta vem na voz neutra, sem erro

#### Scenario: Versão CLI
- **WHEN** o visitante pergunta pelo `ask` da Versão CLI
- **THEN** a resposta vem na voz neutra, sem persona

### Requirement: Respostas simuladas por persona
Sem modelo de IA configurado, cada persona SHALL responder com respostas preparadas, no idioma da página: uma por tema (os oito das sugestões), escolhida pelas palavras da pergunta, e, quando nenhum tema é reconhecido, a lista do que o Rádio sabe responder. Sem persona, a resposta simulada SHALL ser a da voz neutra.

#### Scenario: Tema reconhecido
- **WHEN** não há modelo configurado e o visitante pergunta à Torre, em português, "onde ele mora?"
- **THEN** a resposta começa com "Rota confirmada" e diz "Português nativo, inglês intermediário alto e alemão iniciante. Marco mora em Goiânia, no fuso de Brasília, UTC−3."

#### Scenario: Tema desconhecido
- **WHEN** não há modelo configurado e a pergunta não corresponde a nenhum tema
- **THEN** depois da abertura da persona ("Na escuta" | "Loud and clear" na Torre, "Recebido" | "Copy" no Engenheiro, com o nome quando há), a resposta é "Posso te ajudar com a carreira, os projetos, a stack, os idiomas e o contato do Marco. Selecione um tema abaixo." | "I can help with Marco’s career, projects, stack, languages or contact details. Choose a topic below."

#### Scenario: Limite sem modelo
- **WHEN** não há modelo configurado e o visitante passa do limite
- **THEN** vê o mesmo aviso de limite

### Requirement: Teclado, leitura e movimento
A janela do Rádio SHALL prender o foco enquanto está aberta, anunciar cada mensagem nova uma vez e animar só a mensagem que acabou de chegar, em português e inglês. Com movimento reduzido, nada SHALL se mover.

#### Scenario: Leitor de tela
- **WHEN** chega uma resposta
- **THEN** o leitor de tela a anuncia uma vez, sem repetir as anteriores, também quando ela diz as mesmas palavras da anterior

#### Scenario: Só teclado
- **WHEN** o visitante usa só o teclado
- **THEN** alcança o campo, as sugestões, "Trocar canal", "Interromper" e fechar, e o foco não sai da janela

#### Scenario: Conversa longa
- **WHEN** a conversa fica maior que a janela
- **THEN** as mensagens rolam dentro da janela, a página atrás não rola, e a última mensagem fica à vista

#### Scenario: Movimento reduzido
- **WHEN** o visitante usa movimento reduzido
- **THEN** as mensagens aparecem sem animação, e a janela abre e fecha sem animação

## MODIFIED Requirements

### Requirement: Abrir a assistente
O Rádio, a assistente do site, SHALL abrir numa janela a partir de qualquer página, pelo botão do Rádio, sem tirar o visitante de onde está, em português e inglês, com a persona, a saudação, as sugestões, o campo da pergunta e o aviso de que responde com base no CV e nos projetos de Marco e pode errar. A resposta SHALL chegar aos poucos e poder ser interrompida. O código do Rádio SHALL ser baixado só na primeira abertura.

#### Scenario: Pergunta sugerida
- **WHEN** o visitante escolhe uma pergunta sugerida
- **THEN** a resposta aparece aos poucos e pode ser interrompida

#### Scenario: Pergunta digitada
- **WHEN** o visitante envia "Qual é a stack principal do Marco?"
- **THEN** a resposta aparece aos poucos, e o campo fica vazio para a próxima

#### Scenario: Fechar
- **WHEN** o visitante pressiona `Esc`, escolhe fechar ou toca fora da janela
- **THEN** a janela fecha e o foco volta ao botão que a abriu

#### Scenario: Reabrir
- **WHEN** o visitante abre o Rádio de novo na mesma página
- **THEN** a conversa continua lá, e o foco vai ao campo da pergunta

#### Scenario: Pergunta vinda da busca
- **WHEN** a busca do site envia ao Rádio uma frase sem resultado
- **THEN** o Rádio abre e envia a frase como pergunta

#### Scenario: Pergunta vinda da busca com resposta chegando
- **WHEN** a busca envia uma frase enquanto uma resposta ainda chega, ou com o limite atingido
- **THEN** a frase espera e vai como pergunta assim que a resposta termina ou o limite passa

#### Scenario: Falha ao baixar
- **WHEN** o código do Rádio não chega na primeira abertura
- **THEN** o botão continua no lugar, e o próximo clique tenta de novo

#### Scenario: Celular
- **WHEN** o Rádio é aberto em 390 px
- **THEN** a janela fica presa à base da tela, o campo continua visível com o teclado aberto, e nada transborda na horizontal

### Requirement: Endereço antigo do chat
`/{lang}/chat` SHALL abrir a home com o Rádio aberto, no idioma do endereço, e o endereço MUST perder o pedido de abertura, para que recarregar não abra o Rádio de novo.

#### Scenario: Link antigo
- **WHEN** o visitante abre `/en/chat`
- **THEN** vê a home em inglês com o Rádio aberto

#### Scenario: Recarregar
- **WHEN** o visitante recarrega a página depois disso
- **THEN** a home abre com o Rádio fechado

## REMOVED Requirements

### Requirement: Âncoras antigas
**Reason**: Os endereços de seção são da home, que ganhou endereços novos; a regra passa para a spec da home, com todas as âncoras antigas.
**Migration**: Ver "Endereços antigos da home" em `site-home`: `#contact`, `#projects` e `#about` continuam levando às seções equivalentes.
