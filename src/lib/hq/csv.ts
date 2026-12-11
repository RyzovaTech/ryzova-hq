import type { HQState, Transaction, TransactionType, PaymentStatus } from "./types";
import { convertMinor, minorToInput, parseAmountToMinor } from "./money";

function esc(v: unknown): string {
  const s = v == null ? "" : String(v);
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
    category: cat(t.categoryId),
    account: acc(t.accountId),
    reference: t.reference ?? "",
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
export function csvToTransactions(state: HQState, text: string, rate: (code: string) => number): ImportResult {
  const rows = parseCSV(text);
  const out: ImportResult = { valid: [], errors: [] };
  if (!rows.length) return out;
  const header = rows[0]!.map((h) => h.trim().toLowerCase());
  const idx = (k: string) => header.indexOf(k);
  if (idx("date") < 0 || idx("type") < 0 || idx("amount") < 0) {
    out.errors.push({ line: 1, message: "Header must include date, type and amount columns" });
    return out;
  }
  rows.slice(1).forEach((r, i) => {
    const line = i + 2;
    const date = r[idx("date")]?.trim();
    const type = r[idx("type")]?.trim() as TransactionType;
    const amountMinor = parseAmountToMinor(r[idx("amount")] ?? "");
    const currency = (r[idx("currency")] ?? state.reportingCurrency).trim().toUpperCase() || state.reportingCurrency;
    const status = ((r[idx("status")] ?? "paid").trim() || "paid") as PaymentStatus;
    const fxRaw = idx("fx_rate") >= 0 ? Number(r[idx("fx_rate")]) : NaN;
    const fxRate = currency === state.reportingCurrency ? 1 : Number.isFinite(fxRaw) && fxRaw > 0 ? fxRaw : NaN;
    if (!Number.isFinite(fxRate) || fxRate <= 0 || fxRate > 1000000) { out.errors.push({line,message:"Explicit valid FX rate required for foreign currency"}); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? "")) { out.errors.push({ line, message: "Invalid date (use YYYY-MM-DD)" }); return; }
    if (!TYPES.includes(type)) { out.errors.push({ line, message: `Unknown type “${type}”` }); return; }
    if (amountMinor == null || amountMinor <= 0 || !Number.isSafeInteger(amountMinor) || !Number.isSafeInteger(convertMinor(amountMinor,fxRate))) { out.errors.push({ line, message: "Amount must be a positive number" }); return; }
    if (!STATUSES.includes(status)) { out.errors.push({ line, message: `Unknown status “${status}”` }); return; }
    const catName = idx("category") >= 0 ? r[idx("category")]?.trim().toLowerCase() : "";
    const category = state.categories.find((c) => c.name.toLowerCase() === catName);
    out.valid.push({
      id: `tx-imp-${Date.now().toString(36)}-${line}`,
      date: date!,
      type,
      amountMinor,
      currency,
      fxRate,
      reportingAmountMinor: convertMinor(amountMinor, fxRate),
      businessUnitId: "bu-company",
      categoryId: category?.id,
      paymentMethod: "other",
      accountId: state.accounts[0]?.id ?? "acc-bank",
      description: r[idx("description")]?.trim() || "Imported entry",
      status,
      tags: ["imported"],
      createdAt: new Date().toISOString(),
    });
  });
  return out;
}

export const CSV_TEMPLATE = "date,type,description,amount,currency,fx_rate,status,category\n2026-10-01,income,Sample subscription,120.00,USD,1,paid,Subscriptions\n2026-10-03,expense,Sample hosting,45000,LKR,0.00333889816360601,paid,Cloud & hosting\n";
