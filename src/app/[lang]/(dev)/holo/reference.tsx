"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import clsx from "clsx";
import { ArrowRight, Mail, Plus, Search } from "lucide-react";
import { HoloButton, HoloIconButton } from "@/components/holo/button";
import { HoloDialog } from "@/components/holo/dialog";
import { HoloField } from "@/components/holo/field";
import { HoloFrame } from "@/components/holo/frame";
import holo from "@/components/holo/holo.module.css";
import { HoloLink } from "@/components/holo/link";
import { HoloNotice } from "@/components/holo/notice";
import { HoloTabs } from "@/components/holo/tabs";
import { HoloWindow } from "@/components/holo/window";
import { setSiteTheme, useSiteTheme } from "@/components/site-theme";
import { SITE_THEMES } from "@/lib/site-theme";
import styles from "./reference.module.css";

const TOKENS = [
  "bg", "bg-2", "bg-3", "sunk", "ink", "ink-2", "ink-3", "beam", "beam-2", "beam-3",
  "on-beam", "ok", "warn", "bad", "plate", "on-plate", "c1", "c2",
];

/**
 * A card of the backoffice's board (src/components/admin/kanban/kanban-card.tsx):
 * one target stretched over it, which a link or a button may be, and controls
 * inside that stay above it.
 */
function BoardCard({
  title,
  href,
  onClick,
  children,
}: {
  title: string;
  href?: string;
  onClick?: () => void;
  children?: ReactNode;
}) {
  return (
    <article className={clsx(holo.holo, holo.panel, holo.card)} data-holo="card">
      <div className={holo.tilt}>
        <HoloFrame kind="panel" seed={title} />
        <div className={styles.cardBody}>
          <h3>
            {href ? (
              <Link href={href} className={holo.stretched}>
                {title}
              </Link>
            ) : (
              <button type="button" onClick={onClick} className={holo.stretched}>
                {title}
              </button>
            )}
          </h3>
          {children}
        </div>
      </div>
    </article>
  );
}

export function Reference({ lang }: { lang: string }) {
  const theme = useSiteTheme();
  const [pressed, setPressed] = useState(true);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  const [notices, setNotices] = useState(["ok", "warn", "bad", "info"] as const as readonly ("ok" | "warn" | "bad" | "info")[]);
  const [stress, setStress] = useState(false);
  const [narrow, setNarrow] = useState(false);

  return (
    <main className={styles.page} lang="pt-BR">
      <h1>Holograma</h1>
      <p className={styles.lead}>
        Referência interna dos primitivos do backoffice. Só o que é interativo tem moldura.
      </p>
      <div className={styles.row} style={{ marginTop: 28 }} role="group" aria-label="Tema">
        {SITE_THEMES.map((name) => (
          <HoloButton key={name} size="sm" pressed={theme === name} onClick={() => setSiteTheme(name)} data-theme-choice={name}>
            {name}
          </HoloButton>
        ))}
        <Link href={`/${lang === "en" ? "pt-BR" : "en"}/holo`} data-other-locale="">
          {lang === "en" ? "pt-BR" : "en"}
        </Link>
      </div>

      <section id="tipografia" aria-labelledby="t-tipografia">
        <h2 id="t-tipografia">Tipografia</h2>
        <div className={styles.type}>
          <p style={{ fontFamily: "var(--type-title)", fontStretch: "112%", fontWeight: 560, fontSize: "clamp(2.25rem, 6vw, 4.5rem)", lineHeight: 1.1 }}>
            Do briefing vago ao produto no ar.
          </p>
          <h3>Você conta a dor. Eu devolvo funcionando: ação, coração, avó, português.</h3>
          <p>
            Engenheiro fullstack sênior. Entendo o problema, desenho a solução e construo backend,
            web, mobile e IA, muitas vezes como <strong>único engenheiro</strong>. À noite, çãõéíóú.
          </p>
          <p className={styles.number}>60% · 2.419 ms · 20+</p>
          <p className={styles.label}>jan 2024 a nov 2024 · Goiânia 09:00 UTC-3 · ação</p>
        </div>
      </section>

      <section id="tokens" aria-labelledby="t-tokens">
        <h2 id="t-tokens">Tokens</h2>
        <ul className={styles.swatches}>
          {TOKENS.map((token) => (
            <li key={token}>
              <span style={{ background: `var(--${token})` }} />
              --{token}
            </li>
          ))}
        </ul>
      </section>

      <section id="botoes" aria-labelledby="t-botoes">
        <h2 id="t-botoes">Botão</h2>
        <div className={styles.row}>
          <HoloButton size="lg" variant="primary" data-shot="primary">
            <Mail aria-hidden="true" /> Falar comigo
          </HoloButton>
          <HoloButton size="lg" data-shot="ghost">
            Resumo em 1 minuto <ArrowRight aria-hidden="true" />
          </HoloButton>
          <HoloButton variant="primary">Criar</HoloButton>
          <HoloButton>Copiar link</HoloButton>
          <HoloButton size="sm" variant="primary">Salvar</HoloButton>
          <HoloButton size="sm">Cancelar</HoloButton>
        </div>
        <div className={styles.row}>
          <HoloButton pressed={pressed} onClick={() => setPressed(!pressed)} data-shot="selected">
            Selecionado
          </HoloButton>
          <HoloButton variant="primary" pressed={pressed} onClick={() => setPressed(!pressed)} data-shot="selected-primary">
            Selecionado
          </HoloButton>
          <HoloButton disabled data-shot="disabled">Desligado</HoloButton>
          <HoloButton variant="primary" disabled>Desligado</HoloButton>
          <HoloIconButton label="Buscar">
            <Search aria-hidden="true" />
          </HoloIconButton>
          <HoloIconButton label="Adicionar" size="sm">
            <Plus aria-hidden="true" />
          </HoloIconButton>
        </div>
      </section>

      <section id="links" aria-labelledby="t-links">
        <h2 id="t-links">Link</h2>
        <div className={styles.row}>
          <HoloLink href="#links" data-shot="link">
            Ver carreira <ArrowRight aria-hidden="true" />
          </HoloLink>
          <HoloLink href="#links" variant="primary">Abrir projeto</HoloLink>
          <HoloLink href="#links" aria-current="page">Página atual</HoloLink>
          <HoloLink href="#links" variant="primary" aria-current="page" data-shot="current-primary">Projeto atual</HoloLink>
          <HoloLink href="#links" disabled>Em breve</HoloLink>
        </div>
      </section>

      <section id="cards" aria-labelledby="t-cards">
        <h2 id="t-cards">Card</h2>
        <div className={styles.grid}>
          <BoardCard title="Dermagenix" href="#cards">
            <p>Entrevista técnica na quinta.</p>
          </BoardCard>
          <BoardCard title="Abrir a janela" onClick={() => setOpen(true)}>
            <p>Um card que faz algo em vez de levar a outra tela.</p>
          </BoardCard>
          <BoardCard title="SenseVox" href="#cards">
            <p>Proposta enviada, aguardando resposta.</p>
            <div className={styles.row} style={{ marginTop: 14 }}>
              <HoloButton size="sm" onClick={() => setPressed(!pressed)}>Copiar link</HoloButton>
            </div>
          </BoardCard>
        </div>
      </section>

      <section id="janela" aria-labelledby="t-janela">
        <h2 id="t-janela">Janela</h2>
        <div className={styles.row}>
          <HoloButton onClick={() => setOpen(true)} data-open-window="">Abrir a janela</HoloButton>
          <HoloButton onClick={() => setLong(true)} data-open-long="">Abrir uma janela longa</HoloButton>
        </div>
        <HoloDialog open={open} onClose={() => setOpen(false)} title="Nectar CRM" closeLabel="Fechar">
          <p>
            Assumi um produto de VoIP próprio que estava travado e o coloquei em produção.
          </p>
          <div style={{ marginTop: 20 }}>
            <HoloField label="E-mail" name="window-email" hint="Só para responder você." defaultValue="sem-arroba" error="Falta o @ no endereço." />
          </div>
          <div className={styles.row} style={{ marginTop: 20 }}>
            <HoloButton onClick={() => setOpen(false)} variant="primary">Entendi</HoloButton>
            <HoloLink href="#janela">Ver carreira</HoloLink>
          </div>
        </HoloDialog>
        <HoloDialog open={long} onClose={() => setLong(false)} title="Só texto" closeLabel="Fechar">
          {Array.from({ length: 60 }, (_, i) => (
            <p key={i}>{`Parágrafo ${i + 1}: texto corrido, mais alto que a tela e sem nenhum controle.`}</p>
          ))}
        </HoloDialog>
        <div style={{ marginTop: 24, maxWidth: 440 }} data-shot="window">
          <HoloWindow title="A página é a janela" heading="h3">
            <p>Sem nada atrás para onde voltar, não tem botão de fechar.</p>
            <div style={{ marginTop: 16 }}>
              <HoloField label="Senha" name="window-password" type="password" autoComplete="off" aria-invalid />
            </div>
          </HoloWindow>
        </div>
      </section>

      <section id="campos" aria-labelledby="t-campos">
        <h2 id="t-campos">Campo</h2>
        <div className={styles.grid}>
          <HoloField label="Nome" name="name" placeholder="Como você se chama" data-shot="field" />
          <HoloField label="E-mail" name="email" type="email" hint="Só para responder você." defaultValue="sem-arroba" error="Falta o @ no endereço. Exemplo: nome@empresa.com" />
          <HoloField label="Usuário" name="user" aria-invalid data-shot="field-invalid" />
          <HoloField label="Empresa" name="company" disabled defaultValue="Desligado" />
          <HoloField label="Mensagem" name="message" multiline rows={4} />
        </div>
      </section>

      <section id="abas" aria-labelledby="t-abas">
        <h2 id="t-abas">Abas</h2>
        <HoloTabs
          label="Próximos passos"
          tabs={[
            { id: "agenda", label: "Agenda", content: <p>Três compromissos nesta semana.</p> },
            { id: "cobrar", label: "Cobrar", content: <p>Duas respostas em atraso.</p> },
            { id: "aconteceu", label: "Aconteceu", content: <p>Uma vaga promovida.</p> },
          ]}
        />
      </section>

      <section id="avisos" aria-labelledby="t-avisos">
        <h2 id="t-avisos">Aviso</h2>
        <div style={{ display: "grid", gap: 16 }}>
          {notices.map((tone) => (
            <HoloNotice
              key={tone}
              tone={tone}
              title={{ ok: "Projeto salvo", warn: "Três casos na home", bad: "Não foi possível salvar", info: "Rascunho aberto" }[tone]}
              dismissLabel="Dispensar"
              onDismiss={() => setNotices(notices.filter((other) => other !== tone))}
            >
              <p>Conteúdo do aviso, em texto corrido.</p>
            </HoloNotice>
          ))}
        </div>
      </section>

      <section id="metricas" aria-labelledby="t-metricas">
        <h2 id="t-metricas">O que não é holograma</h2>
        <div className={styles.row} style={{ gap: 48 }}>
          <div>
            <p className={styles.number}>55%</p>
            <p className={styles.label}>taxa de resposta</p>
          </div>
          <div>
            <p className={styles.number}>6+</p>
            <p className={styles.label}>anos construindo</p>
          </div>
        </div>
      </section>

      <section id="cem" aria-labelledby="t-cem">
        <h2 id="t-cem">Cem molduras</h2>
        <div className={styles.row}>
          <HoloButton pressed={stress} onClick={() => setStress(!stress)} data-stress="">Montar 100</HoloButton>
          <HoloButton pressed={narrow} onClick={() => setNarrow(!narrow)} data-stress-resize="">Estreitar</HoloButton>
        </div>
        {stress && (
          <div className={styles.stress} style={{ "--stress-width": narrow ? "62%" : "100%" } as CSSProperties}>
            {Array.from({ length: 100 }, (_, i) => (
              <HoloButton key={i}>{`Peça ${i + 1}`}</HoloButton>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
