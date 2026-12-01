/**
 * Escopos do servidor MCP.
 *
 * Um escopo e a unica coisa que impede uma chave de leitura de virar chave de
 * escrita. A checagem acontece **no servidor, por tool** (`src/lib/mcp/tool.ts`
 * + `src/app/api/mcp/route.ts`), nunca por instrucao no prompt do agente.
 *
 * Regras deste arquivo:
 *
 * 1. **Nao ha heranca entre escopos.** `applications:write` NAO concede
 *    `applications:read`. Uma chave que precisa dos dois recebe os dois,
 *    explicitamente. Heranca implicita e como chaves de leitura viram chaves de
 *    escrita sem ninguem perceber.
 * 2. **Nao ha coringa.** Nao existe `*` nem `admin`. A tabela do briefing fala
 *    em `*:read` como abreviacao editorial; aqui isso vira uma lista explicita
 *    (uma tool aceita N escopos, any-of).
 * 3. **Nao existe escopo de visibilidade.** Nenhuma tool aceita `visibility`
 *    como argumento: tudo que o MCP grava nasce privado.
 * 4. **Publicar no site e um escopo a parte (ADR 0005).** `portfolio:write`
 *    propoe rascunhos de projeto, que nao aparecem no site; so
 *    `portfolio:publish` leva ao site um rascunho, e apenas a revisao exata
 *    que foi mostrada. Um nao concede o outro (regra 1), e nenhuma chave
 *    existente recebe `portfolio:publish`: ele vai numa chave separada, usada
 *    so pela skill de publicar, que o agente nao inicia sozinho.
 */

/** Todos os escopos que o servidor reconhece. Ordem = ordem de exibicao na UI. */
export const MCP_SCOPES = [
  "sync:read",
  "sync:write",
  "applications:read",
  "applications:write",
  "jobs:read",
  "jobs:write",
  "content:read",
  "content:write",
  "profile:read",
  "resume:generate",
  "portfolio:write",
  "portfolio:publish",
  "calendar:read",
  "calendar:write",
] as const;

export type McpScope = (typeof MCP_SCOPES)[number];

/** Rotulos pt-BR para a UI de `/admin/api-keys`. */
export const MCP_SCOPE_LABELS: Record<McpScope, string> = {
  "sync:read": "Consultar estado de sincronizacao (quais arquivos mudaram)",
  "sync:write": "Abrir/fechar rodadas de sincronizacao e gravar sync state",
  "applications:read": "Ler candidaturas, entrevistas, eventos e checklists",
  "applications:write":
    "Criar/atualizar candidaturas (upsert por folderName) e entrevistas; anexar o documento enviado (PDF)",
  "jobs:read": "Ler vagas e o radar",
  "jobs:write": "Criar/atualizar vagas (upsert por sourceUrl)",
  "content:read": "Ler experiencias, projetos de carreira, skills e posts",
  "content:write": "Criar/atualizar experiencias e projetos (upsert por slug)",
  "profile:read": "Ler fatos de perfil (pretensao, referencias, regras R1-R8)",
  "resume:generate": "Gerar CV/carta a partir de um job spec",
  "portfolio:write":
    "Ler os projetos do site e propor rascunhos (upsert por slug); nada vai ao ar",
  "portfolio:publish":
    "Publicar no site a revisão exata de um rascunho. Só numa chave separada, fora do dia a dia",
  "calendar:read":
    "Ver a semana do Google Calendar (compromisso pessoal so como 'ocupado')",
  "calendar:write":
    "Marcar e desmarcar entrevistas, com o compromisso em 'Entrevistas'",
};

/**
 * Escopos considerados de ESCRITA. Usado para (a) destacar na UI e (b) decidir
 * o quanto o servidor exige antes de deixar a chamada passar (auditoria
 * obrigatoria, rate limit mais apertado).
 */
export const MCP_WRITE_SCOPES: readonly McpScope[] = [
  "sync:write",
  "applications:write",
  "jobs:write",
  "content:write",
  "resume:generate",
  "portfolio:write",
  "portfolio:publish",
  "calendar:write",
];

/**
 * Escopos que nenhuma chave recebe sem pedir pelo nome: ficam fora do atalho
 * "so leitura" da tela de chaves e nenhuma migracao os acrescenta a uma chave
 * existente. A agenda pessoal de Marco nao entra numa chave por arrasto.
 */
export const MCP_OPT_IN_SCOPES: readonly McpScope[] = ["calendar:read", "calendar:write"];

/** O atalho "so leitura" da tela de chaves: toda leitura, menos as opt-in. */
export const MCP_READ_PRESET: readonly McpScope[] = MCP_SCOPES.filter(
  (scope) => !MCP_WRITE_SCOPES.includes(scope) && !MCP_OPT_IN_SCOPES.includes(scope)
);

/**
 * The key of the agent skills (`plugins/maarkn-dev`) for every day: read and
 * write the funnel, generate a resume and propose drafts of the site. It never
 * publishes (ADR 0005), and the calendar stays opt-in: the skills that see or
 * write the week ask for `calendar:read` and `calendar:write`, checked by name.
 */
export const MCP_DAILY_PRESET: readonly McpScope[] = [
  "applications:read",
  "applications:write",
  "jobs:read",
  "jobs:write",
  "profile:read",
  "resume:generate",
  "portfolio:write",
];

/**
 * The key apart that publishes (ADR 0005): what `review-and-publish` needs to
 * show a draft (`portfolio:write`) and to publish the revision shown. Nothing of
 * the funnel, so the session that can publish never reads a job or a message.
 */
export const MCP_PUBLISH_PRESET: readonly McpScope[] = ["portfolio:write", "portfolio:publish"];

/**
 * The templates of the key screen, in the order they appear. Only the last one
 * publishes. The word on each button is `admin.apiKeys.create.templates[id]`,
 * in the dictionaries of both languages.
 */
export const MCP_KEY_TEMPLATES = [
  { id: "read", scopes: MCP_READ_PRESET },
  { id: "daily", scopes: MCP_DAILY_PRESET },
  { id: "publish", scopes: MCP_PUBLISH_PRESET },
] as const satisfies readonly { id: string; scopes: readonly McpScope[] }[];

const SCOPE_SET: ReadonlySet<string> = new Set<string>(MCP_SCOPES);

/** Type guard: a string veio do banco/JSON e pode ser qualquer coisa. */
export function isMcpScope(value: unknown): value is McpScope {
  return typeof value === "string" && SCOPE_SET.has(value);
}

/**
 * Filtra a lista crua vinda de `ApiKey.scopes` (String[] no Postgres, portanto
 * entrada nao confiavel) para escopos conhecidos. Um escopo desconhecido —
 * seja typo de quem criou a chave, seja lixo injetado — e simplesmente
 * descartado, nunca concedido.
 */
export function parseScopes(raw: readonly unknown[] | null | undefined): McpScope[] {
  if (!raw) return [];
  const out: McpScope[] = [];
  for (const item of raw) {
    if (isMcpScope(item) && !out.includes(item)) out.push(item);
  }
  return out;
}

export function isWriteScope(scope: McpScope): boolean {
  return MCP_WRITE_SCOPES.includes(scope);
}

/**
 * `granted` cobre `required`? Semantica **any-of**: a tool declara os escopos
 * que aceita e basta um deles. Comparacao por igualdade exata, sem prefixo,
 * sem coringa.
 */
export function hasAnyScope(
  granted: readonly McpScope[],
  required: readonly McpScope[]
): boolean {
  if (required.length === 0) return false; // lista vazia nunca autoriza nada
  return required.some((scope) => granted.includes(scope));
}
