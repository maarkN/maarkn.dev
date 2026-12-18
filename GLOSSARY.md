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
Tudo o que se sabe sobre uma candidatura, reunido em um lugar. Aberto da lista ou do quadro, é um painel com o resumo; pelo endereço, a página com as nove abas.

**Estágio** (`FunnelStage`):
O ponto exato em que a candidatura está no funil, como "Triagem" ou "Entrevista final".
_Avoid_: Status, etapa

**Fase**:
Um grupo de estágios vizinhos (antes do envio, enviada, em avaliação, desfecho), mostrado pela marca ao lado do nome do estágio.
_Avoid_: Categoria, estágio (sozinho)

**Quadro**:
A vista das candidaturas abertas em seis colunas, onde se muda o estágio arrastando ou pelas setas.
_Avoid_: Kanban, board

**Rota** (`SponsorshipRoute`):
O caminho de contratação de uma candidatura: remota (B2B ou contractor, em que o visto não entra) ou relocação, em que o patrocínio decide. Vem do sinal de visto da candidatura ou, sem ele, do da vaga.
_Avoid_: Trilha, modalidade

**Vaga a triar**:
Uma vaga fora do funil que nenhuma varredura do radar eliminou: espera Marco decidir se vira candidatura.
_Avoid_: Radar sem triagem, backlog

**Cobrança** (`followUp`):
Pedir notícia de uma candidatura enviada que ainda não teve resposta. O lembrete escrito para isso, em texto livre, também é a cobrança.
_Avoid_: Follow-up

**Visão geral**:
A tela de entrada do backoffice: o que espera por Marco, o que vem na semana e se as candidaturas estão tendo resposta.
_Avoid_: Dashboard, painel

**Período** (da visão geral):
As últimas seis ou doze semanas, de segunda a domingo, a última com hoje. Corta o que aconteceu (envios, respostas, alcance, perguntas, eventos da candidatura); o que está em aberto aparece inteiro.
_Avoid_: Janela, intervalo

**Taxa de resposta**:
Das candidaturas enviadas no período, a parte que teve resposta provada, pela data da resposta ou por um estágio a partir do contato do recrutador. Sem envio não há taxa: aparece "—", nunca 0%.
_Avoid_: Conversão

**Alcance**:
Quantas candidaturas chegaram pelo menos a cada estágio, contando só o que está provado: o estágio atual, ou as datas de envio e de resposta de uma encerrada.
_Avoid_: Funil (sozinho), conversão

## Agenda

**Compromisso**:
Um item do Google Calendar, ligado ou não a uma entrevista. É lido ao vivo; o que não é de entrevista nunca é gravado no banco, e um agente o vê só como "ocupado".
_Avoid_: Evento, reunião

**Entrevistas** (o calendário):
O calendário do Google em que o backoffice escreve, e o único. O backoffice o cria e o reencontra pelo id; um de mesmo nome feito à mão não é ele. Os compromissos dele não têm participantes e não avisam ninguém.
_Avoid_: Agenda (sozinho), calendário do backoffice

**Compromisso avulso**:
Um compromisso de "Entrevistas" que não pertence a nenhuma entrevista, marcado pela agenda do backoffice. Mora só no Google: mudá-lo ou removê-lo não toca em nenhuma candidatura.
_Avoid_: Evento solto, compromisso livre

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
Um dos três projetos escolhidos para abrir a home, contado como problema, trabalho e resultado. Com `n1-redesign`, a home deixa de mostrá-los; continuam abrindo os destaques da lista de projetos e no Resumo em 1 minuto.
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

**Ícone de tecnologia** (`TechName`, `TECH_LOGOS`):
O logo de uma tecnologia, numa cor só (a do texto), antes do nome dela, no site e no backoffice. Decoração: nunca aparece sem o nome. Prática (DDD, SOLID) não tem.
_Avoid_: Badge, selo, ícone (sozinho, perto de um projeto: é o do projeto)

**Destaque** (`featured`):
Um dos projetos que abrem a lista de projetos e passam sozinhos: os marcados como destaque, os casos de sucesso primeiro.
_Avoid_: Carrossel, caso de sucesso

**Projeção do ícone**:
O ícone de um projeto em camadas sobre um emissor, no lugar da tela, quando o projeto não tem imagem. Decoração, sem relação com a projeção da home. Sai com `n1-redesign`: o detalhe mostra o ícone em destaque, ou o monograma.
_Avoid_: Projeção (sozinha), placeholder

## Site

**N1**:
A marca de Marco (o logo laranja) e o visual único do site, que leva o nome dela: fundo escuro, seções de papel, o laranja da marca. O site tem um visual só; quem tem temas é o backoffice. Entra com `n1-redesign`.
_Avoid_: v5, novo design, tema N1

**Papel**:
Uma seção clara do visual N1 (Projetos e Trajetória, na home), com texto escuro.
_Avoid_: Modo claro, tema claro, light

**Seção**:
Um dos oito blocos da home. Com `n1-redesign`, um dos dez: Abertura, Engenharia, Desempenho, Projetos, Talk+, Como trabalho, Stack, Trajetória, Sobre mim e Contato, cada um com um endereço em inglês (`#start`, `#engineering`, `#performance`, `#projects`, `#talk`, `#method`, `#stack`, `#career`, `#about`, `#contact`).
_Avoid_: Sessão, capítulo

**Abertura** (`#start`):
A primeira seção da home: o nome, o cargo, a frase de apoio e as ações, sobre o carro da largada.
_Avoid_: Hero, largada (é a animação), intro

**Largada**:
A entrada do carro na pista quando a home carrega no topo, e de novo em "Repetir largada". Não acontece com movimento reduzido nem quando a home abre já rolada.
_Avoid_: Intro, launch, abertura (é a seção)

**Cena**:
O fundo em imagens de uma seção, movido pela rolagem ou por uma escolha do visitante: o carro da largada (Abertura a Desempenho), o voo (Como trabalho), o carro no túnel de vento (Stack), o capacete (Sobre mim) e o hangar (Contato). Decoração: não é lida por leitor de tela nem recebe o ponteiro, e com movimento reduzido mostra o último quadro, parado.
_Avoid_: Background, hero image, projeção

**Motor de movimento** (`src/lib/n1/motion`, `src/components/n1/motion`):
O código que calcula cada quadro das cenas a partir da rolagem, só quando algo pede, escrevendo só `transform` e `opacity`. Próprio, sem biblioteca (ADR 0006).
_Avoid_: Engine (sozinho), GSAP, animação (sozinha)

**Movimento reduzido** (`data-motion="reduce"`):
A preferência que para tudo o que se move sozinho ou com a rolagem. Vem do sistema ou do botão do rodapé ("Reduzir movimento"), e a escolha do rodapé, guardada, vence o sistema nos dois sentidos.
_Avoid_: Modo sem animação, reduced motion (em texto em português)

**Túnel de vento**:
O controle de velocidade de Engenharia, que muda as linhas de ar em volta do carro, e o desenho animado atrás do carro da Stack.
_Avoid_: Slider (sozinho), simulador

**Garagem**:
Nome interno da seção Projetos da home: o telefone com as demonstrações e a lista dos três apps ao lado. Na página, a seção se chama Projetos.
_Avoid_: Vitrine, showcase

**Demonstração** (`src/components/n1/phone/demos`):
A versão interativa de um projeto, com dados fictícios e no idioma do produto, que roda no telefone de Projetos: Remote Harness, Dermagenix e DoctorX. No telefone, cada uma é um app, com ícone na tela inicial. Nada dela sai do navegador.
_Avoid_: Protótipo, mock, projeto (é o item da vitrine), app (fora do telefone)

**Demonstração ampliada**:
A mesma demonstração numa janela maior, aberta por "Ampliar", que volta ao telefone no mesmo ponto.
_Avoid_: Tela cheia, zoom, modal

**Rota da API** (Talk+):
Um método e um caminho da documentação ilustrativa do Talk+, com explicação, detalhe técnico e exemplo. Ilustrativa: não é o contrato oficial da API.
_Avoid_: Rota (sozinha: é a de patrocínio), endpoint (em texto em português)

**Voo**:
A coreografia de Como trabalho: do cockpit de um carro de F1 à cabine de comando de um avião, guiada pela rolagem até o visitante escolher uma cena pela primeira vez.
_Avoid_: Tour, slides, carrossel

**Trajetória** (`#career`):
A seção da home com os números da carreira e a lista em três filtros: Carreira (as experiências), Consultoria (projetos para clientes como consultor independente) e Autorais (os projetos pessoais).
_Avoid_: Carreira (é a página e um dos filtros), linha do tempo (é o desenho da página de carreira)

**Consultoria**:
Os projetos feitos para clientes como consultor independente; um dos filtros da Trajetória. Projeto feito numa experiência, como funcionário, não entra.
_Avoid_: Freelance (em texto em português), cliente (sozinho)

**Playlist**:
A janela de Sobre mim com as duas trilhas do som (Eletrônica e Rock clássico) e as sugestões de música do visitante, guardadas só no navegador dele.
_Avoid_: Player, rádio (é a assistente)

**Tag**:
O rótulo holográfico que apresenta uma seção e, depois de descoberto, vira item do trilho. Sai do site com `n1-redesign`; no lugar, o kicker.
_Avoid_: Bullet, bullet point

**Kicker**:
O rótulo curto acima do título de uma seção ou janela do visual N1, com as listras laranja. Não é clicável.
_Avoid_: Tag (era a do site antigo), eyebrow, label

**Linha de leitura**:
A linha laranja na base do topo que mostra quanto da página já foi lido, em toda página do site. Entra com `n1-redesign`. Não é a linha de progresso da Trajetória, que acompanha só a lista dela.
_Avoid_: Barra de leitura, barra de progresso

**Trilho**:
O menu lateral que se monta à medida que as seções são descobertas. Sai com `n1-redesign`: as seções passam ao topo.
_Avoid_: Menu, sidebar

**Descoberta**:
O momento em que uma seção entra no trilho, por ter sido deixada para trás (ou por ser a última, no fim da página). Só cresce durante a sessão do navegador e só muda a aparência: toda seção está no trilho desde o início. Sai com o trilho.
_Avoid_: Desbloqueio, revelação

**Dor**:
Um problema de cliente listado em "O que resolvo", com a solução e o projeto que a comprova. Sai com a home antiga (`n1-redesign`).
_Avoid_: Problema (é a parte do caso de sucesso), pain point

**Etapa do processo**:
Um dos cinco passos de "O processo", da escuta à entrega. Sai com a home antiga (`n1-redesign`); Como trabalho tem cenas.
_Avoid_: Etapa (sozinha, é a da entrevista), fase

**Destino**:
Um país para onde Marco se mudaria a trabalho, mostrado em "Sobre mim" com a rota a partir de Goiânia. Sai com a home antiga (`n1-redesign`).
_Avoid_: País-alvo

**Projeto pessoal**:
Um projeto com código aberto em repositório público, mostrado em "Projetos pessoais" da home e no filtro "Meus" da lista de projetos. Com `n1-redesign`, o filtro Autorais da Trajetória e da lista (`?cat=own`), com a mesma regra nos dois.
_Avoid_: Side project

**Experiência** (`TimelineEntry`):
Uma função de Marco numa empresa, com o seu período: na linha do tempo e na lista da carreira, numa janela e na sua página.
_Avoid_: Emprego, posição, job

**Linha do tempo**:
O desenho da carreira em barras, uma por experiência, com as que aconteceram ao mesmo tempo uma sobre a outra.
_Avoid_: Timeline, gráfico

**Resumo em 1 minuto** (`summary`):
A página para quem tria currículos: fatos, entregas, últimas experiências e casos de sucesso, que se copia em texto simples e se imprime numa folha.
_Avoid_: Currículo, CV (é o PDF), one-pager, Resumo (sozinho: é a janela)

**Resumo** (a janela):
A janela aberta pelo topo e pela Abertura com o essencial para quem tem pouco tempo, que leva ao Resumo em 1 minuto. Entra com `n1-redesign`.
_Avoid_: Overview (em texto em português), resumo em 1 minuto (é a página), modal

**Nota** (`Post`):
Um texto publicado no Ghost e lido em `/blog`. Quando o Ghost não responde, aparecem as notas de reserva, guardadas no repositório.
_Avoid_: Post, artigo, blog (sozinho)

**Assistente**:
A IA que responde sobre o trabalho de Marco a partir do CV e dos projetos: no site, num painel ao lado da página; na Versão CLI, pelo comando `ask`. Com `n1-redesign`, no site é o Rádio.
_Avoid_: Chat, chatbot, bot

**Rádio**:
A assistente no site, numa janela aberta pelo botão do Rádio, que toda página tem, falando com uma das duas personas.
_Avoid_: Chat, chatbot, bot, rádio (para o som ou a Playlist)

**Persona** (`tower`, `engineer`):
A voz de uma conversa do Rádio: a Torre de Goiânia ou o Engenheiro de corrida, sorteada na primeira abertura e trocada por "Trocar canal". Muda o tom e a abertura das respostas, nunca os fatos. Sem persona, a resposta é a da voz neutra, a do `ask`.
_Avoid_: Personagem, modo, canal (é só o nome do botão que troca)

**Projeção**:
O objeto de partículas que acompanha a rolagem e muda de forma a cada seção. Sai com `n1-redesign` (ADR 0006), com a linha-guia, a imagem fixa, a zona de leitura e o estilhaço.
_Avoid_: Orb, partículas

**Linha-guia**:
O traço que liga a projeção à tag da seção atual.
_Avoid_: Leader, linha

**Imagem fixa**:
O desenho parado de cada forma da projeção, feito pelo servidor com as mesmas linhas que as partículas percorrem. É o que a seção mostra antes de a projeção chegar e o que fica com movimento reduzido, economia de dados ou sem WebGL.
_Avoid_: Fallback, placeholder

**Zona de leitura**:
A área de um texto da home atrás da qual as partículas da projeção se apagam, para o texto manter o contraste.
_Avoid_: Máscara

**Estilhaço**:
Um fragmento de linha do HUD perto da forma, que anda um pouco fora do ritmo da rolagem. Decoração.
_Avoid_: Partícula (é da projeção), shard

**Holograma**:
O tratamento visual de tudo o que é interativo. O que não é interativo nunca é holograma. Com `n1-redesign`, só no backoffice, com a moldura e o feixe.

**Moldura**:
O contorno quebrado, com três cantos cortados, que todo holograma tem. A janela também tem, sem ser clicável.
_Avoid_: Borda, contorno (sozinho)

**Feixe**:
A cor de tudo o que é clicável e, em um link dentro de texto corrido, o sublinhado que o marca no lugar da moldura.
_Avoid_: Destaque, accent

**Tela projetada**:
Um card cujo corpo é uma imagem, recortada em paralelo à moldura. Sai com `n1-redesign`.
_Avoid_: Thumbnail, preview

**Tema** (`dusk`, `light`, `dracula`):
A combinação de cores do site e do backoffice escolhida por quem visita. Com `n1-redesign`, só do backoffice: o site tem um visual só.
_Avoid_: Paleta, modo

**Paleta** (`soft`, `classic`):
A combinação de cores da Versão CLI, independente do tema.
_Avoid_: Tema

**Versão CLI**:
A experiência de terminal do site, alternativa à home, com paletas e fontes próprias.
_Avoid_: Modo terminal, home antiga

## Operação

**Backoffice**:
A área privada do site, em `/admin`.
_Avoid_: Admin, painel, dashboard

**Estrutura** (`AdminShell`):
O que cerca toda tela do backoffice: menu, topo, caminho e a barra do celular.
_Avoid_: Chrome, moldura, layout

**Aviso**:
O resultado de uma ação, mostrado no canto da tela, que some sozinho e pode ser dispensado.
_Avoid_: Toast, notificação

**Caminho** (`trail`):
De onde se chega a uma tela que está dentro de outra, até ela.
_Avoid_: Breadcrumb, migalhas

**Skill de agente** (`maarkn-dev:*`):
Um comando que um agente de IA executa para operar o backoffice em nome de Marco.
_Avoid_: Skill (sozinho)

**Chave do dia a dia**:
A chave de API das skills de agente no uso de sempre, criada pelo modelo **Dia a dia** (**Daily** na tela em inglês): lê e escreve o funil, gera currículo e propõe rascunhos. Nunca tem `portfolio:publish`.
_Avoid_: Chave principal, chave padrão

**Chave de publicação**:
A chave à parte, criada pelo modelo **Publicação** (**Publishing** na tela em inglês), que só mostra e publica rascunhos (`portfolio:write` e `portfolio:publish`). Fica fora do perfil do shell e entra só na sessão aberta para publicar.
_Avoid_: Chave de admin, chave mestra

**Deploy**:
Pôr no ar o build de um commit da `main`, o que acontece a cada push nela. O build no ar é o que o visitante recebe; o anterior sai do ar.
_Avoid_: Publicar, versão, release
