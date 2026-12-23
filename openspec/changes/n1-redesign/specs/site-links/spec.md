## MODIFIED Requirements

### Requirement: Canais
A página SHALL mostrar, no visual único do site, em português e inglês, e-mail, LinkedIn, GitHub, WhatsApp, CV, Instagram e disponibilidade, sem fotografia.

#### Scenario: Celular
- **WHEN** a página é aberta em 390 px
- **THEN** todos os canais cabem na primeira tela ou na rolagem, com alvos de toque de 44 px

#### Scenario: Indisponível
- **WHEN** Marco se marca como indisponível
- **THEN** a frase de disponibilidade não aparece

#### Scenario: Movimento reduzido
- **WHEN** o visitante usa movimento reduzido
- **THEN** os canais aparecem sem animação

#### Scenario: Sem JavaScript
- **WHEN** a página é aberta sem JavaScript
- **THEN** todos os canais aparecem e funcionam
