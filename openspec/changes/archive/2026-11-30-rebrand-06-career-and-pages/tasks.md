## 1. Pré-condições

- [x] 1.1 Ler o guia de rotas interceptadas e paralelas em `node_modules/next/dist/docs/` e anotar no PR o que difere do conhecido (anotado em design.md e no PR; a janela usa `history.pushState`, e design.md diz por que não a rota interceptada)
- [x] 1.2 Guardar o texto renderizado de carreira, notas e links, nos dois idiomas (34 páginas do build de `ae3e321` sem banco: carreira e as nove experiências, notas e as cinco notas, links; texto, título, descrição, endereço canônico, `hreflang` e âncoras)

## 2. Carreira

- [x] 2.1 Barras no tempo com sobreposição e lista, ligadas entre si, operáveis por teclado e com alternativa em texto; testes de período em aberto e de sobreposição (a escuta no leitor de tela e a revisão visual da linha do tempo adiadas em 2026-11-30 para o QA final de Marco)
- [x] 2.2 Janela ao clicar e página ao abrir direto, com o mesmo conteúdo; setas entre experiências, voltar do navegador e recarregar; testes (a janela no leitor de tela adiada em 2026-11-30 para o QA final de Marco)
- [x] 2.3 Âncoras `#<slug>` continuam; teste

## 3. Resumo

- [x] 3.1 Página com fatos, entregas, experiências e casos, a partir das fontes; copiar em texto puro com aviso de falha; testes (a revisão dos textos novos de `site.summary`, proposta de design.md, e a cópia num iPhone e num Android adiadas em 2026-11-30 para o QA final de Marco)
- [x] 3.2 Versão para impressão; verificar em PDF, uma página (uma folha A4 nos dois idiomas pelo `Page.printToPDF` do Chrome; a impressão pelo navegador de Marco adiada em 2026-11-30 para o QA final de Marco)
- [x] 3.3 "Resumo em 1 min" no topo, no menu, na busca e na abertura da home (`src/lib/site/pages.ts`); teste

## 4. Notas e links

- [x] 4.1 Lista e leitura com tipografia legível, código, citação, lista e imagem, e o idioma do texto marcado; testes com o CMS fora do ar (a tag interna `#pt-BR` como idioma da nota, proposta de design.md, adiada em 2026-11-30 para revisão no QA final de Marco)
- [x] 4.2 Links com disponibilidade; verificar em 390 px (os alvos num celular de verdade adiados em 2026-11-30 para o QA final de Marco)

## 5. Aposentar

- [x] 5.1 Remover os componentes e estilos de página do terminal sem uso; `pnpm exec knip` sem novos órfãos (`pnpm dlx knip@5`, pois knip não é dependência: comparado com `feat/rebranding` em `ae3e321`, nenhum arquivo, export, tipo ou dependência sem uso novo, e dois tipos a menos)
- [x] 5.2 Comparar o texto com o guardado em 1.2 e auditar com axe nos três temas (536 de 624 trechos de conteúdo iguais; os outros 88 estão na página em partes, com o período no idioma da página e as tecnologias em lista, menos o que saiu de propósito: cabeçalhos e comandos do terminal, "read full case", a frase antiga da abertura da carreira, "● current", a data curta da lista e "posts", que virou "notas"; título, descrição, endereço canônico e `hreflang` iguais nas 34 páginas; axe sem violação nos três temas, em 390 e 1440 px)

## 6. Fechamento

- [x] 6.1 Gates: `pnpm lint`, `pnpm test` e `pnpm build` (sem `DATABASE_URL`) passam; `openspec validate --all --strict` passa (e `scripts/e2e-site.mjs` inteiro contra `pnpm start`: 123 casos e 1688 asserções em 1440 px, 122 casos e 1673 asserções em 390 px, nenhuma falha)
