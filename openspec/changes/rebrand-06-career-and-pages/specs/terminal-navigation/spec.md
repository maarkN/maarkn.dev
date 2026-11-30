# Spec Delta

## MODIFIED Requirements

### Requirement: Endereço pedido é o endereço aberto
Um link ou comando que leva a uma página sem âncora MUST abri-la sem âncora e no topo, mesmo que o documento tenha sido carregado nessa página com uma. Vale nos dois idiomas, em 390 e 1440 px, pelo mouse e pelo teclado, com e sem movimento reduzido.

#### Scenario: Volta à carreira
- **WHEN** o visitante abre `/en/career#nectar-crm`, vai a outra página e volta à carreira por um link
- **THEN** o endereço é `/en/career` e a página abre no topo

#### Scenario: Âncora pedida
- **WHEN** o visitante segue um link para `/pt-BR/career#nectar-crm`
- **THEN** a página abre nessa experiência

#### Scenario: Voltar do navegador
- **WHEN** o visitante abre `/en/career#nectar-crm`, abre uma experiência e usa o botão voltar
- **THEN** volta a `/en/career#nectar-crm`, com a experiência à vista

## REMOVED Requirements

### Requirement: Retorno das páginas internas
**Reason**: As páginas internas não têm mais retorno por comando.
**Migration**: Usar o topo ou o trilho; a Versão CLI é aberta por `/[lang]/terminal`.

### Requirement: Comando de contexto impresso uma vez
**Reason**: Sem retorno por comando, não há comando de contexto a reimprimir.
**Migration**: Nenhuma ação necessária.
