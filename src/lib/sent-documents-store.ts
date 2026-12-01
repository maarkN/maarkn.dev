import "server-only";
import { createHash } from "node:crypto";
import { Prisma, type SentDocumentKind } from "@prisma/client";
import { db } from "@/lib/db";
import {
  SENT_DOCUMENT_MAX_PER_APPLICATION,
  checkSentPdf,
  sentDocumentCapMessage,
  type SentPdfRefusal,
} from "@/lib/sent-documents";

/**
 * Guarda e leitura do documento enviado. Só três coisas existem aqui, de
 * propósito: anexar, listar metadados e ler o arquivo para a rota do
 * backoffice. Não há alterar nem apagar — e, se alguém escrever isso, o banco
 * recusa (gatilho `SentDocument_immutable_row` da migração `sent_documents`).
 */

/**
 * O que uma listagem ou um dossiê pode ler de um documento enviado. Nunca
 * `content`: quem desenha uma linha de metadados não carrega 3 MB por arquivo,
 * e quem é agente não recebe o arquivo (`get_application`).
 */
export const SENT_DOCUMENT_META_SELECT = {
  id: true,
  kind: true,
  fileName: true,
  sizeBytes: true,
  sha256: true,
  sentAt: true,
  createdAt: true,
} as const satisfies Prisma.SentDocumentSelect;

export type SentDocumentMeta = Prisma.SentDocumentGetPayload<{
  select: typeof SENT_DOCUMENT_META_SELECT;
}>;

/** sha256 hexadecimal minúsculo, como o CHECK do banco calcula. */
export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export type AttachInput = {
  applicationId: string;
  kind: SentDocumentKind;
  fileName: string;
  /** `ArrayBuffer` e nao `SharedArrayBuffer`: e o que o Prisma grava em `Bytes`. */
  bytes: Uint8Array<ArrayBuffer>;
  sentAt: Date;
  /** Rastro de quem escreveu: a tool do MCP e a chave, quando vem de agente. */
  stamp?: { lastMcpTool?: string; lastApiKeyId?: string };
};

/** A candidatura já tem `SENT_DOCUMENT_MAX_PER_APPLICATION` documentos: nada foi gravado. */
export type SentDocumentCapRefusal = { ok: false; reason: "cap"; message: string };

export type AttachResult =
  | { ok: true; created: true; document: SentDocumentMeta }
  /** O mesmo arquivo já estava nesta candidatura: nada foi gravado. */
  | { ok: true; created: false; document: SentDocumentMeta }
  | SentPdfRefusal
  | SentDocumentCapRefusal;

const capRefusal = (): SentDocumentCapRefusal => ({ ok: false, reason: "cap", message: sentDocumentCapMessage() });

/** O gatilho `SentDocument_cap` recusou o INSERT (a mensagem é a do `RAISE`). */
function isCapViolation(err: unknown): boolean {
  return err instanceof Error && /sent document cap/.test(err.message);
}

/**
 * Anexa um PDF a uma candidatura. Idempotente pelo hash: o mesmo arquivo na
 * mesma candidatura devolve o documento que já existe, sem gravar nada — nem
 * quando duas chamadas chegam juntas (a segunda bate no `@@unique` e lê a
 * primeira). Um arquivo diferente, do mesmo tipo, é uma versão nova; a
 * anterior continua no histórico.
 *
 * Até `SENT_DOCUMENT_MAX_PER_APPLICATION` por candidatura. A contagem daqui dá
 * a explicação; sob concorrência quem segura é o gatilho `SentDocument_cap`,
 * que trava a candidatura antes de contar, e a recusa dele vira a mesma
 * resposta. A repetição de um arquivo que já está lá continua respondendo o
 * documento, mesmo no teto.
 */
export async function attachSentDocument(input: AttachInput): Promise<AttachResult> {
  const check = checkSentPdf({ fileName: input.fileName, bytes: input.bytes });
  if (!check.ok) return check;

  const sha256 = sha256Hex(input.bytes);
  const key = { applicationId_sha256: { applicationId: input.applicationId, sha256 } };

  const existing = await db.sentDocument.findUnique({ where: key, select: SENT_DOCUMENT_META_SELECT });
  if (existing) return { ok: true, created: false, document: existing };

  const held = await db.sentDocument.count({ where: { applicationId: input.applicationId } });
  if (held >= SENT_DOCUMENT_MAX_PER_APPLICATION) return capRefusal();

  try {
    const document = await db.sentDocument.create({
      data: {
        applicationId: input.applicationId,
        kind: input.kind,
        fileName: check.fileName,
        sizeBytes: check.sizeBytes,
        sha256,
        content: input.bytes,
        sentAt: input.sentAt,
        lastMcpTool: input.stamp?.lastMcpTool ?? null,
        lastApiKeyId: input.stamp?.lastApiKeyId ?? null,
      },
      select: SENT_DOCUMENT_META_SELECT,
    });
    return { ok: true, created: true, document };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const raced = await db.sentDocument.findUnique({ where: key, select: SENT_DOCUMENT_META_SELECT });
      if (raced) return { ok: true, created: false, document: raced };
    }
    if (isCapViolation(err)) return capRefusal();
    throw err;
  }
}

/**
 * O arquivo, para a rota do backoffice. Exige que o documento seja DESTA
 * candidatura: um id de documento com o id de outra candidatura no endereço é
 * 404, não o arquivo alheio.
 */
export async function readSentDocumentFile(
  applicationId: string,
  documentId: string,
): Promise<{ fileName: string; sizeBytes: number; content: Uint8Array } | null> {
  const row = await db.sentDocument.findUnique({
    where: { id: documentId },
    select: { applicationId: true, fileName: true, sizeBytes: true, content: true },
  });
  if (!row || row.applicationId !== applicationId) return null;
  return { fileName: row.fileName, sizeBytes: row.sizeBytes, content: row.content };
}
