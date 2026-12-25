import React from 'react';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DeanCalendar } from './DeanCalendar';
import { apiClient } from '../../services/apiClient';
vi.mock('../../services/apiClient', () => ({ apiClient: { get: vi.fn(), post: vi.fn() } }));
const course = { id: 'c1', code: 'AI101', nameAr: 'AI', nameEn: 'Artificial Intelligence', status: 'active' };
const term = { id: 't1', code: 'T1', nameAr: 'Term', nameEn: 'First term', status: 'active', startsOn: '2027-01-01', endsOn: '2027-05-01' };
const offering = { id: 'o1', code: 'AI101-T1', status: 'planned', courseNameAr: 'AI', courseNameEn: course.nameEn, termNameAr: 'Term', termNameEn: term.nameEn, termStatus: 'active' };
beforeEach(() => {
 vi.resetAllMocks();
 vi.mocked(apiClient.get).mockImplementation(async (url: string) => {
  if(url.endsWith('/courses')) return [course] as any;
  if(url.endsWith('/terms')) return [term] as any;
  if(url.endsWith('/offerings')) return [offering] as any;
  throw new Error('Unexpected GET');
 });
 vi.mocked(apiClient.post).mockResolvedValue({id:'o1'} as any);
});
afterEach(cleanup);
describe('Dean calendar', () => {
 it('does not mutate data on load', async () => {
  render(<DeanCalendar isAr={false}/>);
  await screen.findByRole('option',{name:/Artificial Intelligence/});
  expect(apiClient.post).not.toHaveBeenCalled();
 });
 it('creates only on explicit submit', async () => {
  render(<DeanCalendar isAr={false}/>);
  await screen.findByRole('option',{name:/Artificial Intelligence/});
  fireEvent.change(screen.getByLabelText('Course'),{target:{value:'c1'}});
  fireEvent.change(screen.getByLabelText('Academic term'),{target:{value:'t1'}});
  expect(apiClient.post).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Create offering'}));
  await waitFor(()=>expect(apiClient.post).toHaveBeenCalledWith('/dean/college/courses/c1/offerings',{termId:'t1',code:'AI101-T1'}));
 });
 it('reports rejected opening', async () => {
  vi.mocked(apiClient.post).mockRejectedValueOnce(new Error('Forbidden'));
  render(<DeanCalendar isAr={false}/>);
  fireEvent.click(await screen.findByRole('button',{name:'Open offering'}));
  await screen.findByText('Unable to open offering.');
  expect(screen.queryByText('Course offering opened.')).toBeNull();
 });
});
