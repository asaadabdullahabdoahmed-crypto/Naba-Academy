export function selectAssignedCourse<T extends { id: string }>(
  items: readonly T[],
  current: string,
  selectFirst = true,
): string {
  if (items.some(item => item.id === current)) return current;

  const requested = typeof window === 'undefined'
    ? null
    : new URLSearchParams(window.location.search).get('sectionId');

  if (requested && items.some(item => item.id === requested)) {
    return requested;
  }

  return selectFirst ? items[0]?.id ?? '' : '';
}
