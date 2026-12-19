# `/admin` — receita única do backoffice

Este arquivo é **normativo** para tudo sob `src/app/admin/**`, `src/app/_actions/**` e
`src/components/admin/**`. Ele existe porque o backoffice é um port dos padrões de um **admin de
referência** privado (projeto de cliente sob NDA, fora deste repositório; nome e caminho ficam de
fora de propósito — este repositório é público) que usa **TanStack Query + `useMutation` +
`invalidateQueries`**, para um app **Next 16 App Router com Server Actions**. Os dois
modelos resolvem o mesmo problema de formas diferentes. **Não misture os dois.** Não instale TanStack Query.
Não crie rotas REST paralelas.

Se você está prestes a escrever `useQuery`, `useMutation`, `fetch("/api/admin/...")` ou `useEffect` para
carregar dados: pare e leia a tabela abaixo.

---

## 0. Regras que não se negociam

| # | Regra |
|---|---|
| A1 | **Todo `page.tsx` sob `/admin` começa com o guard.** `const session = await auth(); if (!session?.user) redirect("/admin/login");` Não há middleware: `src/proxy.ts` exclui `/admin` do matcher de propósito. Página nova sem guard = área administrativa aberta, e o repositório é **público**. |
| A2 | **Toda Server Action começa com `await requireAdmin()`.** Sem exceção, inclusive as de leitura. |
| A3 | **`next build` roda sem `DATABASE_URL`.** Todo caminho que toca o banco checa `dbConfigured` de `@/lib/db` e degrada (lista vazia + aviso), nunca lança. Isso vale para `generateStaticParams`, `sitemap`, ISR e qualquer coisa avaliada no build. |
| A4 | **Interface em português e inglês, sem prefixo no endereço.** O idioma é um cookie do backoffice, depois o do site, depois o do navegador (`@/lib/admin/locale`); quem resolve é o servidor, em `@/lib/admin/request`, e a troca fica no menu da conta. Texto fixo mora na chave **`admin`** de `src/dictionaries/*.json`, nos dois idiomas (`pnpm lint` cobra a paridade): `getAdminLabels()` no servidor, e só as palavras necessárias vão por prop para o cliente; as palavras comuns (fechar, cancelar, `(obrigatório)`, o pager, os estados de lista) chegam por `useCommonLabels()`, e a palavra de cada valor de enum (estágio, visto, situação…) está em `admin.vocab`. **Nenhuma página do site carrega essa chave** (`getDictionary` a tira). Tela traduzida passa `translated` ao `AdminShell`, e desde a rebrand-11 todas passam; uma tela nova que ainda não for traduzida fica sem ele, marcada em pt-BR (`Untranslated`), e o que ela abre em portal herda a marca. Action chamada por tela traduzida escreve a `message` com `getAdminLabels()`. O que Marco digitou nunca é traduzido, e a falha que a biblioteca do Google Calendar ou a dos rascunhos descreve (a mesma frase que o agente lê) chega em pt-BR: nas configurações e na visão geral ela vai dentro de `Untranslated`, e na agenda e no dossiê, dentro de uma frase, num `<span lang="pt-BR">` (o `Untranslated` é um `div`, que não cabe num parágrafo e quebra a hidratação). Data e hora digitadas num `datetime-local` são lidas **no servidor**, no fuso configurado, por `zonedDateTime` de `@/lib/wall-time` (A5) |
| A5 | **Nunca `toLocaleString`/`toLocaleDateString` solto, e nunca um formatador montado na tela.** `@/lib/format` só exporta `createFormat({ locale, timeZone })`; quem escolhe os dois é a requisição. No Server Component, `const { formatDate } = await getAdminFormat()` (`@/lib/admin/request`); no Client Component, `useAdminFormat()` (`@/components/admin/admin-locale`); componente síncrono que serve aos dois recebe `format: Format` por prop. Servidor e navegador recebem os mesmos dois valores como dado, e é isso que evita hydration mismatch. Regra de escolha: **`formatDate` para data de calendário** (`appliedAt`, datas do vault, qualquer coisa que veio de um `<input type="date">` — são gravadas como meia-noite **UTC** e por isso são lidas em UTC, qualquer que seja o fuso) e **`formatDateTime` para timestamp de sistema** (`createdAt`, `updatedAt`, logs — instantes reais, exibidos no **fuso configurado**, São Paulo por padrão). Trocar os dois causa erro de um dia. |
| A6 | **Nenhum primitivo caseiro, e os de `ui/` já são hologramas.** Nas telas, botão, campo, select, tabela, janela e confirmação vêm de `@/components/ui/*` (shadcn, style `radix-lyra`), vestidos pelo holograma (`docs/design/moldura.md`), que o site não usa desde o N1: `Button` desenha a moldura de `@/components/holo` (`default` é o primário; `destructive` tem a moldura de erro e um ícone ao lado do verbo), `Input`, `Textarea` e `SelectTrigger` a moldura de campo, `Dialog` e `AlertDialog` a janela, todos na fonte de texto do backoffice (Mona Sans). A estrutura (`@/components/admin/shell`) e o login usam `@/components/holo` direto. Se faltar um primitivo, `pnpm dlx shadcn@latest add <nome>` e vista-o como os outros. O site não importa `src/app/admin`, `src/components/ui` nem `src/components/admin`: as páginas de `[lang]` compilam o Tailwind sem varrê-los (`src/app/lang-globals.css`), e `scripts/check-admin-utilities.ts` reprova o import. **O CSS do holograma é de módulo, fora de `@layer`, e vence qualquer utility de `display` ou `position` posta num `Button`:** para esconder ou posicionar um, envolva-o |
| A7 | **Cores: só as do tema.** Use os tokens shadcn (`bg-card`, `text-muted-foreground`, `border-border`) e os de texto do holograma (`text-ok`, `text-warn`, `text-ink-3`, `text-beam-2`). Os VALORES estão em `src/app/admin/admin.css`, sob `body.admin-root`, e apontam para os tokens dos três temas (`src/app/site.css`, que só o backoffice importa): **nenhuma cor literal, nenhuma da escala do Tailwind e nenhuma da Versão CLI** (`text-green`, `var(--purple)`…), que existem no `:root` mas não mudam com o tema. `scripts/check-admin-colors.ts` roda dentro de `pnpm lint` e aponta o arquivo; as exceções (papel do gerador, monograma e gradiente do projeto) estão em `@/lib/admin/color-audit`, com o motivo. `text-brand` é o feixe: só no que se clica, e `bg-accent` é fundo de hover. **Nenhum alfa em texto**, e preenchimento translúcido novo entra em `TINTS` de `@/lib/admin/contrast-audit`, que `scripts/check-contrast.ts` mede nos três temas (4.5:1 para texto, 3:1 para borda de controle). **O vocabulário shadcn só existe dentro de `.admin-root`**: fora de `src/app/admin`, `src/components/ui` e `src/components/admin` a utility resolve para nada, e `scripts/check-admin-utilities.ts` reprova. |
| A8 | **Um só `<Toaster/>`**, já montado em `src/app/admin/layout.tsx`: uma região viva educada, que existe antes de qualquer aviso. O resultado de uma ação é um **aviso**, por `useNotify()` (`@/components/admin/notify`): `success`/`error`/`info`/`warning(frase, { detail, action })`, que desenha um `HoloNotice` sólido, com botão de dispensar, que some sozinho, é lido uma vez e diz o idioma da tela que o chamou. **Nunca `toast.*` do sonner direto**: o `Toaster` é `unstyled` e só empilha `HoloNotice` |
| A9 | **Campo claro.** Todo campo tem `<Label htmlFor>` visível, que é o nome acessível (filtro também). Obrigatoriedade é `<RequiredHint />` dentro do `Label` — `(obrigatório)` / `(required)`, nunca um `*`. Ajuda é `<FieldHelp id>` e erro é `<FieldError id>` (`role="alert"`, a frase em `--ink` e o ícone em `--bad`), os dois ligados ao campo por `aria-describedby` (`describedBy`), todos de `@/components/admin/field-output`. A frase do erro diz o que houve e como corrigir, e vem do dicionário: nunca a mensagem crua do zod. Depois de uma recusa o foco vai ao primeiro campo com problema (`useFocusFirstInvalid`, `@/components/admin/form-submit`); falha do servidor é aviso sem detalhe interno, com "Tentar de novo" |
| A10 | **O botão diz o que faz.** O rótulo é o verbo com o objeto, inicial maiúscula e sem colchetes ("Salvar contato", "Excluir candidatura", "Gerar materiais"), e o aviso de sucesso usa o mesmo verbo ("Contato salvo."). Botão só de ícone tem `aria-label` e `title` com a ação e o registro ("Editar a candidatura Acme") |
| A11 | **Excluir pede o nome digitado.** Excluir (e revogar uma chave) passa por `<ConfirmDelete>` (`@/components/admin/confirm-delete`): a janela diz o que se perde, o botão destrutivo só liga com o nome exato, "Cancelar" tem o foco quando ela abre, e `Esc` cancela e devolve o foco a quem a abriu. A action recebe `(id, digitado)`; uma recusa deixa a janela aberta e oferece tentar de novo. Registro que não pode sair (candidatura com documento enviado) abre a mesma janela com `blocked`: o motivo e só "Fechar" (§6). Esse freio não pode ser enfraquecido |
| A12 | **Lista é tabela, lida pelo servidor.** `<Table>` com `<TableHead scope="col">`, sem cartão em volta. A ordem é um `<SortableHead>` (o `aria-sort` no `<th>`, um link que muda `?sort=&dir=`; `parseSort`/`sortHref` de `@/lib/admin/sort`), aplicada no banco como os filtros e a página; página além do fim mostra a última (conte antes de paginar). A linha que abre um registro é `<OpensRow href>` (página) ou `<OpensRow>` com `data-row-open` no botão que abre a janela; o teclado chega ao mesmo registro pelo `<RowLink>` ou pelo botão da linha. Os quatro estados — carregando, nenhum registro, nada para o filtro, falha — são `<TableStateRow>`/`<StateMessage>`, cada um com a ação seguinte (criar, limpar os filtros, tentar de novo); falha nunca diz que a lista está vazia. As colunas entram onde cabem: abaixo de 768 px só as essenciais (o registro e as ações), e cada uma das outras com `hidden md:`, `lg:` ou `xl:table-cell` conforme a largura que pede; em 1024 px nenhuma linha espreme o nome até sumir. Estágio é `<StageLabel>` (nome e marca da fase); situação é a palavra do dicionário com `<StatusWord>` |
| A13 | **Atalho que não se anuncia não existe.** O pager escreve a tecla no próprio botão (`<kbd>N</kbd>`, `aria-keyshortcuts`), e o nome do botão é a palavra que se vê; o quadro escreve "← →" acima dos cartões e cada cartão aponta para essa frase (`aria-describedby`). Nenhum atalho de uma letra dispara em campo de texto (`isEditableTarget`), com uma janela aberta ou com modificador, e o `preventDefault` acontece mesmo com a ação nula. Não existe overlay de `?` e não deve passar a existir |
| A15 | **Formulário do painel submete por `onSubmit={(event) => submitKeepingValues(event, fn)}`** (`@/components/admin/form-submit`), **nunca** `action={fn}` com função de cliente. O React 19 reseta o `<form>` ao fim de QUALQUER função de `action`: no caminho de erro isso apagava todos os campos não controlados, e a tela pedia para "conferir os campos destacados" que ela mesma tinha esvaziado (medido em `scripts/smoke-admin-write.mjs`, bko-04). Exceção, de propósito: quem passa uma **Server Action direta** — `application-form.tsx` (`useActionState`, campos controlados) e `login-form.tsx` — fica com `action=`, porque ali o reset é o contrato documentado e o formulário funciona sem JS. Quem quer limpar no sucesso chama `form.reset()`. Os diálogos levam `noValidate`: o erro que se vê é o da tela, junto do campo, e não o balão do navegador. Detalhes e prova em §5.3; `form-submit.test.tsx` trava a regressão no CI. |
| A16 | **Arquivo sai por route handler, e ele começa pela sessão.** Um PDF não sai por Server Component, então o documento enviado tem o único `route.ts` sob `/admin`, e o que é enviado entra pela Server Action do dossiê (`document-actions.ts`), por isso `experimental.serverActions.bodySizeLimit` é `4mb` (`next.config.ts`; o teto é de toda Server Action, inclusive as sem sessão, o contato do site e o login): `applications/[id]/sent-documents/[documentId]/route.ts`. Ele chama `auth()` antes de tocar no banco (401 sem sessão, a mesma resposta exista o documento ou não), responde `Cache-Control: private, no-store` e tipo fixo `application/pdf`, e devolve 404 para documento de outra candidatura. Não é exceção ao "nada de rota REST paralela": dado de tela continua em Server Component e Server Action. Listagem e dossiê leem o documento com `SENT_DOCUMENT_META_SELECT` (`@/lib/sent-documents-store`), nunca com `content` — `sent-document-queries.test.ts` reprova quem carregar o arquivo. |
| A14 | **Animação respeita `prefers-reduced-motion: reduce`.** A regra global de `globals.css` colapsa `animation-duration`/`transition-duration` para 0.01ms com `!important` e força uma iteração, então uma animação nova precisa ser legível **no último quadro** — é ele que fica na tela. A barra `.admin-progress` foi desenhada assim de propósito (revelada por `clip-path`, último quadro = barra cheia). Verifique com `node scripts/a11y-admin-axe.mjs --motion`, cujo controle negativo é `--motion no-preference`. |

---

## 1. Mapeamento do admin de referência → Next

| admin de referência (TanStack Query) | aqui (Next 16 + Server Actions) |
|---|---|
| `useQuery({ queryKey, queryFn })` | **Server Component `async`** lendo o Prisma direto. Não existe fetch no cliente. |
| `queryKey: ["apps", { page, status }]` | **`searchParams` da URL.** A URL é a query key. Filtro e página são estado de servidor, não `useState`. |
| `isLoading` | `loading.tsx` ou `<Suspense fallback={…}>` → `<TableStateRow state="loading">`. |
| `isError` | `try/catch` no Server Component (ou `!dbConfigured`) → `<TableStateRow state="failed">` com "Tentar de novo". |
| `useMutation({ mutationFn })` | **Server Action** (`"use server"`) chamada dentro de `startTransition`. |
| `mutation.isPending` | `isPending` de `useTransition()`. |
| `onSuccess: () => toast.success(…)` | `notify.success(…)` (`useNotify`) no cliente, **depois** do `await` da action. |
| `onError: () => toast.error(…)` | a action **retorna** `{ ok: false, message }`; o cliente decide o aviso. Não use `throw`. |
| `queryClient.invalidateQueries({ queryKey })` | **`revalidatePath("/admin/…")`** dentro da action (servidor). O RSC payload é refeito sozinho ao fim da transition. |
| `navigate({ search: { page, sort } })` | `router.push("?" + params)` dentro de `startTransition`; a ordem é um link do cabeçalho (`sortHref`). |
| `<Outlet/>` + `AppShell` | `{children}` + `AdminShell` (`@/components/admin/admin-shell`) — é ele que põe o menu, o topo e o caminho em volta da tela. |

**A consequência prática mais importante:** não há cache no cliente para invalidar. Quem invalida é o
servidor, via `revalidatePath`. Se a lista não atualizou depois de salvar, é porque faltou `revalidatePath`
na action — não porque falta um refetch no cliente.

---

## 2. O contrato de retorno das actions

Toda action **nova** retorna este tipo. Crie o arquivo no primeiro uso e importe daí em diante:

```ts
// src/app/_actions/action-result.ts
export type ActionResult<T = undefined> =
  | { ok: true; data?: T; message?: string }
  | { ok: false; message: string; fieldErrors?: Record<string, string> };
```

Regras:

- **Nunca `throw`** numa action consumida pela UI: o erro vira uma tela de erro genérica e o aviso some.
  Capture, logue no servidor (`console.error("[admin] …", safeDbError(err))`) e devolva
  `{ ok: false, message }`.
- **Nunca logue o `err` cru.** Num erro de validação o Prisma embute o `data` da chamada na própria
  mensagem — salário alvo, nota de recrutador, CV gerado — e isso vai parar no log do container.
  Use `safeDbError(err)` de `@/lib/safe-error`: nome da classe + código (`P2002`) + modelo, nada mais.
  (`_actions/contacts.ts` e `admin/contacts/contacts-query.ts` ainda têm uma cópia local chamada
  `safeError`; equivalente, pendente de consolidação.)
- **`message` é texto pronto para o aviso**, no idioma da tela que chama: pt-BR nas que ainda não foram
  traduzidas, `getAdminLabels()` nas que já foram. Não devolva código de erro cru.
- **Nunca vaze detalhe interno** (stack, SQL, e-mail de outro usuário) no `message`.
- `fieldErrors` é `{ [nome do campo]: mensagem }`, montado a partir de `zod`.

> **Legado:** `src/app/_actions/admin-projects.ts` e `applications.ts` ainda usam o tipo antigo
> `AppActionState` (`{ status: "idle" | "success" | "error"; errors; message }`) com `useActionState` e
> `redirect()` no sucesso. Não replique esse formato em código novo. Ao migrar essas telas, converta para
> `ActionResult`.

### `redirect()` — a armadilha

`redirect()` **lança** uma exceção de controle do Next. Portanto:

- **nunca** dentro de `try { … } catch { … }` (o catch engole o redirect e a navegação não acontece);
- uma action que faz `redirect()` **nunca retorna** — logo o cliente **não consegue dar `notify.success`**
  depois dela.

Por isso a receita de Dialog abaixo **não redireciona**: ela retorna `{ ok: true }`, o cliente fecha o
dialog e mostra o aviso, e a lista se atualiza pelo `revalidatePath`. Use `redirect()` só quando a ação
troca de página de verdade (ex.: criar um recurso e ir para o detalhe dele) — e, nesse caso, o feedback é a
própria navegação, e a página que recebe diz o resultado num aviso (`ResultNotice`).

---

## 3. Layout canônico da página

```tsx
<AdminShell email={email} translated>
  <div className="space-y-6 font-text">
    <PageHeader
      title={words.title}
      description={words.description}
      actions={
        <Button asChild>
          <Link href="/admin/applications/new">
            <Plus aria-hidden="true" />
            {words.create}
          </Link>
        </Button>
      }
    />
    {/* filtros (rascunho → aplicado, SEM debounce) + Table + pager, SEM cartão */}
  </div>
</AdminShell>
```

`font-text` na raiz de toda tela: o corpo do backoffice ainda é monoespaçado (`admin.css`), e os primitivos já
escolhem a fonte deles.

**A ação do cabeçalho: rota ou `Dialog`?** Formulário longo mora em rota própria — a candidatura tem ~15
campos, e o cabeçalho aponta para `/admin/applications/new` com `<Button asChild><Link/></Button>`.
`Dialog` (§5) é para entidade curta, editada sem sair da lista: contato, referência, chave de API.

**O `PageHeader` traz o único `<h1>` da tela, à vista.** Não existe botão "voltar": a saída é o menu e, numa
tela dentro de outra, o caminho que a estrutura desenha acima do conteúdo (`trail` em `@/lib/admin/nav`).
Página de um registro passa o nome dele em `<AdminShell name={…}>`, que é a última parte do caminho.

Convenções de célula: data e número em `font-label` (Cascadia Code, os rótulos e dados tabulares de
`docs/design/fundamentos.md`); texto que pode estourar a coluna leva `truncate` na célula com `max-w-0` e o
valor inteiro no `title`; ícone dentro de botão é `aria-hidden` e o tamanho vem do botão.

**Ordem obrigatória dos estados da lista** (A12):

1. carregando → `<TableStateRow state="loading">` no `fallback` do `Suspense` (a barra é estática sob
   `prefers-reduced-motion: reduce`; a frase é o que o leitor recebe)
2. falha → `state="failed"` com "Tentar de novo" (`currentHref`); sem `DATABASE_URL`, a frase
   `common.states.noDatabase`, sem ação
3. nada para o filtro → `state="filtered"` com "Limpar filtros" (`clearedHref`)
4. nenhum registro → `state="empty"`, com a ação de criar quando a tela cria
5. dados → `rows.map(…)`, cada linha um `<OpensRow>` quando abre um registro

---

## 4. Receita (a) — listar com paginação **server-side**

Nunca filtre/pagine no cliente: filtrar um `findMany()` inteiro no navegador não escala para o radar
(~191 vagas) e perde a página ao recarregar. A URL é a fonte da verdade: filtros, página e ordem.

A implementação de referência **existe no repositório**: `src/app/admin/applications/page.tsx` (a página),
`applications-toolbar.tsx` (filtros + pager) e `@/lib/applications-query` (`parseApplicationFilters`,
`parsePage`, `listApplications` com `skip`/`take`, `APPLICATION_SORT_KEYS`). Uma lista simples (busca e um ou
dois selects) usa `<ListFilters>` (`@/components/admin/list-filters`) no lugar de uma toolbar própria — é o
caso do assistente, da auditoria e das chaves.

O esqueleto da página:

```tsx
export const dynamic = "force-dynamic"; // guard + searchParams: nunca prerenderize

export default async function Page({ searchParams }: PageProps<"/admin/applications">) {
  const session = await auth();
  if (!session?.user) redirect("/admin/login"); // A1
  const params = await searchParams;
  const filters = parseApplicationFilters(params);
  const page = parsePage(params.page);
  const sort = parseSort(params, APPLICATION_SORT_KEYS, DEFAULT_APPLICATION_SORT);
  const labels = await getAdminLabels();
  return (
    <AdminShell email={session.user.email ?? "admin"} translated>
      <ApplicationsToolbar {...filters} words={…} page={page} sort={sort} position="top" />
      <Suspense key={applicationsQueryKey(filters, page, sort)} fallback={<Table>…loading…</Table>}>
        <Rows filters={filters} page={page} sort={sort} labels={labels} />
      </Suspense>
    </AdminShell>
  );
}
```

E as linhas, no componente suspenso:

```tsx
const result = await listApplications({ filters, page, sort }); // conta antes: página além do fim → a última
// estados na ordem da §3, depois:
<OpensRow key={row.id} href={`/admin/applications/${row.id}`}>
  <TableCell className="max-w-0">
    <RowLink href={`/admin/applications/${row.id}`} title={companyName} className="truncate">
      {companyName}
    </RowLink>
  </TableCell>
  <TableCell><StageLabel stage={row.stage} words={labels.vocab} /></TableCell>
  <TableCell className="hidden lg:table-cell">…</TableCell>
</OpensRow>
// e embaixo, o mesmo client component em position="bottom": o TablePager
```

Um único client component é dono da URL. Ele recebe os valores atuais **por prop** (vindos do Server
Component) — não use `useSearchParams`, que obriga a um `<Suspense>` e reintroduz estado duplicado. O que
se digita é rascunho até "Filtrar", sem debounce; qualquer mudança de filtro volta para a página 1, e trocar
de página mantém filtros e ordem.

> `<SelectItem value="">` é proibido pelo Radix (string vazia é reservada para "sem valor"). Use uma
> sentinela como `"all"` e converta na borda.

O `TablePager` escreve "74 registros · Página 2 de 4" e os botões "Anterior P" / "Próxima N", e liga
`n`/`p` no `document` (A13). Duas consequências para quem monta uma tela nova:

- **o pager só funciona dentro de um Client Component.** Ele recebe `onPageChange` e registra um listener;
  importá-lo de um Server Component é erro de compilação. O resto do módulo (`TableStateRow`,
  `StateMessage`) é marcação pura e continua no servidor — por isso `table-pager.tsx` **não** tem
  `"use client"` no topo.
- **não duplique o pager de cima e o de baixo como componentes diferentes.** Duas instâncias montam dois
  listeners para a mesma tecla; o caso real (`position: "top" | "bottom"`) devolve o `TablePager` só numa
  das duas.

**O quadro** (`/admin/applications/board`) é a mesma leitura em seis colunas (`BOARD_COLUMNS` em
`@/lib/admin/funnel`): contagem real por coluna (`groupBy`), teto de cartões por coluna com o resto contado,
arrastar e `←`/`→` pelo teclado, a mudança mostrada na hora (`useOptimistic`) e desfeita sozinha se o
servidor recusa, e o aviso de sucesso com "Desfazer". "Desfazer" não é outro movimento:
`moveApplicationStage` devolve o evento que gravou e `undoApplicationStageMove(id, evento)` desfaz aquele
movimento, com a data de envio que ele carimbou e o motivo de encerramento que ele apagou. Os dois seguem a
regra de toda mudança de estágio (`closureReasonOnStageChange`, e o evento na mesma transação). O foco
acompanha o cartão movido pelas setas até as transições do quadro terminarem. Ver
`@/components/admin/kanban/kanban-board.tsx`.

---

## 5. Receita (b) — criar/editar em `Dialog`

Um só componente para os dois casos: sem `initial` é criação, com `initial` é edição.

A implementação de referência **existe no repositório**: `src/app/_actions/contacts.ts` (`saveContact`) +
`src/app/admin/contacts/contact-dialog.tsx` (`ContactDialog`). Quando este texto e o arquivo divergirem, o
arquivo ganha — e esta seção é corrigida junto.

> **Quando NÃO usar Dialog.** Formulário longo mora em rota própria: a candidatura tem ~15 campos e vive em
> `/admin/applications/new` + `/admin/applications/[id]/edit`, com `useActionState` e `redirect()` no
> sucesso (§5.3); a lista que recebe o redirecionamento diz o resultado num aviso (`ResultNotice`).

### 5.1 A action

- Começa com `requireAdmin()` (A2) e checa `dbConfigured` (A3).
- As palavras vêm de `getAdminLabels()`, no idioma da tela que chama (A4).
- O zod valida sem mensagem própria: `fieldErrors` é `{ [campo]: frase do dicionário }`, por campo
  (`fieldErrorsOf(error, words.errors)`), com `message = common.checkFields`.
- Violação de `@@unique` vira erro **de campo** (`P2002`), não aviso genérico.
- Qualquer outra falha: `console.error("[admin] …", safeDbError(err))` e `{ ok: false, message: words.failed }`
  — a frase diz o que houve, sem detalhe interno.
- Sucesso: `revalidatePath` e `{ ok: true, message: words.saved }`, com o verbo do botão.

### 5.2 O dialog

```tsx
const notify = useNotify();
const common = useCommonLabels();
const [errors, setErrors] = useState<Record<string, string>>({});
const form = useRef<HTMLFormElement>(null);
useFocusFirstInvalid(form, errors); // a recusa leva o foco ao primeiro campo com problema

function onSubmit(formData: FormData) {
  startTransition(async () => {
    const result = await saveContact(initial?.id ?? null, formData).catch(() => ({ ok: false, message: common.failed }));
    if (!result.ok) {
      setErrors(result.fieldErrors ?? {});
      if (result.fieldErrors) notify.error(result.message);
      else notify.error(result.message, { action: { label: common.retry, onClick: () => form.current?.requestSubmit() } });
      return;
    }
    setErrors({});
    setOpen(false); // fecha só no sucesso
    notify.success(result.message ?? words.saved);
  });
}

<DialogContent className="sm:max-w-2xl">
  <form ref={form} noValidate onSubmit={(event) => submitKeepingValues(event, onSubmit)} className="grid gap-6">
    <DialogHeader>
      <DialogTitle>{initial ? words.editTitle : words.newTitle}</DialogTitle>
      <DialogDescription>{words.description}</DialogDescription>
    </DialogHeader>
    <div className="space-y-2">
      <Label htmlFor="contact-name">
        {f.name}
        <RequiredHint />
      </Label>
      <Input
        id="contact-name"
        name="name"
        defaultValue={initial?.name ?? ""}
        className="w-full"
        aria-invalid={Boolean(errors.name)}
        aria-describedby={describedBy(errors.name && "contact-name-error")}
      />
      <FieldError id="contact-name-error">{errors.name}</FieldError>
    </div>
    <DialogFooter>
      <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{common.cancel}</Button>
      <Button type="submit" disabled={isPending}>{isPending ? common.saving : words.save}</Button>
    </DialogFooter>
  </form>
</DialogContent>
```

A janela é o holograma de painel (`AdminWindow` dentro de `ui/dialog.tsx`): prende o foco, fecha com `Esc`,
com o botão do canto (nome `common.close`) e com clique fora, e devolve o foco a quem a abriu. O que rola é
o corpo, dentro da moldura.

Palavras de um diálogo renderizado em cada linha (o de edição) não viajam por prop em cada linha: a página
entrega uma vez por um provider (`CompanyOptionsProvider` em `src/app/admin/contacts/company-options.tsx`).

### 5.3 `onSubmit` e não `action=` — o reset invisível do React 19 (A15)

**O que esta seção ensinava errado** — o código deixou de fazer isso na bko-04. ERRADO, não copie:

```tsx
{/* ERRADO: action recebe uma função do cliente — o React reseta o form ao fim dela. */}
<form action={onSubmit}>{/* … */}</form>
```

**O React 19 reseta o `<form>` assim que a função de `action` termina — qualquer função**, Server Action ou
não. Medido em `scripts/smoke-admin-write.mjs`: depois de uma recusa, todos os campos não controlados do
diálogo voltavam vazios, e a tela pedia para conferir campos que ela mesma tinha apagado.

**A correção.** `onSubmit={(event) => submitKeepingValues(event, onSubmit)}`. O `preventDefault()` tira o
formulário do fluxo de ação do React, e é o reset desse fluxo que estamos evitando. O handler recebe o mesmo
`FormData` que o `action=` entregaria.

- **É `(event, handler)`, não uma fábrica `handler => onSubmit`.** A fábrica seria CHAMADA durante a
  renderização, e o lint do React Compiler reprova qualquer função criada assim que possa tocar num `ref`.
- **Não se perde realce progressivo:** uma função DE CLIENTE não roda sem JS.
- **Quem fica com `action=`, de propósito:** `src/components/admin/application-form.tsx` (via
  `useActionState`, com todos os campos controlados — é o que os mantém depois de uma recusa) e
  `src/components/admin/login-form.tsx`.
- **Quem QUER limpar depois do sucesso chama `form.reset()`** (a troca de senha).
- **O CI trava isso:** `src/components/admin/form-submit.test.tsx` tem o controle negativo ao lado da prova,
  mais o caso de ponta a ponta no `ContactDialog` (o que foi digitado fica, o foco vai ao campo com erro).

**Por que `useTransition` e não `useActionState` nos diálogos:** com `startTransition(async …)` o resultado
está na mão, na mesma função, para fechar o diálogo e dar o aviso. Reserve `useActionState` para formulário
de página inteira que redireciona no sucesso.

---

## 6. Receita (c) — excluir com confirmação forte

Confirmação forte = a pessoa **digita o nome exato** do registro (A11). Nada de `confirm()` do navegador. O
componente é `<ConfirmDelete>` (`@/components/admin/confirm-delete`), e pode ser usado direto do Server
Component, dentro do `rows.map()`:

```tsx
import { deleteApplication } from "@/app/_actions/applications";

<ConfirmDelete
  id={row.id}
  name={companyName}
  title={fill(words.delete.title, { name: companyName })}   // "Excluir a candidatura Acme?"
  subject={<>{which} · {folder}</>}                         // qual delas, quando o nome não diz
  lost={words.delete.lost}                                  // o que vai junto
  confirmLabel={words.delete.confirm}                       // "Excluir candidatura"
  triggerLabel={fill(words.delete.trigger, { name: companyName })}
  action={deleteApplication}
/>
```

A action **retorna** `ActionResult` (não `void`, senão não há aviso de falha) e recebe `(id, digitado)` —
quem precisa conferir o nome de novo no servidor confere (`revokeApiKey`). Revogar uma chave usa o mesmo
componente com `icon={Ban}`. Quando dois registros podem ter o mesmo nome (duas candidaturas na mesma
empresa, uma por mercado), `subject` diz qual é, dentro da descrição da janela: a lista de candidaturas usa
`DeleteApplication` (`src/app/admin/applications/delete-application.tsx`), com a vaga, o lugar e a pasta no
vault.

Registro que não pode ser excluído abre a mesma janela com `blocked` (a frase do motivo): ela diz por quê e só
oferece `common.close` ("Fechar"), com o foco; não há campo, botão que exclui nem "Tentar de novo". Candidatura
com documento enviado não sai (`ON DELETE RESTRICT`, Marco em 2026-11-29): a lista passa
`sentDocuments={row._count.sentDocuments}` ao `DeleteApplication`, que com algum mostra
`admin.applications.delete.blocked` (`one`/`many`, por `counted`), e `deleteApplication` devolve a mesma frase,
pelos rótulos do admin, quando o documento chega depois da listagem (aí é uma recusa como as outras: a janela
fica aberta e o aviso traz a frase).

> **Por que `action={deleteApplication}` e não `onConfirm={() => deleteApplication(row.id)}`:** um Server
> Component **não pode** passar uma função arbitrária para um Client Component — a arrow function não é
> serializável. Uma **referência a Server Action** é: o Next manda um id e o cliente chama de volta. Por isso
> o `id` viaja como prop separada, e o componente compõe `action(id, digitado)` do lado do cliente.

---

## 7. Receita (d) — avisos

```tsx
const notify = useNotify();

notify.success(words.saved);                                          // "Contato salvo."
notify.error(result.message, { action: { label: common.retry, onClick: retry } });
notify.success(fill(board.moved, { name, column }), { action: { label: common.undo, onClick: undo } });
```

- O `<Toaster />` já está em `src/app/admin/layout.tsx` (A8). Não monte outro, não chame `toast.*` do sonner.
- **Aviso é só do cliente.** Server Action não dá aviso — ela devolve `message` e quem chama decide. Quando
  a action redireciona, a página que recebe mostra o resultado com `<ResultNotice>` e o tira da URL.
- Uma frase, com ponto final, no idioma da tela (A4). **Sucesso silencioso é bug:** toda mutação confirmada
  dá aviso de sucesso; toda falha, de erro, com "Tentar de novo" quando tentar de novo faz sentido.

---

## 8. Checklist antes de abrir a PR da tela

- [ ] `auth()` + `redirect("/admin/login")` no topo do `page.tsx` (A1) e `requireAdmin()` em toda action (A2).
- [ ] `dbConfigured` checado; a página renderiza sem `DATABASE_URL` (A3). Confirme com
      `env -u DATABASE_URL pnpm build`.
- [ ] Filtro, página e ordem na **URL**, paginação no **banco**, página além do fim mostra a última (A12).
- [ ] Os estados da lista na ordem da §3, cada um com a ação seguinte.
- [ ] Linha que abre registro: `OpensRow` + `RowLink` (ou botão com `data-row-open`).
- [ ] Formulário com `onSubmit` + `submitKeepingValues`, `useFocusFirstInvalid`, erros do dicionário (A9, A15).
- [ ] Botões com verbo e objeto, aviso com o mesmo verbo (A10); exclusão por `ConfirmDelete` (A11).
- [ ] `revalidatePath` em toda action que escreve; `useNotify` em toda mutação (A8).
- [ ] Nenhum `<SelectItem value="">`, nenhum `toLocaleDateString`, nenhum primitivo caseiro (A5, A6).
- [ ] Texto fixo no dicionário, nos dois idiomas; palavras de valores em `admin.vocab`; `AdminShell translated` (A4).
- [ ] Datas e números por `getAdminFormat`/`useAdminFormat` (A5); nenhuma cor fora do tema (A7).
- [ ] Rota nova que já está no `NAV` de `@/lib/admin/nav`: troque o `href: null` ("em breve") pelo endereço.
- [ ] Rota nova que não está: acrescente-a ao `NAV` (ou a `SECTIONS`), o nome nos dois dicionários e o
      ícone em `shell/icons.ts`.
- [ ] Atalho novo escrito na tela, e inativo em campo de texto (A13).
- [ ] Animação nova legível no último quadro; conferida com `node scripts/a11y-admin-axe.mjs --motion` (A14).
- [ ] Varredura de acessibilidade da rota nova:
      `ADMIN_EMAIL=… ADMIN_PASSWORD=… node scripts/a11y-admin-axe.mjs --only <rota>`
      e a mesma coisa com `--keyboard`, `--width 390`, nos três temas (`--theme`) e nos dois idiomas (`--lang`).
- [ ] A estrutura continua de pé: `node scripts/e2e-site.mjs --admin` em 390, 1024 e 1440 px. Rota nova entra em
      `SCREENS` de `scripts/e2e-admin.mjs`.
- [ ] `pnpm lint` e `env -u DATABASE_URL pnpm build` verdes.

---

## 9. Inventário do que já existe

| Arquivo | O que oferece |
|---|---|
| `src/components/admin/admin-shell.tsx` | `AdminShell({ email, name?, translated?, children })` — a estrutura em volta da tela, e a marca de idioma da que ainda não foi traduzida |
| `src/components/admin/shell/*` | a estrutura: menu em grupos e recolhível (`side-menu`), barra do celular (`phone-bar`), busca (`search-button`, `search-window`), `create-menu`, `account-menu`, caminho (`trail`), tudo em `shell.module.css` |
| `src/components/admin/admin-locale.tsx` | `AdminLocaleProvider` (um, no layout) · `useAdminFormat` · `useCommonLabels` (as palavras comuns, no idioma da tela) · `useWrittenLanguage` · `Untranslated` · `Translated` · `useScreenLanguage` |
| `src/lib/admin/nav.ts` | `NAV` (menu; `href: null` = em breve) · `CREATE` · `SHORTCUTS` · `currentItem(pathname)` · `trail(pathname, name?)` |
| `src/lib/admin/search.ts` | o que a busca acha: telas, ações e candidaturas · `_actions/search.ts` entrega as candidaturas, só quando a busca abre |
| `src/lib/admin/request.ts` | **(`server-only`)** `getAdminSettings` (idioma e fuso da requisição) · `getAdminFormat` · `getAdminLabels` |
| `src/lib/admin/locale.ts` · `time-zone.ts` | quais idiomas e fusos, os cookies e como se resolvem |
| `src/lib/admin/text.ts` | `fill(frase, valores)` (`{nome}` → valor) · `counted({ one, many }, n)` |
| `src/lib/admin/sort.ts` | `parseSort` · `sortHref` · `clearedHref` · `currentHref` — a ordem e os endereços de uma lista |
| `src/lib/admin/funnel.ts` | `phaseOf(estágio)` · `BOARD_COLUMNS` (as seis colunas do quadro e o estágio de cada uma ao soltar) · `columnOf` · `neighbourColumn` |
| `src/components/admin/page-header.tsx` | `PageHeader({ title, description?, actions?, className? })` — `title` é o `<h1>` da tela |
| `src/components/admin/table-pager.tsx` | `TablePager` (página, total, teclas `n`/`p` escritas nos botões) · `TableStateRow` · `StateMessage` · `isEditableTarget` |
| `src/components/admin/listing.tsx` · `opens-row.tsx` | `SortableHead` · `RowLink` · `OpensRow` |
| `src/components/admin/list-filters.tsx` | `ListFilters` — busca e selects rotulados, na URL, com o pager embaixo |
| `src/components/admin/filter-panel.tsx` | `FilterPanel` — os filtros atrás de um botão no celular |
| `src/components/admin/stage.tsx` | `StageLabel` (nome + marca da fase) · `PhaseMark` |
| `src/components/admin/status-word.tsx` · `figures.tsx` | `StatusWord` (situação por extenso, com a marca de cor) · `Figures` (números sem caixa) |
| `src/components/admin/view-switch.tsx` | `ViewSwitch` — lista ou quadro, com a vista atual marcada |
| `src/components/admin/kanban/*` | o quadro: `KanbanBoard` (arrastar, setas, desfazer), `KanbanColumn`, `KanbanCard`, `kanban-types` |
| `src/components/admin/form-submit.ts` | `submitKeepingValues(event, handler)` (A15) · `useFocusFirstInvalid(form, errors)` |
| `src/components/admin/field-output.tsx` | `FieldHelp` · `RequiredHint` · `FieldError` · `describedBy` (A9) |
| `src/components/admin/confirm-delete.tsx` | `ConfirmDelete` — excluir ou revogar com o nome digitado (A11); com `blocked`, só diz por que não sai |
| `src/components/admin/notify.tsx` · `result-notice.tsx` | `useNotify` (A8) · `ResultNotice` (o resultado que chegou pela URL) |
| `src/app/admin/admin.css` | os VALORES dos tokens shadcn, apontando para os do tema · a moldura de campo e de select · a janela · a tabela e o link da linha · `.admin-kbd` · `.admin-progress` · o piso de `:focus-visible` |
| `scripts/a11y-admin-axe.mjs` | varredura das rotas, das nove abas do dossiê (`?tab=`), da agenda, da revisão de rascunho e dos overlays (o painel do dossiê, as janelas do dossiê pelos `data-dossier-action`): axe-core (padrão), `--keyboard`, `--motion`, `--width 390`, `--theme`, `--lang` |
| `scripts/smoke-admin-write.mjs` | as escritas de verdade, conferidas no banco e pelas frases de `pt-BR.json`: candidatura, dossiê (painel, campos, textos, entrevistas, recusa do arquivo que não é PDF), projeto (editor e prévia, sair sem salvar, galeria, caso sem texto, publicar e descartar rascunho, excluir), agenda sem o Google |
| `scripts/e2e-admin.mjs` | os casos de `node scripts/e2e-site.mjs --admin`: entrada, tema, idioma, menu, busca, teclado, foco, celular, impressão, a coluna de ações das chaves, o quadro e os caminhos entre as telas das candidaturas, por cliques (`admin:caminhos`: o painel do dossiê só existe numa navegação do cliente) |
| `scripts/check-admin-utilities.ts` · `check-admin-colors.ts` | as guardas do `pnpm lint`: o vocabulário shadcn não sai do admin, o site não importa o backoffice, e nenhuma cor de fora do tema entra (A6, A7) |
| `src/lib/admin/overview.ts` | **(puro)** a conta da visão geral: `parseOverviewFilters`/`overviewHref` (`?weeks=6\|12&route=`), `periodOf` (semanas de segunda, a última com hoje), `weeklyCounts`/`dailyCounts`, `responseRate` (`null` sem envio: a tela escreve "—"), `reachOf` (alcance por estágio só com prova), `CLOSED_LOST_STAGES`, `PIPELINE_STAGES`, `REPLIED_STAGES`. O cabeçalho diz o que o período corta e o que não corta |
| `src/components/admin/dashboard/*` | a visão geral: `dashboard-data` (**`server-only`**; `overviewScope` e um loader por seção, cada um devolvendo `{ failed: true }` em vez de zero; a agenda lê a conexão do Google sem chamá-lo), `overview-sections` (números, gráficos, "Precisa de você hoje"), `next-steps` (o painel com agenda, cobrar e aconteceu), `overview-filters`, `retry-pending` |
| `src/components/admin/charts/*` | `LineChart` · `ColumnChart` · `BarChart` (cliente: um `role="slider"` sobre os pontos, lido por ponteiro e por `←`/`→` ou `↑`/`↓`, a mesma tabela atrás de um botão, segunda série tracejada, frase no lugar de eixo vazio) · `Gauge` (servidor) · `scale.ts` (eixo de contagem, posições). As cores são `--c1`/`--c2`, medidas em `@/lib/admin/contrast-audit` onde são desenhadas; texto nunca na cor da série |
| `src/app/_actions/overview.ts` | `retryCalendarPending(interviewId)`: o "Tentar de novo" de "Precisa de você hoje", com a frase no idioma da tela |
| `src/lib/format.ts` | `createFormat({ locale, timeZone })` → `formatDate` (data de calendário, UTC) · `formatDateTime` (instante, fuso configurado) · `formatShortDate` (data de calendário sem o ano, para o eixo) · `formatDay` (data de calendário com o dia da semana, para as colunas da agenda) · `formatWeekday`/`formatTime` (dia da semana e hora de um instante) · `formatMoney` · `formatNumber` · `formatPercent` · e, sem idioma: `toDateInputValue` · `EMPTY` (`"—"`) |
| `src/components/ui/*` | os primitivos shadcn (style `radix-lyra`), vestidos como hologramas (A6) |
| `src/lib/project-rules.ts` | as regras de cada campo de um projeto (`slugRule`, `categoryRule`, `linkRule`, …) e do caso de sucesso (`missingCaseText`); o formulário e os rascunhos usam as mesmas |
| `src/lib/project-revalidation.ts` | **(`server-only`)** `revalidateProjectPages(slugs)` — home, resumo de 1 minuto, Versão CLI, listagem, detalhe e sitemap nos dois idiomas, mais `/admin/projects` e `/admin`; quem muda o conteúdo de um projeto chama esta |
| `src/lib/project-drafts.ts` | **(`server-only`)** rascunhos de projeto (ADR 0005): `readProjectDraft` (comparação e revisão, calculadas na leitura) · `proposeProjectDraft` · `publishProjectDraft` (recusa revisão velha) · `discardProjectDraft` (o rascunho vai ao histórico como `discarded`; recusa revisão velha) · `projectDraftHistory` · `undoablePublication` (`null` = não ofereça desfazer; `id` = a publicação mostrada, que volta no desfazer; `fields` = os campos que ela mudou, vazio quando criou o projeto; `editedAfter` = campos editados depois, que perdem a edição; `addedAfter` ≠ `[]` = não dá para desfazer a criação) · `undoLastPublication` (recusa quando a publicação mostrada não é mais a última, e campo editado depois que não veio em `overwrite`) · `listProjectsWithDrafts` |
| `src/app/_actions/project-drafts.ts` | `undoProjectPublication(projectId, publicationId, overwrite)` → `ActionResult`; `publicationId` é a publicação que a tela mostrou, e `overwrite` são os campos que ela disse que perdem a edição |
| `src/components/admin/undo-publication.tsx` | **(cliente)** `UndoPublication({ project, publication, words })` — o desfazer da última publicação, no editor e na revisão do rascunho, com as palavras de `admin.drafts.undo`; desfazer a criação de um projeto o exclui, então pede o nome digitado com o rótulo do `ConfirmDelete` (§6, A11). A página o chaveia pela publicação, e uma recusa redesenha a página (`router.refresh()`): o diálogo passa a nomear o campo editado, e o de uma publicação que deixou de ser a última fecha |
| `src/components/admin/form-dialog.tsx` | **(cliente)** `FormDialog` — a receita (b) num componente: janela, `onSubmit` (A15), erros por campo, foco no primeiro, aviso, fecha só no sucesso · `FormField` — rótulo, campo (ou `rows` = textarea), ajuda e erro ligados (A9) |
| `src/app/admin/applications/layout.tsx` · `@panel/*` | o painel do dossiê: `@panel/(.)[id]` intercepta o endereço do dossiê numa navegação a partir da lista ou do quadro e mostra o resumo num `Sheet` (`DossierPanel`), que fecha com `router.back()`; `default`, `page` e `[...catchAll]` devolvem nada, para o painel fechar ao sair. Carregado de fora, o endereço é a página. Toda `page.tsx` do slot também começa pelo guard (A1). Sozinho, o Next interceptaria todo endereço de um segmento abaixo das candidaturas, `board` e `new` inclusive, a partir de qualquer tela delas: os rewrites `dossierPanelScope` (`next.config.ts`) desviam o resto para a página, e `src/lib/dossier-panel-scope.test.ts` e `admin:caminhos` (`scripts/e2e-admin.mjs`, por cliques: o `goto` não é interceptado) seguram isso. Tela nova com um segmento abaixo de `/admin/applications` entra na lista de `board` e `new` desses rewrites |
| `src/app/admin/applications/[id]/dossier.ts` | **(`server-only`)** `getApplicationDossier(id)` → `ok` (com `companyApplications`, quantas candidaturas mostram o texto da empresa, e `readAt`) · `not_found` (404) · `unavailable`. A página e o painel leem daqui |
| `src/app/admin/applications/[id]/actions.ts` · `interview-actions.ts` · `document-actions.ts` | as escritas do dossiê, traduzidas: estágio, evento, campos, checklist, texto da empresa (`saveCompanyText`), contexto do projeto, motivo de encerramento, enviar de novo ao Google; registrar, reordenar, marcar, remarcar e desmarcar entrevista; anexar o documento enviado |
| `src/components/admin/dossier/*` | `dossier.tsx` (servidor): `DossierTabs` (as nove abas, `?tab=` escolhe a aberta; marcada por `data-state` e `aria-selected`) · `DossierSummary` (o resumo, que o painel também mostra); `controls.tsx`: `StageSelect`, `ClosureReasonSelect`, `ChecklistToggle`, `RetryCalendarButton`, `MoveInterviewButtons`, `UnscheduleButton`; `dialogs.tsx`: `EventDialog`, `FieldsDialog`, `TextDialog`, `AddInterviewDialog`, `ScheduleDialog`, `AttachDocumentDialog` (os gatilhos levam `data-dossier-action`); `panel.tsx`: `DossierPanel` |
| `src/lib/interview-schedule.ts` | **(`server-only`)** `addInterview` · `scheduleInterview` · `unscheduleInterview` · `moveInterview` — as regras do MCP para o backoffice (a entrevista antes, o Google depois, a falha vira pendência, uma linha de histórico por mudança de horário); o dossiê e a agenda chamam estas |
| `src/lib/wall-time.ts` | **(puro)** `zonedDateTime` (o valor de um `datetime-local` lido num fuso) · `localDateTime` · `localDate` · `localMinutes` · `zonedMidnight` · `addDays` · `isTimeZone`; `google-calendar/week.ts` reexporta |
| `src/lib/agenda/layout.ts` | **(puro)** `layoutWeek` — segunda a sexta (e o fim de semana com algo), dia inteiro numa faixa, sobrepostos lado a lado, a hora atual, horas de 07:00 a 21:00 esticadas ao que houver · `slotsOf` · `clock` |
| `src/app/admin/agenda/*` | a semana: `agenda-data.ts` (o que a tela desenha, já no fuso, com as entrevistas que o Google não tem) · `actions.ts` (`createFromAgenda`, `moveFromAgenda`, `removeFromAgenda`: compromisso de entrevista pela entrevista, o avulso só no Google, decidido no servidor pelo vínculo) · `@/components/admin/agenda/week.tsx` (a grade; meia hora livre é um botão, uma parada só, andada pelas setas) |
| `src/lib/google-calendar/appointments.ts` | **(`server-only`)** `createAppointment` · `moveAppointment` · `removeAppointment` — o compromisso avulso de "Entrevistas"; `asWritableCalendar` recusa qualquer outro calendário antes do pedido |
| `src/components/admin/project-editor/*` | `editor.tsx`: `ProjectEditor` (todos os campos nos dois idiomas, a prévia ao lado, a pergunta ao sair sem salvar) · `preview.tsx`: `ProjectPreview` e `previewRow` (o formulário como o site N1 o mostra: `ProjectCard`, `ProjectMeta` e `ProjectIcon` de `src/components/n1/pages/projects/`, numa ilha `.n1-root.n1-island`, com `n1.css`; as regras de título e negrito do backoffice, em `site.css` e `shell.module.css`, não valem dentro dela) · `gallery.tsx`: `GalleryEditor` · `cases.tsx`: `CaseToggle`, `CaseOrder` · `draft-actions.tsx`: publicar, descartar e o desfazer no aviso |
| `src/lib/project-view.ts` · `project-resolve.ts` | **(puros)** `projectView(row, lang, seed)` — a linha como o site a mostra, usada pelo site (`projects-repo`) e pela prévia · o fallback do texto (ADR 0003) sem os dicionários |
| `src/app/_actions/project-cases.ts` · `project-gallery.ts` · `project-drafts.ts` | os casos de sucesso (`setSuccessCase`, `moveSuccessCase`), a galeria (`addProjectImages`, `moveProjectImage`, `saveImageCaptions`, `removeProjectImage`) e o rascunho (`publishDraft`, `discardDraft`, `undoProjectPublication`), traduzidos |
| `src/app/admin/projects/drafts/[slug]/page.tsx` | a revisão de um rascunho: quem propôs e quando, a comparação por campo e idioma, publicar a revisão da tela, descartar, desfazer e o histórico |
| `src/lib/db.ts` | `db` (PrismaClient) e `dbConfigured` |
| `src/lib/auth.ts` | `auth()` |
| `src/lib/applications.ts` | **(cliente)** `FUNNEL_STAGES` · `FUNNEL_STAGE_PHASES` · `SENT_STAGES` · `INTERVIEW_STAGES` · `SPONSORSHIP_SIGNALS` · `SPONSORSHIP_ROUTES` · `CLOSURE_REASONS` · `INTERVIEW_STATUSES` · `INTERVIEW_KIND_LABELS`/`interviewKindLabel` (o tipo da entrevista, que o compromisso também escreve) · `closureReasonOnStageChange` (todo caminho que escreve `stage` grava o `patch` dela no mesmo update, e o evento leva `closureReasonRemovedNote`; o "Desfazer" do quadro a lê de volta com `closureReasonRemovedBy`) · `APPLICATION_SOURCES` · `slugPart` · `buildFolderName` (os rótulos que ainda moram aqui servem ao dossiê, ao histórico e ao MCP; a tela traduzida lê `admin.vocab`, e `src/lib/admin/vocab.test.ts` confere que as palavras de motivo e situação são as de `CLOSURE_REASON_LABELS` e `INTERVIEW_STATUS_LABELS`) |
| `src/lib/sent-documents.ts` | **(puro)** `SENT_DOCUMENT_MAX_BYTES` (3 MB, em MiB) · `SENT_DOCUMENT_MAX_PER_APPLICATION` (10) · `checkSentPdf` (extensão `.pdf` + assinatura `%PDF-`, vazio, limite, com a mensagem pt-BR) · `safePdfFileName` · `pdfContentDisposition` · `sentDocumentPath` (o endereço sob `/admin`) · `orderSentDocuments` (mais recente de cada tipo primeiro, `current` nele) |
| `src/lib/sent-documents-store.ts` | **(`server-only`)** `attachSentDocument` (idempotente pelo hash; até 10 por candidatura, o banco também; não há alterar nem apagar, e o banco recusa os dois) · `readSentDocumentFile` (só para a rota) · `SENT_DOCUMENT_META_SELECT` |
| `src/lib/google-calendar/agenda.ts` | **(`server-only`)** `readAgendaWeek` (a semana ao vivo, as entrevistas conhecidas e o motivo quando o Google falha; antes, as entrevistas ligadas acompanham o compromisso, inclusive o que veio de outra semana) · `settingsCalendars` (só lê; `{ create: true }`, só pelo clique em procurar de novo, pode criar "Entrevistas") · `knownInterviews` |
| `src/lib/google-calendar/interview-sync.ts` | **(`server-only`)** `syncInterviewCalendar` (grava a entrevista antes; falha do Google vira pendência) · `reconcileApplication`/`reconcileInterviews` (a entrevista acompanha o compromisso na leitura; uma pendência só de texto não a segura) · `markCalendarStale` (data, situação ou etapa mudadas por quem não tem `calendar:write`: o vínculo guarda a pendência de criar, atualizar ou remover; a etapa nova envia só o texto, sem mexer no horário; a realizada guarda o compromisso que tem e não ganha um) · `sendingTool` (a tool que envia a pendência: `unschedule_interview` para remover, `schedule_interview` para o resto, nenhuma numa realizada, que só `[ tentar de novo ]` envia) · `PENDING_VERB` · `pendingOf` · `liveCompromissosOf` (quantos compromissos ficam no Google quando a candidatura é excluída) |
| `src/app/_actions/google-calendar.ts` | conectar (devolve o endereço do Google; o cliente navega), desconectar, escolher calendários, procurar "Entrevistas" de novo; as frases são `admin.settings.google`, e o que o Google responde chega da biblioteca em pt-BR |
| `src/lib/applications-query.ts` | **(`server-only`)** `parseApplicationFilters` (inclui `column`, uma coluna do quadro, e `sentFrom`, o dia em que começam os envios de um período: o corte com que a visão geral abre a lista) · `parsePage` · `buildApplicationWhere` · `listApplications` (ordem por `APPLICATION_SORT_KEYS`) · `listApplicationMarkets` · `listApplicationSources` · `effectiveSponsorship`/`effectiveMarket` · `APPLICATIONS_PAGE_SIZE` |
