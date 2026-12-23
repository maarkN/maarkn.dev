# Spec Delta

## ADDED Requirements

### Requirement: Orçamento de JavaScript da home
O JavaScript específico da home (excluindo o runtime do framework) MUST ser inferior a 60 kB comprimido, somados o motor de movimento e a interação das seções. As demos do telefone MUST ser baixadas só quando o visitante abre um app ou chega perto dos projetos; o Rádio, o som e a busca, só na primeira vez em que são abertos; e o renderizador de markdown da assistente, só quando a primeira pergunta é enviada, no Rádio ou pelo `ask` da Versão CLI.

#### Scenario: Primeira carga
- **WHEN** a home é carregada sem que nenhuma pergunta seja enviada
- **THEN** nenhum chunk do renderizador de markdown é baixado

#### Scenario: Motor de movimento
- **WHEN** a home termina de carregar, com o movimento ativo, antes de o visitante abrir qualquer coisa
- **THEN** o JavaScript próprio baixado soma menos de 60 kB comprimidos

#### Scenario: Nada aberto
- **WHEN** o visitante carrega a home e fica na abertura, sem abrir nada
- **THEN** o código das demos, do Rádio, do som e da busca não é baixado; rolando a home inteira sem abrir nada, só o das demos pode chegar

#### Scenario: Movimento reduzido
- **WHEN** a home é carregada com movimento reduzido
- **THEN** o JavaScript próprio baixado também fica abaixo de 60 kB comprimidos

## MODIFIED Requirements

### Requirement: Core Web Vitals da home
Em auditoria Lighthouse mobile com o perfil de throttling padrão (Moto G Power, CPU 4×, 1.6 Mbps / 150 ms RTT) contra a URL de produção, a home MUST atingir LCP ≤ 2.0s, CLS ≤ 0.02, INP ≤ 200ms e pontuação de desempenho ≥ 95. O elemento LCP MUST vir do HTML do servidor e aparecer sem esperar JavaScript: o texto da abertura ou a imagem da cena dela, servida no tamanho da tela.

#### Scenario: Auditoria pós-migração
- **WHEN** a home é auditada em produção após o deploy, em `/pt-BR` e em `/en`
- **THEN** todos os limites acima são atendidos e o resultado é registrado

#### Scenario: Imagem da cena como maior elemento
- **WHEN** o maior elemento da primeira tela, em 390 px, é a imagem da cena da abertura
- **THEN** ela está no HTML do servidor, é pedida antes das imagens que ficam abaixo da primeira tela, e o LCP fica dentro do limite

#### Scenario: Imagem da abertura atrasada
- **WHEN** a imagem da cena demora a chegar
- **THEN** o texto e os botões da abertura já estão legíveis, e nada se desloca quando ela chega

### Requirement: Medição local da home
Em auditoria contra `localhost`, onde o modelo simulado (Lantern) trata os scripts como pré-requisito do paint e infla o LCP por construção, a pontuação de desempenho e o LCP MUST ser lidos com o mesmo throttling aplicado às requisições (`--throttling-method=devtools`). No modo simulado, a pontuação e o LCP SHALL ser registrados sem limite; CLS e o elemento LCP MUST valer nos dois modos. A auditoria de produção ("Core Web Vitals da home") mantém todos os limites no modo padrão.

#### Scenario: Auditoria local antes do merge
- **WHEN** a home é auditada contra `localhost` a partir de `pnpm build && next start`
- **THEN** CLS ≤ 0.02 e o elemento LCP vem do HTML do servidor em ambos os modos, e com throttling aplicado o desempenho é ≥ 95 e o LCP é ≤ 2.0s

#### Scenario: Nota simulada contra localhost
- **WHEN** a mesma auditoria roda no modo simulado
- **THEN** a pontuação e o LCP são registrados ao lado dos do modo `devtools`, sem limite

### Requirement: Imagem de compartilhamento
A imagem OG/Twitter da home e das páginas internas SHALL usar a marca N1 e o visual escuro do site, e refletir o idioma e o conteúdo da rota. A Versão CLI MUST manter a sua própria imagem.

#### Scenario: Prévia no compartilhamento
- **WHEN** `/pt-BR` é compartilhado em uma rede social
- **THEN** a prévia mostra o N1 no visual do site, com texto em português

#### Scenario: Projeto em inglês
- **WHEN** `/en/projects/<slug>` é compartilhado
- **THEN** a prévia traz o nome do projeto e o texto em inglês

#### Scenario: Título longo
- **WHEN** o título de uma página não cabe numa linha da imagem
- **THEN** ele quebra dentro da imagem, sem sair da área nem cobrir a marca

#### Scenario: Versão CLI
- **WHEN** `/en/terminal` é compartilhado
- **THEN** a prévia continua a da Versão CLI, sem o N1

### Requirement: Identidade do site
O título da home SHALL trazer o nome e o cargo de Marco no idioma da rota. O ícone da aba, os ícones de tela de início e o manifest SHALL mostrar a marca N1. A barra do navegador SHALL ter a cor do visual do site em todas as páginas públicas, a da paleta na Versão CLI e a do tema no backoffice. Os dados estruturados de pessoa e site MUST continuar presentes.

#### Scenario: Aba do navegador
- **WHEN** a home é aberta, em PT ou EN
- **THEN** a aba exibe o N1 e o título no idioma da rota

#### Scenario: Tela de início
- **WHEN** o visitante adiciona o site à tela de início do celular
- **THEN** o ícone mostra o N1 inteiro sobre o fundo escuro, sem corte pela máscara do sistema

#### Scenario: Cor do navegador
- **WHEN** o visitante abre o site no celular com o sistema em modo claro
- **THEN** a barra do navegador tem a cor escura do site, já na primeira pintura

#### Scenario: Ida à Versão CLI
- **WHEN** o visitante vai do site à Versão CLI e volta
- **THEN** a barra do navegador acompanha a paleta da Versão CLI e volta à cor do site

## REMOVED Requirements

### Requirement: Orçamento de JavaScript
**Reason**: O orçamento contava o motor da projeção, que sai da home com o ADR 0006 (decisão D8 desta change).
**Migration**: O mesmo teto de 60 kB comprimidos continua em "Orçamento de JavaScript da home", agora somados o motor de movimento e a interação das seções; o renderizador de markdown continua sob demanda, e a busca e a assistente, agora no Rádio, continuam baixadas só quando abertas.
