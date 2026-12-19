"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { IconButton } from "@/components/n1/kit/button";
import { Field } from "@/components/n1/kit/field";
import { STAY } from "@/lib/n1/transition-types";
import { listHref, readQuery, type ProjectFilter } from "@/lib/site/projects";
import styles from "./projects.module.css";

/**
 * The search of the list. A plain GET form: without JavaScript the browser
 * sends it, with the filter in a hidden field. With it, the router goes to the
 * same address without an empty search and without moving the page.
 */
export function ProjectSearch({
  locale,
  filter,
  query,
  labels,
}: {
  locale: string;
  filter: ProjectFilter | null;
  query: string;
  labels: { search: string; submit: string };
}) {
  const router = useRouter();
  // What is typed follows the address: "Clear filters" empties it. Adjusted
  // while rendering, not in an effect, and never remounted: the focus stays.
  const [value, setValue] = useState(query);
  const [shown, setShown] = useState(query);
  if (shown !== query) {
    setShown(query);
    setValue(query);
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const typed = readQuery(new FormData(event.currentTarget).get("q"));
    router.push(listHref(locale, { filter, query: typed }), { scroll: false, transitionTypes: [STAY] });
  };

  return (
    <form role="search" action={`/${locale}/projects`} method="get" className={styles.search} onSubmit={submit}>
      {filter && <input type="hidden" name="cat" value={filter} />}
      <Field
        label={labels.search}
        name="q"
        type="search"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        enterKeyHint="search"
        autoComplete="off"
      />
      <IconButton type="submit" icon="search" label={labels.submit} />
    </form>
  );
}
