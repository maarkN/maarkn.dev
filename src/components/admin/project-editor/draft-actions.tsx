"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Trash2, Upload } from "lucide-react";
import type { ActionResult } from "@/app/_actions/action-result";
import type { AdminDictionary } from "@/i18n/config";
import { useCommonLabels } from "@/components/admin/admin-locale";
import { useNotify } from "@/components/admin/notify";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

type Words = AdminDictionary["drafts"];
type Published = ActionResult<{ publicationId: string; projectId: string; path: string }>;

/**
 * Publish or discard the revision on screen (ADR 0005). Both send the
 * revision that was drawn: when the draft or the project changed since, the
 * server refuses, the notice says so and the page is drawn again with the
 * comparison of now. After publishing, the notice brings the address and the
 * way to undo.
 */
export function DraftActions({
  slug,
  revision,
  canPublish,
  words,
  actions,
}: {
  slug: string;
  revision: string;
  canPublish: boolean;
  words: Words;
  actions: {
    publish: (slug: string, revision: string) => Promise<Published>;
    discard: (slug: string, revision: string) => Promise<ActionResult>;
    undo: (projectId: string, publicationId: string, overwrite: readonly string[]) => Promise<ActionResult<{ slug: string; removed: boolean }>>;
  };
}) {
  const router = useRouter();
  const notify = useNotify();
  const common = useCommonLabels();
  const [isPending, startTransition] = useTransition();
  const [discarding, setDiscarding] = useState(false);

  function publish() {
    startTransition(async () => {
      const result = await actions.publish(slug, revision).catch((): Published => ({ ok: false, message: common.failed }));
      router.refresh();
      if (!result.ok) {
        notify.error(result.message);
        return;
      }
      const published = result.data;
      notify.success(result.message ?? words.published, {
        action: published
          ? {
              label: common.undo,
              onClick: () =>
                startTransition(async () => {
                  const undone = await actions
                    .undo(published.projectId, published.publicationId, [])
                    .catch((): ActionResult<{ slug: string; removed: boolean }> => ({ ok: false, message: common.failed }));
                  if (undone.ok) notify.success(undone.message ?? words.undo.done);
                  else notify.error(undone.message);
                  if (undone.ok && undone.data?.removed) router.push("/admin/projects");
                  else router.refresh();
                }),
            }
          : undefined,
      });
    });
  }

  function discard() {
    startTransition(async () => {
      const result = await actions.discard(slug, revision).catch((): ActionResult => ({ ok: false, message: common.failed }));
      setDiscarding(false);
      router.refresh();
      if (result.ok) notify.success(result.message ?? words.discard.done);
      else notify.error(result.message);
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2" data-draft-actions="">
      <Button type="button" onClick={publish} disabled={!canPublish || isPending}>
        <Upload aria-hidden="true" />
        {isPending ? words.publishing : words.publish}
      </Button>
      <AlertDialog open={discarding} onOpenChange={setDiscarding}>
        <AlertDialogTrigger asChild>
          <Button type="button" variant="destructive" disabled={isPending}>
            <Trash2 aria-hidden="true" />
            {words.discard.trigger}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{words.discard.title}</AlertDialogTitle>
            <AlertDialogDescription>{words.discard.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel autoFocus>{common.cancel}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isPending}
              onClick={(event) => {
                event.preventDefault();
                discard();
              }}
            >
              {words.discard.confirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
