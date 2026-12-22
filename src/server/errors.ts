export type FieldErrors = Record<string, string>;

type Code = "unauthenticated" | "forbidden" | "not_found" | "invalid" | "conflict" | "rate_limited";

/** An expected problem with a message that is safe to show to the user. */
export class AppError extends Error {
  constructor(
    readonly code: Code,
    message: string,
    readonly fieldErrors?: FieldErrors,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const notFound = (thing: string) =>
  new AppError("not_found", `We couldn't find that ${thing}. It may have been removed.`);

/** True when Postgres rejected a duplicate value on the named unique index. */
export function isUniqueViolation(error: unknown, constraint?: string): boolean {
  return hasPgCode(error, "23505", constraint);
}

function hasPgCode(error: unknown, code: string, constraint?: string): boolean {
  let current: unknown = error;
  for (let depth = 0; current && depth < 5; depth++) {
    const e = current as { code?: string; constraint?: string; cause?: unknown };
    if (e.code === code) return !constraint || e.constraint === constraint;
    current = e.cause;
  }
  return false;
}
