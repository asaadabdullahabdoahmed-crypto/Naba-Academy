function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function findSqlState(error: unknown): string | undefined {
  const pending: unknown[] = [error];
  const visited = new Set<object>();
  while (pending.length > 0) {
    const current = pending.pop();
    if (!isRecord(current) || visited.has(current)) continue;
    visited.add(current);

    if (
      typeof current.code === 'string' &&
      /^[0-9A-Z]{5}$/.test(current.code)
    ) {
      return current.code;
    }
    pending.push(current.driverError, current.cause);
  }
  return undefined;
}

export function formatSafeStartupError(error: unknown): string {
  const sqlState = findSqlState(error);
  return sqlState
    ? `Operation failed with database error ${sqlState}; details suppressed.`
    : 'Operation failed; error details suppressed.';
}
