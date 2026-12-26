## ADDED Requirements

### Requirement: Datas e idiomas do sitemap
Cada endereço do sitemap MUST declarar o mesmo `hreflang` que a página dele, `x-default` incluído. O `lastmod` MUST ser a data em que o conteúdo da página mudou, e só onde uma data guardada cobre a página inteira: a de um projeto e a de uma nota. Qualquer outra página, as listagens incluídas, e uma data que não se lê MUST NOT dar `lastmod`. O sitemap MUST NOT ter `changefreq` nem `priority`.

#### Scenario: Projeto editado
- **WHEN** um projeto é editado no backoffice, ou perde uma imagem, mesmo a última, e o sitemap se regenera
- **THEN** o `lastmod` do projeto, nos dois idiomas, é a hora da mudança

#### Scenario: Página sem data
- **WHEN** `/sitemap.xml` é requisitado
- **THEN** a home, `/projects`, `/blog`, a carreira, o resumo e os links não têm `lastmod`, e nenhum endereço tem `changefreq` nem `priority`

#### Scenario: Projeto removido
- **WHEN** um projeto é apagado
- **THEN** o endereço dele sai do sitemap, e `/projects` segue sem `lastmod`, em vez de uma data mais antiga que a da remoção

#### Scenario: Data ilegível
- **WHEN** o Ghost devolve uma nota com uma data de salvamento que não é uma data
- **THEN** a nota aparece no sitemap sem `lastmod`

#### Scenario: Idiomas
- **WHEN** um buscador lê o endereço de um projeto no sitemap
- **THEN** encontra `en`, `pt-BR` e `x-default` com os mesmos endereços que a página do projeto declara
