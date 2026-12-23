## 1. O robots.txt do app

- [x] 1.1 `BLOCKED_CRAWLERS` em `src/app/robots.ts`, com a lista que o `robots.txt` gerenciado da Cloudflare servia em 23/12/2026, num grupo `Disallow: /`; verificar com `pnpm exec vitest run src/app/robots.test.ts`
- [x] 1.2 `src/app/robots.test.ts`: só diretivas conhecidas, o grupo `*` igual ao de antes, cada crawler da lista com `Disallow: /`, nenhum buscador na lista; verificar com o mesmo comando

## 2. Produção

- [x] 2.1 O app serve a lista em produção; verificar com `curl https://maarkn.dev/robots.txt` (`User-Agent: GPTBot` seguido de `Disallow: /` depois do bloco da Cloudflare)
- [x] 2.2 Decidir o bloco da Cloudflare. Desligar o flag `is_robots_txt_managed` não o tira: ele vem da Bot Preference Sync, que também bloqueia os crawlers de treino na borda. O dono manteve a sync (23/12/2026), e o Lighthouse segue marcando o `Content-Signal`; verificar que `cf bot-management get` mostra `bot_preference_sync_enabled: true` e `ai_training: disallow`
