import type { HQState, Transaction } from "./types";
import { parseAmountToMinor, convertMinor } from "./money";
import { portfolioKind } from "./portfolio";

export interface QuickEntry {
  date: string;
  target: string;
  type: "income" | "expense";
  amount: string;
  description: string;
  accountId: string;
  fxRate: string;
}

export function prepareQuickEntry(state: HQState, entry: QuickEntry): Omit<Transaction, "id" | "createdAt" | "reportingAmountMinor"> {
  const amountMinor = parseAmountToMinor(entry.amount);
  if (amountMinor == null || amountMinor <= 0 || !Number.isSafeInteger(amountMinor)) throw new Error("Enter a positive USD amount.");
  const description = entry.description.trim();
  if (!description || description.length > 160) throw new Error("Enter a description (up to 160 characters).");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.date) || !Number.isFinite(Date.parse(entry.date)) || new Date(entry.date).toISOString().slice(0,10) !== entry.date) throw new Error("Choose a valid date.");
  const account = state.accounts.find(a => a.id === entry.accountId);
  if (!account) throw new Error("Choose the payment account.");
  const fxRate = state.reportingCurrency === "USD" ? 1 : Number(entry.fxRate);
  if (!Number.isFinite(fxRate) || fxRate <= 0 || fxRate > 1000000 || !Number.isSafeInteger(convertMinor(amountMinor, fxRate))) throw new Error("Enter a valid conversion rate.");
  const productId = entry.target.startsWith("product:") ? entry.target.slice(8) : undefined;
  const projectId = entry.target.startsWith("studio:") ? entry.target.slice(7) : undefined;
  if (entry.target !== "general" && !(productId && state.products.some(p=>p.id===productId)) && !(projectId && state.projects.some(p=>p.id===projectId))) throw new Error("Choose a valid project.");
  const product = state.products.find(p=>p.id===productId);
  const kind = product ? portfolioKind(product) : undefined;
  const businessUnitId = projectId ? "bu-studio" : kind==="research" ? "bu-research" : kind==="product" ? "bu-products" : "bu-company";
  if (!state.businessUnits.some(b=>b.id===businessUnitId)) throw new Error("Business unit not configured.");
  return { date:entry.date, type:entry.type, currency:"USD", amountMinor, fxRate, description, accountId:account.id, paymentMethod:"other", status:"paid", businessUnitId, productId, projectId, tags:[] };
}
