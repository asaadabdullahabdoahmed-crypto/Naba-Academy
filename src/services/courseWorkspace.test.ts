import { afterEach, describe, expect, it } from 'vitest';
import { selectAssignedCourse } from './courseWorkspace';

afterEach(() => window.history.replaceState({}, '', '/'));

describe('Course workspace selection', () => {
  const items = [{ id: 'first' }, { id: 'second' }];

  it('selects a requested course only from assigned results', () => {
    window.history.replaceState({}, '', '/?sectionId=second');
    expect(selectAssignedCourse(items, '')).toBe('second');
  });

  it('does not accept a course outside assigned results', () => {
    window.history.replaceState({}, '', '/?sectionId=other');
    expect(selectAssignedCourse(items, '', false)).toBe('');
  });

  it('preserves a valid manual selection during refresh', () => {
    window.history.replaceState({}, '', '/?sectionId=second');
    expect(selectAssignedCourse(items, 'first')).toBe('first');
  });

  it('clears selection when no assigned courses remain', () => {
    expect(selectAssignedCourse([], 'first')).toBe('');
  });
});
