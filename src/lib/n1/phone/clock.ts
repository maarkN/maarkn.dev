/**
 * The phone's clock and date: the visitor's own time, as the prototype shows
 * it (24 hours, in both languages) and the day in the page's language. Only
 * ever computed on the client (T11): the server sends the phone without a time.
 */

/** "20:30". */
export const phoneTime = (now: Date) => now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/** "Sexta-feira, 18 de dezembro" or "Friday, December 18". */
export function phoneDate(now: Date, lang: string): string {
  const text = now.toLocaleDateString(lang === "en" ? "en-US" : "pt-BR", { weekday: "long", day: "numeric", month: "long" });
  return text.charAt(0).toUpperCase() + text.slice(1);
}
