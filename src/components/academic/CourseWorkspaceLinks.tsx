import React from 'react';
export type CourseCreateKind='unit'|'text'|'file'|'assignment'|'exam';
const primary=[['content','الدروس','Lessons'],['assignments','الواجبات','Assignments'],['exams','الاختبارات','Exams']] as const;
const secondary=[['sections','المقرر','Course'],['grades','النتائج','Results'],['attendance','الحضور','Attendance'],['students','الطلاب','Students'],['question-bank','بنك الأسئلة','Question bank']] as const;
const create:[CourseCreateKind,string,string,string][]=[['unit','وحدة','Unit','content'],['text','درس نصي','Text lesson','content'],['file','ملف درس','Lesson file','content'],['assignment','واجب','Assignment','assignments'],['exam','اختبار','Examination','exams']];
export function CourseWorkspaceLinks({sectionId,locale,onCreate}:{sectionId:string;locale:'ar'|'en';onCreate?:(kind:CourseCreateKind)=>boolean}){
 if(!sectionId)return null;const ar=locale==='ar';const pathname=typeof window==='undefined'?'':window.location.pathname;
 const classes='inline-flex min-h-11 items-center rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-[#09294D] hover:bg-slate-50 focus-visible:outline focus-visible:outline-2';
 const link=([route,arabic,en]:readonly [string,string,string])=>{
  const path=`/${locale}/instructor/${route}`;return <a key={route} href={`${path}?sectionId=${encodeURIComponent(sectionId)}`} aria-current={pathname===path?'page':undefined} className={`${classes} ${pathname===path?'!bg-[#09294D] !text-white':''}`}>{ar?arabic:en}</a>;
 };
 return <nav aria-label={ar?'أدوات المقرر':'Course tools'} className="flex max-w-full flex-wrap items-start gap-2">
  {primary.map(link)}
  {secondary.filter(([route])=>pathname===`/${locale}/instructor/${route}`).map(link)}
  <details className="min-w-0"><summary className={classes+' cursor-pointer'}>{ar?'المزيد':'More tools'}</summary><div className="mt-2 flex max-w-full flex-wrap gap-2 rounded-xl border bg-slate-50 p-2">{secondary.filter(([route])=>pathname!==`/${locale}/instructor/${route}`).map(link)}</div></details>
  <details className="min-w-0"><summary className={classes+' cursor-pointer !border-[#0F766E] !bg-[#0F766E] !text-white'}>{ar?'إضافة':'Add'}</summary>
   <div className="mt-2 grid gap-2 rounded-xl border bg-white p-2">
    {create.map(([kind,arabic,en,route])=><a key={kind} className={classes} href={`/${locale}/instructor/${route}?sectionId=${encodeURIComponent(sectionId)}&create=${kind}`} onClick={event=>{
     const handled=onCreate?.(kind)===true;if(handled)event.preventDefault();event.currentTarget.closest('details')?.removeAttribute('open');
    }}>{ar?arabic:en}</a>)}
   </div>
  </details>
 </nav>;
}
