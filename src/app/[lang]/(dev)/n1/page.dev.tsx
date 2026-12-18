import type { Metadata } from "next";
import { N1Image } from "@/components/n1/image/n1-image";
import { Accordion } from "@/components/n1/kit/accordion";
import { ButtonAnchor } from "@/components/n1/kit/button";
import { Icon } from "@/components/n1/kit/icon";
import { Kicker } from "@/components/n1/kit/kicker";
import { InlineAnchor } from "@/components/n1/kit/link";
import { NoticeOutlet } from "@/components/n1/kit/notice";
import { ICON_PATHS, type IconName } from "@/lib/n1/icons";
import { N1_IMAGES, N1_VECTORS, type N1ImageName } from "@/lib/n1/images";
import { readN1Dark, readN1PaperOverrides } from "@/lib/n1/tokens";
import { n1FontVars } from "../../../n1-fonts";
import { Interactive } from "./reference";
import styles from "./reference.module.css";
import "../../../n1.css";

export const metadata: Metadata = {
  title: "N1",
};

/**
 * The N1 reference: tokens, faces, every control of the kit and every image,
 * on the dark surface and on paper, dressed as the public site is. Not a
 * public screen (`*.dev.tsx`).
 */
export default function N1Page() {
  const dark = readN1Dark();
  const paper = readN1PaperOverrides();
  const colours = Object.entries(dark).filter(([, value]) => value.startsWith("#"));
  return (
    <main id="content" tabIndex={-1} className={`n1-root ${n1FontVars}`}>
      {(["dark", "paper"] as const).map((surface) => (
        <section key={surface} className={styles.section} data-surface={surface === "paper" ? "paper" : undefined}>
          <div className="frame">
            <Kicker>{surface === "paper" ? "Papel" : "Escuro"}</Kicker>
            <h1 className={styles.h1}>Referência N1</h1>
            <p className="lead">
              Tokens, tipos e o kit, como o site os usa. Um link no texto:{" "}
              <InlineAnchor href="https://example.com" target="_blank" newTabLabel="abre em outra aba">
                exemplo externo
              </InlineAnchor>
              .
            </p>
            <Interactive surface={surface} />
            <h2 className={styles.h2}>Acordeão</h2>
            <div className={styles.block}>
              {["GET /v1/contacts", "POST /v1/messages", "WS /v1/live"].map((route, i) => (
                <Accordion key={route} summary={<code>{route}</code>} name={`routes-${surface}`} open={i === 0}>
                  <p className="body">Explicação, detalhe técnico e exemplo da rota.</p>
                </Accordion>
              ))}
            </div>
            <div className={styles.row}>
              <ButtonAnchor variant="text" icon="download" href="/cv/marco-filho.pdf" download>
                Baixar CV
              </ButtonAnchor>
            </div>
          </div>
        </section>
      ))}

      <section className={styles.section}>
        <div className="frame">
          <Kicker>Cores</Kicker>
          <ul className={styles.swatches}>
            {colours.map(([name, value]) => (
              <li key={name}>
                <span className={styles.swatch} style={{ background: value }} />
                <code>{name}</code> <code>{value}</code>
                {paper[name] && <code> · papel {paper[name]}</code>}
              </li>
            ))}
          </ul>

          <Kicker>Ícones ({Object.keys(ICON_PATHS).length})</Kicker>
          <ul className={styles.icons}>
            {(Object.keys(ICON_PATHS) as IconName[]).map((name) => (
              <li key={name}>
                <Icon name={name} />
                <code>{name}</code>
              </li>
            ))}
          </ul>

          <Kicker>Imagens</Kicker>
          <ul className={styles.images}>
            {(Object.keys(N1_IMAGES) as N1ImageName[]).map((name) => (
              <li key={name}>
                <N1Image name={name} alt="" sizes="(max-width: 760px) 50vw, 20vw" priority={name === "top"} />
                <code>
                  {name} · {N1_IMAGES[name].width}×{N1_IMAGES[name].height}
                  {N1_IMAGES[name].alpha ? " · alfa" : ""}
                </code>
              </li>
            ))}
            {Object.entries(N1_VECTORS).map(([name, vector]) => (
              <li key={name}>
                {/* eslint-disable-next-line @next/next/no-img-element -- a drawing, served as it is */}
                <img src={vector.src.src} alt="" width={vector.width} height={vector.height} />
                <code>{name}.svg</code>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <NoticeOutlet />
    </main>
  );
}
