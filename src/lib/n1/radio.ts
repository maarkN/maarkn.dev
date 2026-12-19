import type { SectionKey } from "@/lib/site/pages";

/*
 * The Rádio's rules that do not depend on the page (spec `site-assistant`,
 * T8): the two personas, the greeting by the hour, what a reply to the
 * greeting must look like to be a name, and which of the eight topics a
 * question is about. Pure: the window (src/components/n1/radio) and the
 * prepared answers of `/api/chat` (src/lib/chat-personas.ts) read the same
 * rules. The words come from the dictionaries (`site.n1.radio`); only the
 * small lists that tell a name from a sentence are here, in both languages,
 * because a visitor writes in either one.
 */

/** The voices of a conversation: the Goiânia tower and the race engineer. */
export const PERSONAS = ["tower", "engineer"] as const;
export type Persona = (typeof PERSONAS)[number];

export const isPersona = (value: unknown): value is Persona =>
  typeof value === "string" && (PERSONAS as readonly string[]).includes(value);

export const otherPersona = (persona: Persona): Persona => (persona === "tower" ? "engineer" : "tower");

/** One of the two, half of the time each. */
export const drawPersona = (random: () => number = Math.random): Persona => (random() < 0.5 ? "tower" : "engineer");

/** The eight topics of the suggestions, in the order the chips show them. */
export const TOPICS = ["overview", "leadership", "projects", "talk", "stack", "languages", "contact", "cv"] as const;
export type TopicKey = (typeof TOPICS)[number];

/**
 * Which topic wins when a question names more than one: the most specific
 * first (the prototype's order). "Onde baixo o currículo?" is the CV, not
 * where Marco lives; "a stack do Marco" is the stack, not the overview.
 */
export const MATCH_ORDER: readonly TopicKey[] = ["cv", "talk", "contact", "languages", "leadership", "projects", "stack", "overview"];

/** Where "Ver seção" leads for each topic; the CV is a download instead. */
export const TOPIC_TARGETS: Record<TopicKey, SectionKey | "cv"> = {
  overview: "career",
  leadership: "method",
  projects: "projects",
  talk: "talk",
  stack: "stack",
  languages: "about",
  contact: "contact",
  cv: "cv",
};

/** Lower case, without accents: "Currículo" and "curriculo" are the same word. */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** The words of a text, folded. "Talk+" is "talk", "e-mail" is "e" and "mail". */
export function words(text: string): string[] {
  return fold(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/**
 * Whether `term` finds `word`. A term ending in `*` is the start of a word
 * ("projet*" finds "projetos"); one ending in `?` is weak (below); any other
 * is the whole word, so "go" is the language and not "goiania".
 */
function finds(term: string, word: string): boolean {
  const bare = term.replace(/[?*]+$/, "");
  return term.replace(/\?$/, "").endsWith("*") ? word.startsWith(bare) : word === bare;
}

const weak = (term: string) => term.endsWith("?");

/**
 * The topic of a question, from the words of each topic (`terms`, from the
 * dictionaries), or null. Strong words decide first, in `MATCH_ORDER`; the
 * weak ones ("onde", "quem", "Marco") only when no strong one is there, so
 * "onde vejo os projetos?" is the projects and "onde ele mora?" the languages.
 * Without `weak`, only the strong words count.
 */
export function matchTopic(
  question: string,
  terms: Readonly<Record<TopicKey, readonly string[]>>,
  { weak: withWeak = true }: { weak?: boolean } = {},
): TopicKey | null {
  const said = words(question);
  if (said.length === 0) return null;
  for (const strength of withWeak ? [false, true] : [false]) {
    for (const topic of MATCH_ORDER) {
      const found = terms[topic].some((term) => weak(term) === strength && said.some((word) => finds(term, word)));
      if (found) return topic;
    }
  }
  return null;
}

export type GreetingPeriod = "morning" | "afternoon" | "evening";

/** "Bom dia" from 5h to 11h59, "Boa tarde" from 12h to 17h59, "Boa noite" the rest of the day. */
export function greetingPeriod(hour: number): GreetingPeriod {
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 18) return "afternoon";
  return "evening";
}

/** Fills `{name}`-style holes; a hole without a value stays as it is. */
export function fill(template: string, values: Readonly<Record<string, string>>): string {
  return template.replace(/\{(\w+)\}/g, (hole, key: string) => values[key] ?? hole);
}

/** Saying hello is not saying one's name. */
const SALUTES = new Set([
  "oi",
  "ola",
  "opa",
  "alo",
  "eai",
  "e ai",
  "hola",
  "hello",
  "hi",
  "hey",
  "yo",
  "bom dia",
  "boa tarde",
  "boa noite",
  "good morning",
  "good afternoon",
  "good evening",
  "tudo bem",
  "tudo bom",
]);

/**
 * How a name is introduced, in folded words, taken off before the name: "me
 * chamo Ana" is "Ana", "I'm Ana" ("i m ana") too. The longer first.
 */
const INTRODUCTIONS = [
  "meu nome e",
  "pode me chamar de",
  "me chama de",
  "me chamo",
  "eu sou o",
  "eu sou a",
  "eu sou",
  "sou o",
  "sou a",
  "sou",
  "aqui e o",
  "aqui e a",
  "aqui e",
  "my name is",
  "my name s",
  "call me",
  "i am",
  "i m",
  "im",
  "this is",
  "it s",
  "its",
];

/**
 * Words that start a sentence, an answer or a role, never a name: "Quero
 * saber", "Sim", "Sou recrutadora" are not the visitor's name.
 */
const NOT_NAMES = new Set([
  "quero",
  "queria",
  "gostaria",
  "preciso",
  "pode",
  "posso",
  "qual",
  "quais",
  "quem",
  "como",
  "onde",
  "quando",
  "porque",
  "por",
  "que",
  "o",
  "a",
  "os",
  "as",
  "um",
  "uma",
  "de",
  "do",
  "da",
  "e",
  "eu",
  "ele",
  "ela",
  "voce",
  "sim",
  "nao",
  "ok",
  "okay",
  "obrigado",
  "obrigada",
  "valeu",
  "nada",
  "ninguem",
  "prefiro",
  "anonimo",
  "anonima",
  "teste",
  "test",
  "what",
  "how",
  "who",
  "where",
  "when",
  "why",
  "is",
  "are",
  "the",
  "tell",
  "show",
  "give",
  "i",
  "he",
  "she",
  "you",
  "yes",
  "no",
  "nope",
  "thanks",
  "thank",
  "please",
  "skip",
  "nothing",
  "nobody",
  "anonymous",
  "recrutador",
  "recrutadora",
  "recruiter",
  "dev",
  "desenvolvedor",
  "desenvolvedora",
  "developer",
  "engenheiro",
  "engenheira",
  "engineer",
  "cliente",
  "client",
  "rh",
  "hr",
  "there",
  "all",
  "everyone",
  "pessoal",
  "galera",
  "tudo",
  "torre",
  "tower",
  "radio",
]);

/**
 * What a visitor says to agree, to laugh or to think, in reply to the
 * greeting: never a name. "Beleza", "Legal", "Cool" alone are not the
 * visitor's name; before an introduction ("Beleza, me chamo Ana") they go,
 * like a hello.
 */
const ASSENTS = new Set([
  "beleza",
  "blz",
  "legal",
  "boa",
  "bom",
  "show",
  "top",
  "massa",
  "bacana",
  "joia",
  "suave",
  "tranquilo",
  "tranquila",
  "fechou",
  "fechado",
  "certo",
  "claro",
  "perfeito",
  "otimo",
  "otima",
  "entendi",
  "entendido",
  "depois",
  "agora",
  "talvez",
  "fala",
  "salve",
  "uau",
  "nossa",
  "testando",
  "cool",
  "nice",
  "great",
  "good",
  "fine",
  "sure",
  "alright",
  "awesome",
  "gotcha",
  "got",
  "later",
  "maybe",
  "now",
  "well",
  "wow",
  "testing",
  "lol",
]);

/** Laughter and hesitation, folded: "kkk", "haha", "rsrs", "hmm", "ahn", "uhm". */
const INTERJECTION = /^(?:k{2,}|(?:ha)+h?|(?:he)+h?|(?:hi){2,}|(?:rs)+|(?:ks)+k?|h+m+|hu+m+|u+h*m+|u+h+|a+h+n*|e+h+|o+h+|x+d+)$/;

/**
 * What follows "sou" or "I'm" when it is not a name: "I'm here", "Sou nova
 * aqui", "I'm just looking".
 */
const NOT_AFTER_INTRODUCTION = new Set([
  "aqui",
  "novo",
  "nova",
  "so",
  "apenas",
  "curioso",
  "curiosa",
  "interessado",
  "interessada",
  "here",
  "back",
  "new",
  "just",
  "only",
  "not",
  "very",
  "curious",
  "interested",
  "looking",
  "from",
  "an",
  "sorry",
  "hiring",
  "recruiting",
]);

const notAName = (word: string) => {
  const folded = fold(word);
  return NOT_NAMES.has(folded) || ASSENTS.has(folded) || NOT_AFTER_INTRODUCTION.has(folded) || INTERJECTION.test(folded);
};

/** Whether the words, folded, begin with `start` (folded words, joined by spaces). */
function startsWith(tokens: readonly string[], start: string): boolean {
  const parts = start.split(" ");
  return parts.length <= tokens.length && parts.every((part, i) => fold(tokens[i]!) === part);
}

/** The longest name kept, and the most words a name may have. */
const NAME_MAX = 24;
const NAME_WORDS = 3;

const introductionOf = (tokens: readonly string[]) => INTRODUCTIONS.find((start) => startsWith(tokens, start));

/**
 * The visitor's name, when the text is only a name (the prototype's rule):
 * letters only, at most 42 characters, not a greeting, an assent or a laugh,
 * not a question about a topic, and at most three words once "me chamo" or
 * "I'm" is taken off. "Me chamo Ana" gives "Ana"; "Ana Paula" gives "Ana",
 * the way a radio calls someone. Introduced, a name may be one of the weak
 * words of a topic: "Me chamo Marco" is a name, "Marco" alone a question.
 * Anything else is a question, and gives null.
 */
export function nameFrom(text: string, terms: Readonly<Record<TopicKey, readonly string[]>>): string | null {
  const said = text.trim().replace(/\s+/g, " ");
  if (!/^[\p{L} .,!'’-]{2,42}$/u.test(said)) return null;
  const tokens = said.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  // "Oi, me chamo Ana": the hello goes first, then the introduction.
  const salute = [...SALUTES].reduce((longest, hello) => {
    const size = hello.split(" ").length;
    return size > longest && startsWith(tokens, hello) ? size : longest;
  }, 0);
  let afterSalute = tokens.slice(salute);
  // "Beleza, me chamo Ana": an assent before an introduction goes too.
  if (afterSalute.length > 1 && ASSENTS.has(fold(afterSalute[0]!)) && introductionOf(afterSalute.slice(1))) {
    afterSalute = afterSalute.slice(1);
  }
  const introduction = introductionOf(afterSalute);
  if (matchTopic(said, terms, { weak: !introduction })) return null;
  const rest = afterSalute.slice(introduction ? introduction.split(" ").length : 0);
  const first = rest[0];
  if (!first || rest.length > NAME_WORDS || first.length < 2 || notAName(first)) return null;
  const name = first.slice(0, NAME_MAX);
  return name.charAt(0).toLocaleUpperCase() + name.slice(1);
}
