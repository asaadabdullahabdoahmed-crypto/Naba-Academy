type QueryValue = string | number | undefined;

export function buildQueryString<T extends object>(
  query: T,
  keys: readonly (keyof T)[],
  normalize: (value: QueryValue, key: keyof T) => string | undefined =
    value => value === undefined
      ? undefined
      : String(value).trim() || undefined,
): string {
  const params = new URLSearchParams();

  for (const key of keys) {
    const value = normalize(query[key] as QueryValue, key);

    if (value !== undefined) {
      params.set(String(key), value);
    }
  }

  const result = params.toString();
  return result ? `?${result}` : '';
}
