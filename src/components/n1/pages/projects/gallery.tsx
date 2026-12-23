"use client";

import Image from "next/image";
import { createContext, use, useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { plainClick } from "@/components/n1/chrome/links";
import { IconButton } from "@/components/n1/kit/button";
import { Dialog } from "@/components/n1/kit/dialog";
import { fill } from "@/lib/admin/text";
import styles from "./projects.module.css";

export type GalleryImage = {
  url: string;
  /** Text alternative: the project's name and the number. The caption is beside the image. */
  alt: string;
  caption: string | null;
  captionLang?: string;
};

export type GalleryLabels = {
  image: string;
  /** The name of the screen's link: "Enlarge {image}". */
  enlarge: string;
  position: string;
  previous: string;
  next: string;
  close: string;
};

type Gallery = { name: string; images: readonly GalleryImage[]; labels: GalleryLabels; show: (index: number) => void };

const GalleryContext = createContext<Gallery | null>(null);

function useGallery(): Gallery {
  const gallery = use(GalleryContext);
  if (!gallery) throw new Error("a gallery image outside <ProjectGallery>");
  return gallery;
}

/** A link to the image, which a plain click takes over to enlarge it here; opened apart, it still shows it. */
function useOpen(index: number) {
  const { show } = useGallery();
  return (event: MouseEvent) => {
    if (!plainClick(event)) return;
    event.preventDefault();
    show(index);
  };
}

/**
 * The images of a project and the window that enlarges them, whole (never
 * cropped). Whatever is inside can open the window at an image: the screen at
 * the top and the gallery. In the window the arrows (buttons and ← →) walk the
 * images both ways and around; `Esc`, the button or a click outside close it.
 */
export function ProjectGallery({
  name,
  images,
  labels,
  children,
}: {
  name: string;
  images: readonly GalleryImage[];
  labels: GalleryLabels;
  children: ReactNode;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const total = images.length;
  const go = (step: number) => setOpen((index) => (index === null ? null : (index + step + total) % total));

  useEffect(() => {
    if (open === null || total < 2) return;
    const walk = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (!step) return;
      event.preventDefault();
      setOpen((index) => (index === null ? null : (index + step + total) % total));
    };
    document.addEventListener("keydown", walk);
    return () => document.removeEventListener("keydown", walk);
  }, [open, total]);

  const image = open === null ? null : images[open];

  return (
    <GalleryContext value={{ name, images, labels, show: setOpen }}>
      {children}
      <Dialog open={image !== null} onClose={() => setOpen(null)} title={name} closeLabel={labels.close} width={1180}>
        {image && open !== null && (
          <figure className={styles.viewer}>
            <div className={styles.viewerStage}>
              <Image
                key={image.url}
                src={image.url}
                alt={image.alt}
                width={1600}
                height={1000}
                sizes="(min-width: 1220px) 1120px, 100vw"
              />
            </div>
            <figcaption>
              {image.caption && <span lang={image.captionLang}>{image.caption}</span>}
              <span className="mono" aria-live="polite">
                {fill(labels.position, { current: open + 1, total })}
              </span>
            </figcaption>
            {total > 1 && (
              <div className={styles.viewerNav}>
                <IconButton icon="left" label={labels.previous} aria-keyshortcuts="ArrowLeft" onClick={() => go(-1)} />
                <IconButton icon="right" label={labels.next} aria-keyshortcuts="ArrowRight" onClick={() => go(1)} />
              </div>
            )}
          </figure>
        )}
      </Dialog>
    </GalleryContext>
  );
}

/** The first image, at the top of the page, whole; choosing it enlarges it. */
export function GalleryScreen() {
  const { images, labels } = useGallery();
  const open = useOpen(0);
  const image = images[0];
  if (!image) return null;
  return (
    <figure className={styles.screen}>
      <a href={image.url} onClick={open} aria-label={fill(labels.enlarge, { image: image.alt })}>
        <Image src={image.url} alt={image.alt} width={1600} height={1000} sizes="(min-width: 1220px) 1180px, 100vw" priority />
      </a>
      {image.caption && (
        <figcaption lang={image.captionLang} className="fine">
          {image.caption}
        </figcaption>
      )}
    </figure>
  );
}

function Shot({ image, index }: { image: GalleryImage; index: number }) {
  const { labels } = useGallery();
  const open = useOpen(index);
  return (
    <div className={styles.shot}>
      <Image src={image.url} alt={image.alt} width={1280} height={800} sizes="(min-width: 1220px) 380px, (min-width: 700px) 45vw, 100vw" />
      <h3>
        <a href={image.url} onClick={open}>
          {image.caption ? <span lang={image.captionLang}>{image.caption}</span> : fill(labels.image, { n: index + 1 })}
        </a>
      </h3>
    </div>
  );
}

/** Every image, in the order Marco gave them, each with its caption as the name of its link. */
export function GalleryGrid() {
  const { images } = useGallery();
  return (
    <ul className={styles.gallery}>
      {images.map((image, index) => (
        <li key={`${image.url}-${index}`}>
          <Shot image={image} index={index} />
        </li>
      ))}
    </ul>
  );
}
