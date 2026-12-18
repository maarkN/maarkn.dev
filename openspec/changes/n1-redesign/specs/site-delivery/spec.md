# Spec Delta

## ADDED Requirements

### Requirement: Peça aberta sob demanda que não chega
Quando uma parte que o site só baixa ao ser aberta (um app do telefone, o Rádio, o som, a busca) não chega, a página SHALL continuar funcionando, dizer ao visitante, no idioma da página, que aquela parte não carregou, e oferecer recarregar a página, que então vem do build no ar. O controle que a pediu SHALL poder ser usado de novo.

#### Scenario: Aba aberta antes de um deploy
- **WHEN** uma aba aberta antes do deploy abre um app do telefone cujo código saiu do ar com o build anterior
- **THEN** o visitante vê que o app não carregou e a opção de recarregar, e depois de recarregar o app abre

#### Scenario: Rede caiu
- **WHEN** a conexão cai e o visitante abre o Rádio, em 390 px ou em 1440 px
- **THEN** o resto da página continua funcionando, e o botão do Rádio tenta de novo quando escolhido outra vez

#### Scenario: Movimento reduzido
- **WHEN** o visitante usa movimento reduzido e uma parte não carrega
- **THEN** o aviso aparece sem animação
