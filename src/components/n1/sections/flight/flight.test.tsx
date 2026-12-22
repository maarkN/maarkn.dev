import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import en from "@/dictionaries/en.json";
import ptBR from "@/dictionaries/pt-BR.json";
import type { N1Words } from "../types";
import { Method } from "./method";
import { Stack } from "./stack";

const WORDS = { en: en.site.n1, "pt-BR": ptBR.site.n1 as N1Words };
const text = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#x27;/g, "'");

describe.each(Object.entries(WORDS))("How I work and the stack on the server (%s)", (_, t) => {
  const method = renderToStaticMarkup(<Method t={t} />);
  const stack = renderToStaticMarkup(<Stack t={t} />);

  it("renders the four scenes, each with its title and text, in order", () => {
    const titles = [...method.matchAll(/<h3[^>]*>([^<]+)<\/h3>/g)].map((match) => match[1]);
    expect(titles).toEqual(t.method.scenes.map((scene) => scene.title.replace(/'/g, "&#x27;")));
    for (const scene of t.method.scenes) expect(text(method)).toContain(scene.body);
    // One heading for the section, its name; the scenes under it.
    expect(method.match(/<h2[^>]*>/g)).toHaveLength(1);
    expect(text(method.match(/<h2[^>]*>.*?<\/h2>/)![0])).toBe(t.method.kicker);
  });

  it("shows Marco's languages in the leadership scene", () => {
    const leadership = method.split("<h3")[3];
    for (const language of t.method.languages.items) expect(text(leadership)).toContain(`${language.name} ${language.level}`);
  });

  it("has the four steps, the first pressed, and labelled arrows, shown once React answers", () => {
    const steps = [...method.matchAll(/<button[^>]*aria-pressed="(true|false)"[^>]*>(.*?)<\/button>/g)];
    expect(steps.map((step) => text(step[2]))).toEqual(t.method.scenes.map((scene, i) => `0${i + 1}${scene.name}`));
    expect(steps.map((step) => step[1])).toEqual(["true", "false", "false", "false"]);
    // The number is hidden from assistive technology: each step is named by its scene alone.
    for (const step of steps) expect(step[2]).toMatch(/^<small aria-hidden="true">0\d<\/small>/);
    expect(method).toContain(`aria-label="${t.method.previous}"`);
    expect(method).toContain(`aria-label="${t.method.next}"`);
    expect(method).toMatch(/role="group" aria-label="[^"]+"[^>]*>/);
  });

  it("starts at rest: the first scene, nothing announced, the replica on standby", () => {
    expect(method).toMatch(/data-shot="0" data-mode="flight"/);
    expect(method).toMatch(/<p[^>]*aria-live="polite"[^>]*><\/p>/);
    expect(method).not.toMatch(/style="[^"]*transform/);
    const status = method.match(/<p role="status"[^>]*>(.*?)<\/p>/)![1];
    expect(text(status)).toContain(`${t.method.failover.primary} · ${t.method.failover.on}`);
    expect(text(status)).toContain(`${t.method.failover.replica} · ${t.method.failover.standby}`);
    expect(method).toContain(`>${t.method.failover.simulate}<`);
  });

  it("puts the four pictures of the flight in the HTML, as decoration", () => {
    expect(method.match(/<picture>/g)).toHaveLength(4);
    expect(method.match(/<img [^>]*alt=""/g)).toHaveLength(4);
    expect(method).toContain('data-mode="flight" aria-hidden="true"');
  });

  it("lays the film's layers in order: the deck turns away under the intercom, which opens on the cabin under it", () => {
    const layers = [...method.matchAll(/data-layer="([a-z]+)"/g)].map((match) => match[1]);
    expect(layers).toEqual(["cockpit", "deck", "iris", "sun", "lights", "cabin", "intercom", "horizon"]);
  });

  it("starts the indicator empty: the scene writes each step's line, the server none", () => {
    expect(method).not.toContain("--pass");
    // One line per step, the garage's (sections/pass-line.tsx), none of them chosen in rest yet.
    expect(method.match(/<i [^>]*data-pass-line=""[^>]*aria-hidden="true"/g)).toHaveLength(4);
    expect(method).not.toMatch(/data-pass-line=""[^>]*data-rest/);
    expect(method.match(/<div[^>]*data-mode="flight"[^>]*><div role="group"/g)).toHaveLength(1);
  });

  it("renders the four areas of the stack, the first open, one group", () => {
    const details = [...stack.matchAll(/<details([^>]*)>/g)].map((match) => match[1]);
    expect(details).toHaveLength(4);
    expect(details.map((attributes) => attributes.includes(" open"))).toEqual([true, false, false, false]);
    expect(details.every((attributes) => attributes.includes('name="stack-area"'))).toBe(true);
    const summaries = [...stack.matchAll(/<summary[^>]*>(.*?)<\/summary>/g)].map((match) => text(match[1]));
    expect(summaries).toEqual(t.stack.areas.map((area) => area.name));
    for (const area of t.stack.areas) {
      expect(text(stack)).toContain(area.body);
      for (const name of area.tech) expect(text(stack)).toContain(name);
    }
  });

  it("names each technology once, with its logo when there is one", () => {
    const backend = stack.split("<details")[1];
    expect([...backend.matchAll(/<li>(.*?)<\/li>/g)].map((match) => text(match[1]))).toEqual(t.stack.areas[0].tech);
    expect(backend.match(/data-tech-logo=/g)).toHaveLength(6);
    const ai = stack.split("<details")[3];
    // Whisper, RAG, pgvector and LangGraph have no logo of their own: the name alone.
    expect(ai.match(/data-tech-logo=/g)).toHaveLength(2);
  });

  it("has the car in the HTML and an empty tunnel, hidden from assistive technology", () => {
    expect(stack).toMatch(/<div[^>]*aria-hidden="true"[^>]*><canvas[^>]*><\/canvas>/);
    expect(stack.match(/<picture>/g)).toHaveLength(1);
  });
});
