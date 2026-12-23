/**
 * The DoctorX demo, as state (D10: fictional data, in Portuguese, the
 * language of the product). A marketplace of medical shifts: the doctor
 * filters and favourites shifts, opens one, sends an offer, follows it in
 * "Meus plantões" and talks to the hospital. Nothing leaves the browser.
 */

export type DxShift = {
  doctor: string;
  initials: string;
  price: string;
  /** The price as a number, the offer's starting value. */
  amount: number;
  place: string;
  specialty: string;
  hours: string;
  length: string;
  /** Minutes since it was posted. */
  posted: number;
};

export const DX_SHIFTS: readonly DxShift[] = [
  { doctor: "Marina Lopes", initials: "ML", price: "1.200,00", amount: 1200, place: "Santa Aurora", specialty: "Clínica médica", hours: "07:00 – 19:00", length: "12h00", posted: 12 },
  { doctor: "Pedro Martins", initials: "PM", price: "1.450,00", amount: 1450, place: "Horizonte", specialty: "Pediatria", hours: "19:00 – 07:00", length: "12h00", posted: 21 },
  { doctor: "Lia Prado", initials: "LP", price: "950,00", amount: 950, place: "São Bento", specialty: "Clínica médica", hours: "13:00 – 19:00", length: "6h00", posted: 30 },
];

/** The filter of the shifts: every specialty, or one. */
export const DX_FILTERS = [
  { value: "all", label: "Todas" },
  { value: "Clínica médica", label: "Clínica médica" },
  { value: "Pediatria", label: "Pediatria" },
] as const;
export type DxFilter = (typeof DX_FILTERS)[number]["value"];

export type DxScreen =
  | "main"
  | "favorite"
  | "detail"
  | "filter"
  | "bid"
  | "mine"
  | "schedule"
  | "alerts"
  | "more"
  | "chats"
  | "chat";

export type DxOffer = { value: string; note: string };

export type DxState = {
  screen: DxScreen;
  shift: number;
  filter: DxFilter;
  favorites: readonly number[];
  offers: Readonly<Record<number, DxOffer>>;
  replies: readonly { shift: number; text: string }[];
};

export const dxStart = (): DxState => ({ screen: "main", shift: 0, filter: "all", favorites: [], offers: {}, replies: [] });

export type DxAction =
  | { type: "go"; screen: "main" | "favorite" | "filter" | "bid" | "mine" | "schedule" | "alerts" | "more" | "chats" }
  | { type: "detail"; shift: number }
  | { type: "chat"; shift: number }
  | { type: "filter"; filter: DxFilter }
  | { type: "favorite"; shift: number }
  | { type: "offer"; amount: number; note: string }
  | { type: "reply"; text: string };

/** "1.200,00": money as the app writes it, two decimals. */
export const dxMoney = (amount: number) =>
  amount.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function dxReduce(state: DxState, action: DxAction): DxState {
  switch (action.type) {
    case "go":
      return { ...state, screen: action.screen };
    case "detail":
      return { ...state, shift: action.shift, screen: "detail" };
    case "chat":
      return { ...state, shift: action.shift, screen: "chat" };
    case "filter":
      return { ...state, filter: action.filter, screen: "main" };
    case "favorite": {
      const has = state.favorites.includes(action.shift);
      return {
        ...state,
        favorites: has ? state.favorites.filter((i) => i !== action.shift) : [...state.favorites, action.shift],
      };
    }
    case "offer": {
      if (!Number.isFinite(action.amount) || action.amount <= 0) return state;
      const offer = { value: dxMoney(action.amount), note: action.note.trim() };
      return { ...state, offers: { ...state.offers, [state.shift]: offer }, screen: "mine" };
    }
    case "reply": {
      const text = action.text.trim();
      return text ? { ...state, replies: [...state.replies, { shift: state.shift, text }] } : state;
    }
  }
}

/** The shifts a list shows: the favourites, or those of the chosen specialty. */
export function dxVisible(state: DxState): number[] {
  return DX_SHIFTS.map((_, i) => i).filter((i) =>
    state.screen === "favorite"
      ? state.favorites.includes(i)
      : state.filter === "all" || DX_SHIFTS[i].specialty === state.filter,
  );
}

/** The offers sent, in the order of the shifts. */
export const dxOffers = (state: DxState) =>
  Object.entries(state.offers)
    .map(([shift, offer]) => ({ shift: Number(shift), ...offer }))
    .sort((a, b) => a.shift - b.shift);

/** The shift's day: `i + 2` days from today, "domingo, 20 de dezembro". */
export function dxShiftDate(index: number, now: Date): string {
  const day = new Date(now);
  day.setDate(day.getDate() + index + 2);
  return day.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" });
}

/** What "Compartilhar" copies. */
export const dxShareText = (index: number, now: Date) =>
  `DoctorX · Demo · Hospital ${DX_SHIFTS[index].place} · ${dxShiftDate(index, now)} · ${DX_SHIFTS[index].hours}`;
