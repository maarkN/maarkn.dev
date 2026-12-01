import "server-only";
import { z } from "zod";
import { SentDocumentKind } from "@prisma/client";
import {
  SENT_DOCUMENT_LIMIT_LABEL,
  SENT_DOCUMENT_MAX_BYTES,
  SENT_DOCUMENT_MAX_PER_APPLICATION,
  checkSentPdf,
  sentDocumentCapMessage,
  sentDocumentPath,
  tooLargeMessage,
} from "@/lib/sent-documents";
import { attachSentDocument, sha256Hex } from "@/lib/sent-documents-store";
import { MCP_DEFAULT_MAX_BODY_BYTES } from "@/lib/mcp/body-limit";
import { defineMcpTool, jsonResult, McpToolError } from "@/lib/mcp/tool";
import {
  dateSchema,
  keySchema,
  normalizeKey,
  recordProvenance,
  requireDb,
  toDate,
} from "@/lib/mcp/tools/_common";
import { requireApplicationId } from "@/lib/mcp/tools/_entities";

/**
 * Documento enviado por agente: o PDF exato que o recrutador recebeu.
 *
 * O arquivo entra em base64, porque JSON-RPC nao carrega binario, e e a unica
 * tool que recebe um arquivo. Duas regras vem dai:
 *
 * - **O arquivo nunca vai para a auditoria.** O resumo generico de argumentos
 *   guardaria os primeiros 2.000 caracteres do base64, ou seja, o comeco do
 *   PDF. `auditArgs` troca o conteudo por tamanho e hash antes de qualquer
 *   linha de `McpAuditLog`, inclusive a da recusa por escopo.
 * - **O arquivo nunca volta.** Nem aqui, nem em `get_application`: agente le
 *   nome, tipo, tamanho, hash, data e o endereco do backoffice.
 *
 * Nao recebe `syncRunId`: um documento enviado nao se desfaz, entao nao entra
 * no que `revert_sync_run` reverte.
 */

/**
 * Teto do texto base64: o corpo inteiro que `/api/mcp` deixa entrar por
 * padrao. Folgado de proposito: o limite de 3 MB e conferido depois, com a
 * mensagem que diz o limite. Igual ao do documento (4.194.304), o zod
 * recusaria um byte a mais com "Too big", sem dizer o limite.
 */
const MAX_BASE64_CHARS = MCP_DEFAULT_MAX_BODY_BYTES;

const DATA_URL_PREFIX = /^data:application\/pdf;base64,/i;
const BASE64_RE = /^[A-Za-z0-9+/]*={0,2}$/;

/** O base64 sem quebra de linha nem prefixo `data:`; `null` se nao for base64. */
function compactBase64(raw: string): string | null {
  const compact = raw.replace(DATA_URL_PREFIX, "").replace(/\s+/g, "");
  if (compact.length % 4 !== 0 || !BASE64_RE.test(compact)) return null;
  return compact;
}

/** Bytes que um base64 valido decodifica, sem decodifica-lo. */
function decodedLength(compact: string): number {
  const padding = compact.endsWith("==") ? 2 : compact.endsWith("=") ? 1 : 0;
  return (compact.length / 4) * 3 - padding;
}

export const attachSentDocumentTool = defineMcpTool({
  name: "attach_sent_document",
  title: "Attach the sent document of an application",
  description:
    "Attaches to an application the exact PDF the recruiter received: the resume (kind 'cv') or the cover letter ('cover_letter'), with the date it was sent. " +
    "The application must exist (folderName); this tool never creates one. " +
    `PDF only, up to ${SENT_DOCUMENT_LIMIT_LABEL}, in standard base64 on a single line (line breaks push a file near the limit over the body size): the name ends in .pdf and the content starts with '%PDF-'. A renamed image, an empty file or one over the limit is refused and nothing is written. ` +
    "Idempotent by content: the same file attached again to the same application returns the document that already exists ('criado: false') and writes nothing. " +
    "A sent document never changes and is never deleted: a different file of the same kind is another version, and the previous one stays in the history. That is why it takes no syncRunId and revert_sync_run does not undo it. " +
    `At most ${SENT_DOCUMENT_MAX_PER_APPLICATION} sent documents per application, resumes and letters together: the next one is refused and nothing is written (repeating a file that is already there still returns that document). ` +
    "Attach only what the recruiter actually received. " +
    "The content never comes back through any tool: get_application returns name, kind, size, hash, date and the backoffice address where the file opens with a session.",
  scopes: ["applications:write"],
  inputSchema: {
    folderName: keySchema.describe("CHAVE NATURAL da candidatura. Obrigatorio; a candidatura precisa existir."),
    kind: z.enum(SentDocumentKind).describe("cv (curriculo) | cover_letter (carta)."),
    fileName: z
      .string()
      .min(1)
      .max(300)
      .describe("Nome do arquivo enviado, terminando em .pdf (ex.: 'curriculo-acme.pdf')."),
    sentAt: dateSchema.describe("Quando o recrutador recebeu o arquivo (ex.: '2026-11-20' ou com hora e fuso)."),
    contentBase64: z
      .string()
      .min(1)
      .max(MAX_BASE64_CHARS)
      .describe(`O PDF em base64 numa linha so, ate ${SENT_DOCUMENT_LIMIT_LABEL} depois de decodificado.`),
  },
  annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: false },
  auditArgs(args) {
    const compact = compactBase64(args.contentBase64);
    return {
      folderName: args.folderName,
      kind: args.kind,
      fileName: args.fileName,
      sentAt: args.sentAt,
      // Tamanho e hash: o suficiente para casar a chamada com o documento,
      // nada do arquivo em si.
      arquivo:
        compact === null
          ? { base64Chars: args.contentBase64.length, base64Valido: false }
          : decodedLength(compact) > SENT_DOCUMENT_MAX_BYTES
            ? { bytes: decodedLength(compact), acimaDoLimite: true }
            : (() => {
                const bytes = Buffer.from(compact, "base64");
                return { bytes: bytes.byteLength, sha256: sha256Hex(bytes) };
              })(),
    };
  },
  async handler(args, ctx) {
    requireDb();
    const folderName = normalizeKey(args.folderName, "folderName");
    const sentAt = toDate(args.sentAt, "sentAt")!;

    const compact = compactBase64(args.contentBase64);
    if (compact === null) {
      throw new McpToolError(
        "contentBase64 nao e base64 valido. Envie o arquivo inteiro codificado em base64 padrao. Nada foi gravado.",
        "invalid_arguments"
      );
    }
    // O limite antes de decodificar: um arquivo grande nao chega a ocupar memoria.
    const size = decodedLength(compact);
    if (size > SENT_DOCUMENT_MAX_BYTES) {
      throw new McpToolError(tooLargeMessage(size), "invalid_arguments");
    }
    const bytes = new Uint8Array(Buffer.from(compact, "base64"));

    // A regra do arquivo antes do banco: recusado aqui, nada e lido nem gravado.
    const check = checkSentPdf({ fileName: args.fileName, bytes });
    if (!check.ok) throw new McpToolError(check.message, "invalid_arguments");

    const app = await requireApplicationId(folderName);
    const result = await attachSentDocument({
      applicationId: app.id,
      kind: args.kind,
      fileName: args.fileName,
      bytes,
      sentAt,
      stamp: { lastMcpTool: ctx.tool, lastApiKeyId: ctx.apiKeyId },
    });
    if (!result.ok) {
      if (result.reason === "cap") {
        throw new McpToolError(sentDocumentCapMessage(`A candidatura '${folderName}'`));
      }
      throw new McpToolError(result.message, "invalid_arguments");
    }

    const doc = result.document;
    if (result.created) {
      await recordProvenance(
        {
          entityType: "SentDocument",
          entityId: doc.id,
          before: null,
          // Metadados apenas: a proveniencia tambem nao e copia do arquivo.
          after: {
            applicationId: app.id,
            kind: doc.kind,
            fileName: doc.fileName,
            sizeBytes: doc.sizeBytes,
            sha256: doc.sha256,
            sentAt: doc.sentAt.toISOString(),
          },
        },
        ctx
      );
    }

    // O que veio diferente na repeticao nao foi aplicado: o documento nao muda.
    const ignorados = result.created
      ? []
      : [
          doc.kind !== args.kind ? "kind" : null,
          doc.fileName !== check.fileName ? "fileName" : null,
          doc.sentAt.getTime() !== sentAt.getTime() ? "sentAt" : null,
        ].filter((field): field is string => field !== null);

    return jsonResult({
      applicationId: app.id,
      folderName,
      documentoEnviado: {
        id: doc.id,
        criado: result.created,
        kind: doc.kind,
        fileName: doc.fileName,
        sizeBytes: doc.sizeBytes,
        sha256: doc.sha256,
        sentAt: doc.sentAt.toISOString(),
        endereco: sentDocumentPath(app.id, doc.id),
      },
      ...(result.created
        ? {}
        : {
            aviso:
              "Este arquivo ja estava anexado a esta candidatura; nada foi gravado." +
              (ignorados.length > 0
                ? ` Os campos ${ignorados.join(", ")} vieram diferentes e foram ignorados: um documento enviado nao muda. Para outra versao, anexe o arquivo novo.`
                : ""),
          }),
      contexto: { auditId: ctx.auditId },
    });
  },
});
