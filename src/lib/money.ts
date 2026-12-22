/**
 * Money helpers. Amounts are bigint in the smallest unit of the currency
 * (cents for USD, yen for JPY), so no floating point numbers are involved.
 */

export const currencies = [
  "USD", "EUR", "GBP", "AUD", "CAD", "NZD", "CHF", "SEK", "NOK", "DKK",
  "PLN", "CZK", "INR", "PKR", "AED", "SAR", "SGD", "HKD", "JPY", "ZAR",
  "BRL", "MXN",
] as const;

/** How many digits come after the decimal point: 2 for USD, 0 for JPY. */
export function currencyDigits(currency: string): number {
  return (
    new Intl.NumberFormat("en-US", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2
  );
}

/** Reads "1,234.5" as 123450n. Returns null when it isn't a valid amount. */
export function parseMoney(text: string, currency: string): bigint | null {
  const digits = currencyDigits(currency);
  const match = /^(\d{1,3}(?:,\d{3})+|\d+)?(?:\.(\d+))?$/.exec(text.trim());
  if (!match || (match[1] === undefined && match[2] === undefined)) return null;
  const whole = (match[1] ?? "0").replaceAll(",", "");
  const fraction = match[2] ?? "";
  if (whole.length > 12 || fraction.length > digits) return null;
  return BigInt(whole + fraction.padEnd(digits, "0"));
}

/** Writes 123450n as "1234.50", for form fields and CSV files. */
export function toDecimal(minor: bigint, digits: number): string {
  const sign = minor < 0n ? "-" : "";
  const text = (minor < 0n ? -minor : minor).toString().padStart(digits + 1, "0");
  return digits === 0 ? sign + text : `${sign}${text.slice(0, -digits)}.${text.slice(-digits)}`;
}

export function moneyInput(minor: bigint, currency: string): string {
  return toDecimal(minor, currencyDigits(currency));
}

/** Writes 123450n as "$1,234.50". */
export function formatMoney(minor: bigint, currency: string): string {
  const value = moneyInput(minor, currency) as `${number}`;
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(value);
}

/** Average cost of one unit, with two extra digits when they matter: "$2.3333". */
export function formatAverageCost(valueMinor: bigint, quantity: number, currency: string): string {
  const digits = currencyDigits(currency);
  const average = divideRounded(valueMinor * 100n, BigInt(quantity));
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits + 2,
  }).format(toDecimal(average, digits + 2) as `${number}`);
}

/** Whole-number division that rounds halves up. For amounts of zero or more. */
export function divideRounded(amount: bigint, divisor: bigint): bigint {
  return (amount * 2n + divisor) / (divisor * 2n);
}
