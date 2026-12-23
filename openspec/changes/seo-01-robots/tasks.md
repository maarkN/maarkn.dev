## 1. O robots.txt do app

- [x] 1.1 `BLOCKED_CRAWLERS` em `src/app/robots.ts`, com a lista que o `robots.txt` gerenciado da Cloudflare servia em 23/12/2026, num grupo `Disallow: /`; verificar com `pnpm exec vitest run src/app/robots.test.ts`
- [x] 1.2 `src/app/robots.test.ts`: só diretivas conhecidas, o grupo `*` igual ao de antes, cada crawler da lista com `Disallow: /`, nenhum buscador na lista; verificar com o mesmo comando

## 2. Produção

- [ ] 2.1 Depois do deploy desta change, desligar o `robots.txt` gerenciado da zona no Cloudflare; verificar com `curl https://maarkn.dev/robots.txt` (sem `Content-Signal`, com `User-Agent: GPTBot` e `Disallow: /`)
- [ ] 2.2 Lighthouse da home em produção sem o aviso `robots-txt`; verificar a auditoria `robots-txt` com nota 1
