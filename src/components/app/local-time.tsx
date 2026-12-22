"use client";

import { useSyncExternalStore } from "react";

const styles = {
  long: { dateStyle: "medium", timeStyle: "short" },
  short: { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

const nothing = () => () => undefined;

/** Shows a time in the visitor's own time zone. The server doesn't know it, so it starts with UTC. */
export function LocalTime({ value, format = "short" }: { value: Date; format?: keyof typeof styles }) {
  const zone = useSyncExternalStore(
    nothing,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => "UTC",
  );
  return (
    <time dateTime={value.toISOString()} className="whitespace-nowrap">
      {new Intl.DateTimeFormat("en-US", { ...styles[format], timeZone: zone }).format(value)}
    </time>
  );
}
