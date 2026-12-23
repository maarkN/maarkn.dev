# Telas do site

O site no visual N1, tela por tela. Os fundamentos estão em [fundamentos.md](./fundamentos.md), os controles em [kit.md](./kit.md) e o movimento em [movimento.md](./movimento.md). As capturas são de um build de produção, em 1440 × 900 e em 390 × 844.

Todo texto visível vem de `site.n1.*` nos dicionários (`src/dictionaries/`), nos dois idiomas; os títulos e kickers citados abaixo são os de pt-BR, e o dicionário é a fonte quando os dois divergirem. Os números vêm dos dados (carreira, projetos), nunca escritos à mão na tela. O texto dos projetos vem do banco (ADR 0003) e o das demonstrações do telefone fica no código (D10).

| Rota | Tela |
|---|---|
| `/[lang]` | Home: dez seções, de Abertura a Contato |
| `/[lang]/projects` e `/projects/[slug]` | Projetos e o detalhe de um projeto |
| `/[lang]/career` e `/career/[slug]` | Carreira e a página de uma função |
| `/[lang]/summary` | Resumo em 1 minuto |
| `/[lang]/blog` e `/blog/[slug]` | Notas |
| `/[lang]/links` | Links |
| `/[lang]/terminal` | Versão CLI ([commands.md](./commands.md)), fora do N1 |
| `/[lang]/chat` | Leva à home com o Rádio aberto (`?ask`) |

Endereços antigos continuam chegando: `/[lang]?cmd=…` leva a `/[lang]/terminal?cmd=…`; `#about`, `#projects` e `#contact` são âncoras das seções de mesmo nome; `#experience`, `#cases`, `#solve`, `#process` e `#tech` caem em Trajetória, Projetos, Como trabalho (as duas) e Stack (`OLD_ANCHORS`). A Versão CLI é indexável e fica fora do sitemap.

## Em todas as páginas

O layout de `(site)` monta, uma vez, o topo, o rodapé, o botão do Rádio, as janelas e a saída dos avisos (`src/components/n1/chrome/`); entre páginas eles não remontam.

- **Topo.** A marca N1 com "maarkn.dev" (o início), "Resumo" com a volta rápida, as seções de `NAV_SECTIONS` (Engenharia, Projetos, Como trabalho, Trajetória, Sobre mim), a busca, o som ("Som off" / "Som on"), o outro idioma ("EN" / "PT") e "Contato". Transparente sobre a Abertura; sólido depois de 48 px de rolagem, com a linha laranja de leitura na base. Na home, o item da seção em leitura fica atual; em Projetos e Carreira, o item é a página.
- **Menu do celular.** Abaixo de 1031 px as seções vão para o menu, com "Resumo", "Buscar" e as páginas: Carreira, Projetos, Resumo em 1 min, Notas, Links e Versão CLI. A página atrás não rola com ele aberto.
- **Busca** (`⌘K` / `Ctrl+K`, o ícone do topo ou "Buscar" no menu). Seções, páginas, projetos, experiências, idioma, currículo e Versão CLI, sem acento e por tecnologia (`site.search.terms` acrescenta sinônimos). Uma frase que não acha nada pode ir para o Rádio ("Perguntar no Rádio: “…”"). A janela e o índice só chegam quando ela abre.
- **Resumo** (o item com a volta rápida). Uma janela, "Marco Filho." com "O essencial": cargo, base, alcance, disponibilidade, liderança, produtos, tecnologias e idiomas, o currículo, os canais e os links para Projetos e Resumo em 1 minuto. Sem JavaScript, o mesmo item é o link para `/summary`.
- **Botão do Rádio.** No canto de baixo à direita, "Rádio" com o ícone; um círculo só com o ícone depois que o topo fica sólido; no celular, no topo, ao lado da marca. Pulsa duas vezes depois da carga.
- **Rodapé.** A marca, a hora em Goiânia ("GYN", "BRT"), "Reduzir movimento" / "Ativar animações", as páginas, a Versão CLI e "Voltar ao início". Na home, fica sobre o fim de Contato.
- **Link de pular** ("Pular para o conteúdo") e, em cada página, um `<main id="content">` com um `h1` só, que recebe o foco depois de uma navegação.

![O Resumo aberto sobre a Abertura](./screens/n1-janela-resumo.webp)

![A busca](./screens/n1-busca.webp)

## Rádio

![O Rádio, no canal do engenheiro de corrida](./screens/n1-radio.webp)

O assistente do site (`site.n1.radio`). Uma janela "Rádio" com dois canais, que o visitante troca em "Trocar canal": **Torre de Goiânia** (voz de controle de tráfego aéreo) e **Engenheiro de corrida** (voz de box de Fórmula 1). O primeiro canal é sorteado na primeira abertura; cada um abre com uma saudação pela hora do dia e pede o nome, que é opcional e fica só na memória da página.

- **Temas:** Resumo, Liderança, Projetos, Talk+, Stack, Idiomas, Contato e Currículo. Cada um faz a pergunta do tema, e a resposta termina, quando cabe, com "Ver seção" ou "Baixar currículo".
- **Perguntas**, de um tema ou digitadas em "Pergunte sobre o Marco…", vão para `POST /api/chat` com o canal (`persona`): o canal muda a voz, os fatos são os mesmos. A resposta chega aos poucos e pode ser interrompida. Sem chave de modelo, o servidor responde com o texto preparado de cada tema. Um nome digitado em resposta à saudação é confirmado na própria janela, sem pedido.
- **Avisos** quando a resposta é cortada, quando o limite de mensagens chega (com a hora em que volta) e quando o serviço está fora do ar, sempre com o e-mail.
- Pé da janela: "Baseado no CV e nos projetos do Marco; pode errar. Nome opcional."
- Abre pelo botão, pela busca (com a frase já enviada) e por `/[lang]/chat`. A janela só é baixada quando abre.

## Home

Renderizada no servidor e legível sem JavaScript: cada seção traz o texto inteiro e o quadro final da sua cena. A ordem é `SECTIONS` (`src/lib/site/pages.ts`). O escuro é o padrão; Projetos e Trajetória são de papel.

| Seção | Kicker e título | O que tem | O que responde |
|---|---|---|---|
| Abertura (`start`) | "Goiânia, Brasil" com a hora; "Marco Filho." | O cargo ("Senior Full Stack Engineer / Tech Lead") e uma frase de apoio; o carro visto de cima | "Ver projetos", "Baixar currículo", "Resumo", "Repetir largada"; o velocímetro |
| Engenharia (`engineering`) | "Engenharia · IA e produto"; "O que reviso ao usar IA." | O que a IA faz no trabalho e o que Marco revisa; a câmera de inspeção percorre o carro | "Túnel de vento", de 40 a 360 km/h |
| Desempenho (`performance`) | "Desempenho · Imobitech"; "Um CRM mais rápido." | Três operações da caixa de entrada (Sem resposta, Não lidas, Tempo de espera), antes e depois, e a base do teste | Escolher a operação |
| Projetos (`projects`, papel) | "Trabalhos selecionados · Web e mobile"; "Projetos." | Os três apps (Remote Harness, Dermagenix, DoctorX), o telefone e o painel do caso; a rolagem passa pelos três, com uma linha por app | Abrir cada app no telefone, ampliar, "Ver o projeto", "Ver todos os projetos ({count})", "Explorar a API do Talk+" |
| Talk+ (`talk`) | "Nectar CRM · 2024"; "Talk+" | O caso, a economia em relação ao Twilio, o piloto com 4 clientes e uma documentação ilustrativa da API, com dados fictícios | Filtros das rotas (Todas, Ramais, Chamadas, IA, Cobrança, Plataforma), "Executar exemplo", "Copiar JSON", "Conhecer o produto" |
| Como trabalho (`method`) | "Como trabalho"; uma cena por passo | Quatro cenas: Processo ("Antes do código."), Agentes ("Quem está no comando?"), Liderança ("Uma decisão, duas conversas.") e Resiliência ("E se falhar?"). A seção fica presa enquanto a rolagem passa pelas quatro, e a linha sobre cada passo mostra o progresso: cheia nas que passaram, enchendo na atual, vazia nas seguintes | Os passos e as setas, cuja primeira escolha encerra a passagem pela rolagem até a recarga (o foco nos passos ou em "Simular falha" também a encerra, sem trocar a cena); em Resiliência, "Simular falha" e "Restaurar serviço" |
| Stack (`stack`) | "Ferramentas e tecnologias"; "Minha stack." | Quatro áreas (Backend, Web & mobile, IA e dados, Infraestrutura), cada uma com as tecnologias e onde entraram | Abrir uma área (as linhas que abrem do kit) |
| Trajetória (`career`, papel) | "2020 até hoje"; "Trajetória." | Quatro números da carreira e a lista: funções, consultoria e projetos autorais | Filtros Carreira, Consultoria, Autorais; "Ver todas as experiências", "Baixar currículo · PDF" |
| Sobre mim (`about`) | "Sobre mim"; "Prazer, Marco." | Dois parágrafos e a foto, coberta pelo capacete até o retrato aparecer inteiro na tela; então a rolagem tira o capacete, com a seção presa a partir de 761 px e o retrato preso abaixo disso | GitHub, LinkedIn e "Playlist" (duas trilhas e sugestão de música, guardada só no navegador) |
| Contato (`contact`) | "Contato · Goiânia, Brasil"; "Vamos conversar?" | Uma frase e o e-mail, sobre o hangar | "Copiar e-mail", "Escrever mensagem" (a janela com o formulário de contato que já existia, com o mesmo limite de uma mensagem por minuto) |

| | |
|---|---|
| ![Abertura](./screens/n1-home-abertura.webp) | ![Engenharia](./screens/n1-home-engenharia.webp) |
| ![Desempenho](./screens/n1-home-desempenho.webp) | ![Projetos, com o telefone](./screens/n1-home-projetos.webp) |
| ![Talk+](./screens/n1-home-talk.webp) | ![Como trabalho, a cena Agentes](./screens/n1-home-como-trabalho.webp) |
| ![Como trabalho, a cena Processo](./screens/n1-home-como-trabalho-processo.webp) | ![Stack](./screens/n1-home-stack.webp) |
| ![Trajetória](./screens/n1-home-trajetoria.webp) | ![Sobre mim](./screens/n1-home-sobre-mim.webp) |
| ![Contato](./screens/n1-home-contato.webp) | |

### Telefone

As demonstrações de Projetos são três apps num telefone (`src/components/n1/phone/`), com dados fictícios e no idioma de cada produto: Remote Harness em inglês, Dermagenix e DoctorX em português, qualquer que seja o idioma da página. A tela inicial, a lista e o painel ao lado saem do servidor; cada app só é baixado quando a seção chega perto da tela ou quando alguém aponta, toca ou foca o ícone. O que fazer em cada um está no painel ("Abra a sessão em espera e aprove ou recuse o comando de teste.", "Em Alertas, revise uma sugestão e confira o trecho de origem.", "Escolha um plantão, veja os detalhes e envie uma proposta simulada."). "Ampliar" leva o mesmo app, no mesmo estado, para uma janela maior; a barra de baixo volta à tela inicial. Com JavaScript e sem movimento reduzido, a seção fica presa enquanto a rolagem abre os três apps um depois do outro, com o painel do caso de cada um (ao lado do telefone a partir de 1031 px, abaixo dele em uma e duas colunas), e a linha de cada um, sobre o item (sob o cartão no celular), enche com ela; o primeiro gesto do visitante na lista, no telefone, no caso ou nos links abaixo deles devolve o telefone a ele até a recarga, e a seção deixa de prender sem nada se mover na tela. Abaixo da lista, "Ver todos os projetos ({count})", as mesmas palavras da Trajetória, leva à lista de Projetos, com o número dela.

## Projetos

| | |
|---|---|
| ![Lista](./screens/n1-projetos-lista.webp) | ![Destaques e categorias](./screens/n1-projetos-grade.webp) |

- **Lista** ("Portfólio · {count} projetos", "Projetos."). Os projetos por situação; os destaques ("No grid"), que passam sozinhos e têm "Pausar destaques"; as categorias com a quantidade, incluindo "Autorais"; a busca por nome ou tecnologia; os cartões. `?cat=` e `?q=` são lidos no servidor, então a lista é a mesma sem JavaScript. Sem resultado, "Limpar filtros".
- **Detalhe.** O caminho (Projetos / categoria / nome), "{categoria} · {ano}", o nome, o resumo, a situação, o ano, a categoria e o código (aberto ou privado); "Abrir {site}", "Ver o código", "Copiar link", ou "Pedir uma demonstração" quando não há link. A primeira imagem inteira, ou o ícone numa base quando não há imagem. No papel: "O que é", a função de Marco, o que ele entregou, a galeria e as perguntas rápidas, ao lado da ficha técnica, dos links e de "Quer algo parecido?". Depois, projetos parecidos e o próximo.
- **Perguntas rápidas** saem dos dados: está no ar, função, código, tecnologias.
- O ícone de um projeto é `PROJECT_ICONS`, pelo slug; sem ícone, o monograma.

![Detalhe de um projeto](./screens/n1-projeto-detalhe.webp)

## Carreira

| | |
|---|---|
| ![Carreira](./screens/n1-carreira.webp) | ![Ano a ano e função por função](./screens/n1-carreira-linha-do-tempo.webp) |

"Trajetória · {from} até hoje", "Carreira.". Os números, "Ano a ano" (a linha do tempo em barras, com duas funções no mesmo ano uma sobre a outra) e "Função por função." (a lista, da mais recente, cada uma com âncora pelo slug). Escolher uma função abre a janela com o caso inteiro e muda o endereço; no endereço aberto direto, a função é uma página, com a mais recente e a mais antiga no fim. Na janela, as setas trocam de função e `Esc` fecha.

![A janela de uma função](./screens/n1-carreira-janela.webp)

## Resumo em 1 minuto

Para quem tria currículos, em uma página: "De relance" (cargo, senioridade, hoje, o que procura, formato, local e fuso, idiomas, stack, IA), cinco entregas, as últimas experiências, os casos de sucesso e os contatos. "Copiar em texto", "Baixar currículo", "Mandar e-mail", "Imprimir". Impresso, cabe numa folha A4.

![Resumo em 1 minuto](./screens/n1-resumo.webp)

## Notas

"Notas de campo · {count}", "Notas.". Os cartões, da mais recente, com imagem ou monograma, data, tempo de leitura, assuntos e o idioma quando não é o da página. Vêm do Ghost; sem ele, as notas guardadas no repositório. A nota abre com o caminho de volta e o texto, em que um bloco de código largo rola sozinho e é alcançável pelo teclado.

| | |
|---|---|
| ![Notas](./screens/n1-notas.webp) | ![Uma nota](./screens/n1-nota.webp) |

## Links

"Links · Goiânia, Brasil". Nome, cargo, três linhas sobre Marco e a disponibilidade, e uma linha da largura de um celular por canal: e-mail, LinkedIn, GitHub, WhatsApp, currículo e Instagram. Sem foto.

![Links](./screens/n1-links.webp)

## Não encontrado

"Erro 404", "Fora da pista.", com "Voltar ao início". Um endereço que não é um projeto, uma função ou uma nota diz isso e leva à lista certa.

![Não encontrado](./screens/n1-nao-encontrado.webp)

## Celular

Até 760 px, cada seção vira uma coluna, com a cena acima ou atrás do texto; o topo fica com a marca, o botão do Rádio, o som, o idioma, "Contato" e o menu. Os alvos de toque têm 44 px.

| | | | |
|---|---|---|---|
| ![Abertura](./screens/n1-celular-abertura.webp) | ![Projetos](./screens/n1-celular-projetos.webp) | ![Menu](./screens/n1-celular-menu.webp) | ![Um projeto](./screens/n1-celular-projeto.webp) |
