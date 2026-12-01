# site-seo-performance Specification

## Purpose

Estabelece os limites de desempenho e os requisitos de identidade, indexação e compartilhamento social que o site deve cumprir.

## Requirements

### Requirement: Core Web Vitals da home
Em auditoria Lighthouse mobile com o perfil de throttling padrão (Moto G Power, CPU 4×, 1.6 Mbps / 150 ms RTT) contra a URL de produção, a home MUST atingir LCP ≤ 2.0s, CLS ≤ 0.02, INP ≤ 200ms e pontuação de desempenho ≥ 95. O elemento LCP MUST ser texto renderizado pelo servidor.

#### Scenario: Auditoria pós-migração
- **WHEN** a home é auditada em produção após o deploy
- **THEN** todos os limites acima são atendidos e o resultado é registrado

### Requirement: Medição local da home
Em auditoria contra `localhost`, onde o modelo simulado (Lantern) trata os scripts como pré-requisito do paint e infla o LCP por construção, a pontuação de desempenho e o LCP MUST ser lidos com o mesmo throttling aplicado às requisições (`--throttling-method=devtools`). No modo simulado, a pontuação e o LCP SHALL ser registrados sem limite; CLS e o elemento LCP MUST valer nos dois modos. A auditoria de produção ("Core Web Vitals da home") mantém todos os limites no modo padrão.

#### Scenario: Auditoria local antes do merge
- **WHEN** a home é auditada contra `localhost` a partir de `pnpm build && next start`
- **THEN** CLS ≤ 0.02 e o elemento LCP é texto do HTML em ambos os modos, e com throttling aplicado o desempenho é ≥ 95 e o LCP é ≤ 2.0s

#### Scenario: Nota simulada contra localhost
- **WHEN** a mesma auditoria roda no modo simulado
- **THEN** a pontuação e o LCP são registrados ao lado dos do modo `devtools`, sem limite


### Requirement: Orçamento de JavaScript
O JavaScript específico da home (excluindo o runtime do framework) MUST ser inferior a 60 kB comprimido, somados o motor da projeção e a interação das seções. O renderizador de markdown do assistente MUST ser carregado apenas quando o primeiro `ask` for executado.

#### Scenario: Primeira carga
- **WHEN** a home é carregada sem executar `ask`
- **THEN** nenhum chunk do renderizador de markdown é baixado

#### Scenario: Motor da projeção
- **WHEN** a home termina de carregar, com a projeção ativa
- **THEN** o JavaScript próprio baixado soma menos de 60 kB comprimidos

#### Scenario: Assistente fechada
- **WHEN** o visitante não abre a assistente nem a busca
- **THEN** o código delas não é baixado

### Requirement: Fontes
No site, apenas as fontes da primeira tela MUST ser pré-carregadas. Na Versão CLI, apenas a fonte padrão MUST ser pré-carregada e a alternativa MUST ser baixada somente quando selecionada. Nenhuma experiência SHALL baixar fontes exclusivas da outra. As fontes MUST incluir os glifos necessários para pt-BR.

#### Scenario: Acentos
- **WHEN** um texto com `ã`, `ç`, `é` é exibido
- **THEN** os glifos vêm da fonte ativa, sem fallback visível

#### Scenario: Site não baixa a fonte alternativa
- **WHEN** a home é carregada
- **THEN** nenhuma requisição à DaddyTimeMono é feita

### Requirement: Indexação
O sitemap SHALL listar home, projetos, carreira, resumo, blog e links nos dois idiomas e MUST NOT listar `/chat` nem a Versão CLI. Toda rota pública MUST declarar `hreflang` para os dois idiomas e um único `h1`. O JSON-LD de pessoa e site MUST validar sem erros.

#### Scenario: Sitemap
- **WHEN** `/sitemap.xml` é requisitado
- **THEN** contém `/en/projects` e `/pt-BR/projects` e não contém `/chat`

#### Scenario: Versão CLI
- **WHEN** a Versão CLI é aberta por um buscador
- **THEN** é indexável, com endereço canônico próprio, e não aparece no sitemap


### Requirement: Imagem de compartilhamento
A imagem OG/Twitter da home e das páginas internas SHALL usar a identidade nova (marca, moldura e tema escuro suave) e refletir o idioma e o conteúdo da rota.

#### Scenario: Prévia no compartilhamento
- **WHEN** `/pt-BR` é compartilhado em uma rede social
- **THEN** a prévia mostra a imagem da identidade nova com texto em português

### Requirement: Identidade do site
O título da home SHALL trazer o nome e o cargo de Marco no idioma da rota; o ícone, o manifest e a cor do navegador SHALL seguir a identidade nova e o tema. Os dados estruturados de pessoa e site MUST continuar presentes.

#### Scenario: Aba do navegador
- **WHEN** a home é aberta
- **THEN** a aba exibe o ícone novo e o título no idioma da rota

#### Scenario: Cor do navegador
- **WHEN** o visitante usa claro suave no celular
- **THEN** a barra do navegador acompanha o tema
