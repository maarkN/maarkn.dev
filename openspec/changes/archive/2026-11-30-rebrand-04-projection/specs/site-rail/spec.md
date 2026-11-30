# Spec Delta

## MODIFIED Requirements

### Requirement: Descoberta que só cresce
Uma seção SHALL entrar no trilho quando o visitante a deixa para trás, rumo à seguinte, ou chega ao fim da página, e MUST NOT sair ao rolar para cima. Enquanto o visitante lê uma seção ainda não descoberta, a tag dela SHALL ficar na seção.

#### Scenario: Rolar de volta
- **WHEN** o visitante chega à quarta seção e volta ao topo
- **THEN** as três que ele deixou para trás continuam no trilho, e a quarta, que ele leu sem deixar para trás, não entra

#### Scenario: Seções puladas
- **WHEN** o visitante vai direto à última seção
- **THEN** as anteriores entram no trilho

#### Scenario: Fim da página
- **WHEN** o visitante chega ao fim da página
- **THEN** a última seção também entra no trilho

#### Scenario: Nova sessão
- **WHEN** o visitante fecha o navegador e volta depois
- **THEN** a descoberta recomeça
