export function resolvePath(
  object: unknown,
  path: string,
): string | undefined {
  if (!path) return undefined;

  let current: unknown = object;

  for (const part of path.split('.')) {
    if (
      current === null ||
      typeof current !== 'object' ||
      !Object.prototype.hasOwnProperty.call(current, part)
    ) {
      return undefined;
    }

    current = (current as Record<string, unknown>)[part];
  }

  return typeof current === 'string' ? current : undefined;
}
