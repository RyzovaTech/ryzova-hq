/**
 * Business calculations. Pure functions over HQState so every chart and
 * summary card derives from the same records.
 *
 * Rules:
 *  - Revenue = income (not cancelled) − refunds (not cancelled). Accrual view.
 *  - Cash receipts = income actually paid − refunds actually paid.
 *  - Expenses = expense records (not cancelled).
 *  - Founder contributions/withdrawals, transfers and adjustments never touch revenue or profit.
 *  - Cash balance only moves on PAID records.
 *  - All sums use reporting-currency minor units frozen at save time.
 */
import { addDays, format } from "date-fns";
import { bucketKey, bucketKeys, bucketLabel, inRange, parse, todayISO, toISO } from "./dates";
import { convertMinor, sumMinor } from "./money";
import { IN_DEVELOPMENT, LIVE_STATUSES } from "./constants";
import type {
  ChartGrouping,
  CurrencyCode,
  HQState,
  ISODate,
  ProductMetricSnapshot,
  RecurringRule,
  ScenarioAssumptions,
  Transaction,
  ValuationSnapshot,
  ValuationSubject,
} from "./types";

type Range = { from: ISODate; to: ISODate };

export const counts = (t: Transaction) => t.status !== "cancelled";

export function filterRange(txs: Transaction[], range?: Range) {
  return range ? txs.filter((t) => inRange(t.date, range)) : txs;
}

export interface PnL {
  grossRevenue: number;
  refunds: number;
  revenue: number;
  expenses: number;
  profit: number;
  cashReceipts: number;
  pendingReceivables: number;
  overdueReceivables: number;
  contributions: number;
  withdrawals: number;
}

export function pnl(txs: Transaction[]): PnL {
  let gross = 0,
    refunds = 0,
    expenses = 0,
    cashIn = 0,
    pending = 0,
    overdue = 0,
    contributions = 0,
    withdrawals = 0;
  for (const t of txs) {
    if (!counts(t)) continue;
    const v = Math.round(t.reportingAmountMinor);
    switch (t.type) {
      case "income":
        gross += v;
        if (t.status === "paid") cashIn += v;
        if (t.status === "pending") pending += v;
        if (t.status === "overdue") overdue += v;
        break;
      case "refund":
        refunds += v;
        if (t.status === "paid") cashIn -= v;
        break;
      case "expense":
        expenses += v;
        break;
      case "founder_contribution":
        contributions += v;
        break;
      case "founder_withdrawal":
        withdrawals += v;
        break;
    }
  }
  const revenue = gross - refunds;
  return {
    grossRevenue: gross,
    refunds,
    revenue,
    expenses,
    profit: revenue - expenses,
    cashReceipts: cashIn,
    pendingReceivables: pending,
    overdueReceivables: overdue,
    contributions,
    withdrawals,
  };
}

/** Signed company-level cash effect of a single record (paid only). Transfers net to zero. */
export function cashEffect(t: Transaction): number {
  if (t.status !== "paid") return 0;
  const v = Math.round(t.reportingAmountMinor);
  switch (t.type) {
    case "income":
    case "founder_contribution":
      return v;
    case "expense":
    case "refund":
    case "founder_withdrawal":
      return -v;
    case "adjustment":
      return t.direction === "out" ? -v : v;
    case "transfer":
      return 0;
  }
}

export function cashBalance(state: HQState, asOf: ISODate = todayISO()): number {
  const opening = sumMinor(state.accounts.map((a) => a.openingBalanceMinor));
  return opening + sumMinor(state.transactions.filter((t) => t.date <= asOf).map(cashEffect));
}

export function accountBalance(state: HQState, accountId: string, asOf: ISODate = todayISO()): number {
  const acc = state.accounts.find((a) => a.id === accountId);
  let bal = acc?.openingBalanceMinor ?? 0;
  for (const t of state.transactions) {
    if (t.status !== "paid" || t.date > asOf) continue;
    const v = Math.round(t.reportingAmountMinor);
    if (t.type === "transfer") {
      if (t.accountId === accountId) bal -= v;
      if (t.toAccountId === accountId) bal += v;
    } else if (t.accountId === accountId) {
      bal += cashEffect(t);
    }
  }
  return bal;
}

export function currentRate(state: HQState, base: CurrencyCode, quote: CurrencyCode): number {
  if (base === quote) return 1;
  const direct = [...state.rates]
    .filter((r) => r.base === base && r.quote === quote)
    .sort((a, b) => (a.rateDate < b.rateDate ? 1 : -1))[0];
  if (direct) return direct.rate;
  const inverse = [...state.rates]
    .filter((r) => r.base === quote && r.quote === base)
    .sort((a, b) => (a.rateDate < b.rateDate ? 1 : -1))[0];
  return inverse ? 1 / inverse.rate : 1;
}

/**
 * Returns the latest recorded historical rate on or before a transaction date.
 * Never looks ahead at later FX samples. Null means a manual date-specific
 * rate is required; callers must not quietly assume parity.
 */
export function rateForDate(state: HQState, base: CurrencyCode, quote: CurrencyCode, date: ISODate): number | null {
  if (base===quote) return 1;
  const direct=state.rates.filter(r=>r.base===base&&r.quote===quote&&r.rateDate<=date&&Number.isFinite(r.rate)&&r.rate>0)
    .sort((a,b)=>b.rateDate.localeCompare(a.rateDate))[0];
  if (direct)return direct.rate;
  const inverse=state.rates.filter(r=>r.base===quote&&r.quote===base&&r.rateDate<=date&&Number.isFinite(r.rate)&&r.rate>0)
    .sort((a,b)=>b.rateDate.localeCompare(a.rateDate))[0];
  return inverse?1/inverse.rate:null;
}

/** Rate for converting an original currency into the reporting currency. */
export function rateToReporting(state: HQState, code: CurrencyCode) {
  return currentRate(state, code, state.reportingCurrency);
}

export function monthlyEquivalent(rule: RecurringRule, rate: number): number {
  const reporting = convertMinor(rule.amountMinor, rate);
  switch (rule.frequency) {
    case "weekly":
      return Math.round((reporting * 52) / 12);
    case "monthly":
      return reporting;
    case "quarterly":
      return Math.round(reporting / 3);
    case "yearly":
      return Math.round(reporting / 12);
  }
}

/** MRR = active recurring income rules, normalised to a month, at the current sample rate. */
export function mrr(state: HQState, filter?: { productId?: string; projectId?: string; businessUnitId?: string }) {
  return sumMinor(
    state.recurring
      .filter((r) => r.active && r.type === "income")
      .filter((r) => !filter?.productId || r.productId === filter.productId)
      .filter((r) => !filter?.projectId || r.projectId === filter.projectId)
      .filter((r) => !filter?.businessUnitId || r.businessUnitId === filter.businessUnitId)
      .map((r) => monthlyEquivalent(r, rateToReporting(state, r.currency))),
  );
}

export function recurringMonthlyCost(state: HQState) {
  return sumMinor(
    state.recurring
      .filter((r) => r.active && r.type === "expense")
      .map((r) => monthlyEquivalent(r, rateToReporting(state, r.currency))),
  );
}

export interface SeriesPoint {
  key: string;
  label: string;
  revenue: number;
  expenses: number;
  profit: number;
  cashIn: number;
}

export function timeSeries(txs: Transaction[], range: Range, grouping: ChartGrouping): SeriesPoint[] {
  const keys = bucketKeys(range, grouping);
  const map = new Map<string, SeriesPoint>(
    keys.map((k) => [k, { key: k, label: bucketLabel(k, grouping), revenue: 0, expenses: 0, profit: 0, cashIn: 0 }]),
  );
  for (const t of txs) {
    if (!counts(t) || !inRange(t.date, range)) continue;
    const p = map.get(bucketKey(t.date, grouping));
    if (!p) continue;
    const v = Math.round(t.reportingAmountMinor);
    if (t.type === "income") {
      p.revenue += v;
      if (t.status === "paid") p.cashIn += v;
    }
    if (t.type === "refund") {
      p.revenue -= v;
      if (t.status === "paid") p.cashIn -= v;
    }
    if (t.type === "expense") p.expenses += v;
  }
  return [...map.values()].map((p) => ({ ...p, profit: p.revenue - p.expenses }));
}

export interface Slice {
  id: string;
  name: string;
  value: number;
  color?: number | undefined;
}

export function revenueByProduct(state: HQState, range?: Range): Slice[] {
  const txs = filterRange(state.transactions, range);
  const out: Slice[] = state.products.map((p) => ({
    id: p.id,
    name: p.name.replace("Ryzova ", ""),
    value: pnl(txs.filter((t) => t.productId === p.id)).revenue,
  }));
  const studio = pnl(txs.filter((t) => t.businessUnitId === "bu-studio" && !t.productId)).revenue;
  if (studio) out.push({ id: "studio", name: "Studio", value: studio });
  return out.filter((s) => s.value > 0).sort((a, b) => b.value - a.value);
}

export function expensesByCategory(state: HQState, range?: Range): Slice[] {
  const txs = filterRange(state.transactions, range).filter((t) => t.type === "expense" && counts(t));
  const map = new Map<string, number>();
  for (const t of txs) map.set(t.categoryId ?? "uncat", (map.get(t.categoryId ?? "uncat") ?? 0) + t.reportingAmountMinor);
  return [...map.entries()]
    .map(([id, value]) => {
      const c = state.categories.find((x) => x.id === id);
      return { id, name: c?.name ?? "Uncategorised", value: Math.round(value), color: c?.color };
    })
    .sort((a, b) => b.value - a.value);
}

export function revenueByCategory(state: HQState, range?: Range): Slice[] {
  const txs = filterRange(state.transactions, range).filter((t) => (t.type === "income" || t.type === "refund") && counts(t));
  const map = new Map<string, number>();
  for (const t of txs) {
    const sign = t.type === "refund" ? -1 : 1;
    map.set(t.categoryId ?? "uncat", (map.get(t.categoryId ?? "uncat") ?? 0) + sign * t.reportingAmountMinor);
  }
  return [...map.entries()]
    .map(([id, value]) => {
      const c = state.categories.find((x) => x.id === id);
      return { id, name: c?.name ?? "Uncategorised", value: Math.round(value), color: c?.color };
    })
    .filter((s) => s.value > 0)
    .sort((a, b) => b.value - a.value);
}

export function byBusinessUnit(state: HQState, range?: Range) {
  const txs = filterRange(state.transactions, range);
  return state.businessUnits.map((bu) => {
    const r = pnl(txs.filter((t) => t.businessUnitId === bu.id));
    return { id: bu.id, name: bu.name, kind: bu.kind, revenue: r.revenue, expenses: r.expenses, profit: r.profit };
  });
}

export function productFinancials(state: HQState, productId: string, range?: Range) {
  const txs = filterRange(state.transactions, range).filter((t) => t.productId === productId);
  const r = pnl(txs);
  return { ...r, mrr: mrr(state, { productId }), transactions: txs };
}

export function projectFinancials(state: HQState, projectId: string) {
  const project = state.projects.find((p) => p.id === projectId);
  const txs = state.transactions.filter((t) => t.projectId === projectId);
  const r = pnl(txs);
  const contract = project ? convertMinor(project.contractValueMinor, project.fxRate) : 0;
  const invoicedOrPaid = r.grossRevenue;
  return {
    ...r,
    contractReporting: contract,
    received: r.cashReceipts,
    outstanding: r.pendingReceivables + r.overdueReceivables,
    unbilled: Math.max(0, contract - invoicedOrPaid),
    margin: r.revenue ? (r.profit / r.revenue) * 100 : null,
    transactions: txs,
  };
}

export function latestMetric(state: HQState, productId: string, period: "monthly" | "daily" = "monthly") {
  return state.metrics
    .filter((m) => m.productId === productId && m.period === period)
    .sort((a, b) => (a.date < b.date ? 1 : -1))[0] as ProductMetricSnapshot | undefined;
}

export function previousMetric(state: HQState, productId: string) {
  return state.metrics
    .filter((m) => m.productId === productId && m.period === "monthly")
    .sort((a, b) => (a.date < b.date ? 1 : -1))[1] as ProductMetricSnapshot | undefined;
}

/** Sum of latest monthly MAU per product. Products may share users, so this can overcount. */
export function activeUsers(state: HQState, asOf?: ISODate) {
  return sumMinor(
    state.products.map((p) => {
      const m = state.metrics
        .filter((x) => x.productId === p.id && x.period === "monthly" && (!asOf || x.date <= asOf))
        .sort((a, b) => (a.date < b.date ? 1 : -1))[0];
      return m?.mau ?? 0;
    }),
  );
}

export function userSeries(state: HQState, metric: "mau" | "totalUsers" | "paidUsers" | "newRegistrations", productIds?: string[]) {
  const months = new Map<string, Record<string, number | string>>();
  for (const m of state.metrics) {
    if (m.period !== "monthly") continue;
    if (productIds && !productIds.includes(m.productId)) continue;
    const key = m.date.slice(0, 7);
    const row = months.get(key) ?? { key, label: format(parse(key + "-01"), "MMM yy") };
    row[m.productId] = ((row[m.productId] as number) ?? 0) + (m[metric] ?? 0);
    row["total"] = ((row["total"] as number) ?? 0) + (m[metric] ?? 0);
    months.set(key, row);
  }
  return [...months.values()].sort((a, b) => (String(a["key"]) < String(b["key"]) ? -1 : 1));
}

export function latestValuation(state: HQState, subject: ValuationSubject, subjectId?: string) {
  return state.valuations
    .filter((v) => v.subjectType === subject && (subject !== "product" || v.subjectId === subjectId))
    .sort((a, b) => (a.date < b.date ? 1 : -1))[0] as ValuationSnapshot | undefined;
}

export function valuationsFor(state: HQState, subject: ValuationSubject, subjectId?: string) {
  return state.valuations
    .filter((v) => v.subjectType === subject && (subject !== "product" || v.subjectId === subjectId))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
}

/**
 * Transparent scenario estimate:
 *   base = annual revenue × revenue multiple
 *   × profitability factor (1 + (margin − 20%) × 0.5)
 *   × growth factor (1 + growth × 0.5)
 *   × (1 − risk discount)
 */
export function scenarioEstimate(a: ScenarioAssumptions) {
  const base = a.annualRevenueMinor * a.revenueMultiple;
  const profitFactor = Math.max(0.2, 1 + ((a.profitMarginPct - 20) / 100) * 0.5);
  const growthFactor = Math.max(0.2, 1 + (a.growthPct / 100) * 0.5);
  const riskFactor = Math.max(0, 1 - a.riskDiscountPct / 100);
  const value = Math.round(base * profitFactor * growthFactor * riskFactor);
  return {
    base: Math.round(base),
    profitFactor,
    growthFactor,
    riskFactor,
    value,
    low: Math.round(value * 0.7),
    high: Math.round(value * 1.3),
  };
}

export function productCounts(state: HQState) {
  const active = state.products.filter((p) => p.status !== "archived");
  return {
    total: active.length,
    live: active.filter((p) => LIVE_STATUSES.includes(p.status)).length,
    inDevelopment: active.filter((p) => IN_DEVELOPMENT.includes(p.status)).length,
  };
}

export function budgetUsage(state: HQState, month: string = todayISO().slice(0, 7)) {
  return state.budgets.map((b) => {
    const spent = sumMinor(
      state.transactions
        .filter((t) => t.type === "expense" && counts(t) && t.categoryId === b.categoryId && t.date.startsWith(month))
        .map((t) => t.reportingAmountMinor),
    );
    const cat = state.categories.find((c) => c.id === b.categoryId);
    return { ...b, name: cat?.name ?? "Category", spent, pct: b.monthlyLimitMinor ? (spent / b.monthlyLimitMinor) * 100 : 0 };
  });
}

export interface Alert {
  id: string;
  tone: "negative" | "warning" | "info";
  title: string;
  detail: string;
  to?: string;
}

export function alerts(state: HQState, today: ISODate = todayISO()): Alert[] {
  const out: Alert[] = [];
  const overdue = state.transactions.filter((t) => t.type === "income" && t.status === "overdue");
  if (overdue.length)
    out.push({
      id: "overdue",
      tone: "negative",
      title: `${overdue.length} overdue receivable${overdue.length > 1 ? "s" : ""}`,
      detail: overdue.map((t) => t.description).slice(0, 2).join(" · "),
      to: "/finance",
    });
  for (const b of budgetUsage(state)) {
    if (b.pct >= 100) out.push({ id: `bud-${b.id}`, tone: "warning", title: `${b.name} over monthly budget`, detail: `${Math.round(b.pct)}% of limit used this month`, to: "/finance" });
    else if (b.pct >= 85) out.push({ id: `bud-${b.id}`, tone: "info", title: `${b.name} near budget`, detail: `${Math.round(b.pct)}% used this month`, to: "/finance" });
  }
  const soon = toISO(addDays(parse(today), 14));
  for (const m of state.milestones) {
    if (m.status === "at_risk") out.push({ id: `ms-${m.id}`, tone: "warning", title: `Milestone at risk`, detail: m.title, to: "/operations" });
    else if (m.status !== "done" && m.date >= today && m.date <= soon)
      out.push({ id: `ms-${m.id}`, tone: "info", title: `Milestone due soon`, detail: m.title, to: "/operations" });
  }
  const blocked = state.tasks.filter((t) => t.status === "blocked");
  if (blocked.length) out.push({ id: "blocked", tone: "warning", title: `${blocked.length} blocked task${blocked.length > 1 ? "s" : ""}`, detail: blocked[0]!.title, to: "/operations" });
  const rate = [...state.rates].sort((a, b) => (a.rateDate < b.rateDate ? 1 : -1))[0];
  if (rate && rate.rateDate < toISO(addDays(parse(today), -30)))
    out.push({ id: "fx", tone: "info", title: "Sample FX rate is over 30 days old", detail: "Update the manual USD/LKR rate in Finance", to: "/finance" });
  return out;
}

/** Group a small series into a sparkline (last N buckets). */
export function sparkline(points: SeriesPoint[], key: keyof Pick<SeriesPoint, "revenue" | "expenses" | "profit" | "cashIn">) {
  return points.map((p) => ({ v: p[key] }));
}

export function cashSeries(state: HQState, range: Range, grouping: ChartGrouping) {
  const keys = bucketKeys(range, grouping);
  const opening = sumMinor(state.accounts.map((a) => a.openingBalanceMinor));
  const sorted = [...state.transactions].sort((a, b) => (a.date < b.date ? -1 : 1));
  let running = opening + sumMinor(sorted.filter((t) => t.date < range.from).map(cashEffect));
  const bucketDelta = new Map<string, number>();
  for (const t of sorted) {
    if (!inRange(t.date, range)) continue;
    const k = bucketKey(t.date, grouping);
    bucketDelta.set(k, (bucketDelta.get(k) ?? 0) + cashEffect(t));
  }
  return keys.map((k) => {
    running += bucketDelta.get(k) ?? 0;
    return { key: k, label: bucketLabel(k, grouping), v: running };
  });
}
