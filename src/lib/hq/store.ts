/**
 * Demo data access layer.
 *
 * A tiny external store persisted to localStorage for DEMO purposes only.
 * This is NOT secure storage and must never hold real financial data.
 * To connect a real backend, replace the `repository` functions with
 * authenticated API calls; components only use `useHQ()` and `hq.*` actions.
 */
import { useSyncExternalStore } from "react";
import { convertMinor } from "./money";
import { resolveRange } from "./dates";
import { createSeed, DEFAULT_WIDGETS, STATE_VERSION } from "./seed";
import type { ActivityEntry, HQState, Transaction, UIState } from "./types";

const STORAGE_KEY = "ryzova-hq-demo-state";

const serverState: HQState = createSeed();
let state: HQState = serverState;
let hydrated = false;
let cloudActive = false;
let cloudChangeListener: ((next: HQState) => void) | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function persist() {
  if (cloudActive || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* storage full or unavailable — demo continues in memory */
  }
}

/** Pure structural migration for version-3 local browser demo states. Never upgrades security. */
export function migrateBrowserDemoState(parsed: HQState): HQState {
  const clients = parsed.clients ?? [...new Map(parsed.projects.map(p=>
    [p.client.trim().toLowerCase(),{id:newId("client"),name:p.client,contactEmail:p.contactEmail,notes:"",createdAt:p.createdAt}] as const
  )).values()];
  const projects=parsed.projects.map(p=>p.clientId?p:{
    ...p,clientId:clients.find(c=>c.name.trim().toLowerCase()===p.client.trim().toLowerCase())?.id
  });
  return {...parsed,clients,projects,
    reminders:parsed.reminders??[],
    automationRules:parsed.automationRules??createSeed().automationRules,
    operatingReviews:parsed.operatingReviews??[],
    integrationReferences:parsed.integrationReferences??[],
  };
}

export function hydrateFromStorage() {
  if (cloudActive || hydrated || typeof window === "undefined") return;
  hydrated = true;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as HQState;
      if (parsed.version === STATE_VERSION) {
        // keep the date range rolling when using presets
        const ui = parsed.ui;
        if (ui.dateRange.preset !== "custom") ui.dateRange = resolveRange(ui.dateRange.preset);
        // ensure any newly added widgets exist
        const ids = new Set(ui.widgets.map((w) => w.id));
        for (const w of DEFAULT_WIDGETS) if (!ids.has(w.id)) ui.widgets.push(w);
        state = migrateBrowserDemoState(parsed);
        emit();
      }
    }
  } catch {
    /* ignore corrupt demo state */
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function getState() {
  return state;
}

export function useHQ(): HQState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => serverState,
  );
}

let idCounter = 0;
export function newId(prefix: string) {
  idCounter++;
  return `${prefix}-${Date.now().toString(36)}${idCounter.toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

function update(mutator: (s: HQState) => HQState, log?: Omit<ActivityEntry, "id" | "at" | "actor">) {
  let next = mutator(state);
  if (log) {
    const entry: ActivityEntry = { id: newId("act"), at: new Date().toISOString(), actor: cloudActive?"HQ founder (client activity)":"Founder (demo)", ...log };
    next = { ...next, activity: [entry, ...next.activity].slice(0, 400) };
  }
  state = next;
  persist();
  emit();
  if (cloudActive) cloudChangeListener?.(state);
}

type CollectionKey = {
  [K in keyof HQState]: HQState[K] extends { id: string }[] ? K : never;
}[keyof HQState];

type Item<K extends CollectionKey> = HQState[K] extends (infer T)[] ? T : never;

function nameOf(item: unknown): string {
  const o = item as Record<string, unknown>;
  return String(o["name"] ?? o["title"] ?? o["description"] ?? o["label"] ?? o["email"] ?? o["id"]);
}

const ENTITY_LABEL: Record<string, string> = {
  transactions: "transaction",
  products: "product",
  projects: "project",
  clients: "client",
  tasks: "task",
  milestones: "milestone",
  valuations: "valuation",
  metrics: "metrics",
  categories: "category",
  accounts: "account",
  recurring: "recurring rule",
  budgets: "budget",
  charts: "chart",
  goals: "goal",
  notes: "note",
  links: "link",
  invites: "invite",
  productCategories: "product category",
  businessUnits: "business unit",
  rates: "fx_rate",
  reminders: "reminder",
  automationRules: "in-app automation rule",
  operatingReviews: "operating review",
  integrationReferences: "manual integration reference",
  currencies: "currency",
};

export const hq = {
  upsert<K extends CollectionKey>(key: K, item: Item<K>, opts: { silent?: boolean; summary?: string } = {}) {
    const list = state[key] as unknown as { id: string }[];
    const existing = list.find((x) => x.id === (item as { id: string }).id);
    const entity = ENTITY_LABEL[key] ?? String(key);
    const changes = existing
      ? Object.keys(item as object)
          .filter((f) => JSON.stringify((existing as Record<string, unknown>)[f]) !== JSON.stringify((item as Record<string, unknown>)[f]))
          .filter((f) => !["createdAt"].includes(f))
          .slice(0, 6)
          .map((f) => ({
            field: f,
            from: short((existing as Record<string, unknown>)[f]),
            to: short((item as Record<string, unknown>)[f]),
          }))
      : undefined;
    update(
      (s) => ({
        ...s,
        [key]: existing
          ? (s[key] as unknown as { id: string }[]).map((x) => (x.id === (item as { id: string }).id ? item : x))
          : [item, ...(s[key] as unknown as { id: string }[])],
      }),
      opts.silent
        ? undefined
        : {
            action: existing ? "updated" : "created",
            entity,
            entityId: (item as { id: string }).id,
            summary: opts.summary ?? `${existing ? "Updated" : "Created"} ${entity}: ${nameOf(item)}`,
            changes,
          },
    );
  },
  remove<K extends CollectionKey>(key: K, id: string, opts: { summary?: string } = {}) {
    const item = (state[key] as unknown as { id: string }[]).find((x) => x.id === id);
    const entity = ENTITY_LABEL[key] ?? String(key);
    update((s) => ({ ...s, [key]: (s[key] as unknown as { id: string }[]).filter((x) => x.id !== id) }), {
      action: "deleted",
      entity,
      entityId: id,
      summary: opts.summary ?? `Deleted ${entity}: ${item ? nameOf(item) : id}`,
    });
  },
  /** Save a transaction, freezing the conversion at the rate supplied. */
  saveTransaction(input: Omit<Transaction, "reportingAmountMinor" | "createdAt" | "id"> & { id?: string; createdAt?: string }) {
    const tx: Transaction = {
      ...input,
      id: input.id ?? newId("tx"),
      createdAt: input.createdAt ?? new Date().toISOString(),
      reportingAmountMinor: convertMinor(input.amountMinor, input.fxRate),
    };
    hq.upsert("transactions", tx, {
      summary: `${input.id ? "Updated" : "Recorded"} ${tx.type.replace("_", " ")}: ${tx.description || tx.reference || tx.id}`,
    });
    return tx;
  },
  importTransactions(txs: Transaction[]) {
    update((s) => ({ ...s, transactions: [...txs, ...s.transactions] }), {
      action: "imported",
      entity: "transaction",
      summary: `Imported ${txs.length} demo transaction${txs.length === 1 ? "" : "s"} from CSV`,
    });
  },
  setUI(patch: Partial<UIState>) {
    update((s) => ({ ...s, ui: { ...s.ui, ...patch } }));
  },
  patch(patch: Partial<HQState>, log?: { summary: string; entity?: string }) {
    update((s) => ({ ...s, ...patch }), log ? { action: "settings", entity: log.entity ?? "settings", summary: log.summary } : undefined);
  },
  log(entry: Omit<ActivityEntry, "id" | "at" | "actor">) {
    update((s) => s, entry);
  },
  resetDemo() {
    if (cloudActive) throw new Error("Cannot reset the secure cloud workspace to fictional demo data.");
    state = createSeed();
    persist();
    emit();
  },
};

function short(v: unknown): string {
  if (v == null || v === "") return "—";
  if (typeof v === "object") return Array.isArray(v) ? `${v.length} items` : "…";
  const s = String(v);
  return s.length > 40 ? s.slice(0, 40) + "…" : s;
}

// Explicit mode transitions. Do not call hydrateFromStorage after secure sign-in.
// Never persist a cloud workspace in the old fictional localStorage demo key.
export function enterCloudMode(initial: HQState, onChange: (next:HQState)=>void) {
  cloudActive=true;
  cloudChangeListener=onChange;
  state=initial;
  hydrated=true;
  emit();
}
export function replaceCloudState(next: HQState) {
  if(!cloudActive)throw new Error("Cloud state replacement requires an authenticated workspace.");
  state=next;
  emit(); // server refresh is not an application edit and must not re-upload.
}
export function leaveCloudMode() {
  cloudActive=false;
  cloudChangeListener=null;
  state=createSeed();
  hydrated=false;
  emit();
}
export function isCloudMode(){return cloudActive;}
