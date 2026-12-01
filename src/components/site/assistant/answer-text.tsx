import type { ReactNode } from "react";
import { BeamLink } from "@/components/holo/link";

/*
 * The assistant writes a little markdown: paragraphs, `- ` and `1. ` lists,
 * **bold** and [links](url). This turns that into React nodes, never HTML,
 * and tolerates the half-written text it gets while an answer streams. Only
 * links to this site or over http(s) are links; anything else stays text.
 */

const LIST = /^\s*(?:[-*•]|\d+[.)])\s+/;
const INLINE = /\[([^\]\n]+)\]\(([^)\s]+)\)|\*\*([^*\n]+)\*\*|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g;

const safeHref = (href: string) => (/^(https?:\/\/|\/(?!\/))/.test(href) ? href : null);

function inline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  INLINE.lastIndex = 0;
  for (let match = INLINE.exec(text); match; match = INLINE.exec(text)) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const [whole, label, href, bold, url] = match;
    const key = `${match.index}`;
    if (bold !== undefined) nodes.push(<strong key={key}>{bold}</strong>);
    else {
      const target = safeHref(href ?? url ?? "");
      const external = target?.startsWith("http");
      nodes.push(
        target ? (
          <BeamLink key={key} href={target} prefetch={false} {...(external && { target: "_blank", rel: "noopener noreferrer" })}>
            {label ?? url}
          </BeamLink>
        ) : (
          whole
        ),
      );
    }
    last = match.index + whole.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export function AnswerText({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/).filter((block) => block.trim());
  return (
    <>
      {blocks.map((block, i) => {
        const lines = block.split("\n").filter((line) => line.trim());
        if (lines.length > 0 && lines.every((line) => LIST.test(line))) {
          const ordered = /^\s*\d/.test(lines[0]!);
          const items = lines.map((line, j) => <li key={j}>{inline(line.replace(LIST, ""))}</li>);
          return ordered ? <ol key={i}>{items}</ol> : <ul key={i}>{items}</ul>;
        }
        return (
          <p key={i}>
            {lines.map((line, j) => (
              <span key={j}>
                {j > 0 && <br />}
                {inline(line)}
              </span>
            ))}
          </p>
        );
      })}
    </>
  );
}
