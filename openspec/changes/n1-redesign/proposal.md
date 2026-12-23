## Why

O site ainda fala a língua do holograma: moldura, feixe, projeção de partículas e três temas. O protótipo v5 conta a mesma carreira como uma corrida de Fórmula 1 e um voo, com a marca N1, cenas guiadas pela rolagem, demos que se usam no telefone e um assistente com voz própria, e Marco decidiu trocar o site inteiro por ele (D1 a D4). A troca é uma só porque visual, marca, chrome, movimento e páginas dependem uns dos outros: metade dela deixaria o site com duas linguagens.

## What Changes

- **Um visual só no site** (N1): fundo escuro com seções claras de papel, o laranja da marca, Anton e Space Grotesk. Sem seletor de tema no site; os três temas ficam no backoffice.
- **Marca N1 em tudo**: topo, ícones, manifest, imagens de compartilhamento e o topo do backoffice.
- **Home nova, em dez seções**: Abertura, Engenharia, Desempenho, Projetos, Talk+, Como trabalho, Stack, Trajetória, Sobre mim e Contato. O carro da largada atravessa as três primeiras; Projetos tem um telefone com as demos de Remote Harness, Dermagenix e DoctorX; Talk+ tem uma documentação de API no estilo Swagger, com rotas ilustrativas; Como trabalho é um voo do cockpit de F1 à cabine do avião; Trajetória junta carreira, consultoria e projetos autorais.
- **Motor de movimento próprio, sem WebGL** (ADR 0006, que substitui o 0001): só `transform` e `opacity`, quadro só quando há pedido, movimento reduzido pelo sistema ou pelo rodapé, e a escolha do rodapé vence o sistema. Transição curta entre páginas com View Transitions.
- **Chrome novo**: topo com as seções, a seção atual e a linha de leitura, janela Resumo, busca, som (desligado em toda carga), idioma e Contato; menu do celular; botão do Rádio; rodapé com a hora de Goiânia e "Reduzir movimento". Saem o trilho, o menu da base e o controle de tema.
- **Rádio**: a assistente passa a ter duas personas, a Torre de Goiânia e o Engenheiro de corrida, com saudação pela hora e nome opcional, que fica no navegador. `POST /api/chat` ganha o campo opcional `persona`; sem ele, nada muda, e o `ask` da Versão CLI continua igual.
- **Páginas internas no visual N1**: projetos (lista e detalhe), carreira (lista, janela e detalhe), Resumo em 1 minuto, notas, links e não encontrado, com os mesmos endereços, metadados e imagens de compartilhamento.
- **Endereços**: nenhum endereço público muda. `#about`, `#projects` e `#contact` continuam; `#experience`, `#cases`, `#solve`, `#process` e `#tech` levam às seções equivalentes; `/[lang]/chat` abre o Rádio.
- **Saem do site** a projeção, o trilho, a tag de seção, os temas e os primitivos holograma que só o site usava. O holograma continua no backoffice.

**Fora do escopo:** o visual do backoffice (continua holograma, nos três temas; só herda a marca N1 e a prévia do editor de projetos), a Versão CLI, o modelo de dados dos projetos, o provedor e o modelo da assistente.

## Capabilities

### New Capabilities
- `site-motion`: movimento sob demanda, cenas guiadas pela rolagem, cenas fixadas, revelação, movimento reduzido, som desligado por padrão, transição entre páginas e conteúdo sem JavaScript.

### Modified Capabilities
- `site-home`: as dez seções novas, o carro da largada, as demos, Talk+, Como trabalho, Stack, Trajetória, Sobre mim, Playlist, janela Resumo e os endereços antigos; saem as oito seções, os destinos, o processo e as tecnologias com prova.
- `site-chrome`: topo, seção atual, menu do celular, botão do Rádio, rodapé, janelas, idioma e transição no visual N1, sem trilho.
- `site-theme`: um visual só no site; os temas ficam no backoffice.
- `hologram-ui`: o holograma passa a ser só do backoffice; sai a tela projetada.
- `site-assistant`: o Rádio, com as duas personas, saudação, nome, sugestões e respostas simuladas por persona.
- `site-projects`: lista e detalhe no visual N1; Autorais com a mesma regra da Trajetória.
- `site-career`: carreira, janela e página de experiência no visual N1.
- `site-summary`: o Resumo em 1 minuto no visual N1, como versão completa da janela Resumo.
- `site-notes`: notas no visual N1.
- `site-links`: links no visual N1.
- `site-seo-performance`: orçamento de JavaScript com o motor e as seções, a imagem da cena como possível elemento LCP, imagens de compartilhamento e ícones N1.
- `site-delivery`: o aviso quando uma parte baixada ao abrir não chega.
- `theme-palette`: as paletas da Versão CLI não tocam o site, que não tem tema.
- `tech-icons`: ícones legíveis nas seções escuras e de papel, e onde aparecem na home nova.
- `admin-theme`: os três temas são do backoffice, e o site não os muda.
- `site-projection`: aposentada (ADR 0006).
- `site-rail`: aposentada; a navegação entre seções passa ao topo.

## Impact

- **Código:** `src/app/[lang]/(site)/**`, `src/components/n1/**` (novo), `src/lib/n1/**` (novo), `src/app/n1.css`, `src/app/n1-fonts.ts`, `src/assets/n1/**`, `src/lib/theme-boot.ts`, `src/lib/brand.ts`, `src/lib/og.tsx`, `src/lib/site/pages.ts`, `src/lib/site/search-index.ts`, `src/app/api/chat/route.ts`, `src/lib/chat-personas.ts`, `src/components/admin/project-editor/preview.tsx`, `src/dictionaries/*.json`, ícones em `public/favicon/` e `src/app/favicon.ico`. Saem `src/components/site/stage/**`, `src/lib/projection/**`, o trilho, a home antiga e os primitivos holograma sem uso no backoffice.
- **Scripts e testes:** `scripts/n1-images.ts` (novo, com `sharp` em `devDependencies`), `scripts/favicons.tsx`, `scripts/check-contrast.ts`, os `scripts/e2e-*.mjs` do site; sai `scripts/e2e-projection.mjs`.
- **Documentação:** ADR 0006 (novo; o 0001 passa a substituído), `AGENTS.md`, `docs/design/`, `GLOSSARY.md`, `README.md` e `README.pt-BR.md`.
- **API:** `POST /api/chat` aceita `persona`, opcional e aditivo. Nenhum endereço público muda, nenhuma migração do Prisma, nenhuma ferramenta MCP muda.
- **Branch:** feat/f1-redesign, que chega à `main` num só pull request.
- **Depende de:** nenhuma.
