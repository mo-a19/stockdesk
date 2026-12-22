export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (text: string | undefined): text is string => !!text && UUID.test(text);

export async function readParams(searchParams: SearchParams) {
  const raw = await searchParams;
  const text = (name: string) => {
    const value = raw[name];
    return (Array.isArray(value) ? value[0] : value)?.trim() || undefined;
  };
  return {
    text,
    id: (name: string) => {
      const value = text(name);
      return isUuid(value) ? value : undefined;
    },
    page: () => {
      const page = Number(text("page"));
      return Number.isSafeInteger(page) && page > 0 && page < 1_000_000 ? page : 1;
    },
    oneOf: <T extends string>(name: string, options: readonly T[]) =>
      options.find((option) => option === text(name)),
    /** The current filters as a link, with some of them changed. */
    link: (path: string, changes: Record<string, string | undefined> = {}) => {
      const query = new URLSearchParams();
      for (const name of new Set([...Object.keys(raw), ...Object.keys(changes)])) {
        const value = name in changes ? changes[name] : text(name);
        if (value) query.set(name, value);
      }
      return query.size ? `${path}?${query}` : path;
    },
  };
}
