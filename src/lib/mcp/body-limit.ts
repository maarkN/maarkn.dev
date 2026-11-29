import { SENT_DOCUMENT_MAX_BASE64_CHARS } from "@/lib/sent-documents";

/**
 * Teto do corpo de `/api/mcp`.
 *
 * O maior argumento que uma tool recebe e o PDF de `attach_sent_document` em
 * base64: um documento de 3 MB (3 MiB) vira 4.194.304 caracteres. O teto padrao
 * e esse texto mais o envelope JSON-RPC, com folga pequena, e nada alem: cada
 * byte a mais e corpo que um atacante com chave tambem pode mandar.
 *
 * O envelope de `attach_sent_document` no pior caso que as tools aceitam (chave
 * e nome de 300 caracteres, todos escapados em `\uXXXX`, data com hora e fuso,
 * prefixo `data:`, JSON indentado) fica abaixo de 4 KiB; os 16 KiB cobrem isso
 * e um `_meta` de cliente. Base64 com quebra de linha a cada 76 caracteres
 * gasta de 110 a 220 KB a mais num arquivo de 3 MB (`\n` ou `\r\n` escapados no
 * JSON) e nao cabe: a tool pede o base64 numa linha so.
 *
 * Quem define `MCP_MAX_BODY_BYTES` em producao precisa de um valor de pelo
 * menos `MCP_DEFAULT_MAX_BODY_BYTES`, ou um PDF de 3 MB volta 413.
 */
export const MCP_ENVELOPE_ALLOWANCE_BYTES = 16 * 1024;

/** 4.210.688 bytes: 4 MiB do PDF de 3 MB em base64 + 16 KiB de envelope. */
export const MCP_DEFAULT_MAX_BODY_BYTES = SENT_DOCUMENT_MAX_BASE64_CHARS + MCP_ENVELOPE_ALLOWANCE_BYTES;

/** O teto em vigor: `MCP_MAX_BODY_BYTES` quando e um inteiro positivo, o padrao quando nao. */
export function resolveMaxBodyBytes(raw: string | undefined): number {
  const n = raw ? Number.parseInt(raw, 10) : NaN;
  return Number.isFinite(n) && n > 0 ? n : MCP_DEFAULT_MAX_BODY_BYTES;
}
