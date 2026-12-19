# Design

Fonte de verdade visual e de comportamento do site público (o N1) e do backoffice (o holograma). As changes citam estes arquivos; a change que muda uma regra escrita aqui reescreve a regra no mesmo PR.

| Arquivo | O que define |
|---|---|
| [fundamentos.md](./fundamentos.md) | N1: princípios, superfícies, tokens, tipografia e acessibilidade do site. Holograma: princípio, os três temas, tipografia e movimento do backoffice |
| [kit.md](./kit.md) | Os controles do site: botões, links, chips, linhas que abrem, campo, janela, aviso, ícones e imagens |
| [movimento.md](./movimento.md) | O motor de cenas, cada cena, a revelação, o movimento reduzido, a troca de página, o som e os números ([ADR 0006](../adr/0006-home-cinematografica-sem-webgl.md)) |
| [site.md](./site.md) | As telas do site, uma a uma, com os textos |
| [moldura.md](./moldura.md) | Geometria da moldura do holograma, no backoffice |
| [backoffice.md](./backoffice.md) | As telas do backoffice |
| [commands.md](./commands.md) | Os comandos da Versão CLI |
| [verificacoes.md](./verificacoes.md) | O que o teste de ponta a ponta cobre |
| [screens/](./screens) | Capturas |

Onde a captura e o texto divergirem, **vale o texto**.

## Capturas

- **`n1-*.webp`**: o site N1, de um build de produção (`pnpm build` sem `DATABASE_URL`, `pnpm start`), em 1440 × 900 e, as `n1-celular-*`, em 390 × 844. Os projetos vêm dos dicionários, que semeiam o banco (ADR 0003); com o banco, o texto publicado pode ser outro.
- **`backoffice-*.webp`**: o backoffice, de um protótipo local que não é versionado. Empresas, pessoas e números são fictícios. [backoffice.md](./backoffice.md) diz onde a tela já mudou.
- **As outras** (`home-*`, `celular-hero`, `celular-sobre`, `celular-menu`, `carreira-modal`, `projetos-lista`, `projeto-detalhe`, `resumo`) são do site antes do N1, de oito seções e com o holograma. Ficam porque changes arquivadas as citam; não descrevem o site de hoje.
