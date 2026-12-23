/** Whole weeks, so that every column in a chart covers the same number of days. */
export const periods = {
  "4w": { label: "Last 4 weeks", weeks: 4, bucketWeeks: 1 },
  "13w": { label: "Last 13 weeks", weeks: 13, bucketWeeks: 1 },
  "52w": { label: "Last 52 weeks", weeks: 52, bucketWeeks: 4 },
} as const;

export type Period = keyof typeof periods;
export const periodKeys = Object.keys(periods) as Period[];

/** The reasons for stock going out that count as demand. */
export const moverReasons = ["sold", "used"] as const;

/** How long the stock lasts at this speed. Null when nothing moved. */
export const weeksLeft = (stock: number, perWeek: number) => (perWeek > 0 ? stock / perWeek : null);

/** Slow movers are in stock but sell the least. The most money on the shelf comes first. */
export function slowest<T extends { stock: number; units: number; value: bigint }>(rows: T[], count: number): T[] {
  return rows
    .filter((row) => row.stock > 0)
    .sort((a, b) => a.units - b.units || (a.value === b.value ? 0 : a.value > b.value ? -1 : 1))
    .slice(0, count);
}
