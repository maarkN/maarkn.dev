"use client";

import clsx from "clsx";
import { useRef, useSyncExternalStore, type FormEvent } from "react";
import { Icon } from "@/components/n1/kit/icon";
import { copyText } from "@/components/n1/kit/notice";
import {
  DX_FILTERS,
  DX_SHIFTS,
  dxOffers,
  dxReduce,
  dxShareText,
  dxShiftDate,
  dxStart,
  dxVisible,
  type DxAction,
  type DxState,
} from "@/lib/n1/phone/doctorx";
import { Choice, TabBar, TitleBar, demoStyles as kit, useDemo, useScrollToEnd, type Tab } from "../kit";
import type { DemoProps } from "../types";
import styles from "./doctorx.module.css";

/*
 * DoctorX, in Portuguese (D10), in its light theme: a marketplace of medical
 * shifts. The doctor filters, favourites and shares shifts, sends an offer,
 * follows it in "Meus plantões" and talks to the hospital. Every name is
 * fictional; the dates count from the visitor's today, on the client.
 */

const TABS: readonly Tab<"main" | "mine" | "schedule" | "chats" | "more">[] = [
  { key: "main", icon: "case", label: "Plantões" },
  { key: "mine", icon: "list", label: "Meus plantões" },
  { key: "schedule", icon: "calendar", label: "Agenda" },
  { key: "chats", icon: "chat", label: "Chats" },
  { key: "more", icon: "menu", label: "Menu" },
];

const noop = () => () => {};
/** Today's date, as a day (stable within it), on the client only (T11). */
const today = () => new Date().toDateString();
function useNow(): Date | null {
  const day = useSyncExternalStore(noop, today, () => "");
  return day ? new Date() : null;
}

type Dispatch = (action: DxAction) => void;

function ShiftDate({ index, now }: { index: number; now: Date | null }) {
  return <span className={styles.when}>{now ? dxShiftDate(index, now) : ""}</span>;
}

function ShiftCard({ state, index, full, dispatch, now, copied }: { state: DxState; index: number; full?: boolean; dispatch: Dispatch; now: Date | null; copied: string }) {
  const shift = DX_SHIFTS[index];
  const liked = state.favorites.includes(index);
  const offer = state.offers[index];
  return (
    <article className={styles.card} aria-label={`Hospital ${shift.place}`}>
      <div className={styles.top}>
        <i className={styles.avatar} aria-hidden="true">
          {shift.initials}
        </i>
        <b>
          {shift.doctor}
          <small>Goiânia, GO</small>
        </b>
        <button
          type="button"
          className={clsx(liked && styles.liked)}
          aria-label="Favoritar"
          aria-pressed={liked}
          onClick={() => dispatch({ type: "favorite", shift: index })}
        >
          <Icon name="heart" />
        </button>
        <button type="button" aria-label="Compartilhar" disabled={!now} onClick={() => now && void copyText(dxShareText(index, now), copied)}>
          <Icon name="share" />
        </button>
      </div>
      <small>Há {shift.posted} minutos</small>
      <div className={styles.price}>
        R$ {shift.price}
        <span>{offer ? "Proposta enviada" : "Disponível"}</span>
      </div>
      <p>
        <Icon name="calendar" /> <ShiftDate index={index} now={now} />
      </p>
      <p>
        <Icon name="clock" /> {shift.hours} · {shift.length}
      </p>
      <p>
        <Icon name="case" /> Hospital {shift.place}
      </p>
      <span className={styles.badge}>{shift.specialty}</span>
      {full && <p className={styles.description}>Plantão presencial no pronto atendimento. A proposta depende do aceite do responsável.</p>}
      <div className={styles.actions}>
        <button type="button" onClick={() => dispatch({ type: "chat", shift: index })}>
          Mensagem
        </button>
        {!full ? (
          <button type="button" onClick={() => dispatch({ type: "detail", shift: index })}>
            Visualizar
          </button>
        ) : offer ? (
          <button type="button" onClick={() => dispatch({ type: "go", screen: "mine" })}>
            Ver proposta
          </button>
        ) : (
          <button type="button" onClick={() => dispatch({ type: "go", screen: "bid" })}>
            Fazer proposta
          </button>
        )}
      </div>
    </article>
  );
}

export default function DoctorX({ media, copied, restart }: DemoProps) {
  const [state, dispatch, page] = useDemo(dxReduce, dxStart, "main");
  const now = useNow();
  const chatEnd = useScrollToEnd(state.screen === "chat" ? state.replies.length : null);
  const tab = (["main", "mine", "schedule", "chats", "more"] as const).find((key) => key === state.screen) ?? "";

  return (
    <div ref={page} className={clsx(kit.page, styles.dx)}>
      <div className={styles.head}>
        <button type="button" aria-label="Notificações" onClick={() => dispatch({ type: "go", screen: "alerts" })}>
          <Icon name="bell" />
        </button>
        {/* eslint-disable-next-line @next/next/no-img-element -- a wordmark, served as it is */}
        <img src={media.doctorx} alt="DoctorX" draggable={false} />
        <button type="button" className={styles.avatar} aria-label="Menu" onClick={() => dispatch({ type: "go", screen: "more" })}>
          AM
        </button>
      </div>
      <div ref={chatEnd} className={clsx(kit.scroll, styles.scroll)} data-scroll="">
        <Screen state={state} dispatch={dispatch} now={now} copied={copied} restart={restart} />
      </div>
      <TabBar tabs={TABS} current={tab} go={(screen) => dispatch({ type: "go", screen })} label="Navegação" className={styles.tabbar} />
    </div>
  );
}

function Screen({
  state,
  dispatch,
  now,
  copied,
  restart,
}: {
  state: DxState;
  dispatch: Dispatch;
  now: Date | null;
  copied: string;
  restart: () => void;
}) {
  const back = () => dispatch({ type: "go", screen: "main" });
  const index = state.shift;
  const card = (i: number, full = false) => <ShiftCard key={i} state={state} index={i} full={full} dispatch={dispatch} now={now} copied={copied} />;

  switch (state.screen) {
    case "main":
    case "favorite": {
      const shown = dxVisible(state);
      const filter = DX_FILTERS.find((item) => item.value === state.filter);
      return (
        <>
          {state.screen === "favorite" ? (
            <TitleBar title="Plantões favoritos" back={back} backLabel="Voltar" />
          ) : (
            <div className={styles.heading}>
              <h3>Plantões</h3>
              <button type="button" onClick={() => dispatch({ type: "go", screen: "filter" })}>
                <Icon name="filter" /> {state.filter === "all" ? "Filtrar" : filter?.label}
              </button>
            </div>
          )}
          {shown.length ? shown.map((i) => card(i)) : <p className={kit.empty}>Você ainda não tem favoritos.</p>}
        </>
      );
    }
    case "detail":
      return (
        <>
          <TitleBar title="Detalhes do plantão" back={back} backLabel="Voltar" />
          {card(index, true)}
        </>
      );
    case "filter":
      return (
        <>
          <TitleBar title="Filtrar plantões" back={back} backLabel="Voltar" />
          <div className={styles.card}>
            <h3>Especialidade</h3>
            {DX_FILTERS.map((item) => (
              <Choice key={item.value} onClick={() => dispatch({ type: "filter", filter: item.value })}>
                {item.label}
              </Choice>
            ))}
          </div>
        </>
      );
    case "bid":
      return <Bid state={state} dispatch={dispatch} now={now} />;
    case "mine":
    case "schedule":
    case "alerts": {
      const offers = dxOffers(state);
      const title = state.screen === "mine" ? "Meus plantões" : state.screen === "alerts" ? "Notificações" : "Agenda";
      return (
        <>
          <TitleBar title={title} back={back} backLabel="Voltar" />
          {offers.length ? (
            offers.map((offer) => (
              <div key={offer.shift} className={styles.card}>
                <strong>Proposta enviada</strong>
                <p>Hospital {DX_SHIFTS[offer.shift].place}</p>
                <p>
                  <ShiftDate index={offer.shift} now={now} />
                </p>
                <p>R$ {offer.value} · Aguardando aceite</p>
                {offer.note && <p className={styles.bubble}>{offer.note}</p>}
                <Choice onClick={() => dispatch({ type: "detail", shift: offer.shift })}>Visualizar</Choice>
              </div>
            ))
          ) : (
            <div className={clsx(styles.card, styles.padded)}>
              {state.screen === "alerts" ? "Nenhuma notificação." : "Nenhuma proposta enviada."}
              <button type="button" className={clsx(kit.primary, styles.primary)} onClick={back}>
                Buscar plantões
              </button>
            </div>
          )}
        </>
      );
    }
    case "more":
      return (
        <>
          <TitleBar title="Menu" back={back} backLabel="Voltar" />
          <div className={styles.card}>
            <Choice icon="heart" onClick={() => dispatch({ type: "go", screen: "favorite" })}>
              Plantões favoritos
            </Choice>
            <Choice icon="case" onClick={() => dispatch({ type: "go", screen: "mine" })}>
              Meus plantões
            </Choice>
            <Choice icon="bell" onClick={() => dispatch({ type: "go", screen: "alerts" })}>
              Notificações
            </Choice>
            <Choice icon="replay" onClick={restart}>
              Reiniciar demonstração
            </Choice>
          </div>
        </>
      );
    case "chats":
      return (
        <>
          <TitleBar title="Chats" back={back} backLabel="Voltar" />
          <div className={styles.card}>
            {DX_SHIFTS.map((item, i) => (
              <Choice key={item.doctor} onClick={() => dispatch({ type: "chat", shift: i })}>
                {item.doctor}
              </Choice>
            ))}
          </div>
        </>
      );
    case "chat":
      return <Chat state={state} dispatch={dispatch} now={now} />;
  }
}

function Bid({ state, dispatch, now }: { state: DxState; dispatch: Dispatch; now: Date | null }) {
  const shift = DX_SHIFTS[state.shift];
  const amount = useRef<HTMLInputElement>(null);
  const note = useRef<HTMLTextAreaElement>(null);
  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    dispatch({ type: "offer", amount: Number(amount.current?.value), note: note.current?.value ?? "" });
  };
  return (
    <>
      <TitleBar title="Fazer proposta" back={() => dispatch({ type: "detail", shift: state.shift })} backLabel="Voltar" />
      <form className={clsx(styles.card, styles.padded)} onSubmit={send}>
        <b>Hospital {shift.place}</b>
        <p>
          <ShiftDate index={state.shift} now={now} />
        </p>
        <label>
          Valor da proposta (R$)
          <input ref={amount} name="amount" type="number" required min={1} max={99999} step={0.01} defaultValue={shift.amount} inputMode="decimal" />
        </label>
        <label>
          Mensagem (opcional)
          <textarea ref={note} name="note" maxLength={120} rows={2} />
        </label>
        <button type="submit" className={clsx(kit.primary, styles.primary)}>
          Enviar proposta
        </button>
        <small className={styles.footnote}>Simulação local · dados fictícios</small>
      </form>
    </>
  );
}

function Chat({ state, dispatch, now }: { state: DxState; dispatch: Dispatch; now: Date | null }) {
  const shift = DX_SHIFTS[state.shift];
  const field = useRef<HTMLInputElement>(null);
  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!field.current?.value.trim()) return;
    dispatch({ type: "reply", text: field.current.value });
    field.current.value = "";
  };
  return (
    <>
      <TitleBar title={shift.doctor} back={() => dispatch({ type: "go", screen: "chats" })} backLabel="Voltar" />
      <form className={clsx(styles.card, styles.padded)} onSubmit={send}>
        <b>Hospital {shift.place}</b>
        <p>
          <ShiftDate index={state.shift} now={now} />
        </p>
        <div aria-live="polite">
          {state.replies
            .filter((reply) => reply.shift === state.shift)
            .map((reply, i) => (
              <p key={i} className={styles.bubble}>
                {reply.text}
              </p>
            ))}
        </div>
        <label>
          Mensagem
          <input ref={field} name="message" required maxLength={90} placeholder="Simulação local" autoComplete="off" />
        </label>
        <button type="submit" className={clsx(kit.primary, styles.primary)}>
          Enviar
        </button>
      </form>
    </>
  );
}
