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
  note?: string;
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
  institution?: string;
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
  direction?: "in" | "out";
  businessUnitId: Id;
  productId?: Id;
  projectId?: Id;
  categoryId?: Id;
  paymentMethod: PaymentMethod;
  accountId: Id;
  toAccountId?: Id;
  description: string;
  reference?: string;
  status: PaymentStatus;
  notes?: string;
  tags: string[];
  recurringId?: Id;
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
  categoryId?: Id;
  businessUnitId: Id;
  productId?: Id;
  projectId?: Id;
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
  launchDate?: ISODate;
  website?: string;
  repository?: string;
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
  dau?: number;
  wau?: number;
  mau?: number;
  newRegistrations: number;
  paidUsers: number;
  freeUsers: number;
  retentionPct?: number;
  churnPct?: number;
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
  subjectId?: Id; // product id when subjectType === "product"
  date: ISODate;
  amountMinor: number;
  currency: CurrencyCode;
  fxRate: number;
  reportingAmountMinor: number;
  mode: ValuationMode;
  method: string;
  assumptions: string;
  scenario?: ScenarioAssumptions;
  confidence: Confidence;
  notes?: string;
}

export type TaskStatus = "todo" | "in_progress" | "blocked" | "done";
export type Priority = "low" | "medium" | "high" | "urgent";
export type TaskKind = "task" | "bug" | "maintenance" | "launch";

export interface Task {
  id: Id;
  title: string;
  description?: string;
  status: TaskStatus;
  priority: Priority;
  kind: TaskKind;
  dueDate?: ISODate;
  productId?: Id;
  projectId?: Id;
  createdAt: string;
}

export type MilestoneStatus = "planned" | "in_progress" | "done" | "at_risk";
export interface Milestone {
  id: Id;
  title: string;
  date: ISODate;
  status: MilestoneStatus;
  productId?: Id;
  projectId?: Id;
  description?: string;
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

export interface StudioProject {
  id: Id;
  name: string;
  client: string;
  contactEmail?: string;
  status: ProjectStatus;
  contractValueMinor: number;
  currency: CurrencyCode;
  fxRate: number;
  startDate: ISODate;
  deliveryDate?: ISODate;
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
  entityId?: Id;
  summary: string;
  changes?: { field: string; from?: string; to?: string }[];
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
export type ChartSource = "transactions" | "user_metrics" | "valuations";
export type ChartMetric = "revenue" | "expenses" | "profit" | "cash_in" | "mau" | "total_users" | "paid_users" | "valuation";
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
  filters: { productId?: Id; businusUnitId?: Id; businessUnitId?: Id };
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
  tasks: Task[];
  milestones: Milestone[];
  goals: Goal[];
  notes: Note[];
  links: QuickLink[];
  activity: ActivityEntry[];
  charts: ChartConfiguration[];
  invites: TeamInvite[];
  notifications: NotificationPrefs;
  ui: UIState;
}
