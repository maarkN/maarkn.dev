"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { ArrowDown, ArrowUp, ImagePlus } from "lucide-react";
import type { ActionResult } from "@/app/_actions/action-result";
import type { AdminDictionary } from "@/i18n/config";
import { counted, fill } from "@/lib/admin/text";
import { useCommonLabels } from "@/components/admin/admin-locale";
import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { FieldHelp } from "@/components/admin/field-output";
import { FormField } from "@/components/admin/form-dialog";
import { submitKeepingValues } from "@/components/admin/form-submit";
import { useNotify } from "@/components/admin/notify";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Words = AdminDictionary["gallery"];

export type GalleryImage = { id: string; path: string; position: number; captionPt: string | null; captionEn: string | null };

export type GalleryActions = {
  add: (projectId: string, paths: string[]) => Promise<ActionResult<{ added: number }>>;
  move: (imageId: string, direction: "up" | "down") => Promise<ActionResult>;
  captions: (imageId: string, data: FormData) => Promise<ActionResult>;
  remove: (imageId: string, typed: string) => Promise<ActionResult>;
};

/** The upload route's limits, checked before a file travels. */
const MAX_BYTES = 8 * 1024 * 1024;
const ACCEPTED = /\.(?:png|jpe?g|webp|gif|avif)$/i;

type Upload = { url: string } | { refused: string; reason: keyof Words["reasons"] };

/** One file to `/api/admin/upload`: its path, or why it was refused. */
async function upload(file: File): Promise<Upload> {
  if (!ACCEPTED.test(file.name)) return { refused: file.name, reason: "bad_type" };
  if (file.size > MAX_BYTES) return { refused: file.name, reason: "file_too_large" };
  try {
    const body = new FormData();
    body.append("file", file);
    const res = await fetch("/api/admin/upload", { method: "POST", body });
    const json = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
    if (res.ok && json.url) return { url: json.url };
    const reason = json.error === "file_too_large" || json.error === "bad_type" ? json.error : "failed";
    return { refused: file.name, reason };
  } catch {
    return { refused: file.name, reason: "failed" };
  }
}

/**
 * The gallery of a project (spec admin-portfolio-editor): send several images
 * at once, each checked on its own, so one refused (not an accepted image, or
 * over 8 MB) says why and the others still go in; put them in order; caption
 * each in both languages; remove one, by its name typed (AGENTS.md §6).
 */
export function GalleryEditor({
  projectId,
  images,
  words,
  actions,
}: {
  projectId: string | null;
  images: GalleryImage[];
  words: Words;
  actions: GalleryActions;
}) {
  const router = useRouter();
  const notify = useNotify();
  const common = useCommonLabels();
  const [isPending, startTransition] = useTransition();
  const [sending, setSending] = useState(0);
  const [refusals, setRefusals] = useState<string[]>([]);
  const input = useRef<HTMLInputElement>(null);

  if (!projectId) return <p className="text-sm text-muted-foreground">{words.newProject}</p>;

  function send(files: FileList | null) {
    const chosen = [...(files ?? [])];
    if (chosen.length === 0) return;
    setSending(chosen.length);
    setRefusals([]);
    startTransition(async () => {
      const results = await Promise.all(chosen.map(upload));
      const paths = results.flatMap((result) => ("url" in result ? [result.url] : []));
      const refused = results.flatMap((result) =>
        "refused" in result ? [fill(words.refused, { name: result.refused, reason: words.reasons[result.reason] })] : [],
      );
      setRefusals(refused);
      setSending(0);
      if (input.current) input.current.value = "";
      if (paths.length > 0) {
        const added = await actions.add(projectId!, paths).catch((): ActionResult<{ added: number }> => ({ ok: false, message: common.failed }));
        if (added.ok) notify.success(added.message ?? counted(words.added, paths.length));
        else notify.error(added.message);
        router.refresh();
      }
      if (refused.length > 0) notify.error(refused.join(" "));
    });
  }

  function run(call: () => Promise<ActionResult>) {
    startTransition(async () => {
      const result = await call().catch((): ActionResult => ({ ok: false, message: common.failed }));
      if (!result.ok) notify.error(result.message);
      else if (result.message) notify.success(result.message);
      router.refresh();
    });
  }

  return (
    <div className="space-y-5" data-gallery="">
      <div className="space-y-2">
        <Label htmlFor="gallery-upload">{words.upload}</Label>
        <Input
          ref={input}
          id="gallery-upload"
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
          disabled={isPending}
          aria-describedby="gallery-upload-help gallery-upload-status"
          onChange={(event) => send(event.currentTarget.files)}
          className="w-full"
        />
        <FieldHelp id="gallery-upload-help">{words.uploadHelp}</FieldHelp>
        <div id="gallery-upload-status" aria-live="polite" className="space-y-1 text-sm">
          {sending > 0 && (
            <p>
              <ImagePlus aria-hidden="true" className="mr-1 inline size-4" />
              {fill(words.sending, { count: sending })}
            </p>
          )}
          {refusals.map((line) => (
            <p key={line} data-refused="">
              {line}
            </p>
          ))}
        </div>
      </div>

      {images.length === 0 ? (
        <p className="text-sm text-muted-foreground">{words.empty}</p>
      ) : (
        <ol className="space-y-4">
          {images.map((image, index) => {
            const name = fill(words.image, { n: image.position });
            return (
              <li key={image.id} className="grid gap-4 border-b border-border pb-4 sm:grid-cols-[10rem_1fr]" data-gallery-image={image.position}>
                <div className="space-y-2">
                  {/* Uploads are served by a route of this site; next/image would need it as a remote pattern. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={image.path} alt={fill(words.alt, { n: image.position })} className="aspect-video w-full border border-border object-cover" />
                  <div className="flex items-center gap-1">
                    <span className="mr-auto font-label text-xs">{name}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={index === 0 || isPending}
                      aria-label={fill(words.up, { n: image.position })}
                      title={fill(words.up, { n: image.position })}
                      onClick={() => run(() => actions.move(image.id, "up"))}
                    >
                      <ArrowUp aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={index === images.length - 1 || isPending}
                      aria-label={fill(words.down, { n: image.position })}
                      title={fill(words.down, { n: image.position })}
                      onClick={() => run(() => actions.move(image.id, "down"))}
                    >
                      <ArrowDown aria-hidden="true" />
                    </Button>
                    <ConfirmDelete
                      id={image.id}
                      name={name}
                      title={fill(words.remove.title, { n: image.position })}
                      lost={words.remove.lost}
                      confirmLabel={words.remove.confirm}
                      triggerLabel={fill(words.remove.trigger, { n: image.position })}
                      action={actions.remove}
                    />
                  </div>
                </div>
                <form
                  noValidate
                  onSubmit={(event) => submitKeepingValues(event, (data) => run(() => actions.captions(image.id, data)))}
                  className="grid gap-3 sm:grid-cols-2"
                >
                  <FormField
                    id={`caption-pt-${image.id}`}
                    name="captionPt"
                    label={words.captionPt}
                    defaultValue={image.captionPt ?? ""}
                    maxLength={280}
                    lang="pt-BR"
                  />
                  <FormField
                    id={`caption-en-${image.id}`}
                    name="captionEn"
                    label={words.captionEn}
                    defaultValue={image.captionEn ?? ""}
                    maxLength={280}
                    lang="en"
                  />
                  <div className="sm:col-span-2">
                    <Button type="submit" variant="outline" disabled={isPending}>
                      {fill(words.saveCaption, { n: image.position })}
                    </Button>
                  </div>
                </form>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
