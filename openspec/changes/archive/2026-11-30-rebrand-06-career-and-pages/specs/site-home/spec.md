# Spec Delta

## ADDED Requirements

### Requirement: Caminho para o resumo na abertura
A abertura da home SHALL levar ao Resumo em 1 minuto, ao lado dos caminhos para contato e CV, em português e inglês.

#### Scenario: Abrir o resumo
- **WHEN** o visitante escolhe "Resumo em 1 minuto" na abertura
- **THEN** chega ao resumo no idioma da página

#### Scenario: Sem JavaScript
- **WHEN** a home é aberta com JavaScript desligado
- **THEN** o caminho para o resumo está visível e leva ao resumo
