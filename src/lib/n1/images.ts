/*
 * Written by scripts/n1-images.ts: do not edit by hand. The images of N1,
 * one entry per original, with the size of the original and, per width, the
 * AVIF and the WebP the bundler publishes with a hash in /_next/static/media/.
 *
 * Read on the server only (<N1Image>, src/components/n1/image/): each import
 * carries a small blurred preview, which a client component would ship in its
 * JavaScript. A client component gets the addresses it needs through props.
 */
import type { StaticImageData } from "next/image";
import top500Avif from "@/assets/n1/top-500.avif";
import top500Webp from "@/assets/n1/top-500.webp";
import top640Avif from "@/assets/n1/top-640.avif";
import top640Webp from "@/assets/n1/top-640.webp";
import top760Avif from "@/assets/n1/top-760.avif";
import top760Webp from "@/assets/n1/top-760.webp";
import top960Avif from "@/assets/n1/top-960.avif";
import top960Webp from "@/assets/n1/top-960.webp";
import tarmac640Avif from "@/assets/n1/tarmac-640.avif";
import tarmac640Webp from "@/assets/n1/tarmac-640.webp";
import tarmac960Avif from "@/assets/n1/tarmac-960.avif";
import tarmac960Webp from "@/assets/n1/tarmac-960.webp";
import racer640Avif from "@/assets/n1/racer-640.avif";
import racer640Webp from "@/assets/n1/racer-640.webp";
import racer960Avif from "@/assets/n1/racer-960.avif";
import racer960Webp from "@/assets/n1/racer-960.webp";
import racer1440Avif from "@/assets/n1/racer-1440.avif";
import racer1440Webp from "@/assets/n1/racer-1440.webp";
import helmet640Avif from "@/assets/n1/helmet-640.avif";
import helmet640Webp from "@/assets/n1/helmet-640.webp";
import helmet960Avif from "@/assets/n1/helmet-960.avif";
import helmet960Webp from "@/assets/n1/helmet-960.webp";
import helmet1402Avif from "@/assets/n1/helmet-1402.avif";
import helmet1402Webp from "@/assets/n1/helmet-1402.webp";
import cockpit640Avif from "@/assets/n1/cockpit-640.avif";
import cockpit640Webp from "@/assets/n1/cockpit-640.webp";
import cockpit960Avif from "@/assets/n1/cockpit-960.avif";
import cockpit960Webp from "@/assets/n1/cockpit-960.webp";
import cockpit1440Avif from "@/assets/n1/cockpit-1440.avif";
import cockpit1440Webp from "@/assets/n1/cockpit-1440.webp";
import cockpit1672Avif from "@/assets/n1/cockpit-1672.avif";
import cockpit1672Webp from "@/assets/n1/cockpit-1672.webp";
import flightdeck640Avif from "@/assets/n1/flightdeck-640.avif";
import flightdeck640Webp from "@/assets/n1/flightdeck-640.webp";
import flightdeck960Avif from "@/assets/n1/flightdeck-960.avif";
import flightdeck960Webp from "@/assets/n1/flightdeck-960.webp";
import flightdeck1440Avif from "@/assets/n1/flightdeck-1440.avif";
import flightdeck1440Webp from "@/assets/n1/flightdeck-1440.webp";
import flightdeck1774Avif from "@/assets/n1/flightdeck-1774.avif";
import flightdeck1774Webp from "@/assets/n1/flightdeck-1774.webp";
import intercom640Avif from "@/assets/n1/intercom-640.avif";
import intercom640Webp from "@/assets/n1/intercom-640.webp";
import intercom960Avif from "@/assets/n1/intercom-960.avif";
import intercom960Webp from "@/assets/n1/intercom-960.webp";
import intercom1122Avif from "@/assets/n1/intercom-1122.avif";
import intercom1122Webp from "@/assets/n1/intercom-1122.webp";
import cabin640Avif from "@/assets/n1/cabin-640.avif";
import cabin640Webp from "@/assets/n1/cabin-640.webp";
import cabin960Avif from "@/assets/n1/cabin-960.avif";
import cabin960Webp from "@/assets/n1/cabin-960.webp";
import cabin1440Avif from "@/assets/n1/cabin-1440.avif";
import cabin1440Webp from "@/assets/n1/cabin-1440.webp";
import cabin1817Avif from "@/assets/n1/cabin-1817.avif";
import cabin1817Webp from "@/assets/n1/cabin-1817.webp";
import hangar640Avif from "@/assets/n1/hangar-640.avif";
import hangar640Webp from "@/assets/n1/hangar-640.webp";
import hangar960Avif from "@/assets/n1/hangar-960.avif";
import hangar960Webp from "@/assets/n1/hangar-960.webp";
import hangar1440Avif from "@/assets/n1/hangar-1440.avif";
import hangar1440Webp from "@/assets/n1/hangar-1440.webp";
import hangar1817Avif from "@/assets/n1/hangar-1817.avif";
import hangar1817Webp from "@/assets/n1/hangar-1817.webp";
import phones640Avif from "@/assets/n1/phones-640.avif";
import phones640Webp from "@/assets/n1/phones-640.webp";
import phones960Avif from "@/assets/n1/phones-960.avif";
import phones960Webp from "@/assets/n1/phones-960.webp";
import phones1402Avif from "@/assets/n1/phones-1402.avif";
import phones1402Webp from "@/assets/n1/phones-1402.webp";
import pilot460Avif from "@/assets/n1/pilot-460.avif";
import pilot460Webp from "@/assets/n1/pilot-460.webp";
import appRh128Avif from "@/assets/n1/app-rh-128.avif";
import appRh128Webp from "@/assets/n1/app-rh-128.webp";
import appRh256Avif from "@/assets/n1/app-rh-256.avif";
import appRh256Webp from "@/assets/n1/app-rh-256.webp";
import appDg128Avif from "@/assets/n1/app-dg-128.avif";
import appDg128Webp from "@/assets/n1/app-dg-128.webp";
import appDg256Avif from "@/assets/n1/app-dg-256.avif";
import appDg256Webp from "@/assets/n1/app-dg-256.webp";
import appDx128Avif from "@/assets/n1/app-dx-128.avif";
import appDx128Webp from "@/assets/n1/app-dx-128.webp";
import appDx256Avif from "@/assets/n1/app-dx-256.avif";
import appDx256Webp from "@/assets/n1/app-dx-256.webp";
import agent144Avif from "@/assets/n1/agent-144.avif";
import agent144Webp from "@/assets/n1/agent-144.webp";
import doctorxSvg from "@/assets/n1/doctorx.svg";

export type N1ImageVariant = { width: number; avif: StaticImageData; webp: StaticImageData };
export type N1ImageEntry = { width: number; height: number; alpha: boolean; variants: readonly N1ImageVariant[] };

export const N1_IMAGES = {
  /** The car seen from above, on the track of the opening. */
  "top": {
    width: 1024,
    height: 1536,
    alpha: true,
    variants: [
      { width: 500, avif: top500Avif, webp: top500Webp },
      { width: 640, avif: top640Avif, webp: top640Webp },
      { width: 760, avif: top760Avif, webp: top760Webp },
      { width: 960, avif: top960Avif, webp: top960Webp },
    ],
  },
  /** The track under the car. */
  "tarmac": {
    width: 1024,
    height: 1536,
    alpha: false,
    variants: [
      { width: 640, avif: tarmac640Avif, webp: tarmac640Webp },
      { width: 960, avif: tarmac960Avif, webp: tarmac960Webp },
    ],
  },
  /** The car in the wind tunnel, Stack. */
  "racer": {
    width: 1536,
    height: 1024,
    alpha: true,
    variants: [
      { width: 640, avif: racer640Avif, webp: racer640Webp },
      { width: 960, avif: racer960Avif, webp: racer960Webp },
      { width: 1440, avif: racer1440Avif, webp: racer1440Webp },
    ],
  },
  /** The helmet, About me. */
  "helmet": {
    width: 1402,
    height: 1122,
    alpha: true,
    variants: [
      { width: 640, avif: helmet640Avif, webp: helmet640Webp },
      { width: 960, avif: helmet960Avif, webp: helmet960Webp },
      { width: 1402, avif: helmet1402Avif, webp: helmet1402Webp },
    ],
  },
  /** F1 cockpit, the first scene of the flight. */
  "cockpit": {
    width: 1672,
    height: 941,
    alpha: false,
    variants: [
      { width: 640, avif: cockpit640Avif, webp: cockpit640Webp },
      { width: 960, avif: cockpit960Avif, webp: cockpit960Webp },
      { width: 1440, avif: cockpit1440Avif, webp: cockpit1440Webp },
      { width: 1672, avif: cockpit1672Avif, webp: cockpit1672Webp },
    ],
  },
  /** Airliner flight deck, the flight. */
  "flightdeck": {
    width: 1774,
    height: 887,
    alpha: false,
    variants: [
      { width: 640, avif: flightdeck640Avif, webp: flightdeck640Webp },
      { width: 960, avif: flightdeck960Avif, webp: flightdeck960Webp },
      { width: 1440, avif: flightdeck1440Avif, webp: flightdeck1440Webp },
      { width: 1774, avif: flightdeck1774Avif, webp: flightdeck1774Webp },
    ],
  },
  /** The cabin intercom, the flight. */
  "intercom": {
    width: 1122,
    height: 1402,
    alpha: false,
    variants: [
      { width: 640, avif: intercom640Avif, webp: intercom640Webp },
      { width: 960, avif: intercom960Avif, webp: intercom960Webp },
      { width: 1122, avif: intercom1122Avif, webp: intercom1122Webp },
    ],
  },
  /** The cabin, the flight. */
  "cabin": {
    width: 1817,
    height: 866,
    alpha: false,
    variants: [
      { width: 640, avif: cabin640Avif, webp: cabin640Webp },
      { width: 960, avif: cabin960Avif, webp: cabin960Webp },
      { width: 1440, avif: cabin1440Avif, webp: cabin1440Webp },
      { width: 1817, avif: cabin1817Avif, webp: cabin1817Webp },
    ],
  },
  /** The hangar, Contact. */
  "hangar": {
    width: 1817,
    height: 866,
    alpha: false,
    variants: [
      { width: 640, avif: hangar640Avif, webp: hangar640Webp },
      { width: 960, avif: hangar960Avif, webp: hangar960Webp },
      { width: 1440, avif: hangar1440Avif, webp: hangar1440Webp },
      { width: 1817, avif: hangar1817Avif, webp: hangar1817Webp },
    ],
  },
  /** The phone's wallpaper, Projects. */
  "phones": {
    width: 1402,
    height: 1122,
    alpha: false,
    variants: [
      { width: 640, avif: phones640Avif, webp: phones640Webp },
      { width: 960, avif: phones960Avif, webp: phones960Webp },
      { width: 1402, avif: phones1402Avif, webp: phones1402Webp },
    ],
  },
  /** Marco's photo, About me. */
  "pilot": {
    width: 460,
    height: 460,
    alpha: false,
    variants: [
      { width: 460, avif: pilot460Avif, webp: pilot460Webp },
    ],
  },
  /** Remote Harness app icon, on the phone. */
  "app-rh": {
    width: 1024,
    height: 1024,
    alpha: false,
    variants: [
      { width: 128, avif: appRh128Avif, webp: appRh128Webp },
      { width: 256, avif: appRh256Avif, webp: appRh256Webp },
    ],
  },
  /** Dermagenix app icon, on the phone. */
  "app-dg": {
    width: 1024,
    height: 1024,
    alpha: false,
    variants: [
      { width: 128, avif: appDg128Avif, webp: appDg128Webp },
      { width: 256, avif: appDg256Avif, webp: appDg256Webp },
    ],
  },
  /** DoctorX app icon, on the phone. */
  "app-dx": {
    width: 256,
    height: 256,
    alpha: true,
    variants: [
      { width: 128, avif: appDx128Avif, webp: appDx128Webp },
      { width: 256, avif: appDx256Avif, webp: appDx256Webp },
    ],
  },
  /** The agent's avatar, in the Remote Harness demo. */
  "agent": {
    width: 144,
    height: 144,
    alpha: true,
    variants: [
      { width: 144, avif: agent144Avif, webp: agent144Webp },
    ],
  },
} as const satisfies Record<string, N1ImageEntry>;

export type N1ImageName = keyof typeof N1_IMAGES;

export const N1_VECTORS = {
  /** DoctorX wordmark, in its demo. */
  "doctorx": { width: 1891.02, height: 390.16, src: doctorxSvg },
} as const satisfies Record<string, { width: number; height: number; src: StaticImageData }>;
