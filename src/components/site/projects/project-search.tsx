"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Search } from "lucide-react";
import { HoloIconButton } from "@/components/holo/button";
import { HoloField } from "@/components/holo/field";
import { listHref, readQuery, type ProjectFilter } from "@/lib/site/projects";
import styles from "./projects.module.css";

/**
 * The search of the list. A plain GET form: without JavaScript the browser
 * sends it, with the filter in a hidden field. With it, the router goes to the
 * same address without the empty search and without moving the page.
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
    router.push(listHref(locale, { filter, query: typed }), { scroll: false });
  };

  return (
    <form role="search" action={`/${locale}/projects`} method="get" className={styles.search} onSubmit={submit}>
      {filter && <input type="hidden" name="cat" value={filter} />}
      <HoloField
        label={labels.search}
        name="q"
        type="search"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        enterKeyHint="search"
        autoComplete="off"
      />
      <HoloIconButton type="submit" label={labels.submit} size="md" className={styles.searchSubmit}>
        <Search aria-hidden="true" />
      </HoloIconButton>
    </form>
  );
}
