import type { Dictionary } from "@/i18n/config";
import { DESTINATION_KEYS } from "@/lib/site/home";
import { globe, SHAPE_BOX } from "@/lib/site/shapes";
import { Destinations } from "./destinations";
import { HomeSection } from "./section";
import styles from "./home.module.css";

/** The globe of "About me": Goiânia marked, and a route to each destination, off until chosen. */
function Globe() {
  const { outline, grid, home, places } = globe();
  return (
    <svg className={styles.shape} viewBox={`0 0 ${SHAPE_BOX} ${SHAPE_BOX}`} aria-hidden="true" focusable="false" data-form="globe">
      <path d={outline} />
      {grid.map((d, i) => (
        <path key={i} d={d} className={styles.grid} />
      ))}
      {DESTINATION_KEYS.map((key) => (
        <g key={key} data-place={key} className={styles.place}>
          <path d={places[key].route} className={styles.route} />
          <circle cx={places[key].at[0]} cy={places[key].at[1]} r={5} />
        </g>
      ))}
      <circle cx={home[0]} cy={home[1]} r={7} className={styles.home} />
    </svg>
  );
}

export function About({ locale, dict }: { locale: string; dict: Dictionary }) {
  const t = dict.site.home.about;
  const products = dict.bigNumbers.items.projects.value;
  const facts = [
    [t.facts.base, t.facts.baseValue],
    [t.facts.languages, t.facts.languagesValue],
    [t.facts.sectors, t.facts.sectorsValue],
  ];

  return (
    <HomeSection locale={locale} id="about" name={dict.site.sections.about} side="right" visual={<Globe />}>
      <h2>{t.title}</h2>
      {t.paragraphs.map((paragraph) => (
        <p key={paragraph} className={styles.prose}>
          {paragraph.replace("{products}", products)}
        </p>
      ))}
      <dl className={styles.facts}>
        {facts.map(([term, value]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <h3 id="destinations-title" className={styles.subtitle}>
        {t.destinations.title}
      </h3>
      <p className={styles.prose}>{t.destinations.lead.replace("{home}", t.destinations.home)}</p>
      <Destinations section="about" label={t.destinations.title} names={t.destinations.names} />
    </HomeSection>
  );
}
