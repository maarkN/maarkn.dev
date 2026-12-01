/**
 * Redacao de segredos.
 *
 * Regra dura de F3: **a chave de API nunca aparece em log, erro, resposta nem
 * stack trace**. Como o repositorio e publico, o atacante sabe exatamente qual
 * e o formato do token (`mk_live_` + 43 chars base64url) — o que ele nao pode
 * conseguir e que o proprio sistema imprima um token valido em algum lugar
 * legivel (log do Docker, tabela de auditoria, corpo de erro devolvido ao
 * cliente).
 *
 * Este modulo e o unico lugar que decide o que e segredo. Use-o antes de
 * qualquer `console.*`, antes de gravar `McpAuditLog.argsSummary`/`result` e
 * antes de devolver mensagem de erro.
 */

const REDACTED = "[redigido]";

/** Token do MCP em qualquer texto. */
const MCP_TOKEN_RE = /\bmk_(?:live|test)_[A-Za-z0-9_-]{8,}/g;
/** `Authorization: Bearer <algo>` / `Bearer <algo>` em qualquer texto. */
const BEARER_RE = /\b(bearer)\s+[A-Za-z0-9._~+/=-]{8,}/gi;
/** Chaves da OpenAI e afins, que passam por aqui via job spec colado. */
const OPENAI_KEY_RE = /\bsk-[A-Za-z0-9_-]{16,}/g;
/** JWT (o cookie de sessao do NextAuth, se algum dia cair num payload). */
const JWT_RE = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g;
/** URL de conexao do Postgres com senha embutida. */
const PG_URL_RE = /\bpostgres(?:ql)?:\/\/[^\s"']+/gi;
/**
 * Credenciais do Google (agenda): token de acesso (`ya29.`), token de
 * atualizacao (`1//`) e codigo de autorizacao (`4/`). Nenhum deles deveria
 * chegar aqui — moram cifrados no banco ou so na memoria —, e se chegarem nao
 * saem.
 */
const GOOGLE_TOKEN_RE = /(?:\bya29\.|(?<![\w/])1\/\/|(?<![\w/])4\/)[A-Za-z0-9._~+-]{16,}/g;
/** O valor cifrado da credencial: inutil sem a chave, mas tambem nao sai. */
const SEALED_TOKEN_RE = /\bgcm1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g;

// ---------------------------------------------------------------------------
// PII de terceiros (F7 — lente de exfiltracao)
// ---------------------------------------------------------------------------
//
// `get_application` promete, na propria descricao, que "e-mail e telefone de
// contatos NAO sao devolvidos por esta porta". A promessa era verdadeira para a
// tabela `Contact` e falsa para tudo o que e prosa: o mesmo telefone volta em
// `notesMd`, `summaryMd` ou no corpo de um `ApplicationEvent`, porque e assim
// que a nota do vault e escrita ("liguei para a Jane, +1-555-0142"). Mascarar
// no ponto de saida faz a promessa valer para os dois caminhos.

/** Contatos do proprio Marco — os unicos que podem sair em claro. */
const OWN_CONTACTS = (
  process.env.GENERATOR_OWN_CONTACTS || "contact@maarkn.dev,markimkr@gmail.com,+55 62 98173 6748"
)
  .split(",")
  .map((entry) => entry.trim().toLowerCase())
  .filter(Boolean);

const OWN_EMAILS: ReadonlySet<string> = new Set(
  OWN_CONTACTS.filter((entry) => entry.includes("@"))
);
const OWN_PHONE_DIGITS: readonly string[] = OWN_CONTACTS.filter(
  (entry) => !entry.includes("@")
).map((entry) => entry.replace(/\D/g, ""));

/**
 * So numero em formato internacional explicito: `+55 62 ...`, `+1 (555) ...`.
 * Linear: so comeca num `+`, e a classe do meio nao contem `+`, entao cada
 * tentativa percorre uma sequencia que nenhuma outra tentativa percorre.
 */
const PHONE_RE = /\+\d[\d\s().-]{6,}\d/g;

// ---------------------------------------------------------------------------
// e-mail: scanner, nao regex
// ---------------------------------------------------------------------------
//
// A regra era `/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g`. Ela e
// correta e e um DoS: num texto sem `@` (ou com um `@` sem dominio depois), o
// motor consome a sequencia inteira de caracteres de e-mail a partir de CADA
// posicao e desiste no fim dela. Medido nesta maquina: 20 000 caracteres de
// "a." custavam ~630 ms e 100 000, ~16 s, com o event loop preso. O texto vem
// de terceiro (sobre a empresa, anotacao de entrevista, corpo de evento) e e
// mascarado em toda LEITURA, a mesma classe de problema de
// `tools/_untrusted.ts`.
//
// O scanner casa exatamente o mesmo (`redact.test.ts` compara com a regex
// antiga) e e linear: todo e-mail tem um `@`, e o `@` nao pertence a nenhuma
// das duas classes, entao cada trecho entre dois `@` e percorrido no maximo
// duas vezes, como dominio do `@` da esquerda e como parte local do da direita.

const DOT = 0x2e;

function isAsciiLetter(code: number): boolean {
  return (code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a);
}

function isAsciiDigit(code: number): boolean {
  return code >= 0x30 && code <= 0x39;
}

/** `[A-Za-z0-9.-]` */
function isDomainChar(code: number): boolean {
  return isAsciiLetter(code) || isAsciiDigit(code) || code === DOT || code === 0x2d;
}

/** `[A-Za-z0-9._%+-]` */
function isLocalChar(code: number): boolean {
  return isDomainChar(code) || code === 0x5f || code === 0x25 || code === 0x2b;
}

/**
 * Troca cada e-mail pelo que `replace` devolver. Mesmos casamentos, na mesma
 * ordem, que a regex antiga com `/g`.
 */
function replaceEmails(text: string, replace: (email: string) => string): string {
  const n = text.length;
  let out = "";
  // Fim do ultimo casamento: a regex com `/g` recomeca dali, entao a parte
  // local do proximo nao volta antes dele.
  let copied = 0;
  let at = text.indexOf("@");

  while (at >= 0) {
    // `[A-Za-z0-9._%+-]+` antes do `@`: o casamento comeca no inicio da
    // sequencia, que e a primeira posicao de onde a regex chegaria a este `@`.
    let start = at;
    while (start > copied && isLocalChar(text.charCodeAt(start - 1))) start -= 1;

    // `[A-Za-z0-9.-]+\.[A-Za-z]{2,}`: o `+` guloso devolve caracteres ate o
    // ultimo `.` seguido de duas letras; as letras vao ate onde houver letra.
    let domainEnd = at + 1;
    while (domainEnd < n && isDomainChar(text.charCodeAt(domainEnd))) domainEnd += 1;
    let end = -1;
    if (start < at) {
      for (let dot = domainEnd - 3; dot >= at + 2; dot -= 1) {
        if (
          text.charCodeAt(dot) === DOT &&
          isAsciiLetter(text.charCodeAt(dot + 1)) &&
          isAsciiLetter(text.charCodeAt(dot + 2))
        ) {
          end = dot + 3;
          while (end < domainEnd && isAsciiLetter(text.charCodeAt(end))) end += 1;
          break;
        }
      }
    }

    if (end < 0) {
      at = text.indexOf("@", at + 1);
      continue;
    }
    out += text.slice(copied, start) + replace(text.slice(start, end));
    copied = end;
    at = text.indexOf("@", end);
  }

  return copied === 0 ? text : out + text.slice(copied);
}

export function isOwnEmail(value: string): boolean {
  return OWN_EMAILS.has(value.toLowerCase());
}

export function isOwnPhone(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  return OWN_PHONE_DIGITS.some((own) => own && (own === digits || own.endsWith(digits)));
}

/**
 * Mascara e-mail e telefone de TERCEIROS em texto livre devolvido por uma tool.
 * Idempotente. Mantem os contatos do proprio Marco (uma carta gerada precisa do
 * cabecalho dele).
 */
export function maskContactPii<T extends string | null | undefined>(text: T): T {
  if (typeof text !== "string" || !text) return text;
  return replaceEmails(text, (m) => (isOwnEmail(m) ? m : "[e-mail omitido]")).replace(
    PHONE_RE,
    (m) => (isOwnPhone(m) ? m : "[telefone omitido]")
  ) as T;
}

/** Folga do corte de `maskContactPiiHead`: um e-mail tem no maximo 254 caracteres. */
const HEAD_SLACK = 256;
/** Dois caracteres que podem estar, lado a lado, dentro de um e-mail... */
const EMAIL_PAIR_RE = /^[A-Za-z0-9._%+@-]{2}$/;
/** ...ou dentro de um telefone. */
const PHONE_PAIR_RE = /^[\d\s().+-]{2}$/;

/** Nenhum e-mail nem telefone atravessa o corte entre `text[at - 1]` e `text[at]`. */
function isContactBoundary(text: string, at: number): boolean {
  const pair = text.slice(at - 1, at + 1);
  return !EMAIL_PAIR_RE.test(pair) && !PHONE_PAIR_RE.test(pair);
}

/**
 * Os primeiros `max` caracteres de `maskContactPii(text)`, e se o texto
 * mascarado passaria disso, sem mascarar o texto inteiro.
 *
 * Mascarar depois de cortar esconderia mal: um telefone partido no corte nao e
 * reconhecido. Mascarar o texto inteiro para mostrar o comeco dele e pagar por
 * tudo, em cada linha de uma lista. Aqui o corte e feito com folga, num ponto
 * que nenhum contato atravessa: ali o comeco mascarado e igual ao comeco do
 * texto inteiro mascarado. Sem um ponto assim na folga (um texto inteiro de
 * caracteres de e-mail), ou se a mascara encurtar demais o comeco, o texto
 * inteiro e mascarado, o que tambem e linear.
 */
export function maskContactPiiHead(
  text: string,
  max: number
): { head: string; truncated: boolean } {
  for (let cut = Math.min(max + HEAD_SLACK, text.length - 1); cut > max; cut -= 1) {
    if (!isContactBoundary(text, cut)) continue;
    const head = maskContactPii(text.slice(0, cut));
    // O resto, nao vazio, ainda vem depois: o texto mascarado passa de `max`.
    if (head.length >= max) return { head: head.slice(0, max), truncated: true };
    break;
  }
  const masked = maskContactPii(text);
  return { head: masked.slice(0, max), truncated: masked.length > max };
}

/** Nomes de campo que nunca devem ter o valor persistido/logado. */
const SECRET_KEY_RE =
  /(?:^|_|-)?(?:api[_-]?key|apikey|key|token|secret|password|passwd|senha|authorization|auth|credential|pepper|cookie|session)(?:$|_|-)?/i;

/**
 * Remove segredos de um texto livre. Idempotente e barato — chame sempre, nao
 * "so quando parecer necessario".
 */
export function redactText(input: string): string {
  return input
    .replace(MCP_TOKEN_RE, REDACTED)
    .replace(BEARER_RE, `$1 ${REDACTED}`)
    .replace(OPENAI_KEY_RE, REDACTED)
    .replace(JWT_RE, REDACTED)
    .replace(PG_URL_RE, REDACTED)
    .replace(GOOGLE_TOKEN_RE, REDACTED)
    .replace(SEALED_TOKEN_RE, REDACTED);
}

/** Um campo com este nome tem o valor substituido, qualquer que seja ele. */
export function isSecretFieldName(name: string): boolean {
  return SECRET_KEY_RE.test(name);
}

type Json = string | number | boolean | null | Json[] | { [k: string]: Json };

/**
 * Copia profunda com segredos removidos: valor de campo com nome suspeito vira
 * `[redigido]`, string livre passa por `redactText`, e a profundidade/tamanho e
 * limitada para que um payload hostil nao exploda a memoria da auditoria.
 */
export function redactValue(value: unknown, depth = 0): Json {
  if (depth > 6) return "[profundo demais]";
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return redactText(value);
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value === "boolean") return value;
  if (Array.isArray(value)) {
    const head = value.slice(0, 50).map((item) => redactValue(item, depth + 1));
    if (value.length > 50) head.push(`[+${value.length - 50} itens]`);
    return head;
  }
  if (typeof value === "object") {
    const out: { [k: string]: Json } = {};
    let n = 0;
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (n >= 50) {
        out["…"] = "[+campos omitidos]";
        break;
      }
      out[k] = isSecretFieldName(k) ? REDACTED : redactValue(v, depth + 1);
      n += 1;
    }
    return out;
  }
  // function, symbol, bigint: nao deveriam chegar aqui vindos de JSON.
  return `[${typeof value}]`;
}

/**
 * Resumo de argumentos pronto para `McpAuditLog.argsSummary`: redigido,
 * serializado e truncado. Nunca guarde o payload cru — um upsert de dossie
 * carrega markdown inteiro e o log viraria uma segunda copia do vault.
 */
export function summarizeForAudit(value: unknown, maxChars = 2000): string {
  let text: string;
  try {
    text = JSON.stringify(redactValue(value)) ?? "null";
  } catch {
    text = "[nao serializavel]";
  }
  if (text.length <= maxChars) return text;
  return `${text.slice(0, maxChars)}…[truncado ${text.length - maxChars}]`;
}

/**
 * Mensagem de erro segura para log/auditoria: sem stack (que pode carregar o
 * token no frame de uma chamada) e sem segredo no texto.
 */
export function safeErrorMessage(err: unknown): string {
  const raw =
    err instanceof Error
      ? `${err.name}: ${err.message}`
      : typeof err === "string"
        ? err
        : "erro desconhecido";
  return redactText(raw).slice(0, 500);
}
