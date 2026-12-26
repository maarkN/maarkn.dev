## ADDED Requirements

### Requirement: Datas e idiomas do sitemap
Cada endereço do sitemap MUST declarar o mesmo `hreflang` que a página dele, `x-default` incluído. O `lastmod` MUST ser a data em que o conteúdo da página mudou, e só quando ela está guardada: a de um projeto, a de uma nota, e a mais nova do que uma listagem lista. Uma página sem data guardada, ou com uma data que não se lê, MUST NOT ter `lastmod`. O sitemap MUST NOT ter `changefreq` nem `priority`.

#### Scenario: Projeto editado
- **WHEN** um projeto é editado no backoffice e o sitemap se regenera
- **THEN** o `lastmod` do projeto, nos dois idiomas, e o de `/projects` são a hora da edição

#### Scenario: Página sem data
- **WHEN** `/sitemap.xml` é requisitado
- **THEN** `/en`, `/pt-BR`, a carreira, o resumo e os links não têm `lastmod`, e nenhum endereço tem `changefreq` nem `priority`

#### Scenario: Data ilegível
- **WHEN** o Ghost devolve uma nota com uma data de salvamento que não é uma data
- **THEN** a nota aparece no sitemap sem `lastmod`

#### Scenario: Idiomas
- **WHEN** um buscador lê o endereço de um projeto no sitemap
- **THEN** encontra `en`, `pt-BR` e `x-default` com os mesmos endereços que a página do projeto declara
