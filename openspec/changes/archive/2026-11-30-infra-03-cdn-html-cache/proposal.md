## Why

O Cloudflare guarda o HTML das páginas públicas pelo tempo que o Next pede: um ano nas estáticas (`s-maxage=31536000`) e uma hora nas revalidadas, com `stale-while-revalidate`. Depois de um deploy, quem recebe uma página guardada roda o build anterior. Ela quebra quando um script antigo já não existe: `/en` ficou cerca de uma hora sem funcionar em 26/11, e `/en/links` estava com 10 dias de cache em 29/11.

## What Changes

- Toda resposta do site, menos os arquivos com hash de `/_next/static` e `/_next/image`, diz ao Cloudflare para não guardá-la, com um cabeçalho que só a CDN lê.
- O `Cache-Control` que o Next envia ao navegador não muda.
- `DEPLOY.md` descreve a regra de cache da zona e a limpeza única do cache depois do primeiro deploy com a mudança.

**Fora do escopo:** mudar a regra de cache no painel do Cloudflare; limpar o cache em todo deploy; `deploymentId` para abas abertas durante um deploy, que fica para uma change própria.

## Capabilities

### New Capabilities
- `site-delivery`: o que o visitante recebe depois de um deploy, e o que a CDN pode guardar.

### Modified Capabilities
- Nenhuma.

## Impact

- `next.config.ts` e seus testes; `DEPLOY.md`; `GLOSSARY.md` ganha o termo Deploy.
- **Branch:** main
- **Depende de:** infra-01-pr-checks
