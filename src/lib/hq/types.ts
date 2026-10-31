/**
 * Ryzova HQ domain model.
 * Money is always stored as integer minor units (e.g. cents) to avoid
 * floating-point drift. A real backend can implement the same shapes.
 */

export type CurrencyCode = string; // "LKR" | "USD" | future codes
export type ISODate = string; // "2026-10-31"
export type Id = string;

export interface Currency {
  code: CurrencyCode;
  name: string;
  symbol: string;
  decimals: number;
}

/** Rate expressing how many units of `quote` equal 1 unit of `base`. */
export interface CurrencyRate {
  id: Id;
  base: CurrencyCode; // e.g. USD
  quote: CurrencyCode; // e.g. LKR (reporting)
  rate: number;
  source: "sample_manual" | "manual" | "provider_future";
  rateDate: ISODate;
  note?: string | undefined;
}

export type BusinessUnitKind = "company" | "products" | "studio" | "research";
export interface BusinessUnit {
  id: Id;
  name: string;
  kind: BusinessUnitKind;
  description: string;
}

export type CategoryKind = "income" | "expense";
export interface Category {
  id: Id;
  name: string;
  kind: CategoryKind;
  color: number; // chart palette index 1..6
}

export type AccountType = "bank" | "cash" | "card" | "wallet" | "gateway";
export interface Account {
  id: Id;
  name: string;
  type: AccountType;
  currency: CurrencyCode;
  /** Opening balance in reporting currency minor units (demo). */
  openingBalanceMinor: number;
  institution?: string | undefined;
}

export type TransactionType =
  | "income"
  | "expense"
  | "refund"
  | "transfer"
  | "founder_contribution"
  | "founder_withdrawal"
  | "adjustment";

export type PaymentStatus = "paid" | "pending" | "overdue" | "cancelled";
export type PaymentMethod = "bank_transfer" | "card" | "cash" | "online_gateway" | "cheque" | "other";

export interface Transaction {
  id: Id;
  date: ISODate;
  type: TransactionType;
  /** Amount in original currency, minor units, always positive. */
  amountMinor: number;
  currency: CurrencyCode;
  /** Historical rate captured at save time: 1 unit of `currency` = fxRate reporting units. */
  fxRate: number;
  /** Converted reporting-currency amount (minor), frozen at save time. */
  reportingAmountMinor: number;
  /** Adjustments only: whether they add to or remove from cash. */
  direction?: "in" | "out" | undefined;
  businessUnitId: Id;
  productId?: Id | undefined;
  projectId?: Id | undefined;
  categoryId?: Id | undefined;
  paymentMethod: PaymentMethod;
  accountId: Id;
  toAccountId?: Id | undefined;
  description: string;
  reference?: string | undefined;
  status: PaymentStatus;
  notes?: string | undefined;
  tags: string[];
  recurringId?: Id | undefined;
  createdAt: string;
}

export type Frequency = "weekly" | "monthly" | "quarterly" | "yearly";
export interface RecurringRule {
  id: Id;
  name: string;
  type: "income" | "expense";
  amountMinor: number;
  currency: CurrencyCode;
  frequency: Frequency;
  nextDate: ISODate;
  categoryId?: Id | undefined;
  businessUnitId: Id;
  productId?: Id | undefined;
  projectId?: Id | undefined;
  accountId: Id;
  active: boolean;
}

export interface Budget {
  id: Id;
  categoryId: Id;
  /** Monthly limit in reporting currency minor units. */
  monthlyLimitMinor: number;
}

export type ProductStatus =
  | "idea"
  | "research"
  | "concept"
  | "prototype"
  | "development"
  | "testing"
  | "private_beta"
  | "public_beta"
  | "live"
  | "maintenance"
  | "paused"
  | "archived";

export interface ProductCategory {
  id: Id;
  name: string;
}

export interface ProductLink {
  label: string;
  url: string;
}

export interface Product {
  id: Id;
  name: string;
  tagline: string;
  description: string;
  categoryId: Id;
  status: ProductStatus;
  version: string;
  launchDate?: ISODate | undefined;
  website?: string | undefined;
  repository?: string | undefined;
  owner: string;
  progress: number; // 0..100
  notes: string;
  links: ProductLink[];
  createdAt: string;
}

export type MetricSource = "manual" | "imported" | "integration_future";

export interface ProductMetricSnapshot {
  id: Id;
  productId: Id;
  date: ISODate;
  period: "daily" | "monthly";
  totalUsers: number;
  dau?: number | undefined;
  wau?: number | undefined;
  mau?: number | undefined;
  newRegistrations: number;
  paidUsers: number;
  freeUsers: number;
  retentionPct?: number | undefined;
  churnPct?: number | undefined;
  source: MetricSource;
}

export type ValuationSubject = "company" | "product" | "studio";
export type ValuationMode = "manual" | "scenario";
export type Confidence = "low" | "medium" | "high";

export interface ScenarioAssumptions {
  annualRevenueMinor: number;
  revenueMultiple: number;
  profitMarginPct: number;
  growthPct: number;
  riskDiscountPct: number;
}

export interface ValuationSnapshot {
  id: Id;
  subjectType: ValuationSubject;
  subjectId?: Id | undefined; // product id when subjectType === "product"
  date: ISODate;
  amountMinor: number;
  currency: CurrencyCode;
  fxRate: number;
  reportingAmountMinor: number;
  mode: ValuationMode;
  method: string;
  assumptions: string;
  scenario?: ScenarioAssumptions | undefined;
  confidence: Confidence;
  notes?: string | undefined;
}

export type TaskStatus = "todo" | "in_progress" | "blocked" | "done";
export type Priority = "low" | "medium" | "high" | "urgent";
export type TaskKind = "task" | "bug" | "maintenance" | "launch";

export interface Task {
  id: Id;
  title: string;
  description?: string | undefined;
  status: TaskStatus;
  priority: Priority;
  kind: TaskKind;
  dueDate?: ISODate | undefined;
  productId?: Id | undefined;
  projectId?: Id | undefined;
  createdAt: string;
}

export type MilestoneStatus = "planned" | "in_progress" | "done" | "at_risk";
export interface Milestone {
  id: Id;
  title: string;
  date: ISODate;
  status: MilestoneStatus;
  productId?: Id | undefined;
  projectId?: Id | undefined;
  description?: string | undefined;
}

/** In-app reminder. No background push, delivery guarantee, or external notification. */
export interface HQReminder {
  id: Id;
  title: string;
  dueDate: ISODate;
  priority: Priority;
  completed: boolean;
  details?: string | undefined;
  productId?: Id | undefined;
  projectId?: Id | undefined;
  snoozedUntil?: ISODate | undefined;
  /** Provenance for a manually promoted rule result; prevents duplicate reminders. */
  sourceKey?: string | undefined;
  createdAt: string;
}

export type HQAutomationKind = "task_due" | "milestone_due" | "invoice_overdue" | "budget_warning" | "weekly_review";
export interface HQAutomationRule {
  id: Id;
  kind: HQAutomationKind;
  title: string;
  enabled: boolean;
  /** Days of advance notice, for task and milestone kinds only. */
  leadDays: number;
  /** Budget spending trigger as percent, for budget_warning only. */
  thresholdPct?: number | undefined;
}

export interface HQOperatingReview {
  id: Id;
  weekStart: ISODate; // ISO Monday
  createdAt: string;
  wins: string;
  challenges: string;
  nextFocus: string;
  /** Frozen at time of review, never a promise about future cash. */
  revenueMinor: number;
  expensesMinor: number;
  profitMinor: number;
  completedTasks: number;
  openTasks: number;
}

/** A manual reference. NOT a connected GitHub/Vercel account or live API health check. */
export interface HQIntegrationReference {
  id: Id;
  provider: "github" | "vercel";
  label: string;
  url: string;
  productId?: Id | undefined;
  lastReviewedAt?: string | undefined;
  manualHealth: "unknown" | "reviewed_ok" | "needs_attention";
  notes?: string | undefined;
  createdAt: string;
}

export interface Goal {
  id: Id;
  title: string;
  period: "weekly" | "monthly";
  progress: number; // 0..100
}

export interface Note {
  id: Id;
  title: string;
  body: string;
  pinned: boolean;
  createdAt: string;
}

export interface QuickLink {
  id: Id;
  label: string;
  url: string;
}

export type ProjectStatus =
  | "lead"
  | "discussion"
  | "proposal"
  | "approved"
  | "in_development"
  | "review"
  | "delivered"
  | "maintenance"
  | "completed"
  | "cancelled";

/** Studio client record; fictional in the prototype. */
export interface StudioClient {
  id: Id;
  name: string;
  contactEmail?: string | undefined;
  contactPhone?: string | undefined;
  website?: string | undefined;
  notes: string;
  createdAt: string;
}

export interface StudioProject {
  clientId?: Id | undefined;
  id: Id;
  name: string;
  client: string;
  contactEmail?: string | undefined;
  status: ProjectStatus;
  contractValueMinor: number;
  currency: CurrencyCode;
  fxRate: number;
  startDate: ISODate;
  deliveryDate?: ISODate | undefined;
  maintenanceMonthlyMinor: number;
  description: string;
  progress: number;
  createdAt: string;
}

export interface ActivityEntry {
  id: Id;
  at: string; // ISO datetime
  actor: string;
  action: "created" | "updated" | "deleted" | "status_changed" | "imported" | "exported" | "settings";
  entity: string; // e.g. "transaction"
  entityId?: Id | undefined;
  summary: string;
  changes?: { field: string; from?: string | undefined; to?: string | undefined }[] | undefined;
}

export type WidgetId =
  | "kpis"
  | "primary_chart"
  | "business_units"
  | "revenue_by_product"
  | "expenses_by_category"
  | "product_status"
  | "user_growth"
  | "milestones"
  | "transactions"
  | "activity"
  | "tasks"
  | "alerts";

export interface DashboardWidget {
  id: WidgetId | `chart:${string}`;
  title: string;
  visible: boolean;
}

export type ChartType = "line" | "bar" | "area" | "donut" | "stacked";
export type ChartSource = "transactions" | "user_metrics" | "valuations" | "recurring";
export type ChartMetric = "revenue" | "expenses" | "profit" | "cash_in" | "mau" | "total_users" | "paid_users" | "new_registrations" | "retention" | "churn" | "valuation" | "mrr" | "arr";
export type ChartDimension = "time" | "product" | "category" | "business_unit";
export type ChartGrouping = "day" | "week" | "month" | "quarter" | "year";

export interface ChartConfiguration {
  id: Id;
  name: string;
  source: ChartSource;
  metric: ChartMetric;
  dimension: ChartDimension;
  dateRange: DateRangePreset;
  chartType: ChartType;
  grouping: ChartGrouping;
  currency: CurrencyCode;
  filters: { productId?: Id | undefined; businessUnitId?: Id | undefined; categoryId?: Id | undefined };
  onDashboard: boolean;
  createdAt: string;
}

export type DateRangePreset = "7d" | "30d" | "90d" | "ytd" | "12m" | "all" | "custom";
export interface DateRange {
  preset: DateRangePreset;
  from: ISODate;
  to: ISODate;
}

export interface CompanyProfile {
  name: string;
  legalName: string;
  tagline: string;
  domain: string;
  country: string;
  founded: string;
  founder: string;
  email: string;
  fiscalYearStartMonth: number; // 1..12
}

export interface NotificationPrefs {
  overdue: boolean;
  milestones: boolean;
  budgets: boolean;
  weeklyDigest: boolean;
}

export interface TeamInvite {
  id: Id;
  email: string;
  role: "admin" | "finance" | "product" | "viewer";
  status: "draft" | "pending_future";
  createdAt: string;
}

export interface UIState {
  theme: "dark" | "light";
  sidebarCollapsed: boolean;
  displayCurrency: CurrencyCode;
  dateRange: DateRange;
  widgets: DashboardWidget[];
  notificationsRead: string[];
}

export interface HQState {
  version: number;
  company: CompanyProfile;
  reportingCurrency: CurrencyCode;
  currencies: Currency[];
  rates: CurrencyRate[];
  businessUnits: BusinessUnit[];
  categories: Category[];
  accounts: Account[];
  transactions: Transaction[];
  recurring: RecurringRule[];
  budgets: Budget[];
  productCategories: ProductCategory[];
  products: Product[];
  metrics: ProductMetricSnapshot[];
  valuations: ValuationSnapshot[];
  projects: StudioProject[];
  clients: StudioClient[];
  tasks: Task[];
  milestones: Milestone[];
  goals: Goal[];
  reminders: HQReminder[];
  automationRules: HQAutomationRule[];
  operatingReviews: HQOperatingReview[];
  integrationReferences: HQIntegrationReference[];
  notes: Note[];
  links: QuickLink[];
  activity: ActivityEntry[];
  charts: ChartConfiguration[];
  invites: TeamInvite[];
  notifications: NotificationPrefs;
  ui: UIState;
}
