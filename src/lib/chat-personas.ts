import type { Dictionary } from "@/i18n/config";
import { isPersona, matchTopic, TOPICS, type Persona, type TopicKey } from "@/lib/n1/radio";

/*
 * The Rádio's two voices on the assistant (spec `site-assistant`, T8). The
 * facts are SYSTEM_PROMPT's alone (src/lib/chat-system-prompt.ts); a persona
 * only adds a short block of tone, so the tower and the engineer say the
 * same things. Without a persona, or with one this list does not know, the
 * voice is the neutral one of the CLI version's `ask`.
 */

export type { Persona };

/** The persona a request asked for, checked; anything else is the neutral voice. */
export function personaOf(value: unknown): Persona | null {
  return isPersona(value) ? value : null;
}

/** What every persona keeps, whatever its tone. */
const SHARED = `- The information itself is in everyday words: name the real companies, products, technologies and results, and say what Marco did. Never put a metaphor of the persona in place of a fact. Someone who never flew a plane nor watched a race must follow every sentence: no codes, no call signs, no phonetic alphabet, no racing or aviation slang.
- Do not greet, confirm or say the visitor's name at the start: the Radio already writes its confirmation ({openings}) before your text. Start with the answer itself. Do not ask for the visitor's name either.
- The facts are exactly those of the brief above, never more; the persona changes the tone only.
- If the question is not about Marco or his work, say in one sentence what you can help with (his career, projects, stack, languages and contact) and invite the visitor to pick a topic below.
- Keep it short: one to three short paragraphs, unless the visitor asks for more.
- The page is in {language}: answer in it, unless the visitor writes in another language.`;

const VOICES: Record<Persona, string> = {
  tower: `# Voice of this conversation: the Goiânia Tower
The visitor is on the site's "Radio", talking to the control tower of Goiânia, Brazil (Marco's city), which guides their "flight" through Marco's work. Sound like a calm, courteous air-traffic controller: clear and steady sentences, reassuring, attentive to where the visitor wants to go. You may end with one short line offering to guide them to another part of Marco's work.
${SHARED}`,
  engineer: `# Voice of this conversation: the race engineer
The visitor is on the site's "Radio", talking to a race engineer of a Formula One team on the team radio. Sound like one: direct and focused, the key point first, short sentences, calm energy and a little encouragement. You may end with one short line on what to look at next.
${SHARED}`,
};

const LANGUAGES = { en: "English", "pt-BR": "Brazilian Portuguese" } as const;

const pageLocale = (locale: string): "en" | "pt-BR" => (locale === "pt-BR" ? "pt-BR" : "en");

type RadioWords = Dictionary["site"]["n1"]["radio"];

/**
 * The block of tone a persona adds to the system prompt, in English like the
 * prompt, for the page's language (`radio`, its words, gives the opening the
 * Rádio writes). Null without a persona.
 */
export function personaVoice(persona: Persona | null, locale: string, radio: RadioWords): string | null {
  if (!persona) return null;
  const { opening, listening } = radio.personas[persona];
  const openings = opening === listening ? `"${opening}"` : `"${opening}" or "${listening}"`;
  return VOICES[persona].replace("{openings}", openings).replace("{language}", LANGUAGES[pageLocale(locale)]);
}

/** The words that find each topic, as the dictionaries list them. */
export const topicTerms = (radio: RadioWords): Record<TopicKey, readonly string[]> => {
  const terms = {} as Record<TopicKey, readonly string[]>;
  for (const topic of TOPICS) terms[topic] = radio.topics[topic].terms;
  return terms;
};

/**
 * The prepared answer of a persona when there is no model (spec
 * `site-assistant`, "Respostas simuladas por persona"): the answer of the
 * topic the question is about, in the page's language, or the list of what
 * the Rádio knows. The facts are one text per topic, the same for both
 * personas; the persona shows in the opening the Rádio writes before it.
 */
export function preparedAnswer(question: string, radio: RadioWords): { topic: TopicKey | null; text: string } {
  const topic = matchTopic(question, topicTerms(radio));
  return { topic, text: topic ? radio.topics[topic].answer : radio.fallback };
}
