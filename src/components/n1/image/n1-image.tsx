import type { CSSProperties } from "react";
import { preload } from "react-dom";
import { N1_IMAGES, type N1ImageName } from "@/lib/n1/images";

type Props = {
  name: N1ImageName;
  /** Empty for decoration (every scene is). */
  alt: string;
  /** How wide it shows, as in `sizes`; the browser picks the width from it. */
  sizes: string;
  className?: string;
  style?: CSSProperties;
  /**
   * The art of the opening only: preloaded from the <head> with high priority
   * and never lazy. Any other image waits for the page to get near it.
   */
  priority?: boolean;
};

/** `srcset` of one format, every width the script wrote. */
export function srcSet(name: N1ImageName, format: "avif" | "webp"): string {
  return N1_IMAGES[name].variants.map((variant) => `${variant[format].src} ${variant.width}w`).join(", ");
}

/**
 * An image of N1 (src/lib/n1/images.ts): AVIF, then WebP, at the width the
 * screen needs, with its size declared so nothing moves when it arrives.
 * Served from /_next/static/media/ with a hash, never through next/image: the
 * art is placed by `transform`, and recoding it on the server would cost the
 * droplet for nothing. A server component: the manifest stays off the client.
 */
export function N1Image({ name, alt, sizes, className, style, priority = false }: Props) {
  const image = N1_IMAGES[name];
  const avif = srcSet(name, "avif");
  const fallback = image.variants.find((variant) => variant.width >= 960) ?? image.variants.at(-1)!;
  if (priority) {
    preload(fallback.avif.src, { as: "image", type: "image/avif", imageSrcSet: avif, imageSizes: sizes, fetchPriority: "high" });
  }
  return (
    <picture>
      <source type="image/avif" srcSet={avif} sizes={sizes} />
      <source type="image/webp" srcSet={srcSet(name, "webp")} sizes={sizes} />
      <img
        src={fallback.webp.src}
        alt={alt}
        width={image.width}
        height={image.height}
        className={className}
        style={style}
        loading={priority ? "eager" : "lazy"}
        decoding={priority ? "sync" : "async"}
        fetchPriority={priority ? "high" : undefined}
        draggable={false}
      />
    </picture>
  );
}
