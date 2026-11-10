/**
 * DEMO DATA ONLY.
 * Every company, client, amount, user count and valuation below is fictional
 * sample data for exploring the prototype. Nothing here reflects Ryzova's
 * actual performance.
 */
import { addDays, addMonths, format, getDaysInMonth, startOfMonth, subMonths } from "date-fns";
import { DEFAULT_CURRENCIES, convertMinor } from "./money";
import { parse, todayISO, toISO } from "./dates";
import type {
  ActivityEntry,
  ChartConfiguration,
  DashboardWidget,
  HQState,
  ProductMetricSnapshot,
  Transaction,
  TransactionType,
  ValuationSnapshot,
} from "./types";

export const STATE_VERSION = 3;
export const SAMPLE_USD_LKR = 299.5;

export const DEFAULT_WIDGETS: DashboardWidget[] = [
  { id: "kpis", title: "Key metrics", visible: true },
  { id: "primary_chart", title: "Revenue, expenses & profit", visible: true },
  { id: "alerts", title: "Important alerts", visible: true },
  { id: "business_units", title: "Business unit performance", visible: true },
  { id: "revenue_by_product", title: "Revenue by product", visible: true },
  { id: "expenses_by_category", title: "Expenses by category", visible: true },
  { id: "product_status", title: "Product development status", visible: true },
  { id: "user_growth", title: "Active user growth", visible: true },
  { id: "milestones", title: "Upcoming milestones", visible: true },
  { id: "tasks", title: "Founder tasks", visible: true },
  { id: "transactions", title: "Latest transactions", visible: true },
  { id: "activity", title: "Recent activity", visible: true },
];

function rng(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MONTHS = 15;

export function createSeed(today: string = todayISO()): HQState {
  const rand = rng(20261031);
  const t = parse(today);
  const firstMonth = startOfMonth(subMonths(t, MONTHS - 1));
  const nowIso = new Date(today + "T09:00:00Z").toISOString();

  const dateFor = (m: number, day: number) => {
    const ms = addMonths(firstMonth, m);
    const d = Math.min(day, getDaysInMonth(ms));
    const iso = toISO(addDays(ms, d - 1));
    return iso > today ? today : iso;
  };
  const usdRateFor = (m: number) => Math.round((304.2 - m * 0.35 + (rand() - 0.5) * 2) * 100) / 100;
  const jitter = (base: number, pct = 0.12) => Math.round(base * (1 + (rand() - 0.5) * 2 * pct));

  const transactions: Transaction[] = [];
  let n = 0;
  const add = (p: {
    m: number;
    day: number;
    type: TransactionType;
    amount: number; // major units in original currency
    currency?: "LKR" | "USD";
    bu: string;
    product?: string;
    project?: string;
    category?: string;
    account: string;
    toAccount?: string;
    method?: Transaction["paymentMethod"];
    description: string;
    status?: Transaction["status"];
    tags?: string[];
    direction?: "in" | "out";
    recurringId?: string;
  }) => {
    const currency = p.currency ?? "LKR";
    const fxRate = currency === "USD" ? usdRateFor(p.m) : 1;
    const amountMinor = Math.round(p.amount * 100);
    const date = dateFor(p.m, p.day);
    n++;
    transactions.push({
      id: `tx-${String(n).padStart(4, "0")}`,
      date,
      type: p.type,
      amountMinor,
      currency,
      fxRate,
      reportingAmountMinor: convertMinor(amountMinor, fxRate),
      direction: p.direction,
      businessUnitId: p.bu,
      productId: p.product,
      projectId: p.project,
      categoryId: p.category,
      paymentMethod: p.method ?? "bank_transfer",
      accountId: p.account,
      toAccountId: p.toAccount,
      description: p.description,
      reference: `RZ-${format(parse(date), "yyMM")}-${String(n).padStart(3, "0")}`,
      status: p.status ?? "paid",
      tags: p.tags ?? [],
      recurringId: p.recurringId,
      createdAt: new Date(date + "T10:00:00Z").toISOString(),
    });
  };

  // Founder capital
  add({ m: 0, day: 3, type: "founder_contribution", amount: 1_500_000, bu: "bu-company", account: "acc-bank", description: "Initial founder capital (demo)", tags: ["capital"] });
  add({ m: 7, day: 12, type: "founder_contribution", amount: 500_000, bu: "bu-company", account: "acc-bank", description: "Additional founder capital (demo)", tags: ["capital"] });
  add({ m: 0, day: 8, type: "expense", amount: 389_000, bu: "bu-company", category: "cat-hardware", account: "acc-bank", description: "Development workstation", method: "card" });
  add({ m: 1, day: 15, type: "expense", amount: 85_000, bu: "bu-company", category: "cat-legal", account: "acc-bank", description: "Company registration & legal setup" });

  for (let m = 0; m < MONTHS; m++) {
    // Products — subscriptions
    if (m >= 2) {
      add({ m, day: 1, type: "income", amount: jitter(160 + (m - 2) * 38), currency: "USD", bu: "bu-products", product: "p-epen", category: "cat-subs", account: "acc-gateway", method: "online_gateway", description: "E-Pen subscriptions (sample)", recurringId: "rr-epen", tags: ["subscription"] });
      add({ m, day: 26, type: "expense", amount: jitter(18 + m * 1.2), currency: "USD", bu: "bu-products", product: "p-epen", category: "cat-fees", account: "acc-gateway", method: "online_gateway", description: "Gateway processing fees" });
    }
    if (m >= 8) {
      add({ m, day: 5, type: "income", amount: jitter(24_000 + (m - 8) * 7_500), bu: "bu-products", product: "p-uce", category: "cat-subs", account: "acc-bank", description: "UCE beta plans (sample)", recurringId: "rr-uce", tags: ["subscription", "beta"] });
    }
    if (m >= 12) {
      add({ m, day: 9, type: "income", amount: jitter(9_000 + (m - 12) * 4_000), bu: "bu-products", product: "p-finta", category: "cat-subs", account: "acc-bank", description: "Finta private beta plans (sample)", tags: ["beta"] });
    }
    if (m === 6 || m === 11) {
      add({ m, day: 18, type: "income", amount: m === 6 ? 145_000 : 210_000, bu: "bu-products", product: "p-epen", category: "cat-license", account: "acc-bank", description: "E-Pen institutional licence (sample)" });
    }

    // Product infra & tools
    add({ m, day: 3, type: "expense", amount: jitter(48 + m * 4), currency: "USD", bu: "bu-products", product: "p-epen", category: "cat-cloud", account: "acc-card", method: "card", description: "Cloud hosting — E-Pen", recurringId: "rr-cloud" });
    if (m >= 6) add({ m, day: 3, type: "expense", amount: jitter(32 + (m - 6) * 3), currency: "USD", bu: "bu-products", product: "p-uce", category: "cat-cloud", account: "acc-card", method: "card", description: "Cloud hosting — UCE" });
    if (m >= 9) add({ m, day: 4, type: "expense", amount: jitter(55), currency: "USD", bu: "bu-products", product: "p-vpn", category: "cat-cloud", account: "acc-card", method: "card", description: "Edge servers — VPN testing" });
    add({ m, day: 2, type: "expense", amount: jitter(72, 0.05), currency: "USD", bu: "bu-company", category: "cat-software", account: "acc-card", method: "card", description: "Software & developer tools", recurringId: "rr-tools" });
    if (m % 3 === 1) add({ m, day: 14, type: "expense", amount: jitter(45_000, 0.3), bu: "bu-products", product: m > 9 ? "p-uce" : "p-epen", category: "cat-marketing", account: "acc-bank", description: "Social campaign" });
    if (m >= 10) add({ m, day: 20, type: "expense", amount: jitter(28_000, 0.25), bu: "bu-research", product: "p-alphi", category: "cat-research", account: "acc-bank", description: "Research compute & datasets" });
    if (m >= 11) add({ m, day: 22, type: "expense", amount: jitter(60_000, 0.2), bu: "bu-products", product: "p-educa", category: "cat-contractors", account: "acc-bank", description: "Educa UI contractor" });
    add({ m, day: 10, type: "expense", amount: jitter(14_500, 0.08), bu: "bu-company", category: "cat-office", account: "acc-bank", description: "Internet & utilities" });

    // Treasury transfer gateway -> bank
    if (m >= 3 && m % 2 === 1) add({ m, day: 27, type: "transfer", amount: jitter(500), currency: "USD", bu: "bu-company", account: "acc-gateway", toAccount: "acc-usd", description: "Gateway payout to USD account" });
  }

  // Domains yearly
  add({ m: 1, day: 6, type: "expense", amount: 96, currency: "USD", bu: "bu-company", category: "cat-domains", account: "acc-card", method: "card", description: "Domain renewals (annual)" });
  add({ m: 13, day: 6, type: "expense", amount: 104, currency: "USD", bu: "bu-company", category: "cat-domains", account: "acc-card", method: "card", description: "Domain renewals (annual)" });

  // Studio — projects
  [3, 5, 7].forEach((m, i) =>
    add({ m, day: 11, type: "income", amount: 600_000, bu: "bu-studio", project: "sp-logistics", category: "cat-client", account: "acc-bank", description: `Logistics portal — instalment ${i + 1}/3`, tags: ["invoice"] }),
  );
  for (let m = 8; m < MONTHS; m++) {
    add({ m, day: 1, type: "income", amount: 45_000, bu: "bu-studio", project: "sp-logistics", category: "cat-maint", account: "acc-bank", description: "Logistics portal — maintenance retainer", status: m === MONTHS - 1 ? "pending" : "paid", recurringId: "rr-maint-log", tags: ["retainer"] });
  }
  add({ m: 4, day: 19, type: "expense", amount: 180_000, bu: "bu-studio", project: "sp-logistics", category: "cat-contractors", account: "acc-bank", description: "Backend contractor — logistics portal" });
  add({ m: 10, day: 7, type: "income", amount: 325_000, bu: "bu-studio", project: "sp-retail", category: "cat-client", account: "acc-bank", description: "Retail dashboard — 50% advance", tags: ["invoice"] });
  add({ m: 13, day: 4, type: "income", amount: 325_000, bu: "bu-studio", project: "sp-retail", category: "cat-client", account: "acc-bank", description: "Retail dashboard — final payment", status: "overdue", tags: ["invoice"] });
  add({ m: 12, day: 16, type: "income", amount: 500_000, bu: "bu-studio", project: "sp-clinic", category: "cat-client", account: "acc-bank", description: "Clinic booking — 40% advance", tags: ["invoice"] });
  add({ m: 14, day: 2, type: "income", amount: 375_000, bu: "bu-studio", project: "sp-clinic", category: "cat-client", account: "acc-bank", description: "Clinic booking — milestone 2", status: "pending", tags: ["invoice"] });
  add({ m: 13, day: 21, type: "expense", amount: 95_000, bu: "bu-studio", project: "sp-clinic", category: "cat-contractors", account: "acc-bank", description: "QA contractor — clinic booking" });
  add({ m: 13, day: 12, type: "income", amount: 2_400, currency: "USD", bu: "bu-studio", project: "sp-inventory", category: "cat-client", account: "acc-usd", description: "Inventory app — advance", tags: ["invoice"] });
  add({ m: 14, day: 1, type: "income", amount: 2_400, currency: "USD", bu: "bu-studio", project: "sp-inventory", category: "cat-client", account: "acc-usd", description: "Inventory app — on delivery", status: "pending", tags: ["invoice"] });
  add({ m: 9, day: 9, type: "income", amount: 120_000, bu: "bu-studio", project: "sp-events", category: "cat-client", account: "acc-bank", description: "Event ticketing — discovery (cancelled)", status: "cancelled" });

  // Refund, withdrawals, adjustment
  add({ m: 9, day: 17, type: "refund", amount: 42, currency: "USD", bu: "bu-products", product: "p-epen", category: "cat-subs", account: "acc-gateway", method: "online_gateway", description: "E-Pen annual plan refund" });
  add({ m: 10, day: 28, type: "founder_withdrawal", amount: 150_000, bu: "bu-company", account: "acc-bank", description: "Founder draw (demo)" });
  add({ m: 13, day: 28, type: "founder_withdrawal", amount: 150_000, bu: "bu-company", account: "acc-bank", description: "Founder draw (demo)" });
  add({ m: 8, day: 30, type: "adjustment", amount: 2_350, bu: "bu-company", account: "acc-cash", description: "Petty cash reconciliation", direction: "out" });

  // Metrics
  const metrics: ProductMetricSnapshot[] = [];
  let mid = 0;
  const monthly = (productId: string, start: number, base: number, growth: number, paidRatio: number) => {
    let total = 0;
    for (let m = start; m < MONTHS; m++) {
      const newReg = Math.round(base + (m - start) * growth * (0.85 + rand() * 0.3));
      total += newReg;
      const mau = Math.round(total * (0.42 + rand() * 0.08));
      const paid = Math.round(total * paidRatio);
      metrics.push({
        id: `mx-${++mid}`,
        productId,
        date: toISO(addDays(addMonths(firstMonth, m + 1), -1)) > today ? today : toISO(addDays(addMonths(firstMonth, m + 1), -1)),
        period: "monthly",
        totalUsers: total,
        mau,
        wau: Math.round(mau * 0.55),
        dau: Math.round(mau * 0.22),
        newRegistrations: newReg,
        paidUsers: paid,
        freeUsers: total - paid,
        retentionPct: Math.round((62 + rand() * 12) * 10) / 10,
        churnPct: Math.round((3 + rand() * 3) * 10) / 10,
        source: m < start + 2 ? "imported" : "manual",
      });
    }
  };
  monthly("p-epen", 2, 120, 26, 0.09);
  monthly("p-uce", 8, 210, 60, 0.05);
  monthly("p-finta", 12, 40, 18, 0.12);
  monthly("p-educa", 13, 25, 10, 0);
  // Daily snapshots — last 30 days, E-Pen
  const lastEpen = metrics.filter((x) => x.productId === "p-epen").at(-1)!;
  for (let d = 29; d >= 0; d--) {
    const date = toISO(addDays(t, -d));
    metrics.push({
      id: `mx-${++mid}`,
      productId: "p-epen",
      date,
      period: "daily",
      totalUsers: lastEpen.totalUsers - d * 4,
      dau: Math.round((lastEpen.dau ?? 100) * (0.85 + rand() * 0.3)),
      newRegistrations: Math.round(3 + rand() * 6),
      paidUsers: lastEpen.paidUsers,
      freeUsers: lastEpen.freeUsers - d * 4,
      source: "manual",
    });
  }

  // Valuations (internal estimates only)
  const val = (p: Partial<ValuationSnapshot> & { m: number; amount: number }): ValuationSnapshot => {
    const amountMinor = p.amount * 100;
    return {
      id: `val-${p.subjectType}-${p.subjectId ?? "x"}-${p.m}`,
      subjectType: p.subjectType ?? "company",
      subjectId: p.subjectId,
      date: dateFor(p.m, 28),
      amountMinor,
      currency: "LKR",
      fxRate: 1,
      reportingAmountMinor: amountMinor,
      mode: p.mode ?? "manual",
      method: p.method ?? "Founder internal estimate",
      assumptions: p.assumptions ?? "Internal planning figure; not an independent appraisal.",
      scenario: p.scenario,
      confidence: p.confidence ?? "low",
      notes: p.notes,
    };
  };
  const valuations: ValuationSnapshot[] = [
    val({ m: 2, amount: 8_000_000, method: "Cost-to-recreate estimate", assumptions: "Founder time + tooling invested to date." }),
    val({ m: 5, amount: 12_500_000, method: "Cost-to-recreate estimate", assumptions: "Includes first studio contract." }),
    val({ m: 8, amount: 18_000_000, method: "Revenue multiple (internal)", assumptions: "≈ 6× annualised run-rate.", confidence: "low" }),
    val({ m: 11, amount: 26_000_000, method: "Revenue multiple (internal)", assumptions: "≈ 6× annualised run-rate + portfolio optionality.", confidence: "medium" }),
    val({ m: 14, amount: 34_000_000, method: "Blended internal estimate", assumptions: "Weighted: revenue multiple 60%, cost-to-recreate 40%.", confidence: "medium", notes: "Planning figure only — not a certified market value." }),
    val({ m: 9, amount: 9_500_000, subjectType: "product", subjectId: "p-epen", method: "Revenue multiple (internal)", assumptions: "5× ARR estimate." }),
    val({ m: 14, amount: 14_200_000, subjectType: "product", subjectId: "p-epen", mode: "scenario", method: "Scenario estimate", assumptions: "Scenario model inputs saved with snapshot.", scenario: { annualRevenueMinor: 2_520_000_00, revenueMultiple: 5, profitMarginPct: 55, growthPct: 40, riskDiscountPct: 30 }, confidence: "low" }),
    val({ m: 12, amount: 4_000_000, subjectType: "product", subjectId: "p-uce", method: "Comparable early-stage (internal)", assumptions: "Pre-revenue-maturity; high uncertainty." }),
    val({ m: 13, amount: 6_500_000, subjectType: "studio", method: "Earnings multiple (internal)", assumptions: "≈ 2.5× trailing studio contribution." }),
  ];

  const plus = (days: number) => toISO(addDays(t, days));

  const activity: ActivityEntry[] = [
    { id: "act-1", at: new Date(Date.parse(nowIso) - 1000 * 60 * 40).toISOString(), actor: "Founder (demo)", action: "created", entity: "transaction", summary: "Recorded Clinic booking — milestone 2 as pending" },
    { id: "act-2", at: new Date(Date.parse(nowIso) - 1000 * 60 * 60 * 3).toISOString(), actor: "Founder (demo)", action: "status_changed", entity: "product", entityId: "p-uce", summary: "Moved Ryzova UCE to Public Beta", changes: [{ field: "status", from: "Private Beta", to: "Public Beta" }] },
    { id: "act-3", at: new Date(Date.parse(nowIso) - 1000 * 60 * 60 * 20).toISOString(), actor: "Founder (demo)", action: "created", entity: "valuation", summary: "Added company valuation snapshot (internal estimate)" },
    { id: "act-4", at: new Date(Date.parse(nowIso) - 1000 * 60 * 60 * 26).toISOString(), actor: "Founder (demo)", action: "updated", entity: "metrics", entityId: "p-epen", summary: "Logged monthly user metrics for Ryzova E-Pen (manual)" },
    { id: "act-5", at: new Date(Date.parse(nowIso) - 1000 * 60 * 60 * 50).toISOString(), actor: "Founder (demo)", action: "settings", entity: "fx_rate", summary: "Updated sample USD/LKR rate to 299.50", changes: [{ field: "rate", from: "301.20", to: "299.50" }] },
    { id: "act-6", at: new Date(Date.parse(nowIso) - 1000 * 60 * 60 * 74).toISOString(), actor: "Founder (demo)", action: "created", entity: "task", summary: "Created task: Prepare VPN closed test plan" },
    { id: "act-7", at: new Date(Date.parse(nowIso) - 1000 * 60 * 60 * 98).toISOString(), actor: "Founder (demo)", action: "created", entity: "project", entityId: "sp-school", summary: "Added Studio proposal: School results portal" },
  ];

  const charts: ChartConfiguration[] = [
    { id: "ch-1", name: "Revenue by product (12m)", source: "transactions", metric: "revenue", dimension: "product", dateRange: "12m", chartType: "donut", grouping: "month", currency: "LKR", filters: {}, onDashboard: false, createdAt: nowIso },
    { id: "ch-2", name: "Monthly expense trend", source: "transactions", metric: "expenses", dimension: "time", dateRange: "12m", chartType: "bar", grouping: "month", currency: "LKR", filters: {}, onDashboard: false, createdAt: nowIso },
  ];

  return {
    version: STATE_VERSION,
    company: {
      name: "Ryzova",
      legalName: "Ryzova (Private) Limited — sample",
      tagline: "Ideas deserve a chance.",
      domain: "ryzova.com",
      country: "Sri Lanka",
      founded: "2025",
      founder: "Maneth Sethnal",
      email: "founder@ryzova.com",
      fiscalYearStartMonth: 4,
    },
    reportingCurrency: "LKR",
    currencies: DEFAULT_CURRENCIES,
    rates: [
      { id: "fx-now", base: "USD", quote: "LKR", rate: SAMPLE_USD_LKR, source: "sample_manual", rateDate: today, note: "Sample manual rate for demo — not a live quote." },
      { id: "fx-prev", base: "USD", quote: "LKR", rate: 301.2, source: "sample_manual", rateDate: plus(-30), note: "Previous sample rate." },
      { id: "fx-prev2", base: "USD", quote: "LKR", rate: 303.8, source: "sample_manual", rateDate: plus(-90) },
    ],
    businessUnits: [
      { id: "bu-company", name: "Ryzova Company", kind: "company", description: "Corporate overhead, capital and shared costs" },
      { id: "bu-products", name: "Ryzova Products", kind: "products", description: "SaaS platforms and software products" },
      { id: "bu-studio", name: "Ryzova Studio", kind: "studio", description: "Custom software for clients" },
      { id: "bu-research", name: "Ryzova Labs", kind: "research", description: "Research projects and experiments" },
    ],
    categories: [
      { id: "cat-subs", name: "Subscriptions", kind: "income", color: 1 },
      { id: "cat-license", name: "Licensing", kind: "income", color: 2 },
      { id: "cat-client", name: "Client projects", kind: "income", color: 3 },
      { id: "cat-maint", name: "Maintenance retainers", kind: "income", color: 4 },
      { id: "cat-other-inc", name: "Other income", kind: "income", color: 6 },
      { id: "cat-cloud", name: "Cloud & hosting", kind: "expense", color: 2 },
      { id: "cat-software", name: "Software & tools", kind: "expense", color: 1 },
      { id: "cat-marketing", name: "Marketing", kind: "expense", color: 4 },
      { id: "cat-contractors", name: "Contractors", kind: "expense", color: 3 },
      { id: "cat-research", name: "Research", kind: "expense", color: 5 },
      { id: "cat-hardware", name: "Hardware", kind: "expense", color: 6 },
      { id: "cat-legal", name: "Legal & compliance", kind: "expense", color: 5 },
      { id: "cat-domains", name: "Domains", kind: "expense", color: 6 },
      { id: "cat-office", name: "Office & utilities", kind: "expense", color: 6 },
      { id: "cat-fees", name: "Payment fees", kind: "expense", color: 4 },
    ],
    accounts: [
      { id: "acc-bank", name: "Business current account", type: "bank", currency: "LKR", openingBalanceMinor: 0, institution: "Sample Bank" },
      { id: "acc-usd", name: "USD business account", type: "bank", currency: "USD", openingBalanceMinor: 0, institution: "Sample Bank" },
      { id: "acc-gateway", name: "Payment gateway balance", type: "gateway", currency: "USD", openingBalanceMinor: 0, institution: "Sample gateway" },
      { id: "acc-card", name: "Business card", type: "card", currency: "LKR", openingBalanceMinor: 0, institution: "Sample Bank" },
      { id: "acc-cash", name: "Petty cash", type: "cash", currency: "LKR", openingBalanceMinor: 25_000_00 },
    ],
    transactions: transactions.sort((a, b) => (a.date < b.date ? 1 : -1)),
    recurring: [
      { id: "rr-epen", name: "E-Pen subscriptions (avg.)", type: "income", amountMinor: 680_00, currency: "USD", frequency: "monthly", nextDate: dateFor(MONTHS, 1) > today ? plus(1) : plus(1), categoryId: "cat-subs", businessUnitId: "bu-products", productId: "p-epen", accountId: "acc-gateway", active: true },
      { id: "rr-uce", name: "UCE beta plans (avg.)", type: "income", amountMinor: 70_000_00, currency: "LKR", frequency: "monthly", nextDate: plus(5), categoryId: "cat-subs", businessUnitId: "bu-products", productId: "p-uce", accountId: "acc-bank", active: true },
      { id: "rr-maint-log", name: "Logistics portal retainer", type: "income", amountMinor: 45_000_00, currency: "LKR", frequency: "monthly", nextDate: plus(1), categoryId: "cat-maint", businessUnitId: "bu-studio", projectId: "sp-logistics", accountId: "acc-bank", active: true },
      { id: "rr-cloud", name: "Cloud hosting — E-Pen", type: "expense", amountMinor: 104_00, currency: "USD", frequency: "monthly", nextDate: plus(3), categoryId: "cat-cloud", businessUnitId: "bu-products", productId: "p-epen", accountId: "acc-card", active: true },
      { id: "rr-tools", name: "Software & developer tools", type: "expense", amountMinor: 72_00, currency: "USD", frequency: "monthly", nextDate: plus(2), categoryId: "cat-software", businessUnitId: "bu-company", accountId: "acc-card", active: true },
      { id: "rr-domains", name: "Domain renewals", type: "expense", amountMinor: 104_00, currency: "USD", frequency: "yearly", nextDate: plus(310), categoryId: "cat-domains", businessUnitId: "bu-company", accountId: "acc-card", active: true },
    ],
    budgets: [
      { id: "bd-cloud", categoryId: "cat-cloud", monthlyLimitMinor: 60_000_00 },
      { id: "bd-software", categoryId: "cat-software", monthlyLimitMinor: 25_000_00 },
      { id: "bd-marketing", categoryId: "cat-marketing", monthlyLimitMinor: 50_000_00 },
      { id: "bd-contractors", categoryId: "cat-contractors", monthlyLimitMinor: 120_000_00 },
      { id: "bd-research", categoryId: "cat-research", monthlyLimitMinor: 25_000_00 },
    ],
    productCategories: [
      { id: "pc-productivity", name: "Productivity" },
      { id: "pc-education", name: "Education" },
      { id: "pc-fintech", name: "Fintech" },
      { id: "pc-security", name: "Privacy & Security" },
      { id: "pc-ai", name: "AI & Research" },
      { id: "pc-devtools", name: "Developer Tools" },
    ],
    products: [
      { id: "p-epen", name: "Ryzova E-Pen", tagline: "Sample: digital writing & annotation", description: "Sample description — replace with the real product summary. Used here to demonstrate a live product with subscription revenue.", categoryId: "pc-productivity", status: "live", version: "2.3.0", launchDate: dateFor(2, 1), website: "https://ryzova.com", repository: "", owner: "Maneth Sethnal", progress: 92, notes: "Demo notes: focus on retention and annual plans.", links: [{ label: "Roadmap doc (sample)", url: "https://ryzova.com" }], createdAt: nowIso },
      { id: "p-uce", name: "Ryzova UCE", tagline: "Sample: unified workspace experience", description: "Sample description — replace with the real product summary.", categoryId: "pc-devtools", status: "public_beta", version: "0.9.4", launchDate: dateFor(8, 5), website: "https://ryzova.com", owner: "Maneth Sethnal", progress: 74, notes: "", links: [], createdAt: nowIso },
      { id: "p-educa", name: "Ryzova Educa", tagline: "Sample: learning platform", description: "Sample description — replace with the real product summary.", categoryId: "pc-education", status: "development", version: "0.4.0", owner: "Maneth Sethnal", progress: 46, notes: "", links: [], createdAt: nowIso },
      { id: "p-finta", name: "Ryzova Finta", tagline: "Sample: personal finance companion", description: "Sample description — replace with the real product summary.", categoryId: "pc-fintech", status: "private_beta", version: "0.6.1", owner: "Maneth Sethnal", progress: 63, notes: "", links: [], createdAt: nowIso },
      { id: "p-vpn", name: "Ryzova VPN", tagline: "Sample: privacy network", description: "Sample description — replace with the real product summary.", categoryId: "pc-security", status: "testing", version: "0.3.2", owner: "Maneth Sethnal", progress: 55, notes: "", links: [], createdAt: nowIso },
      { id: "p-alphi", name: "Ryzova Alphi", tagline: "Sample: applied AI research", description: "Sample description — replace with the real product summary.", categoryId: "pc-ai", status: "research", version: "0.1.0", owner: "Maneth Sethnal", progress: 18, notes: "", links: [], createdAt: nowIso },
    ],
    metrics,
    valuations,
    clients: [
      { id: "client-harbour", name: "Harbour Line Logistics (fictional)", contactEmail: "ops@example.com", notes: "", createdAt: nowIso },
      { id: "client-greenleaf", name: "Greenleaf Clinics (fictional)", contactEmail: "admin@example.com", notes: "", createdAt: nowIso },
      { id: "client-kandy", name: "Kandy Crafts Co. (fictional)", notes: "", createdAt: nowIso },
      { id: "client-meridian", name: "Meridian Foods (fictional)", notes: "", createdAt: nowIso },
      { id: "client-northfield", name: "Northfield Academy (fictional)", notes: "", createdAt: nowIso },
      { id: "client-coastline", name: "Coastline Stays (fictional)", notes: "", createdAt: nowIso },
      { id: "client-lumen", name: "Lumen Events (fictional)", notes: "", createdAt: nowIso },
    ],
    projects: [
      { id: "sp-logistics", clientId: "client-harbour", name: "Logistics tracking portal", client: "Harbour Line Logistics (fictional)", contactEmail: "ops@example.com", status: "maintenance", contractValueMinor: 1_800_000_00, currency: "LKR", fxRate: 1, startDate: dateFor(2, 20), deliveryDate: dateFor(7, 25), maintenanceMonthlyMinor: 45_000_00, description: "Fleet and parcel tracking portal with driver app.", progress: 100, createdAt: nowIso },
      { id: "sp-clinic", clientId: "client-greenleaf", name: "Clinic booking system", client: "Greenleaf Clinics (fictional)", contactEmail: "admin@example.com", status: "in_development", contractValueMinor: 1_250_000_00, currency: "LKR", fxRate: 1, startDate: dateFor(12, 10), deliveryDate: plus(38), maintenanceMonthlyMinor: 30_000_00, description: "Patient booking, reminders and doctor schedules.", progress: 58, createdAt: nowIso },
      { id: "sp-retail", clientId: "client-kandy", name: "Retail POS dashboard", client: "Kandy Crafts Co. (fictional)", status: "delivered", contractValueMinor: 650_000_00, currency: "LKR", fxRate: 1, startDate: dateFor(10, 2), deliveryDate: dateFor(13, 1), maintenanceMonthlyMinor: 0, description: "Sales dashboard connected to an existing POS export.", progress: 100, createdAt: nowIso },
      { id: "sp-inventory", clientId: "client-meridian", name: "Inventory mobile app", client: "Meridian Foods (fictional)", status: "review", contractValueMinor: 4_800_00, currency: "USD", fxRate: 300.1, startDate: dateFor(12, 28), deliveryDate: plus(9), maintenanceMonthlyMinor: 0, description: "Warehouse stock counts with barcode scanning.", progress: 88, createdAt: nowIso },
      { id: "sp-school", clientId: "client-northfield", name: "School results portal", client: "Northfield Academy (fictional)", status: "proposal", contractValueMinor: 900_000_00, currency: "LKR", fxRate: 1, startDate: plus(20), maintenanceMonthlyMinor: 20_000_00, description: "Exam results publishing and parent access.", progress: 0, createdAt: nowIso },
      { id: "sp-tourism", clientId: "client-coastline", name: "Tourism booking site", client: "Coastline Stays (fictional)", status: "lead", contractValueMinor: 450_000_00, currency: "LKR", fxRate: 1, startDate: plus(45), maintenanceMonthlyMinor: 0, description: "Villa listings and enquiry management.", progress: 0, createdAt: nowIso },
      { id: "sp-events", clientId: "client-lumen", name: "Event ticketing MVP", client: "Lumen Events (fictional)", status: "cancelled", contractValueMinor: 380_000_00, currency: "LKR", fxRate: 1, startDate: dateFor(9, 1), maintenanceMonthlyMinor: 0, description: "Cancelled after discovery phase.", progress: 10, createdAt: nowIso },
    ],
    tasks: [
      { id: "tk-1", title: "Follow up overdue retail dashboard payment", status: "todo", priority: "urgent", kind: "task", dueDate: plus(1), projectId: "sp-retail", createdAt: nowIso },
      { id: "tk-2", title: "Prepare VPN closed test plan", status: "in_progress", priority: "high", kind: "launch", dueDate: plus(4), productId: "p-vpn", createdAt: nowIso },
      { id: "tk-3", title: "Fix E-Pen sync conflict on tablets", status: "in_progress", priority: "high", kind: "bug", dueDate: plus(2), productId: "p-epen", createdAt: nowIso },
      { id: "tk-4", title: "UCE public beta feedback review", status: "todo", priority: "medium", kind: "task", dueDate: plus(6), productId: "p-uce", createdAt: nowIso },
      { id: "tk-5", title: "Renew TLS certificates (monitoring)", status: "todo", priority: "medium", kind: "maintenance", dueDate: plus(12), createdAt: nowIso },
      { id: "tk-6", title: "Clinic booking — reminder SMS flow", status: "blocked", priority: "high", kind: "task", dueDate: plus(8), projectId: "sp-clinic", description: "Waiting on client SMS provider credentials.", createdAt: nowIso },
      { id: "tk-7", title: "Draft Educa onboarding content", status: "todo", priority: "low", kind: "task", dueDate: plus(15), productId: "p-educa", createdAt: nowIso },
      { id: "tk-8", title: "Monthly bookkeeping review", status: "todo", priority: "medium", kind: "task", dueDate: plus(3), createdAt: nowIso },
      { id: "tk-9", title: "Finta beta — bank CSV parser edge cases", status: "done", priority: "medium", kind: "bug", dueDate: plus(-2), productId: "p-finta", createdAt: nowIso },
      { id: "tk-10", title: "Database backup restore drill", status: "todo", priority: "high", kind: "maintenance", dueDate: plus(10), createdAt: nowIso },
      { id: "tk-11", title: "Alphi literature review", status: "in_progress", priority: "low", kind: "task", dueDate: plus(20), productId: "p-alphi", createdAt: nowIso },
    ],
    milestones: [
      { id: "ms-1", title: "Inventory app — client sign-off", date: plus(9), status: "in_progress", projectId: "sp-inventory" },
      { id: "ms-2", title: "VPN closed beta", date: plus(18), status: "planned", productId: "p-vpn" },
      { id: "ms-3", title: "UCE v1.0 general availability", date: plus(34), status: "planned", productId: "p-uce" },
      { id: "ms-4", title: "Clinic booking — delivery", date: plus(38), status: "at_risk", projectId: "sp-clinic" },
      { id: "ms-5", title: "Finta public beta", date: plus(52), status: "planned", productId: "p-finta" },
      { id: "ms-6", title: "Educa first pilot school", date: plus(70), status: "planned", productId: "p-educa" },
      { id: "ms-7", title: "E-Pen 2.3 release", date: plus(-12), status: "done", productId: "p-epen" },
    ],
    reminders: [
      { id:"rem-demo-1", title:"Check demo overdue invoices", dueDate:plus(1), priority:"high", completed:false, details:"Fictional example — inspect pending receivables.", createdAt:nowIso },
      { id:"rem-demo-2", title:"Review weekly founder priorities", dueDate:plus(3), priority:"medium", completed:false, details:"Local in-app reminder only.", createdAt:nowIso },
    ],
    automationRules: [
      { id:"auto-tasks", kind:"task_due", title:"Tasks due soon", enabled:true, leadDays:3 },
      { id:"auto-milestones", kind:"milestone_due", title:"Milestones approaching", enabled:true, leadDays:7 },
      { id:"auto-invoices", kind:"invoice_overdue", title:"Recorded overdue invoices", enabled:true, leadDays:0 },
      { id:"auto-budgets", kind:"budget_warning", title:"Monthly budget threshold", enabled:true, leadDays:0, thresholdPct:85 },
      { id:"auto-review", kind:"weekly_review", title:"Weekly founder review", enabled:true, leadDays:0 },
    ],
    operatingReviews: [],
    integrationReferences: [],
    goals: [
      { id: "gl-1", title: "Close Northfield proposal", period: "weekly", progress: 40 },
      { id: "gl-2", title: "Ship E-Pen sync fix", period: "weekly", progress: 70 },
      { id: "gl-3", title: "Reach UCE beta feedback quota", period: "monthly", progress: 55 },
      { id: "gl-4", title: "Collect all outstanding invoices", period: "monthly", progress: 30 },
    ],
    notes: [
      { id: "nt-1", title: "Pricing idea", body: "Test an annual plan discount for E-Pen at 2 months free.", pinned: true, createdAt: nowIso },
      { id: "nt-2", title: "Studio positioning", body: "Lean into healthcare & logistics referrals.", pinned: false, createdAt: nowIso },
    ],
    links: [
      { id: "ln-1", label: "ryzova.com", url: "https://ryzova.com" },
      { id: "ln-2", label: "Design system (sample)", url: "https://ryzova.com" },
    ],
    activity,
    charts,
    invites: [],
    notifications: { overdue: true, milestones: true, budgets: true, weeklyDigest: false },
    ui: {
      theme: "dark",
      sidebarCollapsed: false,
      displayCurrency: "LKR",
      dateRange: { preset: "12m", from: toISO(startOfMonth(subMonths(t, 11))), to: today },
      widgets: DEFAULT_WIDGETS,
      notificationsRead: [],
    },
  };
}
