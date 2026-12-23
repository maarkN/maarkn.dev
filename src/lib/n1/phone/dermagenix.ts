/**
 * The Dermagenix demo, as state (D10: fictional data, in Portuguese, the
 * language of the product). A clinic's app: the day's agenda, the patients,
 * a consultation recorded by hand or with an example of the AI, and the
 * review of an AI suggestion against the part of the consultation it came
 * from, which the professional accepts, edits or rejects.
 */

export const DG_PATIENTS = [
  { name: "Lia Martins", time: "10:00", kind: "Retorno" },
  { name: "Ana Prado", time: "11:30", kind: "Retorno" },
  { name: "Clara Reis", time: "14:00", kind: "Consulta" },
] as const;

/** The consultation waiting for review in the alerts. */
export const DG_PENDING = "Paula Lima";
export const DG_SUGGESTION = "Retorno em quatro semanas.";
export const DG_SOURCE = "“Vamos rever a evolução daqui a quatro semanas.”";
export const DG_SOURCE_AT = "03:42 · Profissional";

export const DG_ACCEPTED = "Sugestão aceita";
export const DG_EDITED = "Edição salva";
export const DG_REJECTED = "Sugestão rejeitada";
export const DG_DRAFT = "Rascunho salvo";
export const DG_RECORDED = "A decisão ficou registrada nesta demonstração.";

export type DgScreen =
  | "main"
  | "agenda"
  | "patients"
  | "visit"
  | "person"
  | "appointment"
  | "manual"
  | "more"
  | "review"
  | "saved";

export type DgState = {
  screen: DgScreen;
  patient: number;
  /** The patient of the review: one of the day's, or none for the one in the alerts. */
  reviewName: string | null;
  source: boolean;
  edit: boolean;
  draft: string;
  /** The outcome shown after a decision, and the text kept. */
  verdict: string;
  clinical: string;
  /** The alert of the home screen, once its review is done. */
  alertVerdict: string | null;
};

export const dgStart = (): DgState => ({
  screen: "main",
  patient: 0,
  reviewName: null,
  source: false,
  edit: false,
  draft: "",
  verdict: "",
  clinical: "",
  alertVerdict: null,
});

export type DgAction =
  | { type: "go"; screen: "main" | "agenda" | "patients" | "visit" | "more" | "manual" | "appointment" }
  | { type: "person"; patient: number }
  /** "Iniciar atendimento" for a patient. */
  | { type: "visit"; patient: number }
  /** "Revisar": from the alerts, or "Ver exemplo com IA" from a consultation. */
  | { type: "review" }
  | { type: "source" }
  | { type: "edit" }
  | { type: "draft"; text: string }
  | { type: "accept" }
  | { type: "reject" }
  /** The manual record, saved as a draft. */
  | { type: "save"; text: string };

function decide(state: DgState, verdict: string, clinical: string): DgState {
  return {
    ...state,
    screen: "saved",
    verdict,
    clinical,
    alertVerdict: state.reviewName ? state.alertVerdict : verdict,
    edit: false,
    draft: "",
  };
}

export function dgReduce(state: DgState, action: DgAction): DgState {
  switch (action.type) {
    case "go":
      return { ...state, screen: action.screen };
    case "person":
      return { ...state, patient: action.patient, screen: "person" };
    case "visit":
      return { ...state, patient: action.patient, screen: "appointment" };
    case "review":
      return {
        ...state,
        screen: "review",
        reviewName: state.screen === "appointment" ? DG_PATIENTS[state.patient].name : null,
        source: false,
        edit: false,
        draft: "",
      };
    case "source":
      return { ...state, source: !state.source };
    case "edit":
      return state.edit ? { ...state, edit: false, draft: "" } : { ...state, edit: true, draft: DG_SUGGESTION };
    case "draft":
      return { ...state, draft: action.text };
    case "accept":
      return state.edit ? decide(state, DG_EDITED, state.draft.trim() || DG_SUGGESTION) : decide(state, DG_ACCEPTED, DG_SUGGESTION);
    case "reject":
      return decide(state, DG_REJECTED, "");
    case "save": {
      const text = action.text.trim();
      return text ? { ...state, screen: "saved", verdict: DG_DRAFT, clinical: text } : state;
    }
  }
}

/** The pending reviews the home screen counts. */
export const dgPending = (state: DgState) => (state.alertVerdict ? 0 : 1);

/** The day, as the clinic's app writes it: "Sexta-feira, 18 de dezembro". */
export function dgToday(now: Date): string {
  const text = now.toLocaleDateString("pt-BR", { weekday: "long", month: "long", day: "numeric" });
  return text.charAt(0).toUpperCase() + text.slice(1);
}
