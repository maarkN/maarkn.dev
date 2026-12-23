import { describe, expect, it } from "vitest";
import en from "@/dictionaries/en.json";
import pt from "@/dictionaries/pt-BR.json";
import { personaOf, personaVoice, preparedAnswer } from "./chat-personas";
import { SYSTEM_PROMPT, systemPromptWith } from "./chat-system-prompt";
import { PERSONAS, TOPICS } from "./n1/radio";

const RADIO = { en: en.site.n1.radio, "pt-BR": pt.site.n1.radio } as const;

describe("the personas of the Rádio", () => {
  it("accepts the two, and takes anything else for the neutral voice", () => {
    expect(personaOf("tower")).toBe("tower");
    expect(personaOf("engineer")).toBe("engineer");
    for (const value of ["pilot", "Tower", "", undefined, null, 3, ["tower"]]) expect(personaOf(value)).toBeNull();
  });

  it("adds no voice without a persona: the prompt is the brief of today", () => {
    expect(personaVoice(null, "en", RADIO.en)).toBeNull();
    expect(systemPromptWith(null)).toBe(SYSTEM_PROMPT);
  });

  it.each(["en", "pt-BR"] as const)("puts the brief first and the voice after it, in %s", (locale) => {
    for (const persona of PERSONAS) {
      const voice = personaVoice(persona, locale, RADIO[locale])!;
      const prompt = systemPromptWith(voice);
      expect(prompt.startsWith(SYSTEM_PROMPT)).toBe(true);
      expect(prompt.endsWith(voice)).toBe(true);
      // The model starts with the answer: the Rádio writes the confirmation before it.
      const { opening, listening } = RADIO[locale].personas[persona];
      expect(voice).toContain(opening === listening ? `("${opening}")` : `("${opening}" or "${listening}")`);
      expect(voice).toContain(locale === "pt-BR" ? "Brazilian Portuguese" : "English");
      expect(voice).not.toMatch(/\{\w+\}/);
    }
  });

  it("changes the tone only: a voice carries no fact of its own", () => {
    for (const persona of PERSONAS) {
      const voice = personaVoice(persona, "en", RADIO.en)!;
      // No number, no company, no technology: those are the brief's.
      expect(voice).not.toMatch(/\d/);
      for (const fact of ["Imobitech", "Nectar", "Talk+", "Twilio", "TypeScript", "React", "Dermagenix", "DoctorX"]) {
        expect(voice).not.toContain(fact);
      }
    }
    expect(personaVoice("tower", "en", RADIO.en)).not.toBe(personaVoice("engineer", "en", RADIO.en));
  });
});

describe("the prepared answers, without a model", () => {
  it.each(["en", "pt-BR"] as const)("answer each of the eight topics in %s with its own text", (locale) => {
    const radio = RADIO[locale];
    const texts = TOPICS.map((topic) => {
      const answer = preparedAnswer(radio.topics[topic].question, radio);
      expect(answer.topic).toBe(topic);
      return answer.text;
    });
    expect(new Set(texts).size).toBe(TOPICS.length);
    expect(texts).toEqual(TOPICS.map((topic) => radio.topics[topic].answer));
  });

  it("send a question about nothing they know to the list of what the Rádio knows", () => {
    expect(preparedAnswer("Qual é a capital da França?", RADIO["pt-BR"])).toEqual({ topic: null, text: RADIO["pt-BR"].fallback });
    expect(preparedAnswer("Tell me a joke", RADIO.en)).toEqual({ topic: null, text: RADIO.en.fallback });
  });

  it("say the facts of the brief, never others", () => {
    const pt = RADIO["pt-BR"].topics;
    const english = RADIO.en.topics;
    // The numbers of the answers are the brief's and the dictionaries'.
    for (const [text, fact] of [
      [pt.talk.answer, "60%"],
      [english.talk.answer, "60%"],
      [pt.overview.answer, "20"],
      [english.overview.answer, "20+"],
      [pt.contact.answer, "contact@maarkn.dev"],
      [english.contact.answer, "contact@maarkn.dev"],
      [pt.languages.answer, "UTC−3"],
      [english.languages.answer, "UTC−3"],
    ] as const) {
      expect(text).toContain(fact);
    }
    expect(SYSTEM_PROMPT).toMatch(/60%/);
    expect(SYSTEM_PROMPT).toMatch(/contact@maarkn\.dev/);
  });
});
