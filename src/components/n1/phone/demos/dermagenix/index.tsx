"use client";

import clsx from "clsx";
import { useRef, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { Icon } from "@/components/n1/kit/icon";
import type { IconName } from "@/lib/n1/icons";
import {
  DG_PATIENTS,
  DG_PENDING,
  DG_RECORDED,
  DG_SOURCE,
  DG_SOURCE_AT,
  DG_SUGGESTION,
  dgPending,
  dgReduce,
  dgStart,
  dgToday,
  type DgAction,
  type DgState,
} from "@/lib/n1/phone/dermagenix";
import { Choice, TabBar, TitleBar, demoStyles as kit, useDemo, type Tab } from "../kit";
import type { DemoProps } from "../types";
import styles from "./dermagenix.module.css";

/*
 * Dermagenix, in Portuguese (D10): a clinic's app. The day's agenda, the
 * patients, a consultation recorded by hand or with an example of the AI, and
 * the review of an AI suggestion against the excerpt it came from. Every
 * person is fictional and nothing leaves the browser.
 */

const TABS: readonly Tab<"main" | "patients" | "visit" | "agenda" | "more">[] = [
  { key: "main", icon: "home", label: "Início" },
  { key: "patients", icon: "users", label: "Pacientes" },
  { key: "visit", icon: "add", label: "Atender" },
  { key: "agenda", icon: "calendar", label: "Agenda" },
  { key: "more", icon: "menu", label: "Mais" },
];

const noop = () => () => {};
/** Today, on the client only: the server and the first render draw no date (T11). */
function useToday(): string {
  return useSyncExternalStore(noop, () => dgToday(new Date()), () => "");
}

type Dispatch = (action: DgAction) => void;

function Heading({ icon, title, children }: { icon: IconName; title: string; children?: ReactNode }) {
  return (
    <div className={styles.heading}>
      <Icon name={icon} />
      <b>{title}</b>
      {children}
    </div>
  );
}

function Schedule({ dispatch, link }: { dispatch: Dispatch; link: boolean }) {
  return (
    <div className={styles.card}>
      <Heading icon="calendar" title="Agenda de hoje">
        {link && (
          <button type="button" onClick={() => dispatch({ type: "go", screen: "agenda" })}>
            Ver agenda
          </button>
        )}
      </Heading>
      {DG_PATIENTS.map((patient, i) => (
        <div key={patient.name} className={styles.visit}>
          <button type="button" onClick={() => dispatch({ type: "person", patient: i })}>
            <time>{patient.time}</time>
            <span>
              <b>{patient.name}</b>
              <small>{patient.kind}</small>
            </span>
          </button>
          <button
            type="button"
            className={styles.teal}
            aria-label={`Iniciar atendimento: ${patient.name}`}
            onClick={() => dispatch({ type: "visit", patient: i })}
          >
            Iniciar atendimento
          </button>
        </div>
      ))}
    </div>
  );
}

export default function Dermagenix({ restart }: DemoProps) {
  const [state, dispatch, page] = useDemo(dgReduce, dgStart, "main");
  const today = useToday();
  const back = (screen: "main" | "appointment" = "main") => () => dispatch({ type: "go", screen });
  const tab = state.screen === "person" || state.screen === "appointment" ? "" : state.screen;

  return (
    <div ref={page} className={clsx(kit.page, styles.dg)}>
      <div className={clsx(kit.scroll, styles.scroll)} data-scroll="">
        <Screen state={state} dispatch={dispatch} today={today} back={back} restart={restart} />
      </div>
      <TabBar tabs={TABS} current={tab} go={(screen) => dispatch({ type: "go", screen })} label="Navegação" />
    </div>
  );
}

function Screen({
  state,
  dispatch,
  today,
  back,
  restart,
}: {
  state: DgState;
  dispatch: Dispatch;
  today: string;
  back: (screen?: "main" | "appointment") => () => void;
  restart: () => void;
}) {
  const patient = DG_PATIENTS[state.patient];
  const pending = dgPending(state);

  switch (state.screen) {
    case "main":
      return (
        <>
          <div className={styles.clinic}>
            <small>CLÍNICA HORIZONTE</small>
            <h3>Olá, Dra. Sofia Alves</h3>
            <b>CRM-GO 00000</b>
            <p>{today}</p>
          </div>
          <Schedule dispatch={dispatch} link />
          <div className={clsx(styles.card, styles.alerts)}>
            <Heading icon="bell" title="Alertas">
              <span>{pending}</span>
            </Heading>
            {state.alertVerdict ? (
              <p data-alert="">
                <Icon name="check" /> Revisão concluída · {state.alertVerdict}
              </p>
            ) : (
              <>
                <div className={styles.notice}>
                  <Icon name="bolt" /> 1 atendimento aguarda sua revisão.
                </div>
                <small>PENDÊNCIAS</small>
                <div className={styles.pending}>
                  <b>{DG_PENDING}</b>
                  <button type="button" className={styles.teal} aria-label={`Revisar: ${DG_PENDING}`} onClick={() => dispatch({ type: "review" })}>
                    Revisar
                  </button>
                </div>
              </>
            )}
          </div>
          <div className={clsx(styles.card, styles.stats)}>
            <div>
              <b>3</b>Atendimentos hoje
            </div>
            <div>
              <b>{pending}</b>Pendências
            </div>
            <div>
              <b>128</b>Pacientes ativos
            </div>
          </div>
        </>
      );
    case "agenda":
      return (
        <>
          <TitleBar title="Agenda" back={back()} backLabel="Voltar" />
          <p className={styles.date}>{today}</p>
          <Schedule dispatch={dispatch} link={false} />
        </>
      );
    case "patients":
    case "visit": {
      const list = state.screen === "patients";
      return (
        <>
          <TitleBar title={list ? "Pacientes" : "Novo atendimento"} back={back()} backLabel="Voltar" />
          <div className={styles.card}>
            <Heading icon="users" title="Selecione o paciente" />
            {DG_PATIENTS.map((item, i) => (
              <Choice key={item.name} onClick={() => dispatch(list ? { type: "person", patient: i } : { type: "visit", patient: i })}>
                {item.name}
              </Choice>
            ))}
          </div>
        </>
      );
    }
    case "person":
      return (
        <>
          <TitleBar title="Agendamento" back={back()} backLabel="Voltar" />
          <div className={clsx(styles.card, styles.padded)}>
            <small>HOJE · {patient.time}</small>
            <h3>{patient.name}</h3>
            <p>Consulta de acompanhamento</p>
            <button type="button" className={kit.primary} onClick={() => dispatch({ type: "visit", patient: state.patient })}>
              Iniciar atendimento
            </button>
          </div>
        </>
      );
    case "appointment":
      return (
        <>
          <TitleBar title="Atendimento" back={back()} backLabel="Voltar" />
          <div className={clsx(styles.card, styles.padded)}>
            <small>{patient.name}</small>
            <h3>Registro da consulta</h3>
            <p>Como deseja registrar o atendimento?</p>
            <button type="button" className={kit.primary} onClick={() => dispatch({ type: "review" })}>
              Ver exemplo com IA
            </button>
            <Choice onClick={() => dispatch({ type: "go", screen: "manual" })}>Preencher manualmente</Choice>
          </div>
        </>
      );
    case "manual":
      return <Manual dispatch={dispatch} back={back("appointment")} />;
    case "more":
      return (
        <>
          <TitleBar title="Mais" back={back()} backLabel="Voltar" />
          <div className={styles.card}>
            <Choice icon="users" onClick={() => dispatch({ type: "go", screen: "patients" })}>
              Pacientes
            </Choice>
            <Choice icon="calendar" onClick={() => dispatch({ type: "go", screen: "agenda" })}>
              Agenda
            </Choice>
            <Choice icon="list" onClick={() => dispatch({ type: "review" })}>
              Revisar atendimento
            </Choice>
            <Choice icon="replay" onClick={restart}>
              Reiniciar demonstração
            </Choice>
          </div>
        </>
      );
    case "review":
      return (
        <>
          <TitleBar title="Revisão do atendimento" back={back()} backLabel="Voltar" />
          <div className={clsx(styles.card, styles.padded)}>
            <small>AGUARDANDO REVISÃO</small>
            <h3>{state.reviewName ?? DG_PENDING}</h3>
            <p>
              <Icon name="bolt" /> Sugestão da IA
            </p>
            <div className={styles.suggestion}>
              {state.edit ? (
                <textarea
                  name="suggestion"
                  aria-label="Editar sugestão"
                  rows={3}
                  value={state.draft}
                  onChange={(event) => dispatch({ type: "draft", text: event.target.value })}
                />
              ) : (
                DG_SUGGESTION
              )}
            </div>
            <button
              type="button"
              className={kit.choice}
              aria-expanded={state.source}
              onClick={() => dispatch({ type: "source" })}
            >
              <span>
                <Icon name="chat" /> Trecho de origem
              </span>
              <Icon name="chev" className={styles.turn} />
            </button>
            {state.source && (
              <blockquote className={styles.source}>
                {DG_SOURCE}
                <small>{DG_SOURCE_AT}</small>
              </blockquote>
            )}
            <button type="button" className={kit.primary} onClick={() => dispatch({ type: "accept" })}>
              {state.edit ? "Salvar edição" : "Aceitar sugestão"}
            </button>
            <div className={styles.verdict}>
              <button type="button" onClick={() => dispatch({ type: "edit" })}>
                {state.edit ? "Cancelar edição" : "Editar"}
              </button>
              <button type="button" onClick={() => dispatch({ type: "reject" })}>
                Rejeitar
              </button>
            </div>
          </div>
        </>
      );
    case "saved":
      return (
        <>
          <TitleBar title="Atendimento" back={back()} backLabel="Voltar" />
          <div className={clsx(styles.card, styles.padded)} role="status">
            <h3>
              <Icon name="check" /> {state.verdict}
            </h3>
            <p className={styles.clinical}>{state.clinical || DG_RECORDED}</p>
            <button type="button" className={kit.primary} onClick={() => dispatch({ type: "go", screen: "main" })}>
              Voltar ao início
            </button>
          </div>
        </>
      );
  }
}

function Manual({ dispatch, back }: { dispatch: Dispatch; back: () => void }) {
  const notes = useRef<HTMLTextAreaElement>(null);
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    dispatch({ type: "save", text: notes.current?.value ?? "" });
  };
  return (
    <>
      <TitleBar title="Registro manual" back={back} backLabel="Voltar" />
      <form className={clsx(styles.card, styles.padded)} onSubmit={save}>
        <label>
          Anotações
          <textarea ref={notes} name="notes" required rows={5} maxLength={400} placeholder="Use apenas dados fictícios" />
        </label>
        <button type="submit" className={kit.primary}>
          Salvar rascunho
        </button>
      </form>
    </>
  );
}
