## Context

Ver proposal.md. O router semeia o cache de rotas com a URL do documento. A busca (`?cmd=`) sofria do mesmo mal e foi contornada na Versão CLI (change arquivada `2026-09-15-terminal-09-navigation-deeplink-state`). Em 2026-11-25 a última estável da linha é a 16.4.6; a tarefa 1.2 testou da 16.2.12 em diante.

## Goals / Non-Goals

**Goals:** endereço correto sem código próprio em volta do router.

**Non-Goals:** retirar o contorno de `?cmd=`, que continua testado.

## Decisions

- **Atualizar em vez de remendar.** Um remendo na dependência teria de ser refeito a cada versão.
- **Escolher a primeira versão estável que corrige**, e não a última, para mudar o mínimo. Entre duas equivalentes, a que tem correção de segurança.
- **Change própria**, sem outra mudança junto: se a produção piorar, voltar é reverter um commit.
- **16.4.5** (decidido na implementação e aprovado por Marco em 2026-11-30; entra na `main` antes das outras changes, porque a 16.2.4 em produção tem duas falhas críticas de execução remota de código). O endereço é corrigido a partir da 16.3.0; a 16.2.12, última da linha 16.2, ainda falha. Nenhuma 16.3 recebeu as correções de 2026-10-14 e 2026-11-03 que alcançam o projeto (GHSA-p3m5-59mp-jv5r, alta, Server Actions; GHSA-2464-fhr4-w9xw, crítica, otimização de imagem com SVG; GHSA-pc58-hwjq-p385 e GHSA-7qx7-33qx-rqx2, moderadas): só existem a partir da 16.4.1 e da 16.4.5. Pela regra acima, entre as que corrigem, a que tem a correção de segurança. A 16.4.6 só acrescenta compressão automática das respostas de route handler, mudança que esta change não pede.
- **A versão fica fora do spec delta.** `openspec/config.yaml` manda biblioteca para design e tasks; o delta diz o que o visitante vê (endereço sem âncora e página no topo, nos dois idiomas, em 390 e 1440 px, com teclado e com movimento reduzido), e a versão está em `package.json`, na proposal e aqui. A paleta não entra no roteador, por isso o requisito não a cita.
- **`data-scroll-behavior="smooth"` no `<html>`** dos dois layouts raiz, como o guia da versão 16 pede a quem usa `scroll-behavior: smooth`. A partir da 16.3, sem ele, um link seguido com a página rolada termina 104 px abaixo do topo: a subida começa suave, o roteador ainda vê a página fora da tela e rola o segmento para baixo da barra. A 16.2 escondia isso com um `focus()` que a 16.3 retirou. Não é recurso novo: o atributo existe desde a 16.0, e a 16.2.4 já avisava em `next dev`.
- **Teclado no ponta a ponta:** o Enter espera a rolagem do Tab parar. Sem isso, o Enter cai no meio da rolagem suave até o link, e o navegador a termina por cima da página nova (327 px), na 16.2.4 e na 16.4.5 igualmente.

## Risks / Trade-offs

- [Nenhuma versão 16 corrige] → A tarefa 1.2 para a change antes de tocar em qualquer arquivo.
- [Comportamento de cache, prefetch ou transição muda] → Ponta a ponta completo na `main` e, depois de trazida, em `feat/rebranding`. A rolagem mudou (ver Decisões); o resto da régua passou igual.
- [A checagem de tipos do build fica mais rígida] → Na 16.4.5 o `next build` acusa um erro antigo de um teste (`{}` como `ProcessEnv`) que a 16.2.4 deixava passar; o teste passa `{ NODE_ENV: "test" }`, sem mudar o que afirma.
- [O build ou o JavaScript da home cresce] → Comparar com o orçamento de `site-seo-performance` antes do merge.
- [A regra de cache da CDN (`infra-03-cdn-html-cache`) depende de como o Next aplica `headers()`, e `src/lib/cdn-cache.test.ts` importa dois módulos internos dele] → Na 16.4.5 os dois existem e o servidor de rotas ainda compila as regras do mesmo jeito; com `next start`, páginas, OG, `sitemap.xml`, `robots.txt` e `/admin` saem com `Cloudflare-CDN-Cache-Control: no-store`, e `/_next/static` e `/_next/image` sem ele.
- [O `sharp` passa de 0.34 a 0.35, e a imagem Docker roda em Alpine (musl)] → O `sharp` 0.35.6 carrega e gera WebP em `node:22-alpine` x64, a base do `Dockerfile`.
