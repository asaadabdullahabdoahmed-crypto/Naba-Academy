import React from 'react';
import {cleanup,render,screen,fireEvent} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {afterEach,expect,it,vi} from 'vitest';
import {CompactPortalNavigation,groupPortalNavigation} from './CompactPortalNavigation';
import {getVisiblePortalItems} from '../../config/portalNavigation';
afterEach(cleanup);
it('keeps four primary destinations without discarding existing visible routes',()=>{
 for(const key of ['student','instructor','admin','department','alumni']){
  const visible=getVisiblePortalItems(key),group=groupPortalNavigation(key,visible);
  expect(group.primary.length).toBeLessThanOrEqual(4);
  expect([...group.primary,...group.secondary].map(x=>x.id).sort()).toEqual(visible.map(x=>x.id).sort());
  expect(group.primary.some(x=>x.availability==='pending')).toBe(false);
 }
});
it('automatically exposes an active secondary route and closes the mobile menu after navigation',()=>{
 const onNavigate=vi.fn();const {container}=render(<MemoryRouter><CompactPortalNavigation portalKey="student" locale="en" items={getVisiblePortalItems('student')} currentPath="/en/student/assignments" translate={key=>key} onNavigate={onNavigate}/></MemoryRouter>);
 expect(container.querySelector('details')?.open).toBe(true);
 const link=screen.getByRole('link',{name:'Assignments'});expect(link.getAttribute('aria-current')).toBe('page');fireEvent.click(link);expect(onNavigate).toHaveBeenCalled();
});
