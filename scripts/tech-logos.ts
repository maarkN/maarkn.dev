/**
 * The technology logos: check them, rebuild the sprite, bring a new one in.
 *
 *   pnpm exec tsx scripts/tech-logos.ts                 check (also inside `pnpm lint`)
 *   pnpm exec tsx scripts/tech-logos.ts --write         rebuild src/components/tech/tech-logos.svg
 *   pnpm exec tsx scripts/tech-logos.ts add <logoforge> <slug>…
 *
 * The check exits 1 and lists every problem: a file out of shape (an element,
 * attribute or colour that is not allowed, see src/lib/tech/logo-svg.ts), a
 * file with no name in src/lib/tech/logos.ts or no record in sources.json (or
 * the reverse), a licence that is not free, or a sprite that is not the one the
 * files make.
 *
 * `add` reads a local checkout of LogoForge (github.com/terravidhal/logoforge),
 * never the network: for each slug, its one-colour file (`icon-mono.svg`) and
 * the record of where that file came from. It refuses a file whose licence is
 * not CC0 or public domain (LogoForge marks the brand's own artwork, with no
 * licence, as `trademark`), fits the drawing into the 24×24 box, drops the
 * title and the colour, writes the file and its record, and rebuilds the
 * sprite. The name goes into TECH_LOGOS by hand: which names a logo answers to
 * is a decision, not a lookup.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { LOGO_BOX, buildSprite, checkLogoSvg, readTags } from "../src/lib/tech/logo-svg";
import { TECH_LOGOS } from "../src/lib/tech/logos";

const ROOT = join(import.meta.dirname, "..");
const DIR = join(ROOT, "src", "components", "tech", "logos");
const SOURCES = join(DIR, "sources.json");
const SPRITE = join(ROOT, "src", "components", "tech", "tech-logos.svg");
const FREE = new Set(["CC0-1.0", "public-domain"]);

type Source = {
  name: string;
  from: string;
  file: string;
  upstream: string;
  license: string;
  retrieved: string;
  changes: string;
};

const readSources = (): Record<string, Source> => JSON.parse(readFileSync(SOURCES, "utf8"));
const logoFiles = () => readdirSync(DIR).filter((file) => file.endsWith(".svg")).sort();
const slugOf = (file: string) => file.replace(/\.svg$/, "");
const sprite = () => buildSprite(logoFiles().map((file) => ({ slug: slugOf(file), source: readFileSync(join(DIR, file), "utf8") })));

function check(): string[] {
  const problems: string[] = [];
  const sources = readSources();
  const files = logoFiles();
  const named = new Set<string>(Object.keys(TECH_LOGOS));
  for (const file of files) {
    const slug = slugOf(file);
    for (const problem of checkLogoSvg(readFileSync(join(DIR, file), "utf8"))) problems.push(`${file}: ${problem}`);
    if (!named.has(slug)) problems.push(`${file}: no name in TECH_LOGOS (src/lib/tech/logos.ts)`);
    const source = sources[slug];
    if (!source) problems.push(`${file}: no record in sources.json`);
    else if (!FREE.has(source.license)) problems.push(`${file}: licence "${source.license}" is not CC0 or public domain`);
  }
  const present = new Set(files.map(slugOf));
  for (const slug of named) if (!present.has(slug)) problems.push(`TECH_LOGOS.${slug}: no file ${slug}.svg`);
  for (const slug of Object.keys(sources)) if (!present.has(slug)) problems.push(`sources.json: "${slug}" has no file`);
  let current = "";
  try {
    current = readFileSync(SPRITE, "utf8");
  } catch {
    /* missing: reported below */
  }
  if (current !== sprite()) problems.push("tech-logos.svg is not the sprite the files make: run with --write");
  return problems;
}

/** A number for a transform: short, and never "-0". */
const num = (n: number) => String(Number(n.toFixed(5)) || 0);

/**
 * LogoForge's one-colour file as a logo of the repository: only paths and
 * groups, without colour, title or size, in the 24×24 box. Anything else in it
 * stops the import, to be looked at by a person.
 */
function normalize(source: string, slug: string): { svg: string; changes: string[] } {
  const person = (what: string) => new Error(`${slug}: ${what} needs a person`);
  const changes: string[] = [];
  const bare = source.replace(/<(title|desc)>[^<]*<\/\1>/g, (_, name: string) => {
    changes.push(`<${name}> removed`);
    return "";
  });
  const { tags, problems } = readTags(bare);
  if (problems.length) throw person(problems.join("; "));
  const root = tags.shift();
  const end = tags.pop();
  if (root?.name !== "svg" || root.close || end?.name !== "svg" || !end.close) throw person("a file that is not one <svg>");
  const attrs = new Map(root.attrs);
  for (const name of attrs.keys()) {
    if (!["xmlns", "viewBox", "fill", "preserveAspectRatio"].includes(name)) throw person(`<svg ${name}>`);
  }
  if ((attrs.get("fill") ?? "currentColor") !== "currentColor") throw person("a colour of its own");
  const box = (attrs.get("viewBox") ?? "").trim().split(/[\s,]+/).map(Number);
  if (box.length !== 4 || box.some(Number.isNaN)) throw person("a file without viewBox");

  let inside = "";
  for (const tag of tags) {
    if (tag.name !== "path" && tag.name !== "g") throw person(`<${tag.name}>`);
    if (tag.close) {
      if (tag.name === "g") inside += "</g>";
      continue;
    }
    const keep: string[] = [];
    for (const [attr, value] of tag.attrs) {
      if (attr === "fill" && value === "currentColor") continue;
      if (attr === "d" || attr === "fill-rule" || attr === "clip-rule" || (tag.name === "g" && attr === "transform")) {
        keep.push(`${attr}="${value}"`);
      } else {
        throw person(`<${tag.name} ${attr}="${value}">`);
      }
    }
    const open = `<${tag.name}${keep.length ? " " + keep.join(" ") : ""}`;
    inside += tag.name === "path" || tag.selfClosing ? `${open}/>` : `${open}>`;
  }
  const [x, y, w, h] = box as [number, number, number, number];
  if (`${x} ${y} ${w} ${h}` !== LOGO_BOX) {
    const scale = 24 / Math.max(w, h);
    const dx = (24 - w * scale) / 2 - x * scale;
    const dy = (24 - h * scale) / 2 - y * scale;
    inside = `<g transform="translate(${num(dx)} ${num(dy)}) scale(${num(scale)})">${inside}</g>`;
    changes.push(`fitted from viewBox "${box.join(" ")}" into "${LOGO_BOX}"`);
  }
  changes.push("colour left to the text (fill removed)");
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${LOGO_BOX}">${inside}</svg>\n`, changes: [...new Set(changes)] };
}

type ForgeLogo = {
  slug: string;
  name: string;
  variants: string[];
  sources: Record<string, { origin: string; file: string | null; url: string | null; license: string }>;
};

function add(forge: string, slugs: string[]) {
  const logos: ForgeLogo[] = JSON.parse(readFileSync(join(forge, "data", "logos.json"), "utf8")).logos;
  const lock = JSON.parse(readFileSync(join(forge, "sources.lock.json"), "utf8"));
  const commit = execFileSync("git", ["-C", forge, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  const today = new Date().toISOString().slice(0, 10);
  const sources = readSources();
  for (const slug of slugs) {
    const logo = logos.find((entry) => entry.slug === slug);
    if (!logo) throw new Error(`${slug}: not in LogoForge`);
    const source = logo.sources["icon-mono"];
    if (!logo.variants.includes("icon-mono") || !source) throw new Error(`${slug}: LogoForge has no one-colour file`);
    if (!FREE.has(source.license)) throw new Error(`${slug}: licence "${source.license}", not CC0 or public domain`);
    const { svg, changes } = normalize(readFileSync(join(forge, "logos", slug, "icon-mono.svg"), "utf8"), slug);
    const problems = checkLogoSvg(svg);
    if (problems.length) throw new Error(`${slug}: ${problems.join("; ")}`);
    const upstreamFile = source.file ?? "";
    const upstream = source.origin.startsWith("simple-icons")
      ? `https://github.com/simple-icons/simple-icons/blob/${lock.simpleIcons.version}/icons/${upstreamFile}`
      : source.origin.startsWith("gilbarbara/logos")
        ? `https://github.com/gilbarbara/logos/blob/${lock.gilbarbara.sha}/logos/${upstreamFile}`
        : (source.url ?? source.origin);
    writeFileSync(join(DIR, `${slug}.svg`), svg);
    sources[slug] = {
      name: logo.name,
      from: `https://github.com/terravidhal/logoforge/blob/${commit}/logos/${slug}/icon-mono.svg`,
      file: `${slug}.svg`,
      upstream: source.origin.includes("derived") ? `${upstream} (one colour derived by LogoForge)` : upstream,
      license: source.license,
      retrieved: today,
      changes: changes.join("; "),
    };
    console.log(`${slug}: ${logo.name}, ${source.license}`);
  }
  const sorted = Object.fromEntries(Object.entries(sources).sort(([a], [b]) => (a < b ? -1 : 1)));
  writeFileSync(SOURCES, JSON.stringify(sorted, null, 2) + "\n");
  writeFileSync(SPRITE, sprite());
}

const [command, ...args] = process.argv.slice(2);
if (command === "add") {
  const [forge, ...slugs] = args;
  if (!forge || slugs.length === 0) {
    console.error("usage: tsx scripts/tech-logos.ts add <logoforge checkout> <slug>…");
    process.exit(2);
  }
  add(forge, slugs);
} else if (command === "--write") {
  writeFileSync(SPRITE, sprite());
  console.log(`tech-logos: ${logoFiles().length} logos in the sprite`);
} else {
  const problems = check();
  if (problems.length) {
    console.error(`tech-logos: ${problems.length} problem(s)\n  ${problems.join("\n  ")}`);
    process.exit(1);
  }
  console.log(`tech-logos: ${logoFiles().length} logos in shape, each with its record, and the sprite in step`);
}
