# Spec Delta

## REMOVED Requirements

### Requirement: Uma forma por seção
**Reason**: A projeção de partículas em WebGL sai da home; o ADR 0006 substitui o ADR 0001 (decisão D8 desta change).
**Migration**: As cenas de imagem guiadas pela rolagem ocupam o lugar dela: ver `site-motion`, "Cenas guiadas pela rolagem" e "Cenas fixadas", e as cenas de cada seção em `site-home`.

### Requirement: Leitura preservada
**Reason**: Sem projeção, não há partículas atrás do texto.
**Migration**: O contraste do texto sobre as cenas segue `site-theme`, "Contraste"; o que só se move para ambientar não toma toques nem cliques e não é lido por tecnologia assistiva, conforme `site-motion`, "Cena não atrapalha a leitura".

### Requirement: Tag e linha-guia
**Reason**: As tags, a linha-guia e o voo até o trilho saem com a projeção e o trilho.
**Migration**: A seção atual passa a ser marcada no topo: ver `site-chrome`, "Seção atual e progresso da leitura".

### Requirement: Alternativa estática
**Reason**: Sem projeção, não há imagem fixa no lugar dela.
**Migration**: Com movimento reduzido, cada cena fica no quadro de repouso e nenhuma informação se perde: ver `site-motion`, "Movimento reduzido" e "Cenas guiadas pela rolagem".

### Requirement: Carregamento tardio
**Reason**: O motor da projeção deixa de existir.
**Migration**: O motor de movimento é medido no orçamento da home e só desenha quando algo pede: ver `site-seo-performance`, "Orçamento de JavaScript da home", e `site-motion`, "Movimento sob demanda" (inclusive a aba oculta).
