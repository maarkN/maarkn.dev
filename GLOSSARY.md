# maarkn.dev

Site público de portfólio de Marco Filho e o backoffice privado que acompanha a busca de vagas. Este arquivo fixa o significado das palavras; o nome entre crases é o identificador usado no código.

## Candidaturas

**Candidatura** (`Application`):
O acompanhamento de uma tentativa de entrar em uma empresa, do radar ao desfecho.
_Avoid_: Aplicação, app, inscrição

**Vaga** (`Job`):
O anúncio publicado por uma empresa. Existe mesmo que ninguém se candidate a ela.
_Avoid_: Oportunidade, posição

**Empresa** (`Company`):
Quem anuncia a vaga. O que se sabe sobre ela (`aboutMd`) vale para todas as candidaturas feitas lá.

**Intermediária** (`Company.vendorCompanyId`, `vendorFolderName`):
A consultoria de recrutamento ou body shop que anuncia ou contrata em nome de outra empresa. Entra entre parênteses no nome da pasta da candidatura: `Empresa (Intermediária)`.
_Avoid_: Vendor, agência, parceira

**Contexto do projeto** (`projectInfoMd`):
O produto ou o time em que se trabalharia se a candidatura desse certo.
_Avoid_: Projeto (sozinho)

**Entrevista** (`Interview`):
Uma etapa do processo seletivo, prevista ou marcada, com ou sem data.
_Avoid_: Etapa, meeting, call

**Situação da entrevista** (`InterviewStatus`):
Prevista (sem data), marcada (com data), realizada (com data) ou cancelada. O resultado de uma entrevista realizada é outra coisa.
_Avoid_: Status, estado

**Evento da candidatura** (`ApplicationEvent`):
Algo que aconteceu com a candidatura, registrado na linha do tempo. Não tem futuro.
_Avoid_: Evento (sozinho), compromisso

**Documento enviado** (`SentDocument`):
O PDF exato que o recrutador recebeu, currículo ou carta, guardado com a candidatura. Não muda nem é apagado depois do envio: mandar outro arquivo cria outro documento, e o anterior fica no histórico.
_Avoid_: Currículo (sozinho), anexo

**Motivo de encerramento** (`ClosureReason`):
A categoria que explica por que uma candidatura recusada ou retirada acabou. Silêncio do recrutador não é motivo, é estágio.
_Avoid_: Rejection cause, causa de rejeição

**Dossiê**:
Tudo o que se sabe sobre uma candidatura, reunido em um lugar.

## Agenda

**Compromisso**:
Um item do Google Calendar, ligado ou não a uma entrevista. É lido ao vivo; o que não é de entrevista nunca é gravado no banco, e um agente o vê só como "ocupado".
_Avoid_: Evento, reunião

**Entrevistas** (o calendário):
O calendário do Google em que o backoffice escreve, e o único. O backoffice o cria e o reencontra pelo id; um de mesmo nome feito à mão não é ele. Os compromissos dele não têm participantes e não avisam ninguém.
_Avoid_: Agenda (sozinho), calendário do backoffice

**Pendência do compromisso** (`InterviewCalendarLink.pending`):
O que o Google ainda não recebeu de uma entrevista: criar, atualizar ou remover o compromisso dela. A entrevista já está gravada; a pendência aparece no dossiê e se repete com "tentar de novo".
_Avoid_: Erro de sincronização, fila

## Portfólio

**Projeto** (`Project`):
Um item da vitrine pública do site.
_Avoid_: App, trabalho

**Projeto de carreira** (`CareerProject`):
O dossiê privado de um trabalho feito, do qual um projeto público pode derivar.
_Avoid_: Projeto (sozinho)

**Semente**:
O conteúdo dos projetos guardado no repositório: preenche o banco uma vez, dá texto ao projeto novo e aparece quando não há banco ou texto em nenhum dos idiomas. Nunca vence um texto do banco.
_Avoid_: Fallback, mock, texto padrão

**Caso de sucesso**:
Um dos três projetos escolhidos para abrir a home, contado como problema, trabalho e resultado.
_Avoid_: Destaque, featured

**Rascunho do projeto** (`ProjectDraft`):
Uma proposta de mudança em um projeto que ainda não aparece no site.
_Avoid_: Draft, versão

**Publicar**:
Levar um rascunho revisado por Marco para o site público.

**Revisão** (`revision`):
O identificador do que foi mostrado de um rascunho: qual rascunho, o conteúdo proposto e o projeto no ar naquele momento. Publicar exige a revisão, que muda quando qualquer um deles muda; a mesma proposta feita de novo depois de uma publicação é outro rascunho, com outra revisão.
_Avoid_: Versão

**Publicação** (`ProjectPublication`):
Uma vez em que um rascunho foi publicado. Guarda o conteúdo de antes, quem publicou e quem desfez; só a última de um projeto pode ser desfeita.

**Competência** (`Skill`):
Uma tecnologia ou prática que Marco domina.
_Avoid_: Skill (sozinho)

## Site

**Seção**:
Um dos oito blocos da home.
_Avoid_: Sessão

**Tag**:
O rótulo holográfico que apresenta uma seção e, depois de descoberto, vira item do trilho.
_Avoid_: Bullet, bullet point

**Trilho**:
O menu lateral que se monta à medida que as seções são descobertas.
_Avoid_: Menu, sidebar

**Projeção**:
O objeto de partículas que acompanha a rolagem e muda de forma a cada seção.
_Avoid_: Orb, partículas

**Linha-guia**:
O traço que liga a projeção à tag da seção atual.
_Avoid_: Leader, linha

**Holograma**:
O tratamento visual de tudo o que é interativo. O que não é interativo nunca é holograma.

**Versão CLI**:
A experiência de terminal do site, alternativa à home, com paletas e fontes próprias.
_Avoid_: Modo terminal, home antiga

## Operação

**Backoffice**:
A área privada do site, em `/admin`.
_Avoid_: Admin, painel, dashboard

**Skill de agente** (`maarkn-dev:*`):
Um comando que um agente de IA executa para operar o backoffice em nome de Marco.
_Avoid_: Skill (sozinho)

**Chave do dia a dia**:
A chave de API das skills de agente no uso de sempre, criada pelo modelo `[ dia a dia ]`: lê e escreve o funil, gera currículo e propõe rascunhos. Nunca tem `portfolio:publish`.
_Avoid_: Chave principal, chave padrão

**Chave de publicação**:
A chave à parte, criada pelo modelo `[ publicação ]`, que só mostra e publica rascunhos (`portfolio:write` e `portfolio:publish`). Fica fora do perfil do shell e entra só na sessão aberta para publicar.
_Avoid_: Chave de admin, chave mestra

**Deploy**:
Pôr no ar o build de um commit da `main`, o que acontece a cada push nela. O build no ar é o que o visitante recebe; o anterior sai do ar.
_Avoid_: Publicar, versão, release
