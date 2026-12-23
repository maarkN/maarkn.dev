# Spec Delta

## MODIFIED Requirements

### Requirement: Duas paletas Dracula disponíveis
A Versão CLI SHALL oferecer exatamente duas paletas: `soft` (padrão, fundo `#282A36`, cores dimmed) e `classic` (cores Dracula originais). A paleta ativa MUST ser refletida no atributo `data-theme` do elemento raiz e todas as cores da Versão CLI MUST derivar dos tokens da paleta ativa.

#### Scenario: Primeira visita sem preferência salva
- **WHEN** o visitante abre a Versão CLI sem preferência armazenada
- **THEN** a paleta `soft` é aplicada e `data-theme="soft"` está presente no elemento raiz

#### Scenario: Troca de paleta em tempo de execução
- **WHEN** o visitante alterna a paleta para `classic`
- **THEN** todas as cores da Versão CLI mudam sem recarregar e a preferência é persistida para visitas futuras

#### Scenario: Site não é afetado
- **WHEN** o visitante alterna a paleta na Versão CLI e volta ao site
- **THEN** o site continua no seu visual, que não tem tema a trocar

#### Scenario: Backoffice não é afetado
- **WHEN** Marco alterna a paleta na Versão CLI e abre o backoffice
- **THEN** o backoffice continua no tema escolhido nele
