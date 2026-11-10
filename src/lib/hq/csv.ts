import type { HQState, Transaction, TransactionType, PaymentStatus, PaymentMethod } from "./types";
import { convertMinor, minorToInput, parseAmountToMinor } from "./money";

function esc(v: unknown): string {
  const original = v == null ? "" : String(v);
  // Protect Excel and other spreadsheet clients against CSV formula injection.
  const s = /^\s*[=+@]/.test(original) || /^\s*-[^0-9]/.test(original) ? "\u0027" + original : original;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCSV(rows: Record<string, unknown>[]): string {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]!);
  return [headers.join(","), ...rows.map((r) => headers.map((h) => esc(r[h])).join(","))].join("\n");
}

export function downloadCSV(filename: string, rows: Record<string, unknown>[]) {
  const csv = toCSV(rows);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

export function transactionsToRows(state: HQState, txs: Transaction[]) {
  const cat = (id?: string) => state.categories.find((c) => c.id === id)?.name ?? "";
  const bu = (id?: string) => state.businessUnits.find((c) => c.id === id)?.name ?? "";
  const prod = (id?: string) => state.products.find((c) => c.id === id)?.name ?? "";
  const acc = (id?: string) => state.accounts.find((c) => c.id === id)?.name ?? "";
  return txs.map((t) => ({
    date: t.date,
    type: t.type,
    description: t.description,
    amount: minorToInput(t.amountMinor),
    currency: t.currency,
    fx_rate: t.fxRate,
    reporting_amount: minorToInput(t.reportingAmountMinor),
    reporting_currency: state.reportingCurrency,
    status: t.status,
    business_unit: bu(t.businessUnitId),
    product: prod(t.productId),
    project: state.projects.find(p=>p.id===t.projectId)?.name??"",
    category: cat(t.categoryId),
    account: acc(t.accountId),
    to_account: acc(t.toAccountId),
    business_unit_id: t.businessUnitId,
    product_id: t.productId ?? "",
    project_id: t.projectId ?? "",
    category_id: t.categoryId ?? "",
    account_id: t.accountId,
    to_account_id: t.toAccountId ?? "",
    payment_method: t.paymentMethod,
    direction: t.direction ?? "",
    reference: t.reference ?? "",
    notes: t.notes ?? "",
    tags: t.tags.join("|"),
    demo_data: "yes",
  }));
}

export function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      row.push(cur);
      cur = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cur);
      rows.push(row);
      row = [];
      cur = "";
    } else cur += c;
  }
  if (q) throw new Error('Unterminated quoted CSV field');
  if (cur || row.length) {
    row.push(cur);
    rows.push(row);
  }
  return rows.filter((r) => r.some((x) => x.trim()));
}

const TYPES: TransactionType[] = ["income", "expense", "refund", "transfer", "founder_contribution", "founder_withdrawal", "adjustment"];
const STATUSES: PaymentStatus[] = ["paid", "pending", "overdue", "cancelled"];

export interface ImportResult {
  valid: Transaction[];
  errors: { line: number; message: string }[];
}

/** Expected columns: date,type,description,amount,currency[,fx_rate,status,category] */
export function csvToTransactions(state: HQState, text: string, rate: (code: string, date: string) => number): ImportResult {
  const out: ImportResult = { valid: [], errors: [] };
  if (text.length > 1_000_000) {
    out.errors.push({ line: 1, message: "CSV is too large for the demo importer (1 MB limit)" });
    return out;
  }
  let rows: string[][];
  try { rows = parseCSV(text); } catch { out.errors.push({line:1,message:'Malformed CSV quoting'}); return out; }
  if (!rows.length) return out;
  if (rows.length > 2500) {
    out.errors.push({ line: 1, message: "Import at most 2,499 records per batch" });
    return out;
  }
  const header = rows[0]!.map((h) => h.trim().replace(/^\uFEFF/, "").toLowerCase());
  const idx = (k: string) => header.indexOf(k);
  const val = (row: string[], key: string) => idx(key) < 0 ? "" : (row[idx(key)] ?? "").trim();
  if (["date", "type", "amount"].some(k => idx(k) < 0)) {
    out.errors.push({ line: 1, message: "Header must include date, type, amount columns" });
    return out;
  }
  const taken = new Set(state.transactions.map(t => (t.reference ?? "").toLowerCase()).filter(Boolean));
  const methods: PaymentMethod[] = ["bank_transfer", "card", "cash", "online_gateway", "cheque", "other"];
  const exist = (list: {id:string}[], id:string) => list.some(x => x.id === id);
  rows.slice(1).forEach((r, i) => {
    const line = i + 2;
    const date = val(r, "date");
    const type = val(r, "type") as TransactionType;
    const amountMinor = parseAmountToMinor(val(r, "amount"));
    const currency = (val(r, "currency") || state.reportingCurrency).toUpperCase();
    const status = (val(r, "status") || "paid") as PaymentStatus;
    const fxText = val(r, "fx_rate");
    const fxRate = currency === state.reportingCurrency ? 1 : fxText ? Number(fxText) : rate(currency, date);
    const rawReference = val(r, "reference");
    const reference = rawReference.toLowerCase();
    const accountName = val(r,"account").toLowerCase();
    const accountId = val(r,"account_id") || state.accounts.find(a => a.name.toLowerCase() === accountName)?.id || state.accounts[0]?.id || "";
    const targetName = val(r,"to_account").toLowerCase();
    const toAccountId = val(r,"to_account_id") || state.accounts.find(a => a.name.toLowerCase() === targetName)?.id || "";
    const unitName = val(r,"business_unit").toLowerCase();
    const businessUnitId = val(r,"business_unit_id") || state.businessUnits.find(b => b.name.toLowerCase() === unitName)?.id || state.businessUnits[0]?.id || "";
    const productName = val(r,"product").toLowerCase();
    const productId = val(r,"product_id") || state.products.find(p => p.name.toLowerCase() === productName)?.id || "";
    const projectName = val(r,"project").toLowerCase();
    const projectId = val(r,"project_id") || state.projects.find(p=>p.name.toLowerCase()===projectName)?.id || "";
    const categoryName = val(r,"category").toLowerCase();
    const categoryId = val(r,"category_id") || state.categories.find(c => c.name.toLowerCase() === categoryName && c.kind === (type==="expense"?"expense":"income"))?.id || "";
    const paymentMethod = (val(r,"payment_method") || "other") as PaymentMethod;
    const direction = val(r,"direction");
    const day = new Date(date + "T12:00:00Z");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== date) { out.errors.push({line,message:"Invalid calendar date (YYYY-MM-DD)"}); return; }
    if (!TYPES.includes(type)) {out.errors.push({line,message:"Unknown transaction type"});return;}
    if (amountMinor===null || amountMinor<=0 || !Number.isSafeInteger(amountMinor)) {out.errors.push({line,message:"Positive safe amount required"});return;}
    if (!state.currencies.some(c=>c.code===currency)) {out.errors.push({line,message:"Unsupported currency"});return;}
    if (!Number.isFinite(fxRate) || fxRate<=0 || fxRate>1_000_000 || !Number.isSafeInteger(convertMinor(amountMinor,fxRate))) {out.errors.push({line,message:"Missing or invalid FX rate"});return;}
    if (!STATUSES.includes(status)) {out.errors.push({line,message:"Unknown payment status"});return;}
    if (!exist(state.accounts,accountId) || !exist(state.businessUnits,businessUnitId)) {out.errors.push({line,message:"Unknown account or business unit"});return;}
    if(accountName && !state.accounts.some(a=>a.name.toLowerCase()===accountName) && !val(r,"account_id")) {out.errors.push({line,message:"Unknown named account"});return;}
    if(unitName && !state.businessUnits.some(b=>b.name.toLowerCase()===unitName) && !val(r,"business_unit_id")) {out.errors.push({line,message:"Unknown named business unit"});return;}
    if (productName && !state.products.some(p=>p.name.toLowerCase()===productName) && !val(r,"product_id")) {out.errors.push({line,message:"Unknown named product"});return;}
    if (productId && !exist(state.products,productId)) {out.errors.push({line,message:"Unknown product"});return;}
    if (projectName && !state.projects.some(p=>p.name.toLowerCase()===projectName) && !val(r,"project_id")) {out.errors.push({line,message:"Unknown named Studio project"});return;}
    if (projectId && !exist(state.projects,projectId)) {out.errors.push({line,message:"Unknown Studio project"});return;}
    if (productId && projectId){out.errors.push({line,message:"Choose product or Studio project, not both"});return;}
    if (categoryName && !state.categories.some(c=>c.name.toLowerCase()===categoryName) && !val(r,"category_id")) {out.errors.push({line,message:"Unknown named category"});return;}
    if (categoryId && !exist(state.categories,categoryId)) {out.errors.push({line,message:"Unknown category"});return;}
    const chosen=state.categories.find(c=>c.id===categoryId);
    if (chosen && chosen.kind !== (type==="expense"?"expense":"income")) {out.errors.push({line,message:"Category type does not match transaction"});return;}
    if (!methods.includes(paymentMethod)) {out.errors.push({line,message:"Unknown payment method"});return;}
    if (type==="transfer" && (!toAccountId || !exist(state.accounts,toAccountId) || toAccountId===accountId)) {out.errors.push({line,message:"Transfer requires a different valid destination account"});return;}
    if (type==="adjustment" && direction!=="in" && direction!=="out") {out.errors.push({line,message:"Adjustment needs direction in or out"});return;}
    if (reference && taken.has(reference)) {out.errors.push({line,message:"Duplicate reference already in ledger or CSV"});return;}
    if (reference) taken.add(reference);
    const reportingAmountMinor = convertMinor(amountMinor,fxRate);
    out.valid.push({
      id: "tx-imp-" + Date.now().toString(36) + "-" + line,
      date,type,amountMinor,currency,fxRate,reportingAmountMinor,
      businessUnitId,accountId,
      productId:productId||undefined,projectId:projectId||undefined,categoryId:categoryId||undefined,
      toAccountId:type==="transfer"?toAccountId:undefined,
      direction:type==="adjustment" ? direction as "in"|"out" : undefined,
      paymentMethod,
      description:val(r,"description")||"Imported demo entry",
      reference:rawReference||undefined,notes:val(r,"notes")||undefined,status,
      tags:val(r,"tags")?val(r,"tags").split("|").map(x=>x.trim()).filter(Boolean).slice(0,20):["imported"],createdAt:new Date().toISOString(),
    });
  });
  return out;
}

export const CSV_TEMPLATE = "date,type,description,amount,currency,fx_rate,status,category,reference\n2026-10-01,income,Sample subscription,120.00,USD,299.50,paid,Subscriptions,RZ-SAMPLE-01\n2026-10-03,expense,Sample hosting,45000,LKR,,paid,Cloud & hosting,RZ-SAMPLE-02\n";
