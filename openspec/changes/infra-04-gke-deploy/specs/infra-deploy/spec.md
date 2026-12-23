# Spec Delta

## Purpose

Define como um commit da `main` chega à produção e por onde o visitante chega ao app, para que só o código revisado vá ao ar, nenhuma migração rode sem um caminho de volta, nenhum caminho contorne a CDN e todo limite por IP valha para o IP real do visitante.

## ADDED Requirements

### Requirement: Deploy só da main, pela federação
O deploy MUST partir só de um push na `main` deste repositório ou de um disparo manual nela, e MUST pôr no ar o commit que passou nas verificações da mesma execução. A identidade que publica imagens, pede backups e muda o cluster MUST ser concedida só ao workflow de deploy na `main` deste repositório, sem credencial guardada no GitHub. Dois deploys MUST NOT rodar ao mesmo tempo, e um deploy em curso MUST NOT ser cancelado.

#### Scenario: Push na main
- **WHEN** um commit chega à `main` e passa nas verificações
- **THEN** esse commit, e não um posterior, vai ao ar

#### Scenario: Pull request de um fork
- **WHEN** alguém abre um pull request, de uma branch ou de um fork
- **THEN** nenhum deploy roda e nenhuma identidade do Google é concedida

#### Scenario: Outro workflow ou outra branch pede a identidade
- **WHEN** um workflow que não é o de deploy, ou o de deploy disparado em outra branch, troca o token do GitHub
- **THEN** o Google recusa a troca, e nada muda na produção

#### Scenario: Push durante um deploy
- **WHEN** um commit chega à `main` enquanto outro deploy roda
- **THEN** o novo espera o anterior terminar, e nenhum dos dois é cancelado

### Requirement: Migração antes do app, com backup antes
Antes de cada migração, o deploy MUST pedir um backup do banco e MUST parar se o backup falhar. A migração MUST terminar antes de o app novo subir; se ela falhar, a versão anterior MUST continuar servindo e o deploy MUST parar. Voltar o código MUST NOT exigir desfazer migração, e um backup MUST NOT ser restaurado sobre o banco no ar.

#### Scenario: Deploy com migração nova
- **WHEN** o commit traz uma migração
- **THEN** o backup termina, a migração termina e só então o app novo sobe

#### Scenario: Backup falha
- **WHEN** o pedido de backup falha
- **THEN** nenhuma migração roda e a versão anterior continua no ar

#### Scenario: Migração falha
- **WHEN** a migração termina com erro
- **THEN** a versão anterior continua servindo, o deploy para e mostra o que a migração escreveu

#### Scenario: Deploy sem migração nova
- **WHEN** o commit não traz migração
- **THEN** a migração responde que não há nada pendente e o app novo sobe

### Requirement: Nenhuma entrada pública além do túnel
Nenhuma parte do site SHALL ter endereço público nem porta de entrada própria. O visitante MUST chegar ao app só pela CDN e pelo túnel dela, e dentro do cluster só o conector do túnel MUST poder abrir conexão com o app. O banco MUST aceitar só conexões autenticadas pelo proxy do provedor, nunca uma conexão direta ao endereço dele.

#### Scenario: Visita pelo domínio
- **WHEN** alguém abre `https://maarkn.dev/en` ou `https://maarkn.dev/pt-BR`
- **THEN** a página chega pela CDN e pelo túnel

#### Scenario: Conexão de outro pod
- **WHEN** um pod do cluster que não é o conector do túnel tenta abrir conexão com o app
- **THEN** a conexão é recusada

#### Scenario: Conexão direta ao banco
- **WHEN** alguém tenta conectar no endereço do banco sem o proxy, mesmo com usuário e senha certos
- **THEN** o banco recusa

#### Scenario: Nome desconhecido no túnel
- **WHEN** chega ao túnel um pedido para um nome que não é o do site
- **THEN** a resposta é 404, e o app não recebe o pedido

### Requirement: IP do cliente pelo último salto confiável
Todo limite por IP (login, MCP antes da autenticação, assistente) MUST usar o IP escrito pelo último salto confiável do `X-Forwarded-For`, nunca o valor que o cliente escreve. Atrás da CDN e do túnel, esse valor MUST ser o IP real do visitante. Uma cadeia mais curta que o número de saltos confiáveis MUST cair no balde compartilhado, nunca num balde novo.

#### Scenario: Cabeçalho forjado a cada tentativa
- **WHEN** um visitante manda um `X-Forwarded-For` diferente a cada tentativa de login
- **THEN** todas as tentativas contam no balde do IP real dele, e o limite trava

#### Scenario: Visitante sem cabeçalho
- **WHEN** um visitante não manda `X-Forwarded-For`
- **THEN** o limite conta no IP real dele, que a CDN escreveu

#### Scenario: Cadeia curta demais
- **WHEN** a cadeia que chega tem menos elementos que os saltos confiáveis configurados
- **THEN** o pedido conta no balde compartilhado

### Requirement: Produção recriável em outra conta
O repositório MUST NOT conter identificador, conta de serviço, senha ou token de uma conta de nuvem ou da CDN. Recriar a produção em outro projeto MUST exigir só os passos documentados e a troca das variáveis do ambiente de deploy, sem mudar arquivo do repositório. Um deploy com variável faltando MUST parar antes de mudar qualquer coisa.

#### Scenario: Troca de conta
- **WHEN** o dono recria a produção em outro projeto seguindo a receita e troca as variáveis do ambiente
- **THEN** o próximo deploy põe o site no ar lá, sem commit novo

#### Scenario: Variável faltando
- **WHEN** uma variável do ambiente de deploy está vazia
- **THEN** o deploy para antes de compilar as imagens, fazer backup ou migrar, e diz qual falta
