"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import type { ActionResult } from "@/app/_actions/action-result";
import type { AdminDictionary } from "@/i18n/config";
import { fill } from "@/lib/admin/text";
import { useCommonLabels } from "@/components/admin/admin-locale";
import { useNotify } from "@/components/admin/notify";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";

type Words = AdminDictionary["projects"]["cases"];

function useRun() {
  const router = useRouter();
  const notify = useNotify();
  const common = useCommonLabels();
  const [isPending, startTransition] = useTransition();
  const run = (call: () => Promise<ActionResult>) =>
    startTransition(async () => {
      const result = await call().catch((): ActionResult => ({ ok: false, message: common.failed }));
      // A fourth case, or one without its text, is a warning: nothing broke,
      // something has to be done first.
      if (!result.ok) notify.warning(result.message);
      else if (result.message) notify.success(result.message);
      router.refresh();
    });
  return { isPending, run };
}

/** "Caso de sucesso": on or off at once; a fourth is refused with the three that are. */
export function CaseToggle({
  id,
  name,
  on,
  action,
  words,
}: {
  id: string;
  name: string;
  on: boolean;
  action: (projectId: string, on: boolean) => Promise<ActionResult>;
  words: Pick<Words, "toggle">;
}) {
  const { isPending, run } = useRun();
  return (
    <Switch
      checked={on}
      disabled={isPending}
      aria-label={fill(words.toggle, { name })}
      title={fill(words.toggle, { name })}
      data-case-toggle={id}
      onCheckedChange={(next) => run(() => action(id, next))}
    />
  );
}

/** The three cases of the home, in their order, each moved up or down. */
export function CaseOrder({
  cases,
  action,
  words,
}: {
  cases: { id: string; name: string; position: number }[];
  action: (projectId: string, direction: "up" | "down") => Promise<ActionResult>;
  words: Words;
}) {
  const { isPending, run } = useRun();
  if (cases.length === 0) return <p className="text-sm">{words.empty}</p>;
  return (
    <ol className="space-y-2" data-case-order="">
      {cases.map((item, index) => (
        <li key={item.id} className="flex items-center gap-3">
          <span className="w-16 shrink-0 font-label text-xs">{fill(words.position, { n: item.position })}</span>
          <span className="min-w-0 flex-1 truncate font-medium" title={item.name}>
            {item.name}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={index === 0 || isPending}
            aria-label={fill(words.up, { name: item.name })}
            title={fill(words.up, { name: item.name })}
            onClick={() => run(() => action(item.id, "up"))}
          >
            <ArrowUp aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={index === cases.length - 1 || isPending}
            aria-label={fill(words.down, { name: item.name })}
            title={fill(words.down, { name: item.name })}
            onClick={() => run(() => action(item.id, "down"))}
          >
            <ArrowDown aria-hidden="true" />
          </Button>
        </li>
      ))}
    </ol>
  );
}
