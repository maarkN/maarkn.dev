# Spec Delta

## MODIFIED Requirements

### Requirement: Backoffice nos três temas
Todas as rotas `/admin/**` SHALL usar o tema escolhido por Marco no menu da conta, entre escuro suave, claro suave e Dracula. O site público, que tem um visual só, MUST NOT mudar o tema do backoffice.

#### Scenario: Preferência do site
- **WHEN** Marco escolhe claro suave no menu da conta, navega pelo site público, que não tem tema, e volta ao backoffice
- **THEN** o backoffice está em claro suave

#### Scenario: Tema escolhido antes do visual único do site
- **WHEN** Marco tinha escolhido Dracula no site, quando o site ainda tinha temas, e abre o backoffice
- **THEN** o backoffice abre em Dracula

#### Scenario: Preferência da Versão CLI
- **WHEN** a Versão CLI está em `classic`
- **THEN** o backoffice não muda
