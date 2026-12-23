import type { StaticImageData } from "next/image";
import dg128Avif from "@/assets/n1/app-dg-128.avif";
import dg128Webp from "@/assets/n1/app-dg-128.webp";
import dg256Avif from "@/assets/n1/app-dg-256.avif";
import dg256Webp from "@/assets/n1/app-dg-256.webp";
import dx128Avif from "@/assets/n1/app-dx-128.avif";
import dx128Webp from "@/assets/n1/app-dx-128.webp";
import dx256Avif from "@/assets/n1/app-dx-256.avif";
import dx256Webp from "@/assets/n1/app-dx-256.webp";
import rh128Avif from "@/assets/n1/app-rh-128.avif";
import rh128Webp from "@/assets/n1/app-rh-128.webp";
import rh256Avif from "@/assets/n1/app-rh-256.avif";
import rh256Webp from "@/assets/n1/app-rh-256.webp";
import type { IconArt } from "./project-icon";

/**
 * The real app icons of the three products that have one (D16: Remote
 * Harness, Dermagenix, DoctorX), the same files as the phone of the home.
 * Read where the page is made (a server page, the backoffice's preview): a
 * client part of the site gets the addresses through props, and never these
 * imports, which carry a blurred preview each.
 */
const set = (small: StaticImageData, large: StaticImageData) => `${small.src} 128w, ${large.src} 256w`;

const ART: Record<string, IconArt> = {
  "remote-harness": { avif: set(rh128Avif, rh256Avif), webp: set(rh128Webp, rh256Webp), src: rh256Webp.src },
  "dermatology-ai-platform": { avif: set(dg128Avif, dg256Avif), webp: set(dg128Webp, dg256Webp), src: dg256Webp.src },
  "medical-shift-marketplace": { avif: set(dx128Avif, dx256Avif), webp: set(dx128Webp, dx256Webp), src: dx256Webp.src },
};

/** The app icon of a project, when it has one. */
export function projectArt(slug: string): IconArt | undefined {
  return ART[slug];
}
