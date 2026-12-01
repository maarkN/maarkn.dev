"use client";

import { useState } from "react";
import type { Dictionary, Locale } from "@/i18n/config";
import { langAttr } from "@/lib/project-resolve";
import { projectView, type ProjectSeed, type ProjectViewRow } from "@/lib/project-view";
import { ProjectMeta } from "@/components/site/projects/detail";
import { ProjectCard } from "@/components/site/projects/project-card";
import { ProjectIcon } from "@/components/site/projects/project-icon";
import styles from "@/components/site/projects/projects.module.css";
import { Button } from "@/components/ui/button";

/** What the preview needs of the site's dictionary, in one language. */
export type PreviewLabels = Pick<Dictionary["projects"], "categories" | "statuses"> & {
  detail: Pick<Dictionary["projects"]["detail"], "code"> & {
    sections: Pick<Dictionary["projects"]["detail"]["sections"], "what" | "role" | "delivered">;
  };
};

export type PreviewWords = {
  title: string;
  description: string;
  card: string;
  top: string;
  languages: Record<Locale, string> & { label: string };
};

/** The values of the editor's form, as the columns the site reads (`ProjectViewRow`). */
export function previewRow(data: FormData, images: ProjectViewRow["images"]): ProjectViewRow {
  const text = (name: string) => {
    const value = data.get(name);
    return typeof value === "string" ? value.trim() : "";
  };
  const orNull = (name: string) => text(name) || null;
  // The same splitting as the action: stack by line or comma, sentences by line.
  const list = (name: string) => text(name).split(/[\n,]/).map((item) => item.trim()).filter(Boolean);
  const lines = (name: string) => text(name).split("\n").map((item) => item.trim()).filter(Boolean);
  const position = text("casePosition");
  const featured = text("featured");
  return {
    slug: text("slug"),
    name: text("name"),
    year: text("year"),
    category: text("category") || "web",
    status: text("status") || "live",
    featured: featured === "on" || featured === "true",
    monogram: text("monogram").toUpperCase(),
    accentFrom: text("accentFrom"),
    accentTo: text("accentTo"),
    stackJson: JSON.stringify(list("stack")),
    sourceVisibility: text("sourceVisibility") || "public",
    repoUrl: text("sourceVisibility") === "private" ? null : orNull("repoUrl"),
    demoUrl: orNull("demoUrl"),
    caseUrl: orNull("caseUrl"),
    coverImage: orNull("coverImage"),
    tagline: orNull("tagline"),
    taglinePt: orNull("taglinePt"),
    description: orNull("description"),
    descriptionPt: orNull("descriptionPt"),
    role: orNull("role"),
    rolePt: orNull("rolePt"),
    featuresJson: JSON.stringify(lines("features")),
    featuresPtJson: JSON.stringify(lines("featuresPt")),
    caseProblemEn: orNull("caseProblemEn"),
    caseProblemPt: orNull("caseProblemPt"),
    caseWorkEn: orNull("caseWorkEn"),
    caseWorkPt: orNull("caseWorkPt"),
    caseResultEn: orNull("caseResultEn"),
    caseResultPt: orNull("caseResultPt"),
    casePosition: position && position !== "none" ? Number(position) : null,
    images,
  };
}

/**
 * The project as the site shows it, from what is in the form, by the site's
 * own components and the same reading (`projectView`): the card of the list,
 * the top of its page and what it delivered. `inert`: a preview is looked at,
 * never clicked or tabbed into.
 */
export function ProjectPreview({
  row,
  seed,
  labels,
  words,
  initialLang = "pt-BR",
}: {
  row: ProjectViewRow;
  seed: ProjectSeed;
  labels: Record<Locale, PreviewLabels>;
  words: PreviewWords;
  /** The language it opens in; the buttons above it change it. */
  initialLang?: Locale;
}) {
  const [lang, setLang] = useState<Locale>(initialLang);
  const project = projectView(row, lang, seed);
  const site = labels[lang];
  const { tagline, description, role, features } = project;

  return (
    <section aria-labelledby="preview-title" className="space-y-4" data-preview="">
      <div className="space-y-1">
        <h2 id="preview-title" className="font-title text-xl font-[560]">
          {words.title}
        </h2>
        <p className="text-sm text-muted-foreground">{words.description}</p>
      </div>
      <div role="group" aria-label={words.languages.label} className="flex gap-2">
        {(["pt-BR", "en"] as const).map((value) => (
          <Button
            key={value}
            type="button"
            size="sm"
            variant={value === lang ? "default" : "outline"}
            aria-pressed={value === lang}
            onClick={() => setLang(value)}
          >
            {words.languages[value]}
          </Button>
        ))}
      </div>

      <div inert lang={lang} className="space-y-6" data-preview-lang={lang}>
        <div className="space-y-2">
          <h3 className="text-sm text-muted-foreground">{words.card}</h3>
          <ProjectCard project={project} locale={lang} labels={site} heading="h3" />
        </div>

        <div className="space-y-3">
          <h3 className="text-sm text-muted-foreground">{words.top}</h3>
          <div className={styles.head}>
            <ProjectIcon project={project} size="lg" />
            <div className={styles.title}>
              <p className="font-title text-2xl font-[560]" data-preview-name="">
                {project.name}
              </p>
              {tagline && (
                <p className={styles.tagline} lang={langAttr(tagline, lang)}>
                  {tagline.value}
                </p>
              )}
              <ProjectMeta project={project} labels={site} />
            </div>
          </div>
          {description && (
            <div className={styles.section}>
              <p className="font-medium">{site.detail.sections.what}</p>
              <p lang={langAttr(description, lang)}>{description.value}</p>
            </div>
          )}
          {role && (
            <div className={styles.section}>
              <p className="font-medium">{site.detail.sections.role}</p>
              <p lang={langAttr(role, lang)}>{role.value}</p>
            </div>
          )}
          {features && (
            <div className={styles.section} data-preview-delivered="">
              <p className="font-medium">{site.detail.sections.delivered}</p>
              <ul lang={langAttr(features, lang)} className={styles.delivered}>
                {features.value.map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
