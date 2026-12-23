/**
 * The icons of N1: 24-unit strokes, drawn with `currentColor` at 1.8 (3.6 for
 * `signal`, whose bars are its fill). `<Icon>` (src/components/n1/kit/icon.tsx)
 * draws them; a name not listed here is a type error.
 */
export const ICON_PATHS = {
  zoom: "M4 10V4h6M14 4h6v6m0 4v6h-6M10 20H4v-6",
  ne: "M5 19 19 5M6 5h13v13",
  down: "M12 3v18m-8-8 8 8 8-8",
  up: "M12 21V3m-8 8 8-8 8 8",
  right: "M3 12h18m-8-8 8 8-8 8",
  left: "M21 12H3m8-8-8 8 8 8",
  chev: "m9 6 6 6-6 6",
  back: "m15 6-6 6 6 6",
  close: "M5 5l14 14M5 19 19 5",
  plus: "M12 4v16M4 12h16",
  minus: "M4 12h16",
  download: "M12 2v13m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4",
  pin: "M20 10q0 5-8 12-8-7-8-12a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
  replay: "M3 10a9 9 0 1 1 1 7M3 4v6h6",
  radio: "M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM7.7 7.7a6 6 0 0 0 0 8.6m8.6-8.6a6 6 0 0 1 0 8.6M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14",
  signal: "M3 19v-2m6 2v-6m6 6V9m6 10V5",
  wifi: "M2 8q10-8 20 0M5 12q7-6 14 0m-11 4q4-4 8 0m-4 3h.01",
  battery: "M3 6H18Q20 6 20 8V16Q20 18 18 18H3Q1 18 1 16V8Q1 6 3 6Zm20 5v2M5 10h11v4H5Z",
  home: "m3 10 9-8 9 8v10q0 1-1 1h-5v-8H9v8H4q-1 0-1-1Z",
  braces: "M9 3H7Q5 3 5 6v3q0 3-3 3 3 0 3 3v3q0 3 2 3h2M15 3h2q2 0 2 3v3q0 3 3 3-3 0-3 3v3q0 3-2 3h-2",
  copy: "M8 8h13v13H8zM4 16H3V3h13v1",
  check: "m4 12 5 5L20 6",
  phones: "M3 15v-3a9 9 0 1 1 18 0v3M3 13h4v8H5a2 2 0 0 1-2-2Zm18 0h-4v8h2q2 0 2-2Z",
  menu: "M3 6h18M3 12h18M3 18h18",
  list: "M6 5h12v16H6zM9 3h6v4H9zM9 11h6m-6 4h6",
  search: "M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5",
  user: "M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21v-2a8 6 0 0 1 16 0v2",
  users: "M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 20v-2a8 5 0 0 1 16 0v2M18 4a4 4 0 0 1 0 7m1 3q3 1 3 6",
  chart: "M5 21V10m7 11V3m7 18v-7",
  calendar: "M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M8 15h3",
  bell: "M3 17h18l-2-4v-3C19 1 5 1 5 10v3ZM10 21q2 2 4 0M12 2v1",
  heart: "M12 21 3.7 12C-2 4.6 7 .2 12 7c5-6.8 14-2.4 8.3 5Z",
  case: "M3 6h18v15H3zM8 6V3h8v3m-7 7h6m-3-3v6",
  clock: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2",
  add: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 7v10M7 12h10",
  chat: "M3 4h18v14H8l-5 4ZM7 9h10M7 13h6",
  settings: "M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2",
  terminal: "m4 5 7 7-7 7m8-1h9",
  filter: "M3 6h18M6 12h12m-8 6h4",
  bolt: "M14 2 4 14h7l-1 8 10-12h-7z",
  shield: "M12 2 4 5v6q0 7 8 11 8-4 8-11V5ZM8.5 12l2 2 5-5",
  play: "M5 3v18l15-9z",
  pause: "M7 4v16m10-16v16",
  send: "m3 3 19 9-19 9 3-9zm3 9h16",
  share: "M12 15V2M8 6l4-4 4 4M7 10H4v11h16V10h-3",
  pulse: "M2 12h5l3-8 4 16 3-8h5",
  mail: "M2 5h20v14H2zM2 5l10 8L22 5",
} as const;

export type IconName = keyof typeof ICON_PATHS;

/** Stroke width of an icon in its 24-unit box. */
export const iconStroke = (name: IconName) => (name === "signal" ? 3.6 : 1.8);
