"use client";

/**
 * The editor of a project of the showcase (spec admin-portfolio-editor): every
 * field, in Portuguese and in English, with the preview beside it drawn by the
 * site's own components from what is in the form, so what is seen before
 * saving is what the site shows after. Leaving with changes not saved asks
 * first. The fields are uncontrolled (A15): the preview reads the form on each
 * change.
 */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Save, Trash2 } from "lucide-react";
import type { ActionResult } from "@/app/_actions/action-result";
import type { AdminDictionary, Locale } from "@/i18n/config";
import { fill } from "@/lib/admin/text";
import type { ProjectSeed, ProjectViewRow } from "@/lib/project-view";
import { useCommonLabels } from "@/components/admin/admin-locale";
import { FieldError, FieldHelp, RequiredHint, describedBy } from "@/components/admin/field-output";
import { FormField } from "@/components/admin/form-dialog";
import { submitKeepingValues, useFocusFirstInvalid } from "@/components/admin/form-submit";
import { useNotify } from "@/components/admin/notify";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ProjectPreview, previewRow, type PreviewLabels } from "./preview";

type Words = AdminDictionary["projectEditor"];
type Vocab = Pick<AdminDictionary["vocab"], "projectCategory" | "projectStatus">;

export type EditorProject = {
  id: string;
  slug: string;
  name: string;
  year: string;
  category: string;
  status: string;
  featured: boolean;
  monogram: string;
  accentFrom: string;
  accentTo: string;
  stack: string[];
  sourceVisibility: string;
  repoUrl: string | null;
  demoUrl: string | null;
  caseUrl: string | null;
  tagline: string | null;
  taglinePt: string | null;
  description: string | null;
  descriptionPt: string | null;
  role: string | null;
  rolePt: string | null;
  features: string[];
  featuresPt: string[];
  caseProblemPt: string | null;
  caseProblemEn: string | null;
  caseWorkPt: string | null;
  caseWorkEn: string | null;
  caseResultPt: string | null;
  caseResultEn: string | null;
  casePosition: number | null;
  coverImage: string | null;
};

const CATEGORIES = ["web", "mobile", "ai", "backend", "client"] as const;
const STATUSES = ["live", "internal", "nda", "archived"] as const;

/** Asks before leaving with changes not saved: a reload or a link of the backoffice. */
function useLeaveGuard(dirty: boolean) {
  const [leaving, setLeaving] = useState<string | null>(null);
  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    const click = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]");
      if (!(anchor instanceof HTMLAnchorElement) || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
      event.preventDefault();
      event.stopPropagation();
      setLeaving(`${url.pathname}${url.search}${url.hash}`);
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", click, true);
    };
  }, [dirty]);
  return { leaving, setLeaving };
}

function SelectField({
  id,
  name,
  label,
  options,
  defaultValue,
  value,
  onValueChange,
  help,
  error,
  required,
}: {
  id: string;
  name: string;
  label: string;
  options: { value: string; label: string }[];
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  help?: string;
  error?: string;
  required?: boolean;
}) {
  const [own, setOwn] = useState(defaultValue ?? options[0]?.value ?? "");
  const current = value ?? own;
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>
        {label}
        {required && <RequiredHint />}
      </Label>
      {/* The value travels in a hidden input, which the preview reads too. */}
      <input type="hidden" name={name} value={current} />
      <Select
        value={current}
        onValueChange={(next) => {
          setOwn(next);
          onValueChange?.(next);
        }}
      >
        <SelectTrigger
          id={id}
          className="w-full"
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy(help ? `${id}-help` : null, error ? `${id}-error` : null)}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {help && <FieldHelp id={`${id}-help`}>{help}</FieldHelp>}
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </div>
  );
}

function Section({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <fieldset className={className}>
      <legend className="pb-3 font-title text-xl font-[560]">{title}</legend>
      <div className="grid gap-5">{children}</div>
    </fieldset>
  );
}

export function ProjectEditor({
  project,
  images,
  seed,
  words,
  vocab,
  preview,
  action,
}: {
  project: EditorProject | null;
  images: ProjectViewRow["images"];
  seed: ProjectSeed;
  words: Words;
  vocab: Vocab;
  preview: Record<Locale, PreviewLabels>;
  action: (id: string | null, data: FormData) => Promise<ActionResult<{ id: string; slug: string }>>;
}) {
  const router = useRouter();
  const notify = useNotify();
  const common = useCommonLabels();
  const form = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isPending, startTransition] = useTransition();
  const [dirty, setDirty] = useState(false);
  // The preview starts from the project as it was drawn, then follows the form.
  const [row, setRow] = useState<ProjectViewRow>(() => rowOf(project, images));
  const [visibility, setVisibility] = useState(project?.sourceVisibility === "private" ? "private" : "public");
  const [cover, setCover] = useState(project?.coverImage ?? "");
  const [coverState, setCoverState] = useState<{ sending: string | null; error: string | null }>({ sending: null, error: null });
  const { leaving, setLeaving } = useLeaveGuard(dirty);
  useFocusFirstInvalid(form, errors);
  const f = words.fields;

  const changed = () => {
    if (!form.current) return;
    setDirty(true);
    setRow(previewRow(new FormData(form.current), images));
  };

  function onSubmit(data: FormData) {
    startTransition(async () => {
      const result = await action(project?.id ?? null, data).catch(
        (): ActionResult<{ id: string; slug: string }> => ({ ok: false, message: common.failed }),
      );
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        if (result.fieldErrors) notify.error(result.message);
        else notify.error(result.message, { action: { label: common.retry, onClick: () => form.current?.requestSubmit() } });
        return;
      }
      setErrors({});
      setDirty(false);
      notify.success(result.message ?? words.save);
      if (!project && result.data) router.push(`/admin/projects/${result.data.id}/edit`);
      else router.refresh();
    });
  }

  async function sendCover(file: File | undefined) {
    if (!file) return;
    setCoverState({ sending: file.name, error: null });
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/admin/upload", { method: "POST", body });
      const json = (await res.json().catch(() => ({}))) as { url?: string };
      if (!res.ok || !json.url) throw new Error("upload");
      setCover(json.url);
      setCoverState({ sending: null, error: null });
      setDirty(true);
      setTimeout(changed, 0);
    } catch {
      setCoverState({ sending: null, error: words.errors.coverImage });
      notify.error(words.errors.coverImage);
    }
  }

  const value = (name: keyof EditorProject, fallback = "") => {
    const raw = project?.[name];
    if (Array.isArray(raw)) return raw.join("\n");
    if (typeof raw === "string") return raw;
    return fallback;
  };
  const text = (name: keyof EditorProject, label: string, options: { rows?: number; help?: string; lang?: string; required?: boolean; type?: string; maxLength?: number } = {}) => (
    <FormField
      id={`project-${name}`}
      name={name}
      label={label}
      rows={options.rows}
      help={options.help}
      lang={options.lang}
      required={options.required}
      type={options.type}
      maxLength={options.maxLength}
      defaultValue={value(name)}
      error={errors[name]}
    />
  );

  return (
    <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_26rem]">
      <form
        ref={form}
        noValidate
        onInput={changed}
        onChange={changed}
        onSubmit={(event) => submitKeepingValues(event, onSubmit)}
        className="min-w-0 space-y-10"
        data-project-editor=""
      >
        <div className="grid gap-10 lg:grid-cols-2">
          <Section title={words.sections.identity}>
            {text("slug", f.slug, { required: true, help: f.slugHelp, maxLength: 80 })}
            {text("name", f.name, { required: true, maxLength: 120 })}
            {text("year", f.year, { required: true, help: f.yearHelp, maxLength: 40 })}
            <SelectField
              id="project-category"
              name="category"
              label={f.category}
              required
              onValueChange={() => setTimeout(changed, 0)}
              defaultValue={project?.category ?? "web"}
              error={errors.category}
              options={CATEGORIES.map((key) => ({ value: key, label: vocab.projectCategory[key] }))}
            />
            <SelectField
              id="project-status"
              name="status"
              label={f.status}
              required
              onValueChange={() => setTimeout(changed, 0)}
              defaultValue={project?.status ?? "live"}
              error={errors.status}
              options={STATUSES.map((key) => ({ value: key, label: vocab.projectStatus[key] }))}
            />
            <FeaturedField label={f.featured} help={f.featuredHelp} defaultChecked={project?.featured ?? false} onChange={changed} />
          </Section>

          <Section title={words.sections.icon}>
            {text("monogram", f.monogram, { required: true, help: f.monogramHelp, maxLength: 4 })}
            <FormField
              id="project-accentFrom"
              name="accentFrom"
              label={f.accentFrom}
              required
              help={f.accentHelp}
              defaultValue={value("accentFrom", "#4f6ef7")}
              error={errors.accentFrom}
            />
            <FormField
              id="project-accentTo"
              name="accentTo"
              label={f.accentTo}
              required
              help={f.accentHelp}
              defaultValue={value("accentTo", "#22d3ee")}
              error={errors.accentTo}
            />
            <div className="space-y-2">
              <Label htmlFor="project-cover">{f.cover}</Label>
              <input type="hidden" name="coverImage" value={cover} />
              {cover && (
                // Uploads are served by a route of this site; next/image would need it as a remote pattern.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={cover} alt="" className="h-32 w-full border border-border object-cover" />
              )}
              <div className="flex items-center gap-2">
                <Input
                  id="project-cover"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                  className="flex-1"
                  aria-invalid={Boolean(coverState.error)}
                  aria-describedby={describedBy("project-cover-help", coverState.error ? "project-cover-error" : null)}
                  onChange={(event) => void sendCover(event.currentTarget.files?.[0])}
                />
                {cover && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={f.coverRemove}
                    title={f.coverRemove}
                    onClick={() => {
                      setCover("");
                      setDirty(true);
                      setTimeout(changed, 0);
                    }}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                )}
              </div>
              <FieldHelp id="project-cover-help">
                {coverState.sending ? fill(f.coverSending, { name: coverState.sending }) : cover ? f.coverHelp : `${f.coverNone} ${f.coverHelp}`}
              </FieldHelp>
              <FieldError id="project-cover-error">{coverState.error ?? undefined}</FieldError>
            </div>
          </Section>
        </div>

        <Section title={words.sections.links}>
          <div className="grid gap-5 lg:grid-cols-2">
            <SelectField
              id="project-sourceVisibility"
              name="sourceVisibility"
              label={f.visibility}
              required
              help={f.visibilityHelp}
              value={visibility}
              onValueChange={(next) => {
                setVisibility(next);
                setTimeout(changed, 0);
              }}
              error={errors.sourceVisibility}
              options={[
                { value: "public", label: f.public },
                { value: "private", label: f.private },
              ]}
            />
            {visibility === "public" ? (
              text("repoUrl", f.repoUrl, { type: "url" })
            ) : (
              <input type="hidden" name="repoUrl" value="" />
            )}
            {text("demoUrl", f.demoUrl, { type: "url" })}
            {text("caseUrl", f.caseUrl, { type: "url" })}
          </div>
        </Section>

        <Section title={words.sections.stack}>{text("stack", f.stack, { required: true, rows: 3, help: f.stackHelp })}</Section>

        <Section title={words.sections.text}>
          <div className="grid gap-10 lg:grid-cols-2">
            {(["pt-BR", "en"] as const).map((lang) => {
              const suffix = lang === "pt-BR" ? "Pt" : "";
              return (
                <div key={lang} className="grid content-start gap-5" lang={lang} data-text-lang={lang}>
                  <h3 className="font-medium">{words.languages[lang]}</h3>
                  {text(`tagline${suffix}` as keyof EditorProject, f.tagline, { rows: 2, help: `${f.taglineHelp} ${f.blankHelp}` })}
                  {text(`description${suffix}` as keyof EditorProject, f.description, { rows: 6, help: f.descriptionHelp })}
                  {text(`role${suffix}` as keyof EditorProject, f.role, { rows: 4 })}
                  {text(`features${suffix}` as keyof EditorProject, f.features, { rows: 5, help: f.featuresHelp })}
                </div>
              );
            })}
          </div>
        </Section>

        <Section title={words.sections.case}>
          <SelectField
            id="project-casePosition"
            name="casePosition"
            label={f.casePosition}
            help={f.casePositionHelp}
            onValueChange={() => setTimeout(changed, 0)}
            defaultValue={project?.casePosition ? String(project.casePosition) : "none"}
            error={errors.casePosition}
            options={[
              { value: "none", label: f.noCase },
              ...[1, 2, 3].map((n) => ({ value: String(n), label: fill(f.position, { n }) })),
            ]}
          />
          <div className="grid gap-10 lg:grid-cols-2">
            {(["pt-BR", "en"] as const).map((lang) => {
              const suffix = lang === "pt-BR" ? "Pt" : "En";
              return (
                <div key={lang} className="grid content-start gap-5" lang={lang}>
                  <h3 className="font-medium">{words.languages[lang]}</h3>
                  {text(`caseProblem${suffix}` as keyof EditorProject, f.caseProblem, { rows: 3 })}
                  {text(`caseWork${suffix}` as keyof EditorProject, f.caseWork, { rows: 3 })}
                  {text(`caseResult${suffix}` as keyof EditorProject, f.caseResult, { rows: 3 })}
                </div>
              );
            })}
          </div>
        </Section>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
          <Button variant="ghost" asChild>
            <Link href="/admin/projects">{words.cancel}</Link>
          </Button>
          <Button type="submit" disabled={isPending}>
            <Save aria-hidden="true" />
            {isPending ? common.saving : project ? words.save : words.create}
          </Button>
        </div>
      </form>

      <aside className="min-w-0 xl:sticky xl:top-[calc(var(--admin-top,4rem)+1rem)] xl:self-start">
        <ProjectPreview row={row} seed={seed} labels={preview} words={{ ...words.preview, languages: words.languages }} />
      </aside>

      <AlertDialog open={leaving !== null} onOpenChange={(open) => !open && setLeaving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{words.leave.title}</AlertDialogTitle>
            <AlertDialogDescription>{words.leave.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel autoFocus>{words.leave.stay}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                const target = leaving;
                setDirty(false);
                setLeaving(null);
                if (target) router.push(target);
              }}
            >
              {words.leave.discard}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** The project as the form draws it, before anything is typed: the first preview. */
function rowOf(project: EditorProject | null, images: ProjectViewRow["images"]): ProjectViewRow {
  const data = new FormData();
  const put = (name: string, value: string | number | boolean | string[] | null | undefined, fallback = "") =>
    data.set(name, Array.isArray(value) ? value.join("\n") : value === null || value === undefined ? fallback : String(value));
  put("slug", project?.slug);
  put("name", project?.name);
  put("year", project?.year);
  put("category", project?.category, "web");
  put("status", project?.status, "live");
  put("featured", project?.featured ? "on" : "off");
  put("monogram", project?.monogram);
  put("accentFrom", project?.accentFrom, "#4f6ef7");
  put("accentTo", project?.accentTo, "#22d3ee");
  put("stack", project?.stack);
  put("sourceVisibility", project?.sourceVisibility, "public");
  for (const name of ["repoUrl", "demoUrl", "caseUrl", "coverImage", "tagline", "taglinePt", "description", "descriptionPt", "role", "rolePt", "features", "featuresPt", "caseProblemPt", "caseProblemEn", "caseWorkPt", "caseWorkEn", "caseResultPt", "caseResultEn"] as const) {
    put(name, project?.[name]);
  }
  put("casePosition", project?.casePosition ?? "none");
  return previewRow(data, images);
}

/** On or off at once; the value travels in a hidden input. */
function FeaturedField({
  label,
  help,
  defaultChecked,
  onChange,
}: {
  label: string;
  help: string;
  defaultChecked: boolean;
  onChange: () => void;
}) {
  const [checked, setChecked] = useState(defaultChecked);
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        <input type="hidden" name="featured" value={checked ? "on" : "off"} />
        <Switch
          id="project-featured"
          checked={checked}
          aria-describedby="project-featured-help"
          onCheckedChange={(next) => {
            setChecked(next);
            setTimeout(onChange, 0);
          }}
        />
        <Label htmlFor="project-featured">{label}</Label>
      </div>
      <FieldHelp id="project-featured-help">{help}</FieldHelp>
    </div>
  );
}
