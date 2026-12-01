/**
 * Documento enviado: o PDF exato que o recrutador recebeu (ADR 0002).
 *
 * Este módulo é puro — sem Prisma em runtime, sem `node:crypto`, sem
 * `server-only` — para que a regra do arquivo tenha teste unitário e possa ser
 * lida por qualquer camada: a tool do MCP, a rota que serve o arquivo e a tela
 * de anexar da `rebrand-11-admin-screens`. O hash e a gravação moram em
 * `sent-documents-store.ts`.
 *
 * A mesma regra está no banco (CHECK `SentDocument_file` da migração
 * `sent_documents`). Aqui ela vem primeiro, com a explicação em pt-BR; lá ela
 * segura quem escrever sem passar por aqui.
 */

/**
 * 3 MB, contados em MiB: 3.145.728 bytes. Marco fixou o limite em 2026-11-29.
 * O banco não é lugar para anexo grande (ADR 0002, Consequences). O CHECK
 * `SentDocument_file` da migração `sent_documents` tem o mesmo número.
 */
export const SENT_DOCUMENT_MAX_BYTES = 3 * 1024 * 1024;

/** Rótulo do limite nas mensagens. */
export const SENT_DOCUMENT_LIMIT_LABEL = "3 MB";

/**
 * O maior documento em base64, como `attach_sent_document` o recebe: 4
 * caracteres a cada 3 bytes, 4.194.304 no total. É o que o corpo de `/api/mcp`
 * precisa deixar entrar (`src/lib/mcp/body-limit.ts`).
 */
export const SENT_DOCUMENT_MAX_BASE64_CHARS = Math.ceil(SENT_DOCUMENT_MAX_BYTES / 3) * 4;

/**
 * Teto de documentos enviados por candidatura, currículo e carta somados.
 * Proposto em 2026-11-29 e aprovado por Marco em 2026-11-30 (design.md). Um
 * documento enviado não se apaga, então nada além do rate limit do MCP
 * limitaria o que um agente anexa; e, pelo mesmo motivo, uma vaga ocupada não
 * volta, então o teto fica bem acima do uso real (dois a quatro numa
 * candidatura longa). 10 de 3 MB são 30 MB por candidatura no banco. O gatilho
 * `SentDocument_cap` da migração `sent_documents` tem o mesmo número.
 */
export const SENT_DOCUMENT_MAX_PER_APPLICATION = 10;

/** Por que o arquivo não entrou: o teto. `application` é como a frase começa. */
export function sentDocumentCapMessage(application = "Esta candidatura"): string {
  return (
    `${application} já tem ${SENT_DOCUMENT_MAX_PER_APPLICATION} documentos enviados, o teto por candidatura ` +
    "(currículo e carta somados). Nada foi gravado. Documento enviado não se apaga, então a vaga não volta: " +
    "anexar mais exige subir o teto, decisão de Marco."
  );
}

/** O único tipo aceito e o único servido. */
export const SENT_DOCUMENT_MIME = "application/pdf";

/** Os tipos do enum `SentDocumentKind`, na ordem do dossiê. */
export const SENT_DOCUMENT_KINDS = ["cv", "cover_letter"] as const;
export type SentDocumentKindValue = (typeof SENT_DOCUMENT_KINDS)[number];

/** `%PDF-`: os cinco primeiros bytes de todo PDF. */
const PDF_SIGNATURE = [0x25, 0x50, 0x44, 0x46, 0x2d] as const;

/** Teto do nome guardado, `.pdf` incluído. */
const MAX_FILE_NAME = 120;

export type SentPdfRefusal = {
  ok: false;
  reason: "empty" | "too_large" | "not_pdf" | "bad_name";
  message: string;
};

export type SentPdfCheck = { ok: true; fileName: string; sizeBytes: number } | SentPdfRefusal;

/** Os bytes começam por `%PDF-`? */
export function hasPdfSignature(bytes: Uint8Array): boolean {
  return PDF_SIGNATURE.every((byte, index) => bytes[index] === byte);
}

/** `3145729` -> `3.145.729`, sem depender do locale de quem roda. */
function groupDigits(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/**
 * Mensagem do limite, com o tamanho de quem passou dele. Os bytes vão junto
 * porque, na borda, "3,0 MB" sozinho parece caber no limite de 3 MB.
 */
export function tooLargeMessage(sizeBytes: number): string {
  const mb = (sizeBytes / (1024 * 1024)).toFixed(1).replace(".", ",");
  return (
    `O arquivo tem ${mb} MB (${groupDigits(sizeBytes)} bytes); o limite de um documento enviado é ` +
    `${SENT_DOCUMENT_LIMIT_LABEL} (${groupDigits(SENT_DOCUMENT_MAX_BYTES)} bytes). Nada foi gravado.`
  );
}

/**
 * O tamanho de quem passou do limite e o limite, para a frase do dossiê
 * ("O arquivo tem {size} e o limite é {limit}"), com os números no formato da
 * tela. Em MB com uma casa, enquanto a casa mostra que passou; perto da borda,
 * onde 3 MiB e um byte arredondam para "3 MB", os dois em bytes.
 */
export function tooLargeSizes(sizeBytes: number, formatNumber: (value: number) => string): { size: string; limit: string } {
  const mib = 1024 * 1024;
  const mb = Math.round((sizeBytes / mib) * 10) / 10;
  if (mb * mib > SENT_DOCUMENT_MAX_BYTES) return { size: `${formatNumber(mb)} MB`, limit: SENT_DOCUMENT_LIMIT_LABEL };
  return { size: `${formatNumber(sizeBytes)} bytes`, limit: `${formatNumber(SENT_DOCUMENT_MAX_BYTES)} bytes` };
}

/** "1 documento enviado", "2 documentos enviados". */
export function sentDocumentCount(count: number): string {
  return count === 1 ? "1 documento enviado" : `${count} documentos enviados`;
}

/**
 * O nome que fica guardado e que vai no `Content-Disposition`: só o último
 * segmento de um caminho, sem caractere de controle nem os que um sistema de
 * arquivos ou um cabeçalho HTTP recusam, com espaços colapsados e no máximo
 * 120 caracteres. Devolve `null` quando não sobra nome antes do `.pdf`, ou
 * quando a extensão não é `.pdf`.
 */
export function safePdfFileName(raw: string): string | null {
  const base = raw.normalize("NFC").split(/[\\/]/).pop() ?? "";
  const cleaned = base
    // Controle (C0, DEL, C1) e os reservados de Windows e de cabeçalho.
    .replace(/[\u0000-\u001f\u007f-\u009f"*:<>?|;]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const match = /^(.*?)\s*\.pdf$/i.exec(cleaned);
  if (!match) return null;
  const stem = match[1].replace(/^[.\s]+/, "").trim();
  if (!stem) return null;
  return `${stem.slice(0, MAX_FILE_NAME - 4).trimEnd()}.pdf`;
}

/**
 * Aceita só PDF: o nome termina em `.pdf` E os bytes começam pela assinatura
 * `%PDF-`. A extensão sozinha não prova nada — uma imagem renomeada passa por
 * ela —, e a assinatura sozinha deixaria guardar um PDF com nome de outra coisa.
 */
export function checkSentPdf(input: { fileName: string; bytes: Uint8Array }): SentPdfCheck {
  const { bytes } = input;
  if (bytes.byteLength === 0) {
    return { ok: false, reason: "empty", message: "O arquivo está vazio. Nada foi gravado." };
  }
  if (bytes.byteLength > SENT_DOCUMENT_MAX_BYTES) {
    return { ok: false, reason: "too_large", message: tooLargeMessage(bytes.byteLength) };
  }
  const fileName = safePdfFileName(input.fileName);
  if (!fileName) {
    return {
      ok: false,
      reason: "bad_name",
      message:
        "O nome do arquivo precisa terminar em .pdf e ter algo antes da extensão (ex.: 'curriculo-acme.pdf'). Nada foi gravado.",
    };
  }
  if (!hasPdfSignature(bytes)) {
    return {
      ok: false,
      reason: "not_pdf",
      message:
        "O conteúdo não é um PDF: o arquivo não começa pela assinatura '%PDF-', mesmo com a extensão .pdf. Só PDF é aceito. Nada foi gravado.",
    };
  }
  return { ok: true, fileName, sizeBytes: bytes.byteLength };
}

/**
 * Onde o backoffice abre o arquivo. Fica sob `/admin`, que exige sessão, e não
 * termina em `.pdf` de propósito: uma CDN que guarda por extensão não o
 * reconhece como arquivo estático.
 */
export function sentDocumentPath(applicationId: string, documentId: string): string {
  return `/admin/applications/${encodeURIComponent(applicationId)}/sent-documents/${encodeURIComponent(documentId)}`;
}

/**
 * `Content-Disposition` de um nome já saneado: `filename` em ASCII para
 * cliente antigo e `filename*` (RFC 6266/5987) com o nome inteiro em UTF-8.
 */
export function pdfContentDisposition(fileName: string): string {
  const ascii =
    fileName
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\x20-\x7e]/g, "_")
      .replace(/["\\]/g, "_") || "documento.pdf";
  const encoded = encodeURIComponent(fileName).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `inline; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

/** O mínimo que marca o documento atual de cada tipo. */
type Versioned = { kind: string; sentAt: Date; createdAt: Date };

/**
 * Do mais recente ao mais antigo, dentro de cada tipo, na ordem de
 * `SENT_DOCUMENT_KINDS`; `current` marca o mais recente de cada tipo. Os
 * anteriores continuam na lista: o histórico não some.
 */
export function orderSentDocuments<T extends Versioned>(docs: readonly T[]): (T & { current: boolean })[] {
  const rank = (kind: string) => {
    const index = (SENT_DOCUMENT_KINDS as readonly string[]).indexOf(kind);
    return index < 0 ? SENT_DOCUMENT_KINDS.length : index;
  };
  const sorted = [...docs].sort(
    (a, b) =>
      rank(a.kind) - rank(b.kind) ||
      b.sentAt.getTime() - a.sentAt.getTime() ||
      b.createdAt.getTime() - a.createdAt.getTime(),
  );
  const seen = new Set<string>();
  return sorted.map((doc) => {
    const current = !seen.has(doc.kind);
    seen.add(doc.kind);
    return { ...doc, current };
  });
}
