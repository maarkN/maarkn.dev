"use server";

import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db, dbConfigured } from "@/lib/db";
import { getAdminLabels } from "@/lib/admin/request";
import { counted, fill } from "@/lib/admin/text";
import { revalidateProjectPages } from "@/lib/project-revalidation";
import { safeDbError } from "@/lib/safe-error";
import type { ActionResult } from "./action-result";

/**
 * The gallery of a project (spec admin-portfolio-editor, "Galeria"): the
 * images the page shows, in order, with a caption per language. The files go
 * up through `/api/admin/upload`, which refuses what is not an accepted image
 * or passes 8 MB, one by one, so a refused file does not stop the others; these
 * actions only keep what the upload returned. `/uploads` is public and cached
 * forever: nothing with personal data goes there (AGENTS.md).
 */

/** What `/api/admin/upload` returns, and nothing else: a path this site serves. */
const UPLOAD_PATH = /^\/uploads\/[0-9a-f-]{36}\.(?:png|jpe?g|webp|gif|avif)$/;
const MAX_IMAGES = 30;
const MAX_CAPTION = 280;

async function requireAdmin() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login"); // A2 — out of try/catch
}

/** Adds the uploaded images at the end of the gallery, in the order they were chosen. */
export async function addProjectImages(projectId: string, paths: string[]): Promise<ActionResult<{ added: number }>> {
  await requireAdmin();
  const { gallery: words, projectEditor, common } = await getAdminLabels();
  if (!dbConfigured) return { ok: false, message: common.noDatabase };
  const clean = (Array.isArray(paths) ? paths : []).filter((path) => typeof path === "string" && UPLOAD_PATH.test(path));
  if (clean.length === 0) return { ok: false, message: words.errors.path };

  try {
    const project = await db.project.findUnique({ where: { id: projectId }, select: { slug: true } });
    if (!project) return { ok: false, message: projectEditor.notFound };
    const images = await db.projectImage.findMany({ where: { projectId }, select: { position: true } });
    if (images.length + clean.length > MAX_IMAGES) return { ok: false, message: words.full };
    const last = images.reduce((max, image) => Math.max(max, image.position), 0);
    await db.$transaction(
      clean.map((path, index) => db.projectImage.create({ data: { projectId, path, position: last + index + 1 } })),
    );
    revalidateProjectPages([project.slug]);
    return { ok: true, data: { added: clean.length }, message: counted(words.added, clean.length) };
  } catch (err) {
    console.error("[admin] add project images failed", safeDbError(err));
    return { ok: false, message: words.failed };
  }
}

/**
 * Moves an image one place. Positions are unique per project and start at 1:
 * the gallery is numbered again, through a free range, in one transaction.
 */
export async function moveProjectImage(imageId: string, direction: "up" | "down"): Promise<ActionResult> {
  await requireAdmin();
  const { gallery: words, common } = await getAdminLabels();
  if (!dbConfigured) return { ok: false, message: common.noDatabase };

  try {
    const image = await db.projectImage.findUnique({
      where: { id: imageId },
      select: { projectId: true, project: { select: { slug: true } } },
    });
    if (!image) return { ok: false, message: words.failed };
    const images = await db.projectImage.findMany({
      where: { projectId: image.projectId },
      orderBy: { position: "asc" },
      select: { id: true },
    });
    const order = images.map((row) => row.id);
    const index = order.indexOf(imageId);
    const target = direction === "up" ? index - 1 : index + 1;
    if (target < 0 || target >= order.length) return { ok: true, message: words.moved };
    [order[index], order[target]] = [order[target], order[index]];
    const offset = order.length + 1000;
    await db.$transaction([
      ...order.map((id, position) => db.projectImage.update({ where: { id }, data: { position: offset + position + 1 } })),
      ...order.map((id, position) => db.projectImage.update({ where: { id }, data: { position: position + 1 } })),
    ]);
    revalidateProjectPages([image.project.slug]);
    return { ok: true, message: words.moved };
  } catch (err) {
    console.error("[admin] move project image failed", safeDbError(err));
    return { ok: false, message: words.failed };
  }
}

/** The two captions of an image; a blank one is no caption (the site shows the other language's). */
export async function saveImageCaptions(imageId: string, formData: FormData): Promise<ActionResult> {
  await requireAdmin();
  const { gallery: words, common } = await getAdminLabels();
  if (!dbConfigured) return { ok: false, message: common.noDatabase };
  const read = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" ? value.trim() : "";
  };
  const captionPt = read("captionPt");
  const captionEn = read("captionEn");
  const fieldErrors: Record<string, string> = {};
  if (captionPt.length > MAX_CAPTION) fieldErrors.captionPt = words.errors.caption;
  if (captionEn.length > MAX_CAPTION) fieldErrors.captionEn = words.errors.caption;
  if (Object.keys(fieldErrors).length > 0) return { ok: false, message: common.checkFields, fieldErrors };

  try {
    const image = await db.projectImage.update({
      where: { id: imageId },
      data: { captionPt: captionPt || null, captionEn: captionEn || null },
      select: { position: true, projectId: true, project: { select: { slug: true } } },
    });
    revalidateProjectPages([image.project.slug]);
    return { ok: true, message: fill(words.captionSaved, { n: image.position }) };
  } catch (err) {
    console.error("[admin] save image captions failed", safeDbError(err));
    return { ok: false, message: words.failed };
  }
}

/**
 * Takes an image out of the gallery; the ones after it move up a place. The
 * file stays in `/uploads`, shown nowhere. `typed` is the name the window
 * asked for (AGENTS.md §6). The project's `updatedAt` takes the time: the
 * sitemap dates the page by its row and its images, and a removed image
 * leaves no row of its own.
 */
export async function removeProjectImage(imageId: string, typed: string): Promise<ActionResult> {
  await requireAdmin();
  const { gallery: words, common } = await getAdminLabels();
  if (!dbConfigured) return { ok: false, message: common.noDatabase };

  try {
    const image = await db.projectImage.findUnique({
      where: { id: imageId },
      select: { position: true, projectId: true, project: { select: { slug: true } } },
    });
    if (!image) return { ok: false, message: words.failed };
    if (typeof typed !== "string" || typed.trim() !== fill(words.image, { n: image.position })) {
      return { ok: false, message: words.failed };
    }
    const after = await db.projectImage.findMany({
      where: { projectId: image.projectId, position: { gt: image.position } },
      orderBy: { position: "asc" },
      select: { id: true, position: true },
    });
    await db.$transaction([
      db.projectImage.delete({ where: { id: imageId } }),
      ...after.map((row) => db.projectImage.update({ where: { id: row.id }, data: { position: row.position - 1 } })),
      db.project.update({ where: { id: image.projectId }, data: { updatedAt: new Date() } }),
    ]);
    revalidateProjectPages([image.project.slug]);
    return { ok: true, message: words.remove.done };
  } catch (err) {
    console.error("[admin] remove project image failed", safeDbError(err));
    return { ok: false, message: words.failed };
  }
}
