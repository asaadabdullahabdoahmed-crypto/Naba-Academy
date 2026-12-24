export interface PaginatedResult<T> {
  data: T[];
  meta: {
    totalPages: number;
  };
}

export async function collectPages<T>(
  fetchPage: (
    page: number,
    pageSize: number,
  ) => Promise<PaginatedResult<T>>,
  signal?: AbortSignal,
): Promise<T[]> {
  const items: T[] = [];
  let page = 1;
  let totalPages = 1;

  while (page <= totalPages) {
    signal?.throwIfAborted();

    const result = await fetchPage(page, 100);

    signal?.throwIfAborted();

    if (
      !Number.isSafeInteger(result.meta.totalPages) ||
      result.meta.totalPages < 0
    ) {
      throw new Error('Invalid pagination metadata');
    }

    items.push(...result.data);
    totalPages = result.meta.totalPages;
    page += 1;
  }

  return items;
}
