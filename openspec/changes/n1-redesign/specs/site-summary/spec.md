## ADDED Requirements

### Requirement: Resumo no visual do site
O Resumo em 1 minuto SHALL usar o visual único do site, em português e inglês, e ser a versão completa da janela Resumo da home, que leva a ele. Impresso, SHALL sair em preto sobre branco, sem topo, rodapé, botão do Rádio nem imagens decorativas.

#### Scenario: Vindo da janela Resumo
- **WHEN** o visitante escolhe o Resumo em 1 minuto na janela Resumo da home em português
- **THEN** chega a `/pt-BR/summary`

#### Scenario: Impressão
- **WHEN** o recrutador imprime o resumo
- **THEN** a folha tem só o conteúdo do resumo, em preto sobre branco

#### Scenario: Celular
- **WHEN** o resumo é aberto em 390 px
- **THEN** fica em uma coluna, sem rolagem horizontal, com o cargo, o que Marco procura e o CV no começo

#### Scenario: Movimento reduzido
- **WHEN** o visitante usa movimento reduzido
- **THEN** nada anima ao abrir a página nem ao copiar

#### Scenario: Sem JavaScript
- **WHEN** o resumo é aberto sem JavaScript
- **THEN** todo o texto, o CV e os contatos aparecem, e "Copiar em texto" não aparece
