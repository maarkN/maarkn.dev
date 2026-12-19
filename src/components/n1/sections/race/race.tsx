import type { CSSProperties } from "react";
import { OverviewTrigger } from "@/components/n1/chrome/overview";
import { N1Image } from "@/components/n1/image/n1-image";
import { ButtonAnchor } from "@/components/n1/kit/button";
import { Icon } from "@/components/n1/kit/icon";
import { N1_IMAGES } from "@/lib/n1/images";
import { REV_BARS } from "@/lib/n1/motion/speed";
import { BENCH, benchRatio, flowPaths, formatMs, restDial, windStyle, WIND } from "@/lib/n1/scenes/race";
import { site } from "@/lib/site";
import { pageHref } from "@/lib/site/pages";
import { Section } from "../shell";
import type { N1Words } from "../types";
import { Bench, type BenchRow } from "./bench";
import { RaceStage } from "./race-stage";
import { ProjectsLink, ReplayButton, StartClock, StartLink } from "./start-parts";
import { WindControl } from "./wind";
import styles from "./race.module.css";

/** The track under the car, a background: AVIF, then WebP, at the width of the layout (race.module.css). */
const roadSet = (width: number) => {
  const variant = N1_IMAGES.tarmac.variants.find((v) => v.width === width) ?? N1_IMAGES.tarmac.variants.at(-1)!;
  return `image-set(url("${variant.avif.src}") type("image/avif"), url("${variant.webp.src}") type("image/webp"))`;
};
const ROAD = { "--road-wide": roadSet(960), "--road-narrow": roadSet(640) } as CSSProperties;

/** The lines of air: the same 32 for every page, drawn once. */
const FLOW = flowPaths();
const WIND_START = windStyle(WIND.initial);
const REST = restDial();

/**
 * The race (group 4): the opening with the page's title, the engineering lap
 * and the performance lap, over one track that stays behind the three
 * (sticky, T10). All of it is the server's HTML, readable without
 * JavaScript; the scene (race-stage.tsx) and a few controls are islands.
 */
export function Race({ t, locale }: { t: N1Words; locale: string }) {
  const { start, engineering, performance } = t;
  const [first, ...rest] = start.name.split(" ");
  const [roleBefore, roleAfter] = start.role.split(" / ");
  const rows: BenchRow[] = BENCH.map(({ key, before, after }) => ({
    key,
    name: performance.operations[key],
    before: formatMs(before, locale, performance.unit),
    after: formatMs(after, locale, performance.unit),
    ratio: benchRatio(before, after),
  }));

  return (
    <RaceStage className={styles.race}>
      <div className={styles.art} aria-hidden="true" data-race="art" data-scene="">
        <div className={styles.lane} data-race="lane">
          <div className={styles.ground} data-race="ground">
            <div className={styles.road} style={ROAD} />
            <div className={styles.markings} />
            <i className={styles.gridbox} />
            <i className={`${styles.gridbox} ${styles.second}`} />
          </div>
          <div className={styles.trails} data-race="trails" />
          <div className={styles.carPosition} data-race="car-position">
            <div className={styles.inspection} data-race="inspection">
              <div className={styles.car} data-race="car">
                <N1Image
                  name="top"
                  alt=""
                  priority
                  sizes="(max-width: 760px) 62vw, 40vw"
                  className={styles.carImage}
                />
                <i className={styles.rear} />
              </div>
            </div>
          </div>
          <svg
            className={styles.flow}
            data-race="flow"
            viewBox="-240 -520 480 1040"
            preserveAspectRatio="none"
            focusable="false"
            style={{ "--wind": WIND_START.duration, strokeWidth: WIND_START.stroke } as CSSProperties}
          >
            {FLOW.map((path) => (
              <path
                key={path.d}
                d={path.d}
                stroke={path.stroke}
                opacity={path.opacity}
                strokeDasharray={path.dash}
                style={{ animationDelay: path.delay }}
              />
            ))}
          </svg>
        </div>
        <div className={styles.shade} data-race="shade" />
        <div className={`mono ${styles.tag}`} data-race="tag">
          <i />
          <span>{engineering.tag}</span>
        </div>
      </div>

      <section id="start" aria-labelledby="start-title" className={`${styles.lap} ${styles.intro}`}>
        <div className={`frame ${styles.frame}`}>
          <div className={styles.copy} data-race="copy">
            <p className={`mono ${styles.place}`}>
              <Icon name="pin" />
              <span>{start.place}</span>
              <StartClock zone={start.zone} />
            </p>
            <h1 id="start-title" tabIndex={-1} className={styles.name}>
              <span className={styles.nameLine}>
                <b>{first}</b>
              </span>{" "}
              <span className={styles.nameLine}>
                <b>
                  {rest.join(" ")}
                  <span className={styles.dot} aria-hidden="true">
                    .
                  </span>
                </b>
              </span>
            </h1>
            <p className={styles.role}>
              {roleAfter === undefined ? (
                start.role
              ) : (
                <>
                  {roleBefore} <em>/</em> {roleAfter}
                </>
              )}
            </p>
            <p className={`lead ${styles.lead}`} data-race="lead">
              {start.lead}
            </p>
            <div className={styles.actions} data-race="actions">
              <ProjectsLink locale={locale} className={styles.projects}>
                {start.projects}
              </ProjectsLink>
              <ButtonAnchor variant="text" icon="download" iconBefore href={site.cvPath} download className={styles.cv}>
                {start.cv}
              </ButtonAnchor>
            </div>
          </div>
          <div className={styles.foot} data-race="foot">
            <OverviewTrigger
              label={t.chrome.overview}
              summaryHref={pageHref(locale, "summary")}
              className={styles.overview}
            />
            <StartLink locale={locale} section="engineering" className={`mono ${styles.hint}`}>
              <span className={styles.mouse} aria-hidden="true" />
              <span>{start.scroll}</span>
            </StartLink>
            <div className={styles.hud}>
              <div className={styles.dial} aria-hidden="true">
                <div className={styles.rev} data-race="rev">
                  {Array.from({ length: REV_BARS }, (_, i) => (
                    <i key={i} data-lit={i < REST.lit ? "" : undefined} />
                  ))}
                </div>
                <span className={styles.speed} data-race="speed">
                  {REST.dial.split("").map((digit, i) => (
                    <span key={i}>{digit}</span>
                  ))}
                </span>
                <small>{start.unit}</small>
              </div>
              <ReplayButton label={start.replay} />
            </div>
          </div>
        </div>
      </section>

      <Section
        id="engineering"
        className={`${styles.lap} ${styles.engineering}`}
        frameClassName={`${styles.frame} ${styles.column}`}
        kicker={engineering.kicker}
        title={engineering.title}
      >
        <p className="body" data-enter="">
          {engineering.body}
        </p>
        <WindControl label={engineering.wind} unit={engineering.unit} />
      </Section>

      <Section
        id="performance"
        className={`${styles.lap} ${styles.performance}`}
        frameClassName={`${styles.frame} ${styles.column}`}
        kicker={performance.kicker}
        title={performance.title}
      >
        <p className="body" data-enter="">
          {performance.body}
        </p>
        <Bench
          label={performance.operations.label}
          rows={rows}
          beforeWord={performance.before}
          afterWord={performance.after}
        />
        <dl className={styles.benchList} data-enter="">
          {rows.map((row) => (
            <div key={row.key}>
              <dt>{row.name}</dt>
              <dd>
                <span className="sr-only">{performance.before} </span>
                {row.before} <Icon name="right" /> <span className="sr-only">{performance.after} </span>
                <strong>{row.after}</strong>
              </dd>
            </div>
          ))}
        </dl>
        <p className="fine" data-enter="">
          {performance.note}
        </p>
      </Section>
    </RaceStage>
  );
}
