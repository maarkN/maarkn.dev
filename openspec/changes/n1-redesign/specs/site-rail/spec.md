# Spec Delta

## REMOVED Requirements

### Requirement: Descoberta que só cresce
**Reason**: O trilho e a descoberta das seções saem com o visual N1 (decisão D1 desta change). As seções da home passam a ser listadas no topo, todas desde o início.
**Migration**: Ver `site-chrome`, "Topo" e "Seção atual e progresso da leitura".

### Requirement: Sempre alcançável
**Reason**: Sem trilho, não há seção descoberta ou não descoberta para esconder.
**Migration**: Todas as seções continuam no HTML e alcançáveis por teclado e leitor de tela: ver `site-motion`, "Conteúdo sem JavaScript" e "Revelação ao entrar na tela" (o foco revela o bloco).

### Requirement: Mostrar todas
**Reason**: O topo mostra todas as seções desde o início; não há o que revelar.
**Migration**: Ver `site-chrome`, "Topo".

### Requirement: Ir e voltar
**Reason**: O trilho deixa de existir.
**Migration**: O topo leva a cada seção, também a partir das páginas internas, e marca a atual: ver `site-chrome`, "Topo", "Seção atual e progresso da leitura" e "Passagem entre páginas".

### Requirement: Ao lado da página
**Reason**: Sem trilho fixo à esquerda, as páginas deixam de reservar espaço para ele.
**Migration**: Nenhuma: o conteúdo das páginas ocupa a largura do visual N1, e o botão do Rádio não cobre conteúdo (`site-chrome`, "Botão do Rádio").

### Requirement: Celular
**Reason**: O menu na base da tela sai com o trilho.
**Migration**: Abaixo de 1031 px, as seções, as páginas e a Versão CLI ficam no menu do topo: ver `site-chrome`, "Menu do celular".
