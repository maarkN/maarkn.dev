import type { ReactNode } from "react";
import { InlineAnchor, InlineLink } from "@/components/n1/kit/link";

/*
 * The assistant writes a little markdown: paragraphs, `- ` and `1. ` lists,
 * **bold**, [links](url), addresses and e-mails. This turns it into React
 * nodes, never HTML, and tolerates the half-written text of an answer on its
 * way. Only links to this site, over http(s) or to an e-mail are links;
 * anything else stays text. Downloaded with the Rádio's first answer: until
 * then the window shows the text as it is.
 */

const LIST = /^\s*(?:[-*•]|\d+[.)])\s+/;
const INLINE =
  /\[([^\]\n]+)\]\(([^)\s]+)\)|\*\*([^*\n]+)\*\*|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])|([\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,})/gi;

/**
 * A web address, an e-mail or a path of the site. A path starts with one
 * slash and has no second one right after it and no backslash anywhere: the
 * browser reads a slash and a backslash as the start of another site, which
 * would look internal here.
 */
const safeHref = (href: string) =>
  /^(https?:\/\/|mailto:)/.test(href) || /^\/(?![\/\\])[^\\]*$/.test(href) ? href : null;

function link(key: string, href: string, label: string, newTab: string | undefined) {
  if (href.startsWith("/")) {
    return (
      <InlineLink key={key} href={href} prefetch={false}>
        {label}
      </InlineLink>
    );
  }
  const external = href.startsWith("http");
  return (
    <InlineAnchor key={key} href={href} newTabLabel={newTab} {...(external && { target: "_blank" })}>
      {label}
    </InlineAnchor>
  );
}

function inline(text: string, newTab: string | undefined): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  INLINE.lastIndex = 0;
  for (let match = INLINE.exec(text); match; match = INLINE.exec(text)) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const [whole, label, href, bold, url, mail] = match;
    const key = `${match.index}`;
    if (bold !== undefined) nodes.push(<strong key={key}>{bold}</strong>);
    else if (mail !== undefined) nodes.push(link(key, `mailto:${mail}`, mail, newTab));
    else {
      const target = safeHref(href ?? url ?? "");
      nodes.push(target ? link(key, target, label ?? url ?? target, newTab) : whole);
    }
    last = match.index + whole.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

/**
 * An answer of the Rádio. `lead` (the persona's confirmation, "Rota
 * confirmada, Ana.") opens the first paragraph, or stands as its own when the
 * answer starts with a list.
 */
export function AnswerText({ text, lead, newTabLabel }: { text: string; lead?: string; newTabLabel?: string }) {
  const blocks = text.split(/\n{2,}/).filter((block) => block.trim());
  const firstIsList = (blocks[0] ?? "")
    .split("\n")
    .filter((line) => line.trim())
    .every((line) => LIST.test(line));
  const leadAlone = lead && (blocks.length === 0 || firstIsList);
  return (
    <>
      {leadAlone && <p>{lead}</p>}
      {blocks.map((block, i) => {
        const lines = block.split("\n").filter((line) => line.trim());
        if (lines.length > 0 && lines.every((line) => LIST.test(line))) {
          const ordered = /^\s*\d/.test(lines[0]!);
          const items = lines.map((line, j) => <li key={j}>{inline(line.replace(LIST, ""), newTabLabel)}</li>);
          return ordered ? <ol key={i}>{items}</ol> : <ul key={i}>{items}</ul>;
        }
        return (
          <p key={i}>
            {i === 0 && lead && !leadAlone && `${lead} `}
            {lines.map((line, j) => (
              <span key={j}>
                {j > 0 && <br />}
                {inline(line, newTabLabel)}
              </span>
            ))}
          </p>
        );
      })}
    </>
  );
}
