/**
 * The shape every technology logo has in the repository, and the sprite made
 * of them. Pure: `scripts/tech-logos.ts` reads the files and calls these.
 *
 * A logo is one box (`viewBox="0 0 24 24"`), only paths and groups, no colour
 * of its own: it takes the colour of the text around it. The check fails
 * closed: anything it does not know (a style, a script, an event handler, a
 * link, an image, text, a comment, an entity) is a problem, not a warning.
 */

export const LOGO_BOX = "0 0 24 24";

const SVG_NS = "http://www.w3.org/2000/svg";

/** Path data: commands and numbers, nothing else. */
const PATH_DATA = /^[MmLlHhVvCcSsQqTtAaZz0-9eE.,+\-\s]+$/;
/** A transform made of translate, scale and matrix with numbers only. */
const TRANSFORM = /^(?:\s*(?:translate|scale|matrix)\(\s*[-+0-9eE.]+(?:[\s,]+[-+0-9eE.]+)*\s*\))+\s*$/;
const RULE = /^(?:nonzero|evenodd)$/;

/** What each element may carry, and what each attribute may hold. */
const ALLOWED: Record<string, Record<string, RegExp>> = {
  svg: { xmlns: new RegExp(`^${SVG_NS.replace(/[./]/g, "\\$&")}$`), viewBox: /^0 0 24 24$/ },
  g: { transform: TRANSFORM, "fill-rule": RULE, "clip-rule": RULE },
  path: { d: PATH_DATA, "fill-rule": RULE, "clip-rule": RULE },
};

export type Tag = { name: string; attrs: [string, string][]; close: boolean; selfClosing: boolean };

/** `<name a="1" b="2">`, `</name>` or `<name/>`; anything else in a tag is a problem. */
const TAG = /^<(\/)?([a-zA-Z][a-zA-Z0-9:-]*)((?:\s+[a-zA-Z_:][a-zA-Z0-9_:.-]*="[^"<>&]*")*)\s*(\/)?>/;
const ATTR = /([a-zA-Z_:][a-zA-Z0-9_:.-]*)="([^"]*)"/g;

/**
 * The tags of an SVG in order, and what could not be read as one: text, a
 * comment, a declaration, an entity, an attribute without double quotes.
 */
export function readTags(source: string): { tags: Tag[]; problems: string[] } {
  const tags: Tag[] = [];
  const problems: string[] = [];
  let rest = source.trim();
  while (rest) {
    const lt = rest.indexOf("<");
    const text = lt === -1 ? rest : rest.slice(0, lt);
    if (text.trim()) problems.push(`text outside a tag: "${text.trim().slice(0, 30)}"`);
    if (lt === -1) break;
    rest = rest.slice(lt);
    if (/^<[!?]/.test(rest)) {
      problems.push(`declaration, comment or CDATA: "${rest.slice(0, 20)}"`);
      break;
    }
    const match = TAG.exec(rest);
    if (!match) {
      problems.push(`unreadable tag: "${rest.slice(0, 40)}"`);
      break;
    }
    const [whole, close, name, attrText, selfClosing] = match;
    if (close && (attrText || selfClosing)) problems.push(`closing tag with attributes: ${name}`);
    tags.push({
      name: name!,
      attrs: [...attrText!.matchAll(ATTR)].map(([, key, value]) => [key!, value!]),
      close: Boolean(close),
      selfClosing: Boolean(selfClosing),
    });
    rest = rest.slice(whole.length);
  }
  return { tags, problems };
}

/**
 * The problems of one logo file, empty when it is in shape: one `<svg>` with
 * the namespace and the box, holding paths and groups that carry only the
 * attributes above. A colour (`fill`, `stroke`, `style`, `class`) is a problem:
 * the logo inherits the colour of the text.
 */
export function checkLogoSvg(source: string): string[] {
  /* What could not be read is a problem, and what could is still checked. */
  const { tags, problems } = readTags(source);
  const open: string[] = [];
  let roots = 0;
  let shapes = 0;
  for (const tag of tags) {
    if (tag.close) {
      if (open.pop() !== tag.name) problems.push(`</${tag.name}> closes nothing open`);
      continue;
    }
    const allowed = ALLOWED[tag.name];
    if (!allowed) {
      problems.push(`element not allowed: <${tag.name}>`);
      if (!tag.selfClosing) open.push(tag.name);
      continue;
    }
    if (open.length === 0) {
      roots += 1;
      if (tag.name !== "svg") problems.push(`the root is <${tag.name}>, not <svg>`);
    } else if (tag.name === "svg") {
      problems.push("an <svg> inside the logo");
    }
    if (tag.name === "path") shapes += 1;
    const seen = new Set<string>();
    for (const [key, value] of tag.attrs) {
      if (seen.has(key)) problems.push(`<${tag.name}> repeats ${key}`);
      seen.add(key);
      const rule = allowed[key];
      if (!rule) problems.push(`attribute not allowed: <${tag.name} ${key}>`);
      else if (!rule.test(value)) problems.push(`<${tag.name} ${key}="${value.slice(0, 30)}"> is not allowed`);
    }
    if (tag.name === "svg") {
      if (!seen.has("xmlns")) problems.push("<svg> without xmlns");
      if (!seen.has("viewBox")) problems.push(`<svg> without viewBox="${LOGO_BOX}"`);
    }
    if (tag.name === "path" && !seen.has("d")) problems.push("<path> without d");
    if (!tag.selfClosing) open.push(tag.name);
  }
  if (open.length) problems.push(`not closed: <${open.join("> <")}>`);
  if (roots !== 1) problems.push(`${roots} roots, expected one <svg>`);
  if (shapes === 0) problems.push("no <path>");
  return problems;
}

/** What is inside the root `<svg>` of a logo already checked. */
function body(source: string): string {
  const start = source.indexOf(">") + 1;
  const end = source.lastIndexOf("</svg>");
  return source.slice(start, end).trim();
}

/**
 * The sprite: every logo as a `<symbol>` named by its slug, in slug order, so
 * the same logos always make the same file (and the same hash in its name).
 */
export function buildSprite(logos: readonly { slug: string; source: string }[]): string {
  const symbols = [...logos]
    .sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .map(({ slug, source }) => `<symbol id="${slug}" viewBox="${LOGO_BOX}">${body(source)}</symbol>`);
  return [`<svg xmlns="${SVG_NS}" viewBox="${LOGO_BOX}">`, ...symbols, "</svg>", ""].join("\n");
}
