## ADDED Requirements

### Requirement: Carreira no visual do site
A carreira, a janela de uma experiência e a página de cada experiência SHALL usar o visual único do site, em português e inglês, com a linguagem da Trajetória da home: a linha do tempo em barras e as experiências numa linha vertical, cada uma com período, empresa e função. A página de experiência inexistente SHALL usar o mesmo visual. Uma experiência escolhida na Trajetória da home SHALL levar à página dela.

#### Scenario: Vinda da home
- **WHEN** o visitante escolhe uma experiência em Trajetória, na home em inglês
- **THEN** chega à página dessa experiência, em inglês

#### Scenario: Celular
- **WHEN** a carreira é aberta em 390 px
- **THEN** a linha do tempo e a lista cabem na largura, sem rolagem horizontal da página, e a janela ocupa a tela

#### Scenario: Movimento reduzido
- **WHEN** o visitante usa movimento reduzido
- **THEN** a janela abre, troca de experiência e fecha sem animação

#### Scenario: Sem JavaScript
- **WHEN** a carreira é aberta sem JavaScript
- **THEN** cada experiência leva à sua página, sem janela

#### Scenario: Endereço inexistente
- **WHEN** o endereço não corresponde a uma experiência
- **THEN** a página responde 404, no visual do site, e leva à carreira
