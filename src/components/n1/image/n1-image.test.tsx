import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { N1_IMAGES } from "@/lib/n1/images";
import { N1Image } from "./n1-image";

describe("<N1Image>", () => {
  it("offers AVIF, then WebP, at every width written, with the size of the original declared", () => {
    const html = renderToStaticMarkup(<N1Image name="cockpit" alt="" sizes="100vw" />);
    const [avif, webp] = [...html.matchAll(/<source type="image\/(avif|webp)" srcSet="([^"]+)"/g)].map((m) => m[2]);
    expect(avif.split(", ")).toHaveLength(N1_IMAGES.cockpit.variants.length);
    expect(avif).toMatch(/\.avif 640w/);
    expect(webp).toMatch(/\.webp 1672w$/);
    expect(html).toMatch(new RegExp(`width="${N1_IMAGES.cockpit.width}" height="${N1_IMAGES.cockpit.height}"`));
    expect(html).toMatch(/loading="lazy" decoding="async"/);
    expect(html).not.toMatch(/fetchPriority|rel="preload"/);
  });

  it("preloads and raises the priority of the art of the opening only", () => {
    const html = renderToStaticMarkup(
      <>
        <N1Image name="top" alt="" sizes="60vw" priority />
        <N1Image name="tarmac" alt="" sizes="100vw" />
      </>,
    );
    expect(html.match(/rel="preload"/g)).toHaveLength(1);
    expect(html).toMatch(/<link rel="preload"[^>]*as="image"[^>]*imageSrcSet="[^"]*top-640[^"]*"/);
    expect(html).toMatch(/fetchPriority="high"/);
    expect(html.match(/fetchPriority="high"/g)).toHaveLength(2); // the preload and the <img>
    expect(html).toMatch(/loading="eager"/);
  });
});
