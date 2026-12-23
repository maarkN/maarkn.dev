"use client";
import { useState } from "react";
import { Button, IconButton } from "@/components/n1/kit/button";
import { Chip, ChipGroup } from "@/components/n1/kit/chip";
import { Dialog } from "@/components/n1/kit/dialog";
import { Field } from "@/components/n1/kit/field";
import { setMotionPreference, useReducedMotion } from "@/components/n1/kit/motion-preference";
import { copyText, notify } from "@/components/n1/kit/notice";
import styles from "./reference.module.css";

type Filter = "career" | "consulting" | "personal";

/** The controls that answer, on one surface. */
export function Interactive({ surface }: { surface: "dark" | "paper" }) {
  const [filter, setFilter] = useState<Filter>("career");
  const [open, setOpen] = useState(false);
  const [pressed, setPressed] = useState(false);
  const reduced = useReducedMotion();

  return (
    <>
      <h2 className={styles.h2}>Botões</h2>
      <div className={styles.row}>
        <Button variant="primary" icon="ne">
          Ver projetos
        </Button>
        <Button variant="ghost" icon="down">
          Como trabalho
        </Button>
        <Button variant="light" compact>
          Contato
        </Button>
        <Button variant="text" icon="right">
          Ver todos
        </Button>
        <Button variant="primary" disabled>
          Desativado
        </Button>
        <IconButton icon="replay" label="Repetir largada" />
        <IconButton icon="pause" label="Pausar" pressed={pressed} onClick={() => setPressed(!pressed)} />
        <IconButton icon="close" label="Fechar" small />
      </div>

      <h2 className={styles.h2}>Chips</h2>
      <ChipGroup
        label="Filtrar a trajetória"
        value={filter}
        onChange={setFilter}
        options={[
          { value: "career", label: "Carreira", count: 7 },
          { value: "consulting", label: "Consultoria", count: 4 },
          { value: "personal", label: "Autorais", count: 3 },
        ]}
      />
      <div className={styles.row}>
        <Chip>Avulso</Chip>
        <Chip pressed>Escolhido</Chip>
      </div>

      <h2 className={styles.h2}>Janela, aviso e movimento</h2>
      <div className={styles.row}>
        <Button variant="ghost" compact icon="mail" iconBefore onClick={() => setOpen(true)}>
          Abrir janela
        </Button>
        <Button variant="ghost" compact icon="copy" iconBefore onClick={() => copyText("contact@maarkn.dev", "E-mail copiado")}>
          Copiar e-mail
        </Button>
        <Button variant="ghost" compact onClick={() => notify("contact@maarkn.dev", { value: true })}>
          Cópia recusada
        </Button>
        <Button variant="ghost" compact onClick={() => setMotionPreference(reduced ? "full" : "reduce")}>
          {reduced ? "Ativar animações" : "Reduzir movimento"}
        </Button>
      </div>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        kicker="Contato"
        title="Mensagem"
        closeLabel="Fechar"
      >
        <form className={styles.form} onSubmit={(event) => event.preventDefault()}>
          <Field label="Nome" autoComplete="name" />
          <Field label="E-mail" type="email" autoComplete="email" hint="Só para responder." />
          <Field label="Mensagem" multiline rows={4} error={surface === "paper" ? "Escreva alguma coisa." : undefined} />
          <div className={styles.row}>
            <Button type="submit" variant="primary" icon="send">
              Enviar
            </Button>
            <Button variant="text" icon="copy" iconBefore onClick={() => copyText("contact@maarkn.dev", "E-mail copiado")}>
              Copiar e-mail
            </Button>
          </div>
          <a className={styles.link} href="#content">
            Ir para o topo (fecha a janela)
          </a>
        </form>
      </Dialog>
    </>
  );
}
