/**
 * Demo data access layer.
 *
 * A tiny external store persisted to localStorage for DEMO purposes only.
 * This is NOT secure storage and must never hold real financial data.
 * To connect a real backend, replace the `repository` functions with
 * authenticated API calls; components only use `useHQ()` and `hq.*` actions.
 */
import { useSyncExternalStore } from "react";
import { validateWorkspace, type WorkspaceRecord, type CoreWorkspaceRepository } from "./core-repository";
import { convertMinor } from "./money";
import type {StudioCommand} from "./studio-operator";
import {planStudioReceiptImport} from "./studio-receipt-import";
import { applySheetBatch, type SheetRow } from "./daily-sheet";
import { restateToUSD } from "./usd-migration";
import { resolveRange } from "./dates";
import { createSeed, DEFAULT_WIDGETS, STATE_VERSION } from "./seed";
import type { ActivityEntry, HQState, Transaction, UIState } from "./types";

const STORAGE_KEY = "ryzova-hq-demo-state";

const serverState: HQState = createSeed();
let state: HQState = serverState;
let hydrated = false;
let privateMode = false;
let privateRepository: CoreWorkspaceRepository | null = null;
let revision = 0;
let generation = 0;
let privateStatus: "locked"|"clean"|"dirty"|"saving"|"error" = "locked";
export function isPrivateWorkspace(){return privateMode;}
export function getPrivateStatus(){return privateStatus;}
export function usePrivateStatus(){return useSyncExternalStore(subscribe,getPrivateStatus,()=>"locked" as const);}
export function beginPrivateWorkspace(repo:CoreWorkspaceRepository,record:WorkspaceRecord){
  const payload=validateWorkspace(record.payload);
  if(payload.reportingCurrency!=="USD")throw new Error("Private workspace must use USD.");
  generation++;privateMode=true;privateRepository=repo;revision=record.revision;state=payload;privateStatus="clean";emit();
}
export function lockPrivateWorkspace(){generation++;privateMode=true;privateRepository=null;state=serverState;revision=0;privateStatus="locked";emit();}
export async function commitPrivateWorkspace(){
  if(!privateMode||!privateRepository||!["dirty","error"].includes(privateStatus))throw new Error("No private changes ready to save.");
  const repo=privateRepository,epoch=generation,snapshot=state,expected=revision;
  privateStatus="saving";emit();
  try{const record=await repo.save(expected,snapshot);if(epoch!==generation)throw new Error("Private session closed.");state=validateWorkspace(record.payload);revision=record.revision;privateStatus="clean";emit();}
  catch(err){if(epoch===generation){privateStatus="error";emit();}throw err;}
}
function assertWritable(){if(privateMode&&(privateStatus==="locked"||privateStatus==="saving"))throw new Error("Private workspace is locked or saving.");}
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function persist() {
  if (privateMode || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* storage full or unavailable — demo continues in memory */
  }
}

export function hydrateFromStorage() {
  if (privateMode || hydrated || typeof window === "undefined") return;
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
        state = parsed;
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
  assertWritable();
  let next = mutator(state);
  if (log) {
    const entry: ActivityEntry = { id: newId("act"), at: new Date().toISOString(), actor: privateMode ? "Private member (client)" : "Founder (demo)", ...log };
    next = { ...next, activity: [entry, ...next.activity].slice(0, 400) };
  }
  state = next;
  if(privateMode)privateStatus="dirty";else persist();
  emit();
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
    if(privateMode&&key==="transactions"){
      const tx=state.transactions.find(t=>t.id===id);
      if(tx)hq.upsert("transactions",{...tx,status:"cancelled"},{summary:"Cancelled ledger entry: "+tx.description});
      return;
    }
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
  /** One validated, durable browser snapshot; no partial writes on failure. */
  saveDailySheet(rows: SheetRow[]) {
    assertWritable();
    const now = new Date().toISOString();
    const batch = applySheetBatch(state, rows, now);
    const existingIds = new Set(state.transactions.map(t=>t.id));
    const activity: ActivityEntry[] = batch.changed.map(t=>({
      id:newId("act"), at:now, actor:privateMode?"Private member (client)":"Founder (demo)",
      action:existingIds.has(t.id)?"updated":"created", entity:"transaction", entityId:t.id,
      summary:(t.status==="cancelled"?"Cancelled":existingIds.has(t.id)?"Corrected":"Recorded")+" via Daily Sheet: "+t.description,
    }));
    const next = {...state, transactions:batch.transactions, activity:[...activity,...state.activity].slice(0,400)};
    if(privateMode){state=next;privateStatus="dirty";emit();return batch.changed;}
    if(typeof window==="undefined") throw new Error("Daily Sheet requires browser storage.");
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); }
    catch { throw new Error("Browser storage unavailable or full. No sheet entries were saved."); }
    state=next;
    emit();
    return batch.changed;
  },
  async readStudioOperatorSnapshot(){
    if(!privateMode||!privateRepository||privateStatus!=="clean")throw new Error("Open a clean private HQ workspace.");
    const repo=privateRepository,epoch=generation;
    const result=await repo.readStudioOperatorSnapshot();
    if(epoch!==generation||privateStatus!=="clean")throw new Error("Private session or workspace changed.");
    return result;
  },
  async executeStudioCommand(command:StudioCommand){
    if(!privateMode||!privateRepository||privateStatus!=="clean")throw new Error("Open a clean private HQ workspace.");
    const repo=privateRepository,epoch=generation;
    const result=await repo.executeStudioCommand(command);
    if(epoch!==generation)throw new Error("Session changed; operation may have completed. Reconcile before retry.");
    return result;
  },
  async readStudioReceipts(from:string,to:string){
    if(!privateMode||!privateRepository||privateStatus!=="clean")throw new Error("Open a clean private HQ workspace first.");
    const repo=privateRepository,epoch=generation;
    const records=await repo.readStudioReceiptFeed(from,to);
    if(epoch!==generation||privateStatus!=="clean")throw new Error("Private session or workspace changed.");
    return records;
  },
  /** Stages a manually reconciled Studio export in private memory. Existing CAS save is authoritative. */
  stageStudioReceipts(raw:string,accountId:string){
    if(!privateMode||!privateRepository||privateStatus!=="clean")throw new Error("Open a clean private HQ workspace before staging Studio receipts.");
    const plan=planStudioReceiptImport(state,raw,accountId);
    if(plan.additions.length)update(s=>({...s,transactions:[...plan.additions,...s.transactions]}),{action:"imported",entity:"transaction",summary:"Staged "+plan.additions.length+" reviewed Studio receipt events"});
    return plan;
  },
  importTransactions(txs: Transaction[]) {
    update((s) => ({ ...s, transactions: [...txs, ...s.transactions] }), {
      action: "imported",
      entity: "transaction",
      summary: `Imported ${txs.length} demo transaction${txs.length === 1 ? "" : "s"} from CSV`,
    });
  },
  migrateDemoToUSD(lkrPerUSD:number) {
    if(privateMode)throw new Error("Demo migration unavailable in private mode.");
    if(state.reportingCurrency==="USD")return;
    const next=restateToUSD(state,lkrPerUSD);
    const now=new Date().toISOString();
    const entry:ActivityEntry={id:newId("act"),at:now,actor:privateMode?"Private member (client)":"Founder (demo)",action:"settings",entity:"currency",summary:"USD demo restatement at "+lkrPerUSD+" LKR/USD; original snapshot retained"};
    const migrated={...next,activity:[entry,...next.activity].slice(0,400)};
    if(typeof window==="undefined")throw new Error("Browser storage is required.");
    const backupKey=STORAGE_KEY+"-before-usd";
    try {
      if(window.localStorage.getItem(backupKey)!==null)throw new Error("A migration backup already exists.");
      window.localStorage.setItem(backupKey,JSON.stringify(state));
      try{window.localStorage.setItem(STORAGE_KEY,JSON.stringify(migrated));}
      catch(err){window.localStorage.removeItem(backupKey);throw err;}
    }catch{throw new Error("Could not save USD migration and backup. Existing records unchanged.");}
    state=migrated;emit();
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
    if(privateMode)throw new Error("Demo reset unavailable in private mode.");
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
