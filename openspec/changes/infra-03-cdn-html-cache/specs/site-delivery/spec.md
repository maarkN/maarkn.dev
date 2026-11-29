# Spec Delta

## Purpose

Define o que o visitante recebe depois de um deploy e o que a CDN na frente do site pode guardar, para que nenhuma página pública rode uma versão que já saiu do ar.

## ADDED Requirements

### Requirement: Página da versão publicada
Depois de um deploy, toda página pública e todo dado de navegação entre páginas MUST vir da versão publicada, nos dois idiomas. A CDN MUST NOT guardar HTML nem dado de navegação.

#### Scenario: Página estática depois de um deploy
- **WHEN** um deploy publica uma versão nova e alguém abre `/en/links` ou `/pt-BR/links`
- **THEN** recebe o HTML da versão nova, e todo script que ele carrega responde 200

#### Scenario: Página revalidada
- **WHEN** alguém abre `/en` ou `/pt-BR` logo depois de um deploy
- **THEN** recebe a versão nova, sem esperar a revalidação vencer

#### Scenario: Origem fora do ar
- **WHEN** a origem não responde
- **THEN** a CDN mostra o erro dela, e nunca uma cópia antiga da página

### Requirement: Arquivos com hash continuam em cache
Os arquivos cujo nome traz o hash do conteúdo SHALL continuar guardados pela CDN e pelo navegador.

#### Scenario: Script pedido de novo
- **WHEN** o mesmo arquivo de `/_next/static` é pedido duas vezes
- **THEN** a segunda resposta vem do cache da CDN

#### Scenario: Script de uma versão que saiu do ar
- **WHEN** uma aba aberta antes do deploy pede um script do build anterior que a CDN não guardou
- **THEN** a resposta é 404, e não um arquivo de outra versão com o mesmo nome
