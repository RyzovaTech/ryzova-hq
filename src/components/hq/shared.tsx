import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import type { HQState } from "@/lib/hq/types";
import { currentRate } from "@/lib/hq/calc";
import { formatMoney, formatPct } from "@/lib/hq/money";

export const surface = "rounded-[22px] border border-border/70 bg-card/75 shadow-[0_14px_40px_-30px_rgba(0,0,0,.5)]";
export const inputClass = "h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none transition focus:border-gold/60 focus:ring-2 focus:ring-gold/15";
export const buttonPrimary = "inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-gold px-4 text-sm font-semibold text-[#162033] transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold";
export const buttonSecondary = "inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-medium text-foreground transition hover:border-gold/50 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/40";

export function displayMoney(state: HQState, minor: number, compact = false): string {
  const to = state.ui.displayCurrency;
  const rate = currentRate(state, state.reportingCurrency, to);
  return Number.isFinite(rate)&&Number.isFinite(minor)?formatMoney(Math.round(minor * rate), to, { compact }):"Unavailable · FX required";
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`${surface} ${className}`}>{children}</section>;
}

export function CardTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-[15px] font-semibold tracking-[-.02em]">{title}</h2>
        {subtitle && <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function PageTitle({ eyebrow, title, subtitle, action }: { eyebrow: string; title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-[.27em] text-gold">{eyebrow}</p>
        <h1 className="text-[32px] font-semibold tracking-[-.045em] text-foreground sm:text-[40px]">{title}</h1>
        {subtitle && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function MetricCard({ label, value, icon: Icon, hint, delta, accent = false }: { label: string; value: string; icon: LucideIcon; hint?: string; delta?: number | null; accent?: boolean }) {
  return (
    <div className={`${surface} group relative min-h-[145px] overflow-hidden p-5 transition hover:border-gold/30 ${accent ? "bg-gradient-to-br from-gold/[.11] via-card to-card" : ""}`}>
      <div className="absolute -right-7 -top-8 h-24 w-24 rounded-full bg-gold/[.035] blur-2xl transition group-hover:bg-gold/[.09]" />
      <div className="flex items-center justify-between gap-3">
        <span className="text-[12px] font-medium text-muted-foreground">{label}</span>
        <span className="grid h-8 w-8 place-items-center rounded-lg border border-border bg-background/60 text-gold"><Icon size={15} aria-hidden /></span>
      </div>
      <p className="mt-4 break-words text-[24px] font-semibold tracking-[-.045em] text-foreground sm:text-[27px]">{value}</p>
      <div className="mt-2 flex items-center gap-1 text-[11px] text-muted-foreground">
        {delta != null && Number.isFinite(delta) ? (
          <span className={`inline-flex items-center gap-0.5 font-medium ${delta > 0 ? "text-positive" : delta < 0 ? "text-negative" : "text-muted-foreground"}`}>
            {delta > 0 ? <ArrowUpRight size={12} /> : delta < 0 ? <ArrowDownRight size={12} /> : <Minus size={12} />}
            {formatPct(delta)}
          </span>
        ) : null}
        <span>{hint ?? "Demo data"}</span>
      </div>
    </div>
  );
}

const toneClass: Record<string, string> = {
  live: "border-positive/30 bg-positive/10 text-positive",
  maintenance: "border-positive/30 bg-positive/10 text-positive",
  paid: "border-positive/30 bg-positive/10 text-positive",
  done: "border-positive/30 bg-positive/10 text-positive",
  expense: "border-negative/25 bg-negative/10 text-negative",
  overdue: "border-negative/25 bg-negative/10 text-negative",
  blocked: "border-negative/25 bg-negative/10 text-negative",
  public_beta: "border-gold/30 bg-gold/10 text-gold",
  private_beta: "border-gold/30 bg-gold/10 text-gold",
  pending: "border-sky/30 bg-sky/10 text-sky",
  development: "border-sky/30 bg-sky/10 text-sky",
  testing: "border-sky/30 bg-sky/10 text-sky",
};
export function Status({ value, label }: { value: string; label?: string }) {
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[10px] font-semibold capitalize tracking-wide ${toneClass[value] ?? "border-border bg-muted/60 text-muted-foreground"}`}>{label ?? value.replaceAll("_", " ")}</span>;
}

export function FormField({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="block space-y-1.5"><span className="block text-[12px] font-medium text-foreground">{label}</span>{children}{hint && <span className="block text-[11px] leading-snug text-muted-foreground">{hint}</span>}</label>;
}

export function Empty({ title, detail }: { title: string; detail: string }) {
  return <div className="rounded-2xl border border-dashed border-border/80 px-6 py-12 text-center"><p className="font-medium">{title}</p><p className="mt-2 text-xs text-muted-foreground">{detail}</p></div>;
}
