import React from 'react';
import {cleanup, render, screen} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {afterEach, describe, expect, it} from 'vitest';
import {LearningOutline, LessonArticle, learningSummary, orderLearningUnits, type LearningUnit} from './LearningWorkspace';
afterEach(cleanup);
const units:LearningUnit[]=[{id:'m2',sectionId:'s',titleAr:'ثانية',titleEn:'Second',descriptionAr:null,descriptionEn:null,displayOrder:2,lessons:[]},
{id:'m1',sectionId:'s',titleAr:'أولى',titleEn:'First',descriptionAr:null,descriptionEn:null,displayOrder:1,lessons:[
{id:'l2',moduleId:'m1',titleAr:'ثان',titleEn:'Later',contentType:'text',textContent:'Body',displayOrder:2,progressPercent:0},
{id:'l1',moduleId:'m1',titleAr:'أول',titleEn:'Earlier',contentType:'video',textContent:null,displayOrder:1,progressPercent:100}]}];
describe('Learning workspace',()=>{
 it('orders lessons without changing API results and continues from first unfinished lesson',()=>{
  expect(orderLearningUnits(units)[0].lessons.map(x=>x.id)).toEqual(['l1','l2']);
  expect(units[0].id).toBe('m2');
  expect(units[1].lessons[0].id).toBe('l2');
  expect(learningSummary(units)).toMatchObject({completed:1,total:2,percent:50,next:{id:'l2'}});
  expect(learningSummary([])).toMatchObject({percent:0,total:0,next:undefined});
 });
 it('links real lesson routes and identifies the current lesson',()=>{
  render(<MemoryRouter><LearningOutline units={units} sectionId="s" lessonId="l2" locale="en"/></MemoryRouter>);
  expect(screen.getByRole('link',{name:/2. Later/}).getAttribute('href')).toBe('/en/student/courses/s/lessons/l2');
  expect(screen.getByRole('link',{name:/2. Later/}).getAttribute('aria-current')).toBe('page');
  expect(screen.getByText('No published lessons yet.')).toBeTruthy();
 });
 it('renders headings and code as inert text without interpreting HTML',()=>{
  const {container}=render(<LessonArticle locale="en" content={'# Introduction\n\n<script>alert(1)</script>\n\n```js\nconst value = 1;\n```'}/>);
  expect(screen.getByRole('heading',{name:'Introduction'})).toBeTruthy();
  expect(container.querySelector('script')).toBeNull();
  expect(container.querySelector('code')?.textContent).toBe('const value = 1;');
 });
});
