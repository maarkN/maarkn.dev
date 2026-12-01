"use client";

/**
 * Undoing the last publication of a project by draft (ADR 0005), on the
 * project's edit page and on the review of its drafts. The page renders it
 * only when `undoablePublication` (`@/lib/project-drafts`) says there is one:
 * with nothing to undo there is nothing here. Its words are the screen's
 * (`admin.drafts.undo`); the field names are the keys the library gives.
 *
 * The confirmation says which publication it undoes and what undoing costs.
 * The publication travels with the call, so one published after this screen
 * was drawn is not undone in its place. The fields edited after the
 * publication lose that edit, and they travel with the call too, so an edit
 * saved after this screen was drawn is refused instead of lost. A refusal
 * draws the page again: the dialog then names what changed, and a publication
 * that is no longer the last one leaves with its card (the page keys the
 * control by the publication).
 *
 * Undoing a publication that created the project deletes it, so that
 * confirmation has a delete's brake (AGENTS.md §6, A11): the project's exact
 * name typed, as `ConfirmDelete` asks it. A publication that created the
 * project, whose project then gained images, a cover, a case position or a
 * career link, is not offered: removing the project would take them along.
 */

import { useRouter } from "next/navigation";
import type { AdminDictionary } from "@/i18n/config";
import { fill } from "@/lib/admin/text";
import { useState, useTransition } from "react";
import { Undo2 } from "lucide-react";
import type { ActionResult } from "@/app/_actions/action-result";
import { undoProjectPublication } from "@/app/_actions/project-drafts";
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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** `PublicationSummary`, with the instant already written by `formatDateTime` (A5). */
export type UndoablePublicationView = {
  /** The publication shown, and the only one this control undoes. */
  id: string;
  publishedBy: string;
  publishedAt: string;
  created: boolean;
  /** The fields it changed; empty when it created the project. */
  fields: string[];
  editedAfter: string[];
  addedAfter: string[];
};

type Undone = ActionResult<{ slug: string; removed: boolean }>;

export function UndoPublication({
  project,
  publication,
  words,
}: {
  /** The name is what has to be typed when undoing deletes the project. */
  project: { id: string; name: string; slug: string };
  publication: UndoablePublicationView;
  words: AdminDictionary["drafts"]["undo"];
}) {
  const router = useRouter();
  const notify = useNotify();
  const common = useCommonLabels();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [isPending, startTransition] = useTransition();
  const { created, fields, editedAfter, addedAfter } = publication;
  const costly = created || editedAfter.length > 0;
  // Undoing a creation deletes the project: the brake of a delete (§6).
  const confirmed = !created || typed.trim() === project.name.trim();
  const inputId = `confirm-undo-${project.id}`;
  const [before, after] = common.confirm.type.split("{name}");

  function undo() {
    startTransition(async () => {
      const res = await undoProjectPublication(project.id, publication.id, editedAfter).catch(
        (): Undone => ({ ok: false, message: common.failed }),
      );
      if (!res.ok) {
        notify.error(res.message);
        // A refusal means this screen is behind the database (an edit, another
        // publication, an undo in another tab): draw it again, so the next
        // confirmation is about what is there now.
        router.refresh();
        return;
      }
      setOpen(false);
      notify.success(res.message ?? words.done);
      if (res.data?.removed) router.push("/admin/projects");
      else router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{words.title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p>
          {fill(words.summary, { who: publication.publishedBy, when: publication.publishedAt })}
          {created ? ` ${words.created}` : ""}
          {fields.length > 0 ? ` ${fill(words.changed, { fields: fields.join(", ") })}` : null}
        </p>
        {addedAfter.length > 0 ? (
          <p>
            {/* What the project gained is the library's, in Portuguese. */}
            {fill(words.blocked, { what: addedAfter.join(", ") })}
          </p>
        ) : (
          <AlertDialog
            open={open}
            onOpenChange={(next) => {
              setOpen(next);
              if (!next) setTyped("");
            }}
          >
            <AlertDialogTrigger asChild>
              <Button variant="outline" size="sm">
                <Undo2 aria-hidden="true" />
                {words.trigger}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{words.dialogTitle}</AlertDialogTitle>
                <AlertDialogDescription>
                  {fill(words.summary, { who: publication.publishedBy, when: publication.publishedAt })}{" "}
                  {fields.length > 0 ? `${fill(words.changed, { fields: fields.join(", ") })} ` : ""}
                  {created ? words.remove : words.restore} {words.kept}
                </AlertDialogDescription>
              </AlertDialogHeader>
              {created ? (
                <div className="space-y-2">
                  <Label htmlFor={inputId} className="block">
                    {before}
                    <strong className="font-semibold break-all">{project.name}</strong>
                    {after}
                  </Label>
                  <Input
                    id={inputId}
                    value={typed}
                    onChange={(event) => setTyped(event.target.value)}
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    disabled={isPending}
                  />
                </div>
              ) : null}
              {editedAfter.length > 0 ? (
                <p className="text-sm">
                  <strong>{fill(words.lose, { fields: editedAfter.join(", ") })}</strong>
                </p>
              ) : null}
              <AlertDialogFooter>
                <AlertDialogCancel disabled={isPending}>{common.cancel}</AlertDialogCancel>
                <AlertDialogAction
                  variant={costly ? "destructive" : "default"}
                  disabled={!confirmed || isPending}
                  onClick={(event) => {
                    // AlertDialogAction closes the dialog on click; hold it open
                    // so the pending state and a refusal stay visible.
                    event.preventDefault();
                    undo();
                  }}
                >
                  <Undo2 aria-hidden="true" />
                  {isPending ? words.pending : created ? words.confirmRemove : words.confirm}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </CardContent>
    </Card>
  );
}
