import React from 'react';
import {cleanup,render,screen,fireEvent} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import {CourseWorkspaceLinks} from './CourseWorkspaceLinks';
afterEach(cleanup);
it('preserves course context in secondary and creation links',()=>{
 const {container}=render(<CourseWorkspaceLinks sectionId="section with spaces" locale="en"/>);
 for(const anchor of container.querySelectorAll('a'))expect(anchor.getAttribute('href')).toContain('sectionId=section%20with%20spaces');
 expect(container.querySelectorAll('nav > a').length).toBe(3);
 expect(screen.getByText('More tools',{selector:'summary'})).toBeTruthy();
});
it('opens an inline creation action without navigating when the page handles it',()=>{
 const onCreate=vi.fn(()=>true);render(<CourseWorkspaceLinks sectionId="s" locale="en" onCreate={onCreate}/>);
 fireEvent.click(screen.getByText('Add',{selector:'summary'}));
 fireEvent.click(screen.getByText('Text lesson',{selector:'a'}));expect(onCreate).toHaveBeenCalledWith('text');
});
