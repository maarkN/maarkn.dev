"use client";

import Image from "next/image";
import { createContext, use, useEffect, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { HoloIconButton } from "@/components/holo/button";
import { HoloScreen } from "@/components/holo/card";
import { HoloDialog } from "@/components/holo/dialog";
import { plainClick } from "@/components/site/links";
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
  position: string;
  previous: string;
  next: string;
  close: string;
};

type Gallery = { name: string; images: GalleryImage[]; labels: GalleryLabels; show: (index: number) => void };

const GalleryContext = createContext<Gallery | null>(null);

function useGallery(): Gallery {
  const gallery = use(GalleryContext);
  if (!gallery) throw new Error("a gallery screen outside <ProjectGallery>");
  return gallery;
}

/**
 * The images of a project and the window that enlarges them. Whatever is
 * inside can open the window at an image: the screen at the top of the detail
 * and the gallery section. In the window the arrows walk the images, both
 * ways and around; `Esc`, the button or a click outside close it.
 */
export function ProjectGallery({
  name,
  images,
  labels,
  children,
}: {
  name: string;
  images: GalleryImage[];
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
      <HoloDialog open={image !== null} onClose={() => setOpen(null)} title={name} closeLabel={labels.close} width={1120}>
        {image && open !== null && (
          <figure className={styles.viewer}>
            <div className={styles.viewerStage}>
              <Image
                key={image.url}
                src={image.url}
                alt={image.alt}
                width={1600}
                height={1000}
                sizes="(min-width: 1180px) 1060px, 100vw"
                className={styles.viewerImage}
              />
            </div>
            <figcaption className={styles.viewerCaption}>
              {image.caption && <span lang={image.captionLang}>{image.caption}</span>}
              <span className={styles.viewerPosition} aria-live="polite">
                {fill(labels.position, { current: open + 1, total })}
              </span>
            </figcaption>
            {total > 1 && (
              <div className={styles.viewerNav}>
                <HoloIconButton label={labels.previous} onClick={() => go(-1)}>
                  <ChevronLeft aria-hidden="true" />
                </HoloIconButton>
                <HoloIconButton label={labels.next} onClick={() => go(1)}>
                  <ChevronRight aria-hidden="true" />
                </HoloIconButton>
              </div>
            )}
          </figure>
        )}
      </HoloDialog>
    </GalleryContext>
  );
}

/** One image as a projected screen; choosing it enlarges it. */
export function GalleryScreen({
  index,
  heading = "h3",
  priority = false,
}: {
  index: number;
  heading?: "h2" | "h3";
  priority?: boolean;
}) {
  const { images, labels, show } = useGallery();
  const image = images[index];
  if (!image) return null;
  // A link to the image, which the click takes over to enlarge it here: without
  // JavaScript, or opened apart, the link still shows it.
  return (
    <div className={styles.galleryItem}>
      <HoloScreen
        title={image.caption ?? fill(labels.image, { n: index + 1 })}
        titleLang={image.caption ? image.captionLang : undefined}
        heading={heading}
        seed={image.url}
        href={image.url}
        prefetch={false}
        onClick={(event) => {
          if (!plainClick(event)) return;
          event.preventDefault();
          show(index);
        }}
        media={
          <Image
            src={image.url}
            alt={image.alt}
            width={1280}
            height={720}
            sizes="(min-width: 1180px) 760px, 100vw"
            priority={priority}
          />
        }
      />
    </div>
  );
}

/** Every image, in the order Marco gave them. */
export function GalleryGrid() {
  const { images } = useGallery();
  return (
    <ul className={styles.gallery}>
      {images.map((image, index) => (
        <li key={`${image.url}-${index}`}>
          <GalleryScreen index={index} />
        </li>
      ))}
    </ul>
  );
}
