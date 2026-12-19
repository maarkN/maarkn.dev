import clsx from "clsx";
import { Fragment } from "react";
import { ButtonAnchor, ButtonLink } from "@/components/n1/kit/button";
import { Icon } from "@/components/n1/kit/icon";
import { Kicker } from "@/components/n1/kit/kicker";
import type { Locale } from "@/i18n/config";
import { emphasisParts, jsonTokens, pathParts, printJson, readTalkGroups, type Json, type TalkRoute } from "@/lib/n1/talk";
import { getProjectBySlug } from "@/lib/projects-repo";
import { pageHref } from "@/lib/site/pages";
import { SectionTitle } from "../shell";
import shell from "../shell.module.css";
import type { N1Words } from "../types";
import { ApiDoc, type DocRoute } from "./api-doc";
import { TalkSignal } from "./talk-signal";
import styles from "./talk.module.css";

/** The project page Talk+ leads to, when it is published (spec site-home, "Talk+"). */
export const TALK_PROJECT = "voip-platform";

type DocWords = N1Words["talk"]["doc"];

/** A title with its emphasis (`Talk*+*`): the dictionary marks it, nothing else is read as markup. */
function Emphasis({ text }: { text: string }) {
  return emphasisParts(text).map((part, i) =>
    part.em ? <em key={i}>{part.text}</em> : <Fragment key={i}>{part.text}</Fragment>,
  );
}

/** A JSON example as an API reference prints it, coloured by token; the text is the JSON exactly. */
function JsonBlock({ value, className }: { value: Json; className?: string }) {
  return (
    <pre className={clsx(styles.json, className)} tabIndex={-1}>
      {jsonTokens(printJson(value)).map((token, i) =>
        token.kind === "punct" ? token.text : <span key={i} className={styles[token.kind]}>{token.text}</span>,
      )}
    </pre>
  );
}

/** The row of a route: method, path (its parameters apart) and what it does. */
function RouteSummary({ route }: { route: TalkRoute }) {
  return (
    <span className={styles.line}>
      <b className={styles.method}>{route.method.toUpperCase()}</b>{" "}
      <span className={styles.signature}>
        <code className={styles.path}>
          {pathParts(route.path).map((part, i) =>
            part.param ? <span key={i} className={styles.param}>{part.text}</span> : <Fragment key={i}>{part.text}</Fragment>,
          )}
        </code>{" "}
        <span className={styles.what}>{route.title}</span>
      </span>
      <Icon name="chev" className={styles.chev} />
    </span>
  );
}

/** What the route does, how it was built, its parameters and its request: all of it in the HTML. */
function RouteBody({ route, doc }: { route: TalkRoute; doc: DocWords }) {
  return (
    <>
      <p className={styles.text}>{route.text}</p>
      <p className={styles.detail}>
        <span className={styles.label}>{doc.inside}</span> {route.detail}
      </p>
      {route.params.length > 0 && (
        <div className={styles.block}>
          <p className={styles.label}>{doc.parameters}</p>
          <dl className={styles.params}>
            {route.params.map((param) => (
              <div key={param.name}>
                <dt>
                  <code>{param.name}</code> <span className={styles.where}>{doc.inPath}</span>{" "}
                  <span className={styles.required}>{doc.required}</span>
                </dt>
                <dd>
                  {param.text} · {doc.example}: <code>{param.example}</code>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {route.request !== undefined && (
        <div className={styles.block}>
          <p className={styles.label}>
            {doc.request} <span className={styles.type}>{doc.contentType}</span>
          </p>
          <JsonBlock value={route.request} />
        </div>
      )}
    </>
  );
}

/**
 * Talk+, the case of Nectar CRM (group 6): on the left, what the project was,
 * what was in the way, what I did and what it was worth, held beside the
 * documentation while it scrolls; on the right, the illustrative API reference
 * (D11), whose routes and examples are all in the server's HTML and open
 * without JavaScript. The mock responses only come with "Executar exemplo".
 *
 * The section is built here rather than by `Section`, because its kicker and
 * title belong to the introduction that sticks beside the documentation; the
 * anchor, the label and the title that takes the focus are the shell's.
 */
export async function Talk({ t, lang }: { t: N1Words; lang: Locale }) {
  const words = t.talk;
  const { doc } = words;
  const groups = readTalkGroups(doc.groups);
  const project = await getProjectBySlug(TALK_PROJECT, lang);
  const status = doc.status as Record<string, string>;

  const docGroups = groups.map((group) => ({
    id: group.id,
    label: group.label,
    routes: group.routes.map(
      (route): DocRoute => ({
        id: route.id,
        method: route.method,
        code: route.response.code,
        status: status[route.response.code] ?? "",
        json: printJson(route.response.body),
        summary: <RouteSummary route={route} />,
        body: <RouteBody route={route} doc={doc} />,
        response: <JsonBlock value={route.response.body} />,
      }),
    ),
  }));

  return (
    <section id="talk" aria-labelledby="talk-title" className={clsx(shell.section, styles.api)}>
      <TalkSignal />
      <div className={clsx("frame", styles.split)}>
        <div className={styles.intro}>
          <Kicker>{words.kicker}</Kicker>
          <SectionTitle id="talk" className={styles.title}>
            <Emphasis text={words.title} />
          </SectionTitle>
          <div data-enter="">
            <p className={clsx("body", styles.body)}>{words.body}</p>
            <p className={styles.saving}>
              <strong>{words.saving.value}</strong> <span>{words.saving.label}</span>
            </p>
            <p className={clsx("fine", styles.pilot)}>{words.pilot}</p>
            <div className={styles.links}>
              <ButtonAnchor variant="text" icon="ne" href={words.product.href} target="_blank" rel="noopener noreferrer">
                {words.product.label}
                <span className="sr-only"> ({words.newTab})</span>
              </ButtonAnchor>
              {project && (
                <ButtonLink variant="text" icon="right" href={`${pageHref(lang, "projects")}/${project.slug}`}>
                  {words.project}
                </ButtonLink>
              )}
            </div>
          </div>
        </div>
        <ApiDoc
          groups={docGroups}
          labels={{
            label: doc.label,
            filters: doc.filters,
            all: doc.all,
            run: doc.run,
            clear: doc.clear,
            mock: doc.mock,
            copy: doc.copy,
            copied: doc.copied,
            copyBlocked: doc.copyBlocked,
          }}
        >
          <div className={styles.heading}>
            <p className={styles.name}>
              <Icon name="braces" /> {doc.name} <small>{doc.version}</small>
            </p>
            <p className={clsx("mono", styles.mode)}>{doc.mode}</p>
          </div>
          <p className={clsx("fine", styles.notice)}>{doc.notice}</p>
        </ApiDoc>
      </div>
    </section>
  );
}
