## ADDED Requirements

### Requirement: Seções da home
A home SHALL apresentar, nesta ordem, Abertura (`#start`), Engenharia (`#engineering`), Desempenho (`#performance`), Projetos (`#projects`), Talk+ (`#talk`), Como trabalho (`#method`), Stack (`#stack`), Trajetória (`#career`), Sobre mim (`#about`) e Contato (`#contact`), em português e inglês, com os mesmos endereços nos dois idiomas. Projetos e Trajetória SHALL ser seções claras ("papel"); as outras, escuras. O texto MUST vir do servidor, também sem banco.

#### Scenario: Endereço de uma seção
- **WHEN** o visitante abre `/pt-BR#method`
- **THEN** a home abre em Como trabalho, com o título da seção visível abaixo do topo

#### Scenario: Sem JavaScript
- **WHEN** a home é aberta com JavaScript desligado
- **THEN** o texto de todas as seções, os três resultados do Desempenho, as rotas do Talk+, as quatro cenas de Como trabalho, as quatro áreas da Stack e os itens dos três grupos da Trajetória estão na página e legíveis, e os links funcionam
- **AND** nenhum controle que só funciona com JavaScript aparece como um botão sem resposta

#### Scenario: Celular
- **WHEN** a home é aberta em 390 px
- **THEN** todas as seções ficam legíveis em uma coluna, sem rolagem horizontal, e os controles das seções, fora do telefone, têm alvo de toque de pelo menos 44 px (os do topo seguem "Topo", em `site-chrome`)

#### Scenario: Movimento reduzido
- **WHEN** o sistema pede movimento reduzido, ou o visitante escolhe "Reduzir movimento" | "Reduce motion" no rodapé
- **THEN** nada se move sozinho nem acompanha a rolagem, e cada cena mostra o seu estado final, legível

#### Scenario: Sem banco
- **WHEN** a home é servida sem banco configurado
- **THEN** abre completa, com os projetos da semente na Trajetória, sem erro

### Requirement: Endereços antigos da home
Os endereços de seção da home anterior SHALL continuar levando à seção equivalente, em português e inglês, também sem JavaScript: `#about` a Sobre mim, `#projects` a Projetos, `#contact` a Contato, `#experience` a Trajetória, `#cases` a Projetos, `#solve` e `#process` a Como trabalho, e `#tech` a Stack. Os links da Versão CLI para a home MUST continuar funcionando.

#### Scenario: Link antigo de contato
- **WHEN** o visitante abre `/en#contact`
- **THEN** a home abre na seção Contato

#### Scenario: Seção que mudou de nome
- **WHEN** o visitante abre `/pt-BR#experience`
- **THEN** a home abre em Trajetória

#### Scenario: Sem JavaScript
- **WHEN** o visitante abre `/en#tech` com JavaScript desligado
- **THEN** a página vai até a Stack

#### Scenario: Âncora que nunca existiu
- **WHEN** o visitante abre a home com uma âncora que não corresponde a nenhuma seção, nova ou antiga
- **THEN** a home abre no topo, sem erro

### Requirement: Carro da largada
Abertura, Engenharia e Desempenho SHALL dividir uma cena ao fundo, em português e inglês: um carro de Fórmula 1 visto de cima, na pista. Com a rolagem, a câmera SHALL girar e se aproximar do carro; quando Projetos entra na tela, o carro SHALL acelerar e sair pelo alto. O velocímetro SHALL marcar 080 km/h em repouso e subir com a velocidade da rolagem. A cena MUST NOT ser lida por tecnologia assistiva, receber o ponteiro nem cobrir texto.

#### Scenario: Largada
- **WHEN** a home carrega no topo da página
- **THEN** o carro entra na pista vindo de baixo, as linhas de velocidade passam, e o velocímetro sobe e volta a 080 km/h

#### Scenario: Carga no meio da página
- **WHEN** a home abre já rolada, por uma âncora ou ao voltar de outra página
- **THEN** não há largada, e a cena aparece no ponto que corresponde à rolagem

#### Scenario: Repetir largada
- **WHEN** o visitante escolhe "Repetir largada" | "Replay launch"
- **THEN** a largada acontece de novo e, com o som ligado, toca um curto efeito de aceleração

#### Scenario: Velocímetro no limite
- **WHEN** o visitante rola muito rápido
- **THEN** o velocímetro para em 327 km/h e volta a 080 km/h quando a rolagem para

#### Scenario: Ponteiro
- **WHEN** o visitante move o mouse sobre a Abertura
- **THEN** a câmera acompanha de leve; com toque, ela não se move

#### Scenario: Movimento reduzido
- **WHEN** o visitante usa movimento reduzido
- **THEN** não há largada nem "Repetir largada", o carro fica parado e o velocímetro mostra 080 km/h

#### Scenario: Celular
- **WHEN** a home é aberta em 390 px
- **THEN** o carro fica entre a frase de apoio e as ações da Abertura, sem cobrir nenhuma das duas

#### Scenario: Sem JavaScript
- **WHEN** a home abre sem JavaScript
- **THEN** o carro aparece parado na pista, atrás do texto

### Requirement: Apresentação na Abertura
A Abertura SHALL mostrar, em português e inglês, a localização com a hora de Goiânia, o nome como o único título principal da página, o cargo, uma frase de apoio e duas ações: ver os projetos, que leva a Projetos, e baixar o currículo em PDF. No pé da seção, SHALL oferecer o caminho para Engenharia, o velocímetro e "Repetir largada".

#### Scenario: Ações
- **WHEN** o visitante lê a Abertura em inglês
- **THEN** vê o cargo "Senior Full Stack Engineer / Tech Lead", "Explore projects", que leva a Projetos, "Download CV", que baixa o PDF, e "Scroll to explore", que leva a Engenharia; em português, "Ver projetos", "Baixar currículo" e "Role para explorar"

#### Scenario: Hora de Goiânia
- **WHEN** o visitante abre a home, de qualquer fuso
- **THEN** vê "Goiânia, Brasil · {hh:mm} BRT" (em inglês, "Goiânia, Brazil · {hh:mm} BRT") com a hora de Goiânia, que acompanha o relógio enquanto a página fica aberta

#### Scenario: Sem JavaScript
- **WHEN** a home abre sem JavaScript
- **THEN** a localização aparece sem hora, nunca com uma hora antiga, e as duas ações funcionam

#### Scenario: Título principal
- **WHEN** um leitor de tela percorre a página
- **THEN** o único título principal é "Marco Filho"

#### Scenario: Celular
- **WHEN** a Abertura é aberta em 390 px
- **THEN** o nome cabe numa linha, as ações ficam perto da base da tela, e no lugar de "Role para explorar" aparece "Resumo"

#### Scenario: Movimento reduzido
- **WHEN** o visitante usa movimento reduzido
- **THEN** nome, cargo, frase de apoio e ações aparecem prontos, sem entrar deslizando

### Requirement: Engenharia
Engenharia SHALL contar, em português e inglês, como Marco usa IA ("O que reviso ao usar IA." | "What I check when I use AI.") e oferecer o túnel de vento: um controle de velocidade de 40 a 360 km/h, em passos de 5, que começa em 180 km/h e muda a velocidade e a espessura das linhas de ar em volta do carro.

#### Scenario: Mais vento
- **WHEN** o visitante leva o controle a 360 km/h
- **THEN** o valor mostra "360 km/h" e as linhas de ar correm mais rápido e mais grossas

#### Scenario: Limites
- **WHEN** o visitante tenta passar de 360 km/h ou descer abaixo de 40 km/h, pelo ponteiro ou pelo teclado
- **THEN** o controle para no limite

#### Scenario: Teclado
- **WHEN** o visitante foca o controle "Túnel de vento" | "Wind tunnel" e usa as setas
- **THEN** a velocidade muda de 5 em 5 km/h e o novo valor é anunciado

#### Scenario: Movimento reduzido
- **WHEN** o visitante usa movimento reduzido
- **THEN** as linhas de ar não aparecem, e o controle continua mostrando a velocidade escolhida

#### Scenario: Sem JavaScript
- **WHEN** a home abre sem JavaScript
- **THEN** o texto da seção aparece, e o túnel de vento não aparece

#### Scenario: Celular
- **WHEN** Engenharia é aberta em 390 px
- **THEN** o texto e o controle ficam acima do carro, sem sobreposição

### Requirement: Desempenho
Desempenho SHALL contar, em português e inglês, o caso da caixa de entrada do CRM da Imobitech ("Um CRM mais rápido." | "A faster inbox."): três operações medidas antes e depois na mesma base de teste, "Sem resposta" (2.419 ms → 18,8 ms), "Não lidas" (3.159 ms → 145 ms) e "Tempo de espera" (3.416 ms → 0,2 ms), com os números no formato do idioma e a nota da base de teste. A primeira operação SHALL vir escolhida.

#### Scenario: Escolher uma operação
- **WHEN** o visitante escolhe "Tempo de espera"
- **THEN** o resultado passa a "3.416 ms → 0,2 ms", a mudança é anunciada, e a barra do depois encolhe até a proporção medida

#### Scenario: Em inglês
- **WHEN** a home está em inglês e "Awaiting reply" está escolhida
- **THEN** o resultado é "2,419 ms → 18.8 ms", e a nota diz "Benchmark with 200,000 simulated conversations and 2.44 million messages."

#### Scenario: Nota da base
- **WHEN** o visitante lê Desempenho em português
- **THEN** a nota diz "Teste com 200 mil conversas simuladas e 2,44 milhões de mensagens."

#### Scenario: Barra mínima
- **WHEN** a proporção medida é menor que a menor largura visível
- **THEN** a barra do depois aparece com a menor largura visível, sem sumir

#### Scenario: Inspeção do carro
- **WHEN** o visitante escolhe outra operação numa tela de 761 px ou mais, sem movimento reduzido
- **THEN** a câmera se aproxima de outra parte do carro; em telas menores e com movimento reduzido, o carro não se move e a barra muda sem animação

#### Scenario: Sem JavaScript
- **WHEN** a home abre sem JavaScript
- **THEN** as três operações aparecem, cada uma com o antes e o depois

### Requirement: Garagem de projetos
Projetos SHALL mostrar, em português e inglês, um telefone com só três apps instalados, Remote Harness, Dermagenix e DoctorX, e ao lado a lista deles, com nome e tipo. Um painel SHALL acompanhar o app aberto: a função de Marco, o que ele fez, as tecnologias, como testar, o site do produto e a página do projeto. A seção SHALL levar também ao Talk+ e à lista de todos os projetos. O texto em volta do telefone fica no idioma da página.

#### Scenario: Lista em inglês
- **WHEN** o visitante lê Projetos em inglês
- **THEN** a lista mostra "Coding agents", "AI-assisted records" e "Medical shifts", e "Explore the Talk+ API" leva ao Talk+; em português, "Agentes de código", "Prontuário com IA", "Plantões médicos" e "Explorar a API do Talk+"

#### Scenario: Nenhum app aberto
- **WHEN** nenhum app está aberto
- **THEN** o painel convida a abrir um ("Toque para abrir." | "Tap to open.") e diz o que dá para testar em cada um

#### Scenario: Todos os projetos
- **WHEN** o visitante escolhe "Ver todos os projetos (N)" | "Show all projects (N)"
- **THEN** vai à lista de projetos no idioma da página, com N o número de projetos dela

#### Scenario: Painel acompanha o app
- **WHEN** o visitante abre o DoctorX
- **THEN** o painel passa a falar do DoctorX, a mudança é anunciada, e o link leva à página do projeto DoctorX

#### Scenario: Projeto fora do site
- **WHEN** o projeto de um dos apps não está publicado no site
- **THEN** o painel desse app não mostra o link para a página do projeto, e o resto funciona

#### Scenario: Entrada da seção
- **WHEN** a seção entra na tela com 1031 px ou mais, sem movimento reduzido
- **THEN** a borda de cima entra em diagonal, com uma faixa laranja, e o telefone se endireita acompanhando a rolagem; com movimento reduzido, a seção e o telefone já aparecem retos

#### Scenario: Sem JavaScript
- **WHEN** a home abre sem JavaScript
- **THEN** a lista mostra os três apps, cada um com a função de Marco, o que ele fez e as tecnologias, e cada um leva à página do projeto; o telefone mostra a tela inicial, parado, nada fica preso, e o link para todos os projetos aparece

#### Scenario: Celular
- **WHEN** Projetos é aberta em 390 px
- **THEN** a lista vira três cartões lado a lado acima do telefone, e o painel só aparece com um app aberto

### Requirement: Garagem pela rolagem
Até o visitante tocar ou pôr o foco num app, na lista, no telefone ou nos links abaixo da lista, Projetos SHALL ficar presa na tela enquanto a rolagem abre no telefone, um depois do outro, Remote Harness, Dermagenix e DoctorX, com a lista e o painel acompanhando, e SHALL mostrar o progresso dessa passagem. Depois disso, só o visitante SHALL trocar o app, até recarregar a página.

#### Scenario: Pela rolagem
- **WHEN** o visitante rola por Projetos sem tocar no telefone nem na lista
- **THEN** a seção fica presa, o telefone abre Remote Harness, depois Dermagenix, depois DoctorX, e a lista e o painel acompanham; rolando de volta, o caminho se desfaz até a tela inicial

#### Scenario: Progresso da rolagem
- **WHEN** a rolagem passa pelos três apps
- **THEN** um indicador mostra em qual deles o visitante está e quanto da passagem por ele já foi, e fica completo no fim

#### Scenario: Rolagem não toma o foco
- **WHEN** a rolagem troca o app
- **THEN** nada é anunciado, o foco não se move e a página não rola sozinha

#### Scenario: Toque do visitante
- **WHEN** o visitante toca num app, num item da lista ou numa demonstração, ou põe o foco num deles
- **THEN** o telefone fica no que ele escolheu, e a rolagem deixa de trocar o app até a página ser recarregada

#### Scenario: Movimento reduzido na garagem
- **WHEN** o visitante usa movimento reduzido
- **THEN** a seção não fica presa, nenhum app abre sozinho, e não há indicador de progresso

#### Scenario: Celular pela rolagem
- **WHEN** o visitante rola por Projetos em 390 px
- **THEN** os apps abrem um depois do outro da mesma forma, com os cartões e o telefone inteiros na tela enquanto a seção está presa

### Requirement: Demonstrações no telefone
Cada app do telefone SHALL ser uma demonstração interativa com dados fictícios, no idioma do próprio app (Remote Harness em inglês; Dermagenix e DoctorX em português) e marcada com esse idioma. Um app SHALL abrir pela lista, pela tela inicial do telefone ou pela notificação, e voltar à tela inicial pela barra inferior, por "Tela de início" | "Home screen", por `Esc` ou deslizando a barra para cima. As demonstrações MUST NOT executar nada real nem enviar nada para fora do navegador.

#### Scenario: Remote Harness
- **WHEN** o visitante abre a sessão em espera e escolhe "Allow"
- **THEN** o console mostra "✓ 6 tests passed · 42 ms"

#### Scenario: Recusar no Remote Harness
- **WHEN** o visitante escolhe "Deny" na sessão em espera
- **THEN** o console mostra "Permission denied. Command skipped."

#### Scenario: Busca sem resultado
- **WHEN** o visitante busca no Remote Harness uma sessão que não existe
- **THEN** vê "No sessions found"

#### Scenario: Dermagenix
- **WHEN** o visitante escolhe "Revisar" em Alertas, abre "Trecho de origem" e aceita a sugestão
- **THEN** vê o trecho "“Vamos rever a evolução daqui a quatro semanas.”", depois "✓ Sugestão aceita", e o alerta da tela inicial do app passa a "Revisão concluída"

#### Scenario: DoctorX
- **WHEN** o visitante escolhe "Visualizar" num plantão, depois "Fazer proposta" e "Enviar proposta"
- **THEN** vê "Proposta enviada" em "Meus plantões", e nenhum pedido sai do navegador

#### Scenario: Sem propostas
- **WHEN** o visitante abre "Meus plantões" antes de enviar uma proposta
- **THEN** vê "Nenhuma proposta enviada." e o caminho para buscar plantões

#### Scenario: Reabrir
- **WHEN** o visitante volta à tela inicial e abre o mesmo app de novo
- **THEN** a demonstração recomeça do início

#### Scenario: Idioma do app
- **WHEN** a página está em inglês e o visitante abre o Dermagenix
- **THEN** as telas do app estão em português e o leitor de tela as lê como português

#### Scenario: Teclado
- **WHEN** o visitante abre um app pelo teclado e depois pressiona `Esc` dentro do telefone
- **THEN** o foco entra no app ao abrir e volta ao ícone do app ao fechar

#### Scenario: Movimento reduzido
- **WHEN** o visitante usa movimento reduzido
- **THEN** o app abre e fecha sem crescer a partir do ícone, e as telas trocam sem deslizar

#### Scenario: Celular
- **WHEN** o visitante abre um app em 390 px
- **THEN** a página centraliza o telefone entre o topo e a base da tela

### Requirement: Demonstração ampliada
Com um app aberto, "Ampliar" | "Expand" SHALL abrir o mesmo app numa janela maior, na mesma tela, com o texto digitado e a rolagem; fechar a janela SHALL devolver o app ao telefone no mesmo ponto, em português e inglês. Sem app aberto, "Ampliar" e "Tela de início" MUST NOT aparecer.

#### Scenario: Continuar no telefone
- **WHEN** o visitante digita uma mensagem no DoctorX ampliado e fecha a janela
- **THEN** o telefone mostra a mesma tela, com a mensagem ainda digitada

#### Scenario: Sem app aberto
- **WHEN** nenhum app está aberto
- **THEN** "Ampliar" e "Tela de início" não aparecem

#### Scenario: Aviso dentro da janela
- **WHEN** o visitante compartilha um plantão no DoctorX ampliado
- **THEN** o aviso "Copiado" | "Copied" aparece por cima da janela

#### Scenario: Celular
- **WHEN** o visitante amplia um app numa tela de até 480 px
- **THEN** o app ocupa a tela inteira, respeitando as áreas seguras do aparelho, com alvos de toque de pelo menos 44 px, e tocar num campo não aproxima a página

#### Scenario: Fechar pelo teclado
- **WHEN** o visitante pressiona `Esc` na janela
- **THEN** ela fecha e o foco volta a "Ampliar"

#### Scenario: Movimento reduzido
- **WHEN** o visitante usa movimento reduzido
- **THEN** a janela abre e fecha sem animação

### Requirement: Talk+
Talk+ SHALL contar, em português e inglês, o projeto da Nectar CRM: a empresa e o ano, o desafio e o que Marco fez, o valor entregue, o site do produto e, quando publicada, a página do projeto. Ao lado, SHALL mostrar uma documentação de API no estilo Swagger, com rotas ilustrativas em cinco grupos, cada uma com método, caminho, título, explicação, detalhe técnico e exemplo de requisição. A seção MUST dizer que as rotas não são o contrato oficial da API.

#### Scenario: Apresentação do caso
- **WHEN** o visitante lê Talk+ em português
- **THEN** vê "Nectar CRM · 2024", o que Marco fez na telefonia e "≈60% de redução no custo por serviço em relação ao Twilio."; em inglês, "≈60% lower cost per service compared with Twilio."

#### Scenario: Aviso
- **WHEN** o visitante lê a documentação
- **THEN** ela diz que as rotas são ilustrativas, baseadas nas funcionalidades que Marco entregou, e não o contrato oficial da API

#### Scenario: Rotas nos dois idiomas
- **WHEN** o visitante compara a documentação em português e em inglês
- **THEN** as rotas, os métodos, os caminhos e os exemplos são os mesmos, e o título, a explicação e o detalhe técnico de cada rota estão no idioma da página

#### Scenario: Escolher um grupo
- **WHEN** o visitante escolhe "IA" entre Ramais, Chamadas, IA, Cobrança e Plataforma (Extensions, Calls, AI, Billing, Platform)
- **THEN** só as rotas de IA aparecem, com a primeira aberta

#### Scenario: Uma rota por vez
- **WHEN** o visitante abre outra rota
- **THEN** a que estava aberta se fecha

#### Scenario: Executar exemplo
- **WHEN** o visitante escolhe "Executar exemplo" | "Run example" numa rota
- **THEN** aparece o código e o corpo da resposta, marcados "Resposta simulada" | "Mock response", sem nenhuma requisição sair do navegador, e o botão passa a "Limpar resultado" | "Clear result"

#### Scenario: Cópia do JSON bloqueada
- **WHEN** o visitante escolhe "Copiar JSON" | "Copy JSON" e o navegador impede a cópia
- **THEN** é avisado, e o JSON fica selecionável para copiar à mão

#### Scenario: Desdobrar
- **WHEN** a seção entra na tela numa tela larga, sem movimento reduzido
- **THEN** a documentação se desdobra até ficar reta, e linhas ligam o telefone de Projetos à documentação

#### Scenario: Sem JavaScript
- **WHEN** a home abre sem JavaScript
- **THEN** as rotas dos cinco grupos aparecem e abrem, com a explicação e o exemplo de requisição, e "Executar exemplo" não aparece

#### Scenario: Celular
- **WHEN** Talk+ é aberta em 390 px
- **THEN** o texto fica acima da documentação, e caminhos e JSON longos quebram ou rolam dentro do próprio bloco, sem rolagem horizontal da página

#### Scenario: Movimento reduzido
- **WHEN** o visitante usa movimento reduzido
- **THEN** a documentação já aparece reta, e as linhas entre o telefone e a documentação não aparecem

### Requirement: Como trabalho
Como trabalho SHALL apresentar, em português e inglês, quatro cenas, Processo, Agentes, Liderança e Resiliência, com título e texto, sobre o cockpit de um carro de Fórmula 1, a cabine de comando de um avião, o interfone da cabine e os passageiros. Liderança SHALL mostrar os idiomas de Marco, e Resiliência, uma simulação de falha. Depois que o visitante escolhe uma cena, só ele SHALL trocar de cena, até recarregar a página.

#### Scenario: Escolha manual
- **WHEN** o visitante escolhe Liderança
- **THEN** a cena troca num esmaecimento, mostra "Português nativo · Inglês intermediário alto · Alemão iniciante", e a rolagem deixa de trocar a cena

#### Scenario: Em inglês
- **WHEN** o visitante lê Como trabalho em inglês
- **THEN** as cenas são Process, Agents, Leadership e Resilience

#### Scenario: Setas dão a volta
- **WHEN** o visitante está em Resiliência e escolhe "Próxima cena" | "Next scene"
- **THEN** volta a Processo

#### Scenario: Simular falha
- **WHEN** o visitante escolhe "Simular falha" | "Simulate outage" em Resiliência
- **THEN** vê "Principal · OFF" e "Réplica · ON", e "Restaurar serviço" | "Restore service" volta a "Principal · ON" e "Réplica · Reserva"

#### Scenario: Leitor de tela
- **WHEN** a rolagem troca a cena
- **THEN** nada é anunciado; só a troca escolhida pelo visitante é anunciada

#### Scenario: Movimento reduzido
- **WHEN** o visitante usa movimento reduzido
- **THEN** a seção não fica presa na tela, não há mergulho nem abertura da imagem, e a cena só troca pelos controles

#### Scenario: Celular
- **WHEN** Como trabalho é aberta em 390 px
- **THEN** as quatro cenas viram quatro botões na base, sem as setas, e o texto não cobre os botões

#### Scenario: Sem JavaScript
- **WHEN** a home abre sem JavaScript
- **THEN** o título e o texto das quatro cenas aparecem um depois do outro, com os idiomas

### Requirement: Como trabalho pela rolagem
Até o visitante escolher uma cena, ou pôr o foco ou o ponteiro num controle da seção, a rolagem SHALL passar pelas quatro cenas de Como trabalho, de Processo a Resiliência, e SHALL mostrar o progresso dessa passagem com o mesmo indicador da garagem.

#### Scenario: Pela rolagem
- **WHEN** o visitante rola por Como trabalho sem tocar nos controles
- **THEN** a imagem mergulha no cockpit, a cabine de comando se abre a partir do centro, e a cena passa por Processo, Agentes, Liderança e Resiliência, cada uma com a sua imagem; rolando de volta, o caminho se desfaz até Processo

#### Scenario: Foco num controle
- **WHEN** o visitante põe o foco em "Simular falha" enquanto a rolagem passa pelas cenas
- **THEN** a cena mostrada fica, nada é anunciado, e a rolagem deixa de trocar a cena até a página ser recarregada

#### Scenario: Progresso das cenas
- **WHEN** a rolagem passa pelas cenas
- **THEN** o indicador mostra em qual delas o visitante está e quanto da passagem por ela já foi, e fica completo em Resiliência

### Requirement: Stack
Stack SHALL mostrar, em português e inglês, quatro áreas, Backend, Web & mobile, IA e dados e Infraestrutura, cada uma com as tecnologias e um exemplo de onde Marco as usou, ao lado de um carro de corrida num túnel de vento, sem nota de proficiência. A primeira área SHALL vir aberta, e só uma fica aberta por vez. Um feixe SHALL andar sobre o carro até a posição da área escolhida, e o carro SHALL atravessar a cena com a rolagem.

#### Scenario: Abrir uma área
- **WHEN** o visitante abre "IA e dados" | "AI & data"
- **THEN** vê Python, Whisper, RAG, pgvector, Qdrant e LangGraph e o texto da área, e Backend se fecha

#### Scenario: Fechar todas
- **WHEN** o visitante fecha a área aberta
- **THEN** nenhuma área fica aberta, e o feixe fica onde estava

#### Scenario: Fora da tela
- **WHEN** a seção não está visível ou a aba está oculta
- **THEN** o túnel de vento não é redesenhado

#### Scenario: Movimento reduzido
- **WHEN** o visitante usa movimento reduzido
- **THEN** o túnel mostra um quadro parado, o carro não atravessa a cena, e as áreas abrem sem transição

#### Scenario: Sem JavaScript
- **WHEN** a home abre sem JavaScript
- **THEN** as quatro áreas abrem e fecham, com as tecnologias e o texto de cada uma

#### Scenario: Celular
- **WHEN** a Stack é aberta em 390 px
- **THEN** o carro fica acima das áreas, na largura da tela

### Requirement: Trajetória
Trajetória SHALL mostrar, em português e inglês, quatro números da carreira, o download do currículo e uma lista com três filtros e suas quantidades: Carreira (as experiências da página de carreira), Consultoria (os projetos feitos para clientes como consultor independente) e Autorais (os projetos pessoais). Cada item SHALL mostrar período, nome, função, resumo e tecnologias, e levar à sua página. Cada filtro SHALL mostrar três itens e, se houver mais, o caminho para ver todos.

#### Scenario: Números
- **WHEN** o visitante lê Trajetória em português
- **THEN** vê "6+ anos de carreira", "20+ produtos e plataformas", "9 produtos com modelos de linguagem", "4 devs que oriento", "2020 até hoje" e "Baixar currículo · PDF"; em inglês, "6+ years in software", "20+ products and platforms", "9 products with language models", "4 developers I mentor", "2020 to present" e "Download CV · PDF"

#### Scenario: Trocar de filtro
- **WHEN** o visitante escolhe Autorais
- **THEN** vê os três primeiros projetos pessoais, e a troca é anunciada

#### Scenario: Ver todas e menos
- **WHEN** o visitante escolhe "Ver todas as experiências (N)" | "Show all experience (N)" e depois "Mostrar menos" | "Show less"
- **THEN** vê os N itens, e depois volta a três, com o começo da Trajetória de volta à tela

#### Scenario: Grupo pequeno
- **WHEN** um filtro tem três itens ou menos
- **THEN** o caminho para ver todos não aparece nele

#### Scenario: Grupo vazio
- **WHEN** nenhum projeto publicado se encaixa num filtro
- **THEN** esse filtro não aparece, e os outros funcionam

#### Scenario: Projeto de uma experiência
- **WHEN** um projeto foi feito numa das experiências de Carreira, como funcionário da empresa
- **THEN** ele não aparece em Consultoria

#### Scenario: Projeto sob NDA
- **WHEN** um projeto de Consultoria está sob NDA
- **THEN** o item usa o nome público do projeto, o mesmo da página de projetos, sem o nome do cliente

#### Scenario: Período em aberto
- **WHEN** uma experiência continua
- **THEN** o período termina em "hoje" | "present"; um projeto mostra o ano

#### Scenario: Contribuição de código aberto
- **WHEN** o visitante abre Carreira
- **THEN** a primeira experiência é a ROOST, "Colaborador voluntário de código aberto" | "Volunteer open-source contributor", de setembro de 2026 até hoje, e ela leva à página da experiência, como as outras

#### Scenario: Sem banco
- **WHEN** não há banco configurado
- **THEN** Consultoria e Autorais mostram os projetos da semente

#### Scenario: Projeto publicado
- **WHEN** Marco publica um projeto pessoal no backoffice
- **THEN** ele aparece em Autorais na home, sem novo deploy

#### Scenario: Linha de progresso
- **WHEN** o visitante rola pela lista
- **THEN** uma linha laranja enche acompanhando a leitura; com movimento reduzido, ela já aparece cheia

#### Scenario: Sem JavaScript
- **WHEN** a home abre sem JavaScript
- **THEN** os itens dos três grupos aparecem, cada grupo com o seu nome, e os links levam às páginas

#### Scenario: Celular
- **WHEN** Trajetória é aberta em 390 px
- **THEN** os números ficam em duas colunas, e o título fica acima da lista, sem acompanhar a rolagem

### Requirement: Sobre mim
Sobre mim SHALL mostrar, em português e inglês, a foto de Marco, a apresentação ("Prazer, Marco." | "Hi, I’m Marco.") em dois parágrafos, os links para GitHub e LinkedIn, que abrem em nova aba, e a Playlist. Um capacete SHALL cobrir a foto, parado, até o retrato aparecer inteiro na tela; só então a rolagem SHALL tirá-lo: a foto se abre em círculo enquanto o capacete sobe, gira e some, como se Marco o tirasse, e o retrato SHALL continuar inteiro na tela até o capacete sumir.

#### Scenario: Tirar o capacete
- **WHEN** o retrato entra na tela
- **THEN** o capacete cobre a foto e fica parado até o retrato aparecer inteiro; depois, a rolagem o tira à medida que a foto se abre, sem o retrato sair da tela

#### Scenario: Rolando de volta
- **WHEN** o visitante rola de volta por Sobre mim
- **THEN** o capacete volta sobre a foto pelo mesmo caminho

#### Scenario: Foto indisponível
- **WHEN** a foto não carrega
- **THEN** o texto alternativo "Marco Filho" fica no lugar, e o resto da seção não muda de posição

#### Scenario: Movimento reduzido
- **WHEN** o visitante usa movimento reduzido
- **THEN** a foto aparece inteira, sem capacete

#### Scenario: Sem JavaScript
- **WHEN** a home abre sem JavaScript
- **THEN** a foto aparece inteira, sem capacete, com a apresentação e os links; a Playlist não aparece

#### Scenario: Celular
- **WHEN** Sobre mim é aberta em 390 px
- **THEN** o retrato fica acima do texto, sem passar da largura da tela

### Requirement: Playlist
A Playlist SHALL abrir numa janela, em português e inglês, com duas trilhas, Eletrônica e Rock clássico (Electronic, Classic rock), tocadas pelo mesmo som do botão do topo, e um formulário para sugerir uma música, com nome e artista obrigatórios, de até 65 caracteres cada. Cada sugestão SHALL entrar no topo da lista, com um link que a busca no Spotify em nova aba, e MUST ficar só neste navegador.

#### Scenario: Tocar uma trilha
- **WHEN** o visitante escolhe Rock clássico
- **THEN** a trilha toca, o botão dela passa a pausar, e o botão de som do topo mostra o som ligado

#### Scenario: Sugestão repetida
- **WHEN** o visitante sugere uma música que já está na lista, mesmo com outra caixa ou sem acentos
- **THEN** vê "Essa faixa já está na lista." | "That song is already in the list." e nada é acrescentado

#### Scenario: Campo vazio
- **WHEN** o visitante tenta acrescentar sem o nome ou sem o artista
- **THEN** nada é acrescentado, e o campo vazio é indicado

#### Scenario: Armazenamento bloqueado
- **WHEN** o navegador bloqueia o armazenamento
- **THEN** a sugestão aparece na lista enquanto a página está aberta, sem erro

#### Scenario: Navegador sem áudio
- **WHEN** o navegador não consegue tocar som
- **THEN** aparece "Sem áudio" | "No audio", e o resto da janela funciona

#### Scenario: Celular
- **WHEN** a Playlist abre em 390 px
- **THEN** os campos ficam um abaixo do outro, e a janela rola por dentro, sem rolagem horizontal

### Requirement: Janela Resumo
A janela Resumo SHALL reunir, em português e inglês, o essencial para quem tem pouco tempo: nome, cargo, cidade e fuso, anos de carreira e número de produtos, Liderança, Produtos, Tecnologias e Idiomas, o currículo, o e-mail, LinkedIn, GitHub, Projetos e o Resumo em 1 minuto. Liderança, Produtos e Tecnologias SHALL levar a Trajetória, Talk+ e Stack. Quando Marco está disponível, a janela SHALL dizê-lo.

#### Scenario: Conteúdo
- **WHEN** o visitante abre a janela em português
- **THEN** vê "Goiânia, Brasil · UTC−3", "Mais de 6 anos em engenharia e mais de 20 produtos." e "Currículo · PDF"; em inglês, "Goiânia, Brazil · UTC−3", "6+ years in engineering across 20+ products." e "CV · PDF"

#### Scenario: Ir a uma seção
- **WHEN** o visitante escolhe Liderança na janela
- **THEN** a janela fecha e a home vai a Trajetória

#### Scenario: Mesmo currículo
- **WHEN** o visitante baixa o currículo pela janela
- **THEN** recebe o mesmo PDF de "Baixar currículo" da Abertura

#### Scenario: Indisponível
- **WHEN** Marco se marca como indisponível
- **THEN** a janela não fala de disponibilidade

#### Scenario: Celular
- **WHEN** a janela abre em 390 px
- **THEN** cada item ocupa uma linha inteira, sem rolagem horizontal, e o conteúdo rola dentro da janela

#### Scenario: Movimento reduzido
- **WHEN** o visitante usa movimento reduzido
- **THEN** a janela abre e fecha sem animação

## MODIFIED Requirements

### Requirement: Contato
Contato SHALL convidar à conversa ("Vamos conversar?" | "Let’s talk."), sobre o fundo de um hangar, em português e inglês; mostrar o e-mail de Marco, com um link e um botão para copiá-lo; e oferecer "Escrever mensagem" | "Write a message", que abre uma janela com o formulário de contato: nome, e-mail, empresa (opcional) e mensagem, com a mesma validação, o mesmo envio e o mesmo limite de uma mensagem por minuto, compartilhado com o `mail` da Versão CLI.

#### Scenario: Copiar o e-mail
- **WHEN** o visitante escolhe "Copiar e-mail" | "Copy email"
- **THEN** o e-mail vai para a área de transferência e aparece o aviso "Copiado" | "Copied"

#### Scenario: Cópia bloqueada
- **WHEN** o navegador impede a cópia
- **THEN** o aviso mostra o e-mail, para copiar à mão

#### Scenario: Campo inválido
- **WHEN** o e-mail é inválido
- **THEN** o erro aparece no campo, diz como corrigir, e o foco vai para ele

#### Scenario: Mensagem enviada
- **WHEN** a mensagem é enviada
- **THEN** a janela diz "Mensagem enviada." e em quanto tempo Marco costuma responder

#### Scenario: Falha no envio
- **WHEN** o envio falha
- **THEN** o texto digitado permanece e há opção de tentar de novo ou usar o e-mail

#### Scenario: Antes de um minuto
- **WHEN** o visitante tenta mandar outra mensagem antes de um minuto, pelo site ou pelo `mail` da Versão CLI
- **THEN** vê quantos segundos faltam, e nada é enviado

#### Scenario: Fechar sem enviar
- **WHEN** o visitante fecha a janela com texto digitado e a abre de novo
- **THEN** o texto continua lá

#### Scenario: Sem JavaScript
- **WHEN** a home abre sem JavaScript
- **THEN** o e-mail aparece com o link, e "Escrever mensagem" não aparece

#### Scenario: Celular
- **WHEN** a janela da mensagem abre em 390 px
- **THEN** os campos ocupam a largura, o botão de envio fica alcançável com o teclado aberto, e nada transborda

#### Scenario: Movimento reduzido
- **WHEN** o visitante usa movimento reduzido
- **THEN** o hangar não se aproxima com a rolagem, e a janela abre sem animação

### Requirement: Caminho para o resumo na abertura
A home SHALL levar à janela Resumo pelo botão "Resumo" | "Overview", que mostra um circuito com um ponto que o percorre: no topo e, em telas de até 1030 px, também no pé da Abertura, no lugar de "Role para explorar", em português e inglês.

#### Scenario: Abrir o resumo
- **WHEN** o visitante escolhe "Resumo" no pé da Abertura, em 390 px
- **THEN** a janela Resumo abre no idioma da página

#### Scenario: Sem JavaScript
- **WHEN** a home é aberta com JavaScript desligado
- **THEN** "Resumo" é um link que leva ao Resumo em 1 minuto, no idioma da página

#### Scenario: Movimento reduzido
- **WHEN** o visitante usa movimento reduzido
- **THEN** o ponto fica parado sobre o circuito

## REMOVED Requirements

### Requirement: Oito seções
**Reason**: A home passa a ter as dez seções do novo visual, com endereços em inglês.
**Migration**: Ver "Seções da home"; os endereços antigos continuam em "Endereços antigos da home".

### Requirement: Abertura
**Reason**: A abertura deixa de mostrar a disponibilidade e os três números: passa a apresentar Marco sobre a cena do carro, com a hora de Goiânia.
**Migration**: Ver "Apresentação na Abertura" e "Carro da largada". A disponibilidade continua na janela Resumo, no Resumo em 1 minuto e em Links; os números vão para a Trajetória.

### Requirement: Destinos no globo
**Reason**: O globo sai com a projeção (o ADR 0006 substitui o ADR 0001), e a home deixa de listar destinos.
**Migration**: Goiânia, com a hora, fica na Abertura e no rodapé, e o Contato nomeia a cidade; o formato e os destinos continuam no Resumo em 1 minuto.

### Requirement: Experiências recentes
**Reason**: Trajetória mostra todas as experiências, com filtros, no lugar das três mais recentes.
**Migration**: Ver "Trajetória"; o detalhe de cada experiência continua na carreira, em janela ou página. `#experience` leva a Trajetória.

### Requirement: Casos de sucesso
**Reason**: Na home, Projetos (o telefone) e Talk+ contam os projetos no lugar dos casos de sucesso.
**Migration**: Os casos de sucesso continuam no Resumo em 1 minuto e abrem os destaques da lista de projetos. `#cases` leva a Projetos.

### Requirement: O que resolvo
**Reason**: A home deixa de listar dores; Como trabalho conta como Marco trabalha com clientes, e Projetos traz os projetos que comprovam.
**Migration**: Ver "Como trabalho" e "Garagem de projetos". `#solve` leva a Como trabalho.

### Requirement: O processo
**Reason**: Como trabalho substitui as cinco etapas por quatro cenas, guiadas pela rolagem e depois pelo visitante.
**Migration**: Ver "Como trabalho". `#process` leva a Como trabalho.

### Requirement: Tecnologias com prova
**Reason**: A Stack agrupa as tecnologias em quatro áreas, com um exemplo de uso por área, sem a lista de onde cada tecnologia entrou.
**Migration**: Onde uma tecnologia foi usada continua na busca por tecnologia da lista de projetos (`?q=`) e na busca do site. A regra de não exibir nota de proficiência passa para "Stack". `#tech` leva a Stack.
