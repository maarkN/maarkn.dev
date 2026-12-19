import { describe, expect, it } from "vitest";
import en from "@/dictionaries/en.json";
import pt from "@/dictionaries/pt-BR.json";
import { SECTIONS } from "@/lib/site/pages";
import {
  drawPersona,
  fill,
  greetingPeriod,
  isPersona,
  matchTopic,
  nameFrom,
  otherPersona,
  TOPIC_TARGETS,
  TOPICS,
  type TopicKey,
} from "./radio";

const DICTIONARIES = { en: en.site.n1.radio, "pt-BR": pt.site.n1.radio } as const;
const terms = (radio: (typeof DICTIONARIES)["en"]) =>
  Object.fromEntries(TOPICS.map((topic) => [topic, radio.topics[topic].terms])) as Record<TopicKey, string[]>;
const TERMS = terms(DICTIONARIES.en);

describe("the personas", () => {
  it("knows the two, and nothing else", () => {
    expect(isPersona("tower")).toBe(true);
    expect(isPersona("engineer")).toBe(true);
    for (const value of ["Tower", "pilot", "", null, undefined, 1, {}]) expect(isPersona(value)).toBe(false);
  });

  it("draws one of the two, half of the time each, and switches to the other", () => {
    expect(drawPersona(() => 0)).toBe("tower");
    expect(drawPersona(() => 0.4999)).toBe("tower");
    expect(drawPersona(() => 0.5)).toBe("engineer");
    expect(drawPersona(() => 0.99)).toBe("engineer");
    expect(otherPersona("tower")).toBe("engineer");
    expect(otherPersona("engineer")).toBe("tower");
  });
});

describe("the greeting by the hour", () => {
  it.each([
    [4, "evening"],
    [5, "morning"],
    [11, "morning"],
    [12, "afternoon"],
    [17, "afternoon"],
    [18, "evening"],
    [0, "evening"],
    [23, "evening"],
  ] as const)("at %i h it is %s", (hour, period) => {
    expect(greetingPeriod(hour)).toBe(period);
  });

  it("fills the slots it has, and leaves the others", () => {
    expect(fill("{greeting}, {name}.", { greeting: "Boa tarde", name: "Ana" })).toBe("Boa tarde, Ana.");
    expect(fill("{time} {email}", { time: "14:05" })).toBe("14:05 {email}");
  });
});

describe("the topics", () => {
  it.each(["en", "pt-BR"] as const)("each suggestion in %s finds its own topic", (locale) => {
    const radio = DICTIONARIES[locale];
    for (const topic of TOPICS) expect(matchTopic(radio.topics[topic].question, terms(radio)), topic).toBe(topic);
  });

  it("lists the same words in both languages: a visitor writes in either one", () => {
    expect(terms(DICTIONARIES["pt-BR"])).toEqual(TERMS);
  });

  it.each([
    ["onde ele mora?", "languages"],
    ["Onde o Marco mora?", "languages"],
    ["ele fala inglês?", "languages"],
    ["Where is he based?", "languages"],
    ["Onde baixo o currículo?", "cv"],
    ["Can I get his resume?", "cv"],
    ["Qual a stack do Marco?", "stack"],
    ["Does he know Go?", "stack"],
    ["Ele trabalha com React Native?", "stack"],
    ["Conte sobre o Talk+", "talk"],
    ["What about the Twilio migration?", "talk"],
    ["Como ele lidera o time?", "leadership"],
    ["Is he a good mentor?", "leadership"],
    ["Tem algum projeto pra testar?", "projects"],
    ["Show me DoctorX", "projects"],
    ["Como falo com ele?", "contact"],
    ["Is he available for a job?", "contact"],
    ["Quem é o Marco?", "overview"],
    ["Tell me about his career", "overview"],
  ] as const)("%s → %s", (question, topic) => {
    expect(matchTopic(question, TERMS)).toBe(topic);
  });

  it.each(["Qual é a capital da França?", "What's the weather like?", "Oi", "Ana", "Me chamo Ana", "asdf"])(
    "%s is about none of them",
    (question) => {
      expect(matchTopic(question, TERMS)).toBeNull();
    },
  );

  it("matches whole words, so a word inside another is not a topic", () => {
    // "go" is the language; "gosto", "agora" and "algo" are not.
    expect(matchTopic("eu gosto de algo agora", TERMS)).toBeNull();
    expect(matchTopic("I like Go", TERMS)).toBe("stack");
  });

  it("leads each topic to a section of the home, and the CV to its download", () => {
    for (const topic of TOPICS) {
      const target = TOPIC_TARGETS[topic];
      expect(target === "cv" || (SECTIONS as readonly string[]).includes(target), topic).toBe(true);
    }
    expect(TOPIC_TARGETS.cv).toBe("cv");
  });
});

describe("a name in reply to the greeting", () => {
  it.each([
    ["Ana", "Ana"],
    ["ana", "Ana"],
    ["  Ana  ", "Ana"],
    ["Me chamo Ana", "Ana"],
    ["me chamo ana", "Ana"],
    ["Meu nome é Ana", "Ana"],
    ["meu nome e Ana Paula", "Ana"],
    ["Sou a Ana", "Ana"],
    ["Eu sou o João", "João"],
    ["Pode me chamar de Zé", "Zé"],
    ["Aqui é a Ana.", "Ana"],
    ["My name is Ana", "Ana"],
    ["I'm Ana", "Ana"],
    ["I’m Ana", "Ana"],
    ["Call me Ana", "Ana"],
    ["This is Ana", "Ana"],
    ["Ana Paula Souza", "Ana"],
    ["Conceição", "Conceição"],
    ["Oi, me chamo Ana", "Ana"],
    ["Hi, I'm Ana", "Ana"],
    ["Boa tarde, sou a Ana", "Ana"],
    ["Beleza, me chamo Ana", "Ana"],
    ["Cool, I'm Ana", "Ana"],
    // Introduced, Marco is a name; alone, a question about him (below).
    ["Me chamo Marco", "Marco"],
    ["Sou o Marco", "Marco"],
    ["I'm Marco", "Marco"],
  ])("%s → %s", (said, name) => {
    expect(nameFrom(said, TERMS)).toBe(name);
  });

  it.each([
    "Oi",
    "oi!",
    "Olá",
    "Bom dia",
    "boa noite",
    "Hello",
    "hi there",
    "Oi, tudo bem",
    "Tudo bem?",
    "Obrigado",
    "Sim",
    "no",
    "ok",
    "Sou recrutador",
    "I'm a recruiter",
    "Prefiro não dizer",
    "Quem é o Marco?",
    "Onde ele mora?",
    "Qual a stack?",
    "currículo",
    "Me chamo",
    "a",
    "Ana123",
    "ana@example.com",
    "Meu nome é Ana e quero saber da carreira do Marco",
    "Eu queria saber mais sobre os projetos dele",
    "Marco",
    "Sou o Marco e quero o currículo",
    "Beleza",
    "Legal",
    "Blz",
    "Boa",
    "Fala",
    "Entendi",
    "Depois",
    "Testando",
    "Cool",
    "Nice",
    "Sure",
    "kkk",
    "KKKKK",
    "haha",
    "rsrs",
    "hmm",
    "Hum",
    "Ahn",
    "I'm here",
    "I'm just looking",
    "Sou nova aqui",
  ])("%s is not a name", (said) => {
    expect(nameFrom(said, TERMS)).toBeNull();
  });

  it("keeps a name short", () => {
    expect(nameFrom("Aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", TERMS)).toHaveLength(24);
  });
});
