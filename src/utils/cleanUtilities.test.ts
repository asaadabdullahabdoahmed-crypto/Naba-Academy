import { describe, expect, it, vi } from 'vitest';
import { buildQueryString } from './buildQueryString';
import { collectPages } from './collectPages';
import { resolvePath } from '../i18n/resolvePath';

describe('Shared query builder', () => {
  it('omits empty values', () => {
    expect(buildQueryString(
      { search: ' ', page: undefined },
      ['search', 'page'],
    )).toBe('');
  });

  it('preserves numeric zero', () => {
    expect(buildQueryString(
      { page: 0 },
      ['page'],
    )).toBe('?page=0');
  });

  it('encodes Arabic search values', () => {
    const query = buildQueryString(
      { search: ' أحمد ' },
      ['search'],
    );

    expect(
      new URLSearchParams(query).get('search')
    ).toBe('أحمد');
  });

  it('only includes allowed keys', () => {
    expect(buildQueryString(
      { page: 1, hidden: 'value' },
      ['page'],
    )).toBe('?page=1');
  });
});

describe('Shared pagination', () => {
  it('collects multiple pages', async () => {
    const fetchPage = vi.fn(async (page: number) => ({
      data: [page],
      meta: { totalPages: 3 },
    }));

    expect(await collectPages(fetchPage)).toEqual([1, 2, 3]);
    expect(fetchPage).toHaveBeenCalledTimes(3);
  });

  it('handles empty results', async () => {
    expect(await collectPages(async () => ({
      data: [],
      meta: { totalPages: 0 },
    }))).toEqual([]);
  });

  it('rejects invalid pagination metadata', async () => {
    await expect(collectPages(async () => ({
      data: [],
      meta: { totalPages: -1 },
    }))).rejects.toThrow();
  });

  it('stops when cancelled', async () => {
    const controller = new AbortController();
    controller.abort();

    const fetchPage = vi.fn();

    await expect(
      collectPages(fetchPage, controller.signal)
    ).rejects.toThrow();

    expect(fetchPage).not.toHaveBeenCalled();
  });
});

describe('Shared translation resolver', () => {
  it('resolves nested translation keys', () => {
    expect(resolvePath(
      { common: { save: 'حفظ' } },
      'common.save',
    )).toBe('حفظ');
  });

  it('handles missing translations', () => {
    expect(resolvePath({}, 'common.save')).toBeUndefined();
  });

  it('rejects inherited properties', () => {
    const object = Object.create({ secret: 'value' });

    expect(resolvePath(object, 'secret')).toBeUndefined();
  });

  it('rejects non-string values', () => {
    expect(resolvePath({ value: 1 }, 'value')).toBeUndefined();
  });
});
