#!/usr/bin/env node
/**
 * A galeria de um projeto para os casos `--projects-db` de
 * scripts/e2e-site.mjs — montar e DESMONTAR.
 *
 * A semente não tem imagem nenhuma: sem banco, nenhum detalhe tem galeria, e
 * "a galeria abre ampliada" (docs/design/verificacoes.md, 18) não teria o que
 * abrir. Este script dá três imagens a um projeto que já está no banco
 * (`pnpm db:sync-projects` cria os da semente), com os três casos de legenda:
 * nos dois idiomas, só em português e nenhuma. As imagens são os ícones de
 * public/favicon, que existem em qualquer clone.
 *
 *   DATABASE_URL=… node scripts/e2e-projects-fixtures.mjs up [slug]    # remote-harness
 *   …o site servido com esse banco, e: node scripts/e2e-site.mjs --projects-db
 *   DATABASE_URL=… node scripts/e2e-projects-fixtures.mjs down
 *
 * `up` é idempotente (upsert por id) e usa posições a partir de 101, longe das
 * de uma galeria de verdade; `down` remove só as linhas que o `up` criou.
 *
 * DEV APENAS: recusa qualquer `DATABASE_URL` que não aponte para localhost.
 */
import { PrismaClient } from "@prisma/client";

const [MODE, SLUG = "remote-harness"] = process.argv.slice(2);
if (!["up", "down"].includes(MODE)) {
  console.error("uso: node scripts/e2e-projects-fixtures.mjs up|down [slug]");
  process.exit(2);
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL não definida");
  process.exit(2);
}
const host = new URL(url).hostname;
if (!["localhost", "127.0.0.1", "::1"].includes(host)) {
  console.error(`recusado: DATABASE_URL aponta para ${host}, e estas fixtures são só de desenvolvimento.`);
  process.exit(2);
}

/** Os ids são fixos: é por eles que o `down` acha o que remover. */
const GALLERY = [
  {
    id: "e2egallery00000000000001",
    position: 101,
    path: "/favicon/android-chrome-512x512.png",
    captionEn: "The mark, large",
    captionPt: "A marca, grande",
  },
  {
    id: "e2egallery00000000000002",
    position: 102,
    path: "/favicon/apple-touch-icon.png",
    captionEn: null,
    captionPt: "Só em português",
  },
  {
    id: "e2egallery00000000000003",
    position: 103,
    path: "/favicon/android-chrome-192x192.png",
    captionEn: null,
    captionPt: null,
  },
];

const db = new PrismaClient();
try {
  if (MODE === "up") {
    const project = await db.project.findUnique({ where: { slug: SLUG }, select: { id: true } });
    if (!project) throw new Error(`não há projeto "${SLUG}" no banco; rode pnpm db:sync-projects`);
    for (const { id, ...image } of GALLERY) {
      await db.projectImage.upsert({
        where: { id },
        create: { id, projectId: project.id, ...image },
        update: { projectId: project.id, ...image },
      });
    }
    console.log(`${GALLERY.length} imagens em ${SLUG}`);
  } else {
    const { count } = await db.projectImage.deleteMany({ where: { id: { in: GALLERY.map((image) => image.id) } } });
    console.log(`${count} imagens removidas`);
  }
} finally {
  await db.$disconnect();
}
