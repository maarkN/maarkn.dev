# Spec Delta

## MODIFIED Requirements

### Requirement: Só o interativo é holograma
No backoffice, elementos interativos SHALL ter o tratamento de holograma, e elementos não interativos MUST NOT tê-lo. A janela é a única superfície não clicável com a moldura. O aviso SHALL ser sólido, e só o botão dele é holograma. Links dentro de texto corrido usam o feixe. O site público MUST NOT usar o holograma nem a moldura: ele segue o visual único descrito em `site-theme`.

#### Scenario: Número em destaque
- **WHEN** uma tela do backoffice mostra uma métrica que não é clicável
- **THEN** ela aparece sem moldura

#### Scenario: Card clicável
- **WHEN** um card do backoffice leva a outra tela, em qualquer um dos três temas
- **THEN** tem moldura e responde ao ponteiro, ao toque e ao teclado

#### Scenario: Aviso
- **WHEN** um aviso aparece no backoffice
- **THEN** ele é sólido e só o botão dele tem moldura

#### Scenario: Página do site
- **WHEN** qualquer página pública é aberta, em PT ou EN, em 390 px ou em 1440 px
- **THEN** nenhum elemento dela tem a moldura do holograma

## REMOVED Requirements

### Requirement: Tela projetada
**Reason**: Só o site público usava o card com imagem recortada em paralelo à moldura, e o site deixa o holograma (decisão D1 desta change). O backoffice não tem card com imagem.
**Migration**: As imagens dos projetos no site seguem `site-projects`, e a resposta de um card do site ao ponteiro, ao toque e ao foco segue "Interativo reconhecível" em `site-theme`.
