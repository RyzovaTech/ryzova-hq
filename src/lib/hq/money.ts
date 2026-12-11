import type { Currency, CurrencyCode } from "./types";

/**
 * Safe money helpers. All amounts are integer minor units.
 * Conversions round once, at the point of conversion, to the nearest minor unit.
 */

export const DEFAULT_CURRENCIES: Currency[] = [
  { code: "LKR", name: "Sri Lankan Rupee", symbol: "Rs", decimals: 2 },
  { code: "USD", name: "US Dollar", symbol: "$", decimals: 2 },
];

/** Parse user input like "1,234.56" into minor units without float multiplication. */
export function parseAmountToMinor(input: string, decimals = 2): number | null {
  const cleaned = input.replace(/[,\s]/g, "").trim();
  if (!cleaned) return null;
  if (!/^-?\d*(\.\d*)?$/.test(cleaned)) return null;
  const negative = cleaned.startsWith("-");
  const [whole = "0", frac = ""] = cleaned.replace("-", "").split(".");
  if (frac.length > decimals) {
    // round half up on the extra digits
    const kept = frac.slice(0, decimals).padEnd(decimals, "0");
    const roundUp = Number(frac[decimals]) >= 5;
    const base = Number(whole || "0") * 10 ** decimals + Number(kept || "0");
    const v = base + (roundUp ? 1 : 0);
    return negative ? -v : v;
  }
  const v = Number(whole || "0") * 10 ** decimals + Number(frac.padEnd(decimals, "0") || "0");
  if (!Number.isFinite(v)) return null;
  return negative ? -v : v;
}

export function minorToInput(minor: number, decimals = 2): string {
  const neg = minor < 0;
  const abs = Math.abs(Math.round(minor));
  const whole = Math.floor(abs / 10 ** decimals);
  const frac = String(abs % 10 ** decimals).padStart(decimals, "0");
  return `${neg ? "-" : ""}${whole}${decimals ? "." + frac : ""}`;
}

/** Convert minor units using a rate (1 source unit = rate target units). Same decimals assumed. */
export function convertMinor(minor: number, rate: number): number {
  return Math.round(minor * rate);
}

/** Integer-safe sum. */
export function sumMinor(values: Iterable<number>): number {
  let total = 0;
  for (const v of values) total += Math.round(v);
  return total;
}

export function formatMoney(
  minor: number,
  code: CurrencyCode,
  opts: { compact?: boolean; sign?: boolean; decimals?: number } = {},
): string {
  if(!Number.isFinite(minor))return "Unavailable · FX required";
  const decimals = opts.decimals ?? 2;
  const value = minor / 10 ** decimals;
  const abs = Math.abs(value);
  const prefix = code === "USD" ? "$" : code === "LKR" ? "Rs " : `${code} `;
  let body: string;
  if (opts.compact && abs >= 1000) {
    body = new Intl.NumberFormat("en-US", {
      notation: "compact",
      maximumFractionDigits: abs >= 1e9 ? 2 : 1,
    }).format(abs);
  } else {
    body = new Intl.NumberFormat("en-US", {
      minimumFractionDigits: opts.compact ? 0 : 2,
      maximumFractionDigits: opts.compact ? 0 : 2,
    }).format(abs);
  }
  const sign = value < 0 ? "−" : opts.sign && value > 0 ? "+" : "";
  return `${sign}${prefix}${body}`;
}

export function formatNumber(n: number, compact = false): string {
  return new Intl.NumberFormat("en-US", {
    notation: compact && Math.abs(n) >= 10000 ? "compact" : "standard",
    maximumFractionDigits: compact ? 1 : 0,
  }).format(n);
}

export function formatPct(n: number | null | undefined, digits = 1): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return `${n > 0 ? "+" : ""}${n.toFixed(digits)}%`;
}

export function pctChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return ((current - previous) / Math.abs(previous)) * 100;
}
