## Context

Ver proposal.md. A zona tem uma regra de cache (`http_request_cache_settings`) que guarda tudo do site, menos `/admin`, `/api`, `/uploads`, `/cdn-cgi` e quem tem cookie de sessão. Ela respeita a origem (`edge_ttl: bypass_by_default`): guarda pelo tempo do cabeçalho e não guarda quando a origem não manda nenhum. O Next envia `public, max-age=31536000, immutable` nos arquivos com hash, sem permitir mudança, e `s-maxage` com `stale-while-revalidate` nas páginas estáticas e revalidadas (guia `self-hosting` em `node_modules/next/dist/docs`).

## Goals / Non-Goals

**Goals:** nenhuma página pública servida de um build anterior; scripts e estilos continuam em cache longo.

**Non-Goals:** mudar o tempo de revalidação das páginas na origem; proteger abas abertas durante o deploy.

## Decisions

- **`Cloudflare-CDN-Cache-Control: no-store`** em toda resposta, menos `/_next/static` e `/_next/image`, por `headers()` em `next.config.ts`. Só o Cloudflare lê esse cabeçalho, e ele vale sobre o `Cache-Control` para o cache da CDN. O navegador continua recebendo o `Cache-Control` do Next. Fica no repositório, versionado e testado, ao lado dos cabeçalhos de segurança.
- **A exclusão de `/_next/static` é obrigatória:** com o cabeçalho, os scripts deixariam de ficar em cache, e todo visitante os buscaria na origem.
- **Alternativas descartadas:**
  - mudar a regra no painel do Cloudflare: funciona, mas fica fora do repositório, sem revisão nem teste;
  - limpar o cache a cada deploy: exige um token nos secrets e deixa uma janela entre o restart e a limpeza;
  - manter os scripts antigos depois do deploy: evita o 404, mas a página continua mostrando o conteúdo antigo.
- **`deploymentId` fica para depois.** Ele força recarga em abas abertas que navegam depois de um deploy. É outro problema, e mexe no build do Docker.

## Risks / Trade-offs

- [Toda visita a uma página vai à origem] → A origem serve o HTML pré-renderizado do próprio cache; o volume do site é baixo.
- [Alguém troca a regra da zona para ignorar a origem] → O cabeçalho deixa de valer. `DEPLOY.md` registra a regra e o motivo.
- [O que já está em cache continua lá até vencer, por até um ano] → Limpeza única do cache depois do primeiro deploy com a mudança (tarefa 3.1).
- [Always Online ligado na zona] → Com a origem fora do ar, o Cloudflare mostra uma cópia arquivada da página, que o cabeçalho não impede. `DEPLOY.md` manda deixá-lo desligado, e a tarefa 3.3 lê o estado com Marco.
