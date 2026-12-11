import type {
  AccountType,
  Confidence,
  MetricSource,
  MilestoneStatus,
  PaymentMethod,
  PaymentStatus,
  Priority,
  ProductStatus,
  ProjectStatus,
  TaskKind,
  TaskStatus,
  TransactionType,
} from "./types";

export type Tone = "neutral" | "gold" | "sky" | "positive" | "negative" | "warning" | "muted";

export const TX_TYPES: { value: TransactionType; label: string; hint: string }[] = [
  { value: "income", label: "Income", hint: "Earned revenue from products or clients" },
  { value: "expense", label: "Expense", hint: "Operating cost — reduces profit" },
  { value: "refund", label: "Refund", hint: "Money returned to a customer — reduces revenue" },
  { value: "transfer", label: "Transfer", hint: "Between your own accounts — no P&L effect" },
  { value: "founder_contribution", label: "Founder contribution", hint: "Owner capital in — not revenue" },
  { value: "founder_withdrawal", label: "Founder withdrawal", hint: "Owner draw — not an expense" },
  { value: "adjustment", label: "Other adjustment", hint: "Balance correction — no P&L effect" },
];

export const TX_TYPE_LABEL = Object.fromEntries(TX_TYPES.map((t) => [t.value, t.label])) as Record<
  TransactionType,
  string
>;

export const TX_TYPE_TONE: Record<TransactionType, Tone> = {
  income: "positive",
  expense: "negative",
  refund: "warning",
  transfer: "sky",
  founder_contribution: "gold",
  founder_withdrawal: "muted",
  adjustment: "neutral",
};

export const PAYMENT_STATUS: { value: PaymentStatus; label: string; tone: Tone }[] = [
  { value: "paid", label: "Paid", tone: "positive" },
  { value: "pending", label: "Pending", tone: "sky" },
  { value: "overdue", label: "Overdue", tone: "negative" },
  { value: "cancelled", label: "Cancelled", tone: "muted" },
];
export const PAYMENT_STATUS_MAP = Object.fromEntries(PAYMENT_STATUS.map((s) => [s.value, s])) as Record<
  PaymentStatus,
  (typeof PAYMENT_STATUS)[number]
>;

export const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: "bank_transfer", label: "Bank transfer" },
  { value: "card", label: "Card" },
  { value: "online_gateway", label: "Online gateway" },
  { value: "cash", label: "Cash" },
  { value: "cheque", label: "Cheque" },
  { value: "other", label: "Other" },
];

export const ACCOUNT_TYPES: { value: AccountType; label: string }[] = [
  { value: "bank", label: "Bank account" },
  { value: "card", label: "Card" },
  { value: "gateway", label: "Payment gateway" },
  { value: "wallet", label: "Digital wallet" },
  { value: "cash", label: "Cash" },
];

export const PRODUCT_STATUSES: { value: ProductStatus; label: string; tone: Tone; group: string }[] = [
  { value: "idea", label: "Idea", tone: "muted", group: "Explore" },
  { value: "research", label: "Research", tone: "muted", group: "Explore" },
  { value: "concept", label: "Concept", tone: "neutral", group: "Explore" },
  { value: "prototype", label: "Prototype", tone: "sky", group: "Build" },
  { value: "development", label: "Development", tone: "sky", group: "Build" },
  { value: "alpha", label: "Alpha", tone: "sky", group: "Build" },
  { value: "testing", label: "Testing", tone: "sky", group: "Build" },
  { value: "private_beta", label: "Private Beta", tone: "gold", group: "Beta" },
  { value: "public_beta", label: "Public Beta", tone: "gold", group: "Beta" },
  { value: "release_candidate", label: "Release Candidate", tone: "gold", group: "Beta" },
  { value: "live", label: "Live", tone: "positive", group: "Live" },
  { value: "maintenance", label: "Maintenance", tone: "positive", group: "Live" },
  { value: "paused", label: "Paused", tone: "warning", group: "Inactive" },
  { value: "discontinued", label: "Discontinued", tone: "muted", group: "Inactive" },
  { value: "sold", label: "Acquired / Sold", tone: "muted", group: "Inactive" },
  { value: "archived", label: "Archived", tone: "muted", group: "Inactive" },
];
export const PRODUCT_STATUS_MAP = Object.fromEntries(PRODUCT_STATUSES.map((s) => [s.value, s])) as Record<
  ProductStatus,
  (typeof PRODUCT_STATUSES)[number]
>;
export const IN_DEVELOPMENT: ProductStatus[] = [
  "concept",
  "prototype",
  "development",
  "alpha",
  "testing",
  "release_candidate",
  "private_beta",
  "public_beta",
];
export const LIVE_STATUSES: ProductStatus[] = ["live", "maintenance"];

export const PROJECT_STATUSES: { value: ProjectStatus; label: string; tone: Tone }[] = [
  { value: "lead", label: "Lead", tone: "muted" },
  { value: "discussion", label: "Discussion", tone: "neutral" },
  { value: "proposal", label: "Proposal", tone: "sky" },
  { value: "approved", label: "Approved", tone: "gold" },
  { value: "in_development", label: "In Development", tone: "sky" },
  { value: "review", label: "Review", tone: "warning" },
  { value: "delivered", label: "Delivered", tone: "positive" },
  { value: "maintenance", label: "Maintenance", tone: "positive" },
  { value: "completed", label: "Completed", tone: "positive" },
  { value: "cancelled", label: "Cancelled", tone: "muted" },
];
export const PROJECT_STATUS_MAP = Object.fromEntries(PROJECT_STATUSES.map((s) => [s.value, s])) as Record<
  ProjectStatus,
  (typeof PROJECT_STATUSES)[number]
>;
export const PIPELINE_STATUSES: ProjectStatus[] = ["lead", "discussion", "proposal"];
export const ACTIVE_PROJECT_STATUSES: ProjectStatus[] = ["approved", "in_development", "review", "delivered", "maintenance"];

export const TASK_STATUSES: { value: TaskStatus; label: string; tone: Tone }[] = [
  { value: "todo", label: "To do", tone: "neutral" },
  { value: "in_progress", label: "In progress", tone: "sky" },
  { value: "blocked", label: "Blocked", tone: "negative" },
  { value: "done", label: "Done", tone: "positive" },
];
export const TASK_STATUS_MAP = Object.fromEntries(TASK_STATUSES.map((s) => [s.value, s])) as Record<
  TaskStatus,
  (typeof TASK_STATUSES)[number]
>;

export const PRIORITIES: { value: Priority; label: string; tone: Tone }[] = [
  { value: "urgent", label: "Urgent", tone: "negative" },
  { value: "high", label: "High", tone: "warning" },
  { value: "medium", label: "Medium", tone: "sky" },
  { value: "low", label: "Low", tone: "muted" },
];
export const PRIORITY_MAP = Object.fromEntries(PRIORITIES.map((s) => [s.value, s])) as Record<
  Priority,
  (typeof PRIORITIES)[number]
>;
export const PRIORITY_RANK: Record<Priority, number> = { urgent: 0, high: 1, medium: 2, low: 3 };

export const TASK_KINDS: { value: TaskKind; label: string }[] = [
  { value: "task", label: "Task" },
  { value: "bug", label: "Bug / issue" },
  { value: "maintenance", label: "Maintenance" },
  { value: "launch", label: "Launch" },
];

export const MILESTONE_STATUSES: { value: MilestoneStatus; label: string; tone: Tone }[] = [
  { value: "planned", label: "Planned", tone: "neutral" },
  { value: "in_progress", label: "In progress", tone: "sky" },
  { value: "at_risk", label: "At risk", tone: "warning" },
  { value: "done", label: "Done", tone: "positive" },
];
export const MILESTONE_STATUS_MAP = Object.fromEntries(MILESTONE_STATUSES.map((s) => [s.value, s])) as Record<
  MilestoneStatus,
  (typeof MILESTONE_STATUSES)[number]
>;

export const METRIC_SOURCES: { value: MetricSource; label: string; tone: Tone }[] = [
  { value: "manual", label: "Manual", tone: "neutral" },
  { value: "imported", label: "Imported", tone: "sky" },
  { value: "integration_future", label: "Integration (future)", tone: "muted" },
];
export const METRIC_SOURCE_MAP = Object.fromEntries(METRIC_SOURCES.map((s) => [s.value, s])) as Record<
  MetricSource,
  (typeof METRIC_SOURCES)[number]
>;

export const CONFIDENCE: { value: Confidence; label: string; tone: Tone }[] = [
  { value: "low", label: "Low confidence", tone: "warning" },
  { value: "medium", label: "Medium confidence", tone: "sky" },
  { value: "high", label: "High confidence", tone: "positive" },
];
export const CONFIDENCE_MAP = Object.fromEntries(CONFIDENCE.map((s) => [s.value, s])) as Record<
  Confidence,
  (typeof CONFIDENCE)[number]
>;

export const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-6)",
];
export const chartColor = (i: number) => CHART_COLORS[((i % 6) + 6) % 6];
