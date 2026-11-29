"use client";

/**
 * Undoing the last publication of a project by draft (ADR 0005), on the
 * project's edit page. The page renders it only when `undoablePublication`
 * (`@/lib/project-drafts`) says there is one: with nothing to undo there is
 * nothing here. The review screen of `rebrand-11-admin-screens` takes it over.
 *
 * The confirmation says what undoing costs. The fields edited after the
 * publication lose that edit, and they travel with the call, so an edit saved
 * after this screen was drawn is refused instead of lost. A publication that
 * created the project, whose project then gained images, a cover, a case
 * position or a career link, is not offered: removing the project would take
 * them along.
 */

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Undo2 } from "lucide-react";
import { toast } from "sonner";
import { undoProjectPublication } from "@/app/_actions/project-drafts";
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

/** `PublicationSummary`, with the instant already written by `formatDateTime` (A5). */
export type UndoablePublicationView = {
  publishedBy: string;
  publishedAt: string;
  created: boolean;
  editedAfter: string[];
  addedAfter: string[];
};

export function UndoPublication({
  projectId,
  publication,
}: {
  projectId: string;
  publication: UndoablePublicationView;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const { created, editedAfter, addedAfter } = publication;
  const costly = created || editedAfter.length > 0;

  function undo() {
    startTransition(async () => {
      const res = await undoProjectPublication(projectId, editedAfter);
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      setOpen(false);
      toast.success(res.message ?? "Publicação desfeita.");
      if (res.data?.removed) router.push("/admin/projects");
      else router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Última publicação por rascunho</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p>
          Publicada por {publication.publishedBy} em {publication.publishedAt}
          {created ? ", criando o projeto" : ""}.
        </p>
        {addedAfter.length > 0 ? (
          <p className="text-muted-foreground">
            Não dá para desfazer aqui: depois da publicação o projeto ganhou {addedAfter.join(", ")}, que
            sairiam junto com ele. Para tirar o projeto do site mesmo assim, exclua-o na lista de projetos.
          </p>
        ) : (
          <AlertDialog open={open} onOpenChange={setOpen}>
            <AlertDialogTrigger asChild>
              <Button variant="outline" size="sm">
                <Undo2 className="size-4" />
                [ desfazer publicação ]
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Desfazer a publicação</AlertDialogTitle>
                <AlertDialogDescription>
                  {created
                    ? "O projeto sai do site, que volta a não tê-lo."
                    : "Os campos que a publicação mudou voltam ao que eram antes dela."}{" "}
                  A publicação fica no histórico, com quem a desfez.
                </AlertDialogDescription>
              </AlertDialogHeader>
              {editedAfter.length > 0 ? (
                <p className="text-sm">
                  Editados depois da publicação, perdem essa edição:{" "}
                  <strong>{editedAfter.join(", ")}</strong>.
                </p>
              ) : null}
              <AlertDialogFooter>
                <AlertDialogCancel disabled={isPending}>[ cancelar ]</AlertDialogCancel>
                <AlertDialogAction
                  variant={costly ? "destructive" : "default"}
                  disabled={isPending}
                  onClick={(event) => {
                    // AlertDialogAction closes the dialog on click; hold it open
                    // so the pending state and a refusal stay visible.
                    event.preventDefault();
                    undo();
                  }}
                >
                  {isPending ? "[ desfazendo… ]" : "[ desfazer ]"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </CardContent>
    </Card>
  );
}
