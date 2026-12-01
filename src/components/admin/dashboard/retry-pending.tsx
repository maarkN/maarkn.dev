"use client";

/**
 * "Tentar de novo" of an appointment Google has not received, in "Precisa de
 * você hoje". The interview is saved; the button only repeats the send. The
 * list comes back from the server (`revalidatePath`), and the result is a
 * notice (A8) in the language of the screen.
 */

import { useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { retryCalendarPending } from "@/app/_actions/overview";
import { useCommonLabels } from "@/components/admin/admin-locale";
import { useNotify } from "@/components/admin/notify";
import { Button } from "@/components/ui/button";

export function RetryPending({
  interviewId,
  words,
}: {
  interviewId: string;
  /** The visible verb, the name with the record (it starts with the verb), and the word while it runs. */
  words: { retry: string; retryFor: string; retrying: string };
}) {
  const [isPending, startTransition] = useTransition();
  const notify = useNotify();
  const common = useCommonLabels();

  function retry() {
    startTransition(async () => {
      const result = await retryCalendarPending(interviewId).catch(() => ({ ok: false as const, message: common.failed }));
      if (result.ok) notify.success(result.message ?? words.retry);
      else notify.error(result.message, { action: { label: common.retry, onClick: retry } });
    });
  }

  return (
    <Button type="button" variant="outline" disabled={isPending} aria-label={isPending ? undefined : words.retryFor} onClick={retry}>
      <RefreshCw aria-hidden="true" />
      {isPending ? words.retrying : words.retry}
    </Button>
  );
}
