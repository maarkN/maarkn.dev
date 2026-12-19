/**
 * The Remote Harness demo, as state (D10: fictional data, in English, the
 * language of the product). A phone follows the sessions of coding agents
 * running on a computer; one of them waits for permission to run the login
 * tests. Nothing here runs a command or leaves the browser.
 */

export const RH_GROUPS = ["all", "Personal", "Work", "OpenRouter"] as const;
export type RhGroup = (typeof RH_GROUPS)[number];

export type RhSession = {
  name: string;
  folder: string;
  branch: string;
  group: Exclude<RhGroup, "all">;
  state: "running" | "waiting" | "idle";
  age: string;
};

export const RH_SESSIONS: readonly RhSession[] = [
  { name: "Dark mode toggle in settings", folder: "web", branch: "feat/dark-mode", group: "Work", state: "running", age: "now" },
  { name: "Rate limit the login endpoint", folder: "api", branch: "feat/rate-limit", group: "Personal", state: "waiting", age: "now" },
  { name: "Fix the flaky checkout test", folder: "app", branch: "main", group: "Personal", state: "idle", age: "4 min" },
  { name: "Audit the button contrast", folder: "design-system", branch: "main", group: "OpenRouter", state: "idle", age: "1 h" },
  { name: "Draft the v2 launch post", folder: "blog", branch: "main", group: "Personal", state: "idle", age: "2 h" },
  { name: "Upgrade the Terraform providers", folder: "infra", branch: "chore/upgrade", group: "Work", state: "idle", age: "3 h" },
];

/** The session that waits for the visitor, and what it asks to run. */
export const RH_WAITING = 1;
export const RH_COMMAND = "pnpm --filter api test -- login";
export const RH_PASSED = "✓ 6 tests passed · 42 ms";
export const RH_DENIED = "Permission denied. Command skipped.";

/** The subagents and the sub-task of the running session. */
export const RH_SUBAGENTS = "2 subagents";
export const RH_SUBTASK = "Check the contrast of the dark tokens";

export type RhScreen = "main" | "settings" | "new" | "task" | "terminal";
export type RhDecision = "allow" | "always" | "deny";

export type RhState = {
  screen: RhScreen;
  group: RhGroup;
  /** The session open in the detail. */
  task: number;
  decision: RhDecision | null;
  replies: readonly { task: number; text: string }[];
  query: string;
};

export const rhStart = (): RhState => ({ screen: "main", group: "all", task: RH_WAITING, decision: null, replies: [], query: "" });

export type RhAction =
  | { type: "go"; screen: "main" | "settings" | "new" }
  | { type: "group"; group: RhGroup }
  | { type: "open"; task: number }
  | { type: "terminal"; on: boolean }
  | { type: "decide"; decision: RhDecision }
  /** "Start demo session": the waiting session again, undecided. */
  | { type: "start" }
  | { type: "reply"; text: string }
  | { type: "search"; query: string };

export function rhReduce(state: RhState, action: RhAction): RhState {
  switch (action.type) {
    case "go":
      return { ...state, screen: action.screen };
    case "group":
      return { ...state, group: action.group, screen: "main" };
    case "open":
      return { ...state, task: action.task, screen: "task" };
    case "terminal":
      return { ...state, screen: action.on ? "terminal" : "task" };
    case "decide":
      return { ...state, decision: action.decision, task: RH_WAITING, screen: "task" };
    case "start":
      return { ...state, decision: null, task: RH_WAITING, screen: "task" };
    case "reply": {
      const text = action.text.trim();
      return text ? { ...state, replies: [...state.replies, { task: state.task, text }] } : state;
    }
    case "search":
      return { ...state, query: action.query };
  }
}

/** A session's state as the list shows it: the waiting one says how the visitor answered. */
export function rhStatus(state: RhState, index: number): RhSession["state"] | "passed" | "denied" {
  if (index === RH_WAITING && state.decision) return state.decision === "deny" ? "denied" : "passed";
  return RH_SESSIONS[index].state;
}

/** What the console of the waiting session prints after the answer, if any. */
export const rhResult = (state: RhState): string | null =>
  !state.decision ? null : state.decision === "deny" ? RH_DENIED : RH_PASSED;

export const rhCount = (state: RhState) =>
  `6 sessions · 1 running · ${state.decision ? 0 : 1} waiting · 1 agent`;

const folderOf = (session: RhSession) => `~/code/acme-${session.folder}`;

/** The words a session is found by: what its card shows. */
function haystack(index: number): string {
  const session = RH_SESSIONS[index];
  const extra = index === 0 ? `${RH_SUBAGENTS} ${RH_SUBTASK}` : "";
  return [session.name, folderOf(session), session.branch, session.group, session.state, session.age, extra].join(" ").toLowerCase();
}

const WAIT_BOX = `waiting for you ${RH_SESSIONS[RH_WAITING].name} bash ${RH_COMMAND}`.toLowerCase();

/**
 * What the list of sessions shows: the box of the request still waiting (in
 * "all" and "Personal", before an answer), the sessions of the group, and
 * whether the search left nothing.
 */
export function rhVisible(state: RhState): { waitBox: boolean; sessions: number[]; nothing: boolean } {
  const query = state.query.trim().toLowerCase();
  const matches = (text: string) => !query || text.includes(query);
  const waitBox = !state.decision && (state.group === "all" || state.group === "Personal") && matches(WAIT_BOX);
  const sessions = RH_SESSIONS.map((_, i) => i).filter(
    (i) => (state.group === "all" || RH_SESSIONS[i].group === state.group) && matches(haystack(i)),
  );
  return { waitBox, sessions, nothing: !waitBox && sessions.length === 0 };
}

export const rhFolder = folderOf;

/**
 * A line of a session's console: a tool the agent called (`tool`), a file it
 * read (`file`), what it said (`text`) or what came out (`code`).
 */
export type RhLine = { kind: "tool" | "file" | "text" | "code"; text: string };

/** The console of the waiting session, before the command runs. */
export const RH_LOGIN: readonly RhLine[] = [
  { kind: "text", text: "I’ll start with the route and the database pool." },
  { kind: "tool", text: 'Grep("createPool" in src)' },
  { kind: "file", text: "src/db.ts · export const pool = createPool(...)" },
  {
    kind: "text",
    text: "The pool allows only 5 connections, and every login opens two. That is the 500. I added a per-IP limiter and raised the pool to 20.",
  },
  { kind: "tool", text: "Edit(login.ts)" },
  { kind: "code", text: "+ app.post('/login', rateLimit, login)" },
  { kind: "text", text: "Now the tests for the login route." },
  { kind: "tool", text: `Bash(${RH_COMMAND})` },
];

/** The consoles of the other sessions. */
export const RH_NOTES: Readonly<Record<number, readonly RhLine[]>> = {
  0: [
    { kind: "tool", text: 'Grep("useTheme" in src)' },
    { kind: "file", text: "src/theme.ts" },
    { kind: "tool", text: "Edit(settings.tsx)" },
    { kind: "code", text: "+ <ThemeToggle value={theme} />" },
    { kind: "tool", text: "Edit(theme.ts)" },
    { kind: "text", text: "I’m checking the contrast of the dark tokens." },
  ],
  2: [
    { kind: "tool", text: "Read(checkout.test.ts)" },
    { kind: "text", text: "The test reads the receipt before the price has updated." },
    { kind: "tool", text: "Edit(checkout.test.ts)" },
    { kind: "code", text: "+ await screen.findByText(total)" },
    { kind: "text", text: "I ran the test repeatedly to check for timing problems." },
    { kind: "code", text: "✓ 10 runs passed" },
  ],
  3: [
    { kind: "tool", text: "Read(tokens.ts)" },
    { kind: "text", text: "The secondary button label is hard to read against slate. I changed the label color for dark mode." },
    { kind: "tool", text: "Edit(button.tsx)" },
    { kind: "code", text: "✓ Contrast check passed" },
  ],
  4: [
    { kind: "tool", text: "Read(CHANGELOG.md)" },
    { kind: "text", text: "The draft starts with the new offline queue. I added a short migration example." },
    { kind: "code", text: "+ posts/launch-v2.mdx" },
    { kind: "text", text: "Ready for editorial review." },
  ],
  5: [
    { kind: "tool", text: "Read(versions.tf)" },
    { kind: "text", text: "I updated the provider constraints and checked the plan. No infrastructure changes were applied." },
    { kind: "code", text: "Plan: 0 to add, 0 to change, 0 to destroy." },
  ],
};

/** The terminal of a session: what `git status` and the tests say. */
export function rhTerminal(state: RhState): string {
  const login = state.task === RH_WAITING;
  const tests = login && !state.decision ? "Waiting for permission…" : login && state.decision === "deny" ? "Permission denied" : "✓ All tests passed.";
  return `$ git status --short\n M src/${login ? "login.ts" : "index.ts"}\n\n$ pnpm test\n${tests}\n\n$ ▌`;
}
