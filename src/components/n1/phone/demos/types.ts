/** An image of a demo, from the server's list (src/lib/n1/images.ts): AVIF and its WebP fallback. */
export type DemoPicture = { avif: string; webp: string };

export type DemoMedia = {
  /** Remote Harness's icon, in its header. */
  rh: DemoPicture;
  /** The agent's avatar, in Remote Harness. */
  agent: DemoPicture;
  /** DoctorX's wordmark (SVG). */
  doctorx: string;
};

/** What the phone gives every demo. */
export type DemoProps = {
  media: DemoMedia;
  /** "Copiado" | "Copied": the notice of a copy, in the page's language. */
  copied: string;
  /** "Reiniciar demonstração": the phone opens the demo again from its start. */
  restart: () => void;
};
