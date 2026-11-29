import type { Dictionary } from "@/i18n/config";
import { PROCESS_LOOPS } from "@/lib/site/home";
import { ProcessSteps } from "./process-steps";
import { HomeSection, Shape } from "./section";
import styles from "./home.module.css";

export function Process({ locale, dict }: { locale: string; dict: Dictionary }) {
  const t = dict.site.home.process;
  return (
    <HomeSection locale={locale} id="process" name={dict.site.sections.process} side="right" visual={<Shape name="ribbon" />} className={styles.wide}>
      <h2>{t.title}</h2>
      <ProcessSteps
        steps={t.steps}
        loops={PROCESS_LOOPS.map(({ key, from, to }) => ({ key, from, to, label: t.loops[key], between: t.loops.between }))}
        labels={{ list: t.label, step: t.step, happens: t.happens, part: t.part, get: t.get }}
      />
    </HomeSection>
  );
}
