## ADDED Requirements

### Requirement: Legível em qualquer fundo
Os ícones SHALL usar a cor do texto em que estão: nas seções escuras e nas seções claras ("papel") do site, e nos três temas do backoffice.

#### Scenario: Seção clara
- **WHEN** uma tecnologia aparece na Trajetória, que é uma seção clara
- **THEN** o ícone tem a cor escura do texto ao lado, com o mesmo contraste do nome

#### Scenario: Troca de tema no backoffice
- **WHEN** Marco troca o tema do backoffice
- **THEN** todos os ícones mantêm contraste com o fundo

#### Scenario: Logo colorido na origem
- **WHEN** o logo original de uma tecnologia tem várias cores
- **THEN** ele aparece numa cor só, a do texto

## MODIFIED Requirements

### Requirement: Ícone com nome
Onde uma tecnologia aparece numa lista ou num rótulo de tecnologias, o site SHALL mostrar o ícone ao lado do nome quando houver logo, em português e inglês: na Stack, na Trajetória e no painel dos apps de Projetos, na janela Resumo da home, nas páginas de projetos e de carreira, no Resumo em 1 minuto e no backoffice. Em texto corrido, o nome aparece sem ícone. O ícone MUST NOT aparecer sozinho nem ser lido por tecnologia assistiva.

#### Scenario: Tecnologia com logo
- **WHEN** um projeto usa TypeScript
- **THEN** o ícone e o nome aparecem juntos

#### Scenario: Área da Stack
- **WHEN** o visitante abre Backend na Stack da home
- **THEN** Go, TypeScript, NestJS, PostgreSQL, Kafka e Redis aparecem cada um com o seu ícone, quando há logo, antes do nome

#### Scenario: Tecnologia sem logo
- **WHEN** uma tecnologia não tem logo
- **THEN** aparece só o nome, alinhado às demais

#### Scenario: Texto corrido
- **WHEN** o texto do Talk+ cita NestJS e Asterisk numa frase
- **THEN** nenhum ícone aparece no meio da frase

#### Scenario: Leitor de tela
- **WHEN** a lista de tecnologias é lida
- **THEN** cada nome é anunciado uma vez

#### Scenario: Celular
- **WHEN** uma lista de tecnologias é aberta em 390 px
- **THEN** os itens quebram de linha sem separar o ícone do nome

## REMOVED Requirements

### Requirement: Legível nos três temas
**Reason**: O site público passa a ter um visual só, com seções escuras e claras; os três temas ficam no backoffice.
**Migration**: Ver "Legível em qualquer fundo", que cobre as seções do site e os três temas do backoffice.
