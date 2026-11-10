/**
 * Ryzova HQ Phase 1: Supabase Auth and isolated document persistence.
 * In production the database is authoritative. Never import demo localStorage,
 * and never use a privileged/service key in browser code.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createSeed, DEFAULT_WIDGETS } from "./seed";
import { migrateBrowserDemoState } from "./store";
import type { HQState } from "./types";

const envUrl: string = import.meta.env["VITE_HQ_SUPABASE_URL"] ?? "";
const envKey: string = import.meta.env["VITE_HQ_SUPABASE_PUBLISHABLE_KEY"] ?? "";

// Any production build MUST present Auth, even when configuration is missing.
// Local development may still run fictional demo when both variables are blank.
export const cloudMode = import.meta.env.PROD || envUrl.trim() !== "" || envKey.trim() !== "";
export const cloudConfigured = /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(envUrl.trim()) && envKey.startsWith("sb_publishable_");

let client: SupabaseClient | null = null;

export function getCloudClient(): SupabaseClient {
  if (!cloudConfigured) throw new Error("Ryzova HQ cloud configuration is incomplete.");
  if (!client) {
    client = createClient(envUrl.trim(), envKey.trim(), {
      auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
    });
  }
  return client;
}

export function createEmptyWorkspace(): HQState {
  // Retain schema, editable category dictionaries and UI defaults, but no demo
  // financial records, products, metrics, valuations, projects or activity.
  const seed = createSeed();
  return {
    ...seed,
    company: {
      ...seed.company,
      name: "Ryzova",
      legalName: "",
      founder: "",
      email: "",
      founded: "",
      fiscalYearStartMonth: 1,
    },
    rates: [],
    accounts: [{ id: "acc-default", name: "Unallocated HQ account", type: "cash", currency: "LKR", openingBalanceMinor: 0 }],
    transactions: [],
    recurring: [],
    budgets: [],
    products: [],
    projects: [],
    clients: [],
    reminders: [],
    automationRules: seed.automationRules.map(rule=>({...rule})),
    operatingReviews: [],
    integrationReferences: [],
    metrics: [],
    valuations: [],
    tasks: [],
    milestones: [],
    goals: [],
    notes: [],
    links: [],
    activity: [],
    charts: [],
    invites: [],
    ui: { ...seed.ui, dateRange: seed.ui.dateRange, widgets: DEFAULT_WIDGETS.map(w => ({...w})) },
  };
}

export type CloudDoc = { owner_id: string; revision: number; payload: HQState; updated_at: string };

function validateDocument(value: unknown): HQState {
  if (!value || typeof value !== "object") throw new Error("Cloud data is not a valid HQ document.");
  const candidate = value as Partial<HQState>;
  if (!Array.isArray(candidate.transactions) || !Array.isArray(candidate.products) || !candidate.ui || !Array.isArray(candidate.categories) || typeof candidate.version !== "number") {
    throw new Error("Cloud HQ document schema is invalid. Nothing was overwritten.");
  }
  if(!Array.isArray(candidate.projects) || !Array.isArray(candidate.tasks) || !Array.isArray(candidate.metrics) ||
     !Array.isArray(candidate.valuations) || !Array.isArray(candidate.rates) || !Array.isArray(candidate.recurring) ||
     !Array.isArray(candidate.accounts) || !Array.isArray(candidate.milestones) || !Array.isArray(candidate.notes) ||
     !Array.isArray(candidate.budgets) || !Array.isArray(candidate.activity) || !Array.isArray(candidate.charts) ||
     !Array.isArray(candidate.goals) || !Array.isArray(candidate.links) || !Array.isArray(candidate.productCategories) ||
     !Array.isArray(candidate.businessUnits) || !Array.isArray(candidate.currencies)) {
       throw new Error("Incomplete HQ cloud data. No local demo values will be inserted.");
     }
  // Optional collections were added in older browser versions. Reject unexpected
  // non-array values rather than allowing malformed remote JSON into the UI.
  for(const name of ["clients","reminders","automationRules","operatingReviews","integrationReferences"] as const) {
    const value=candidate[name];
    if(value!==undefined && !Array.isArray(value)) throw new Error("Invalid cloud collection: "+name+". No overwrite was performed.");
  }
  if(!candidate.company || typeof candidate.company!=="object" || !candidate.notifications || !Array.isArray(candidate.invites)){
    throw new Error("Incomplete HQ cloud profile or permissions data. Nothing was overwritten.");
  }
  // Schema additive migration; does NOT import the browser's demo records.
  return migrateBrowserDemoState(candidate as HQState);
}

export async function verifyOwner(userId: string): Promise<boolean> {
  const { data, error } = await getCloudClient()
    .from("hq_members")
    .select("user_id,role,active")
    .eq("user_id",userId)
    .eq("active",true)
    .eq("role","owner")
    .maybeSingle();
  if (error) throw error;
  return !!data;
}

export async function readCloudDoc(userId: string): Promise<CloudDoc> {
  const api = getCloudClient();
  const { data, error } = await api.from("hq_documents")
    .select("owner_id,revision,payload,updated_at")
    .eq("owner_id",userId)
    .maybeSingle();
  if (error) throw error;
  if (data) return { owner_id:data.owner_id, revision:Number(data.revision), payload:validateDocument(data.payload), updated_at:data.updated_at };

  const initial = createEmptyWorkspace();
  const inserted = await api.from("hq_documents")
    .insert({owner_id:userId,revision:0,payload:initial})
    .select("owner_id,revision,payload,updated_at").single();
  if (inserted.error) {
    // Another session might have created the first document concurrently.
    if (inserted.error.code === "23505") {
      const retried = await api.from("hq_documents").select("owner_id,revision,payload,updated_at").eq("owner_id",userId).single();
      if (retried.error) throw retried.error;
      return {owner_id:retried.data.owner_id,revision:Number(retried.data.revision),payload:validateDocument(retried.data.payload),updated_at:retried.data.updated_at};
    }
    throw inserted.error;
  }
  return {owner_id:inserted.data.owner_id,revision:Number(inserted.data.revision),payload:validateDocument(inserted.data.payload),updated_at:inserted.data.updated_at};
}

export class RevisionConflictError extends Error {
  constructor() { super("HQ changed in another session. Review the latest cloud version before continuing."); this.name="RevisionConflictError"; }
}

export async function writeCloudDoc(userId: string, expectedRevision: number, payload: HQState): Promise<CloudDoc> {
  // PostgREST WHERE revision = expectedRevision is atomic; a database trigger
  // increments revision. If no row is returned, do NOT blindly overwrite.
  const {data,error} = await getCloudClient().from("hq_documents")
    .update({payload})
    .eq("owner_id",userId)
    .eq("revision",expectedRevision)
    .select("owner_id,revision,payload,updated_at")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new RevisionConflictError();
  return {owner_id:data.owner_id,revision:Number(data.revision),payload:validateDocument(data.payload),updated_at:data.updated_at};
}
