## 1. Pré-condições

- [x] 1.1 Ler a regra de cache da zona (`cf rulesets entrypoint get … http_request_cache_settings`, só leitura) e o guia `self-hosting` em `node_modules/next/dist/docs`; reproduzir em produção uma página com `cf-cache-status: HIT` e `age` maior que o tempo desde o último deploy; registrar no PR (o `age` maior que o tempo desde o deploy foi visto em 29/11, antes da limpeza da zona: `/en/links` com dez dias de cache, e o último deploy tinha sido em 26/11; depois da limpeza ele não se repete até o próximo deploy, e em 30/11 as páginas vinham `HIT` com `s-maxage=31536000` e `age: 74555`, guardadas logo depois da limpeza)

## 2. Cabeçalho

- [x] 2.1 `Cloudflare-CDN-Cache-Control: no-store` em toda resposta, menos `/_next/static` e `/_next/image`, em `next.config.ts`; teste que lê os cabeçalhos configurados e falha sem a mudança ou se a exclusão sumir
- [x] 2.2 Com `pnpm build` e `pnpm start` sem `DATABASE_URL`: conferir com `curl` uma página estática, uma revalidada, uma dinâmica, um pedido de navegação (`?_rsc=`) e uma imagem de compartilhamento, que recebem o cabeçalho, e um arquivo de `/_next/static`, que não recebe; registrar no PR
- [x] 2.3 `DEPLOY.md`: a regra de cache da zona, o cabeçalho, por que não guardar HTML e a limpeza única depois do primeiro deploy

## 3. Produção

- [x] 3.1 Depois do deploy, com autorização de Marco, limpar o cache da zona uma vez (`cf cache purge`); conferir que o HTML vem sem `cf-cache-status: HIT` e que um arquivo de `/_next/static` vem `HIT` no segundo pedido; registrar no PR (limpeza às 07:52:46Z de 2026-11-30, logo depois do deploy do merge do #26: `/en/links`, `/en`, `/pt-BR`, `/pt-BR/links` e `/en/career` em `BYPASS`; o segundo pedido de um script de `/_next/static` em `HIT`; os 12 scripts de `/en` respondem 200)
- [x] 3.2 No deploy seguinte, conferir que `/en/links` e `/en` já vêm do build novo, sem limpeza; registrar no PR (deploy de `ebd27b4`, #32, terminado às 08:04Z de 2026-11-30, sem limpeza: as duas em `BYPASS` e com o build novo, `MsQ1ZYpcZAtMdTNWhuGcO` no lugar de `S7FkuRCmC2LXLqaCpPhVA`; os 13 scripts que elas carregam respondem 200. Repetir o deploy do mesmo commit não serve: reaproveita a imagem e o build)
- [x] 3.3 Com Marco, ler o Always Online da zona (`cf zones settings get always_online --zone maarkn.dev`, só leitura, ou Caching > Configuration no painel) e conferir que está desligado: ligado, ele mostra uma cópia arquivada quando a origem cai, e o cenário "Origem fora do ar" deixa de valer; registrar no PR o valor lido (lido pela CLI `cf` em 2026-11-30: `off`)

## 4. Fechamento

- [x] 4.1 Gates: `pnpm lint`, `pnpm test` e `pnpm build` (sem `DATABASE_URL`) passam; `openspec validate --all --strict` passa
