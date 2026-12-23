import type { Dictionary } from "@/i18n/config";
import { TOPICS, type TopicKey } from "@/lib/n1/radio";

type RadioWords = Dictionary["site"]["n1"]["radio"];

export type RadioTopicLabels = { label: string; question: string; terms: readonly string[] };

/**
 * The words of the Rádio's window, cut from `site.n1.radio` for the client:
 * the prepared answers and the list of what the Rádio knows stay out, since
 * only `/api/chat` says them (src/lib/chat-personas.ts). The words that find
 * each topic come along: the window reads them to tell a name from a question.
 */
export function radioLabels(radio: RadioWords) {
  const { topics, fallback: _fallback, ...words } = radio;
  void _fallback;
  const cut = {} as Record<TopicKey, RadioTopicLabels>;
  for (const topic of TOPICS) {
    const { label, question, terms } = topics[topic];
    cut[topic] = { label, question, terms };
  }
  return { ...words, topics: cut };
}

export type RadioLabels = ReturnType<typeof radioLabels>;
