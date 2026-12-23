import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AnswerText } from "./answer-text";

const html = (text: string) => renderToStaticMarkup(<AnswerText text={text} newTabLabel="opens in a new tab" />);

describe("the links of an answer", () => {
  it("keep a path of the site, a web address and an e-mail", () => {
    expect(html("[Projects](/en/projects)")).toContain('href="/en/projects"');
    expect(html("[GitHub](https://github.com/maarkN)")).toContain('href="https://github.com/maarkN"');
    expect(html("contact@maarkn.dev")).toContain('href="mailto:contact@maarkn.dev"');
  });

  it("leave as text what the browser would send to another site while it looks internal", () => {
    for (const href of ["//evil.example/cv", "/\\evil.example/cv", "/en\\..\\x", "javascript:alert(1)"]) {
      const out = html(`[Download the CV](${href})`);
      expect(out, href).not.toContain("<a");
      expect(out, href).toContain("Download the CV");
    }
  });
});
