"use client";

/**
 * "Tentar de novo" de um compromisso que não chegou ao Google. A entrevista já
 * está marcada no banco; o botão só repete o envio (ADR 0004). O estado volta
 * do servidor pelo `revalidatePath` da action, e o resultado é um aviso (A8).
 */

import { useTransition } from "react";
import { RefreshCw } from "lucide-react";
import type { ActionResult } from "@/app/_actions/action-result";
import { useNotify } from "@/components/admin/notify";
import { Button } from "@/components/ui/button";

export type CalendarRetryAction = (interviewId: string) => Promise<ActionResult>;

export function RetryCalendarButton({ id, action }: { id: string; action: CalendarRetryAction }) {
  const [isPending, startTransition] = useTransition();
  const notify = useNotify();
  return (
    <Button
      type="button"
      variant="outline"
      size="xs"
      disabled={isPending}
      onClick={() =>
        startTransition(async () => {
          const res = await action(id);
          if (res.ok) notify.success(res.message ?? "Compromisso em dia no Google.");
          else notify.error(res.message);
        })
      }
    >
      <RefreshCw className="size-4" />
      {isPending ? "[ tentando… ]" : "[ tentar de novo ]"}
    </Button>
  );
}
