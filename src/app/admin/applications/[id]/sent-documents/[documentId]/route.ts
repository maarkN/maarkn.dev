import { auth } from "@/lib/auth";
import { dbConfigured } from "@/lib/db";
import { safeDbError } from "@/lib/safe-error";
import { SENT_DOCUMENT_MIME, pdfContentDisposition } from "@/lib/sent-documents";
import { readSentDocumentFile } from "@/lib/sent-documents-store";

/**
 * O PDF de um documento enviado, para quem tem sessão no backoffice.
 *
 * É o único route handler sob `/admin` (`src/app/admin/AGENTS.md`, A16): um
 * arquivo não sai por Server Component. Não existe middleware protegendo
 * `/admin`, então a sessão é checada aqui, ANTES de qualquer leitura — sem
 * ela a resposta é igual exista o documento ou não.
 *
 * O arquivo nunca é público nem guardado por cache compartilhado
 * (`private, no-store`): é dado pessoal, e `/uploads`, o outro lugar de
 * arquivo do site, é público e guardado para sempre. O tipo é sempre
 * `application/pdf`, qualquer que seja o nome, e o nome vem saneado.
 */

export const runtime = "nodejs";
/** Lê sessão e banco a cada pedido: nunca pré-renderizada nem guardada. */
export const dynamic = "force-dynamic";

const NO_STORE = "private, no-store";

function text(status: number, body: string): Response {
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": NO_STORE,
    },
  });
}

export async function GET(
  _request: Request,
  ctx: RouteContext<"/admin/applications/[id]/sent-documents/[documentId]">,
): Promise<Response> {
  const session = await auth();
  if (!session?.user) return text(401, "Entre no backoffice para abrir este documento.");

  if (!dbConfigured) {
    return text(503, "DATABASE_URL não configurada: o documento fica indisponível até o Postgres subir.");
  }

  const { id, documentId } = await ctx.params;
  let file: Awaited<ReturnType<typeof readSentDocumentFile>>;
  try {
    file = await readSentDocumentFile(id, documentId);
  } catch (err) {
    console.error("[admin] read sent document failed", safeDbError(err));
    return text(500, "Não foi possível ler o documento.");
  }
  if (!file) return text(404, "Documento não encontrado nesta candidatura.");

  return new Response(Buffer.from(file.content), {
    status: 200,
    headers: {
      "Content-Type": SENT_DOCUMENT_MIME,
      "Content-Length": String(file.sizeBytes),
      "Content-Disposition": pdfContentDisposition(file.fileName),
      "Cache-Control": NO_STORE,
      "X-Content-Type-Options": "nosniff",
      // Outro site não embute o arquivo, nem com a sessão do navegador.
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
