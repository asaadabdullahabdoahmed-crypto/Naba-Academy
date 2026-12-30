import React, {useEffect,useState} from 'react';
import { Link } from 'react-router-dom';
import type { StudentLearningLesson, StudentLearningModule } from '../../services/remainingAcademicClient';

export type LearningUnit = StudentLearningModule & { lessons: StudentLearningLesson[] };

/** Stable curriculum ordering; never mutate API data. */
export function orderLearningUnits(units: LearningUnit[]): LearningUnit[] {
  return [...units].sort((a,b) => a.displayOrder-b.displayOrder || a.id.localeCompare(b.id))
    .map(unit => ({...unit, lessons: [...unit.lessons].sort((a,b) =>
      a.displayOrder-b.displayOrder || a.id.localeCompare(b.id))}));
}
export function learningSummary(units: LearningUnit[]) {
  const lessons = orderLearningUnits(units).flatMap(unit => unit.lessons);
  const completed = lessons.filter(lesson => lesson.progressPercent >= 100).length;
  return { lessons, completed, total: lessons.length,
    percent: lessons.length ? Math.round(completed/lessons.length*100) : 0,
    next: lessons.find(lesson => lesson.progressPercent < 100) ?? lessons[0] };
}
const linkStyle = 'inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-[#09294D] hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';

export function CourseActivities({locale,compact=false}:{locale:'ar'|'en';compact?:boolean}) {
  const ar=locale==='ar';
  const links=<nav aria-label={ar?'أنشطة المقرر':'Course activities'} className="flex flex-wrap gap-2">
    <Link className={linkStyle} to={`/${locale}/student/assignments`}>{ar?'الواجبات':'Assignments'}</Link>
    <Link className={linkStyle} to={`/${locale}/student/exams`}>{ar?'الاختبارات':'Exams'}</Link>
  </nav>;
  return compact?<details className="rounded-xl border border-slate-300 bg-white p-3"><summary className="min-h-11 cursor-pointer content-center text-sm font-bold text-[#09294D]">{ar?'المزيد':'More activities'}</summary><div className="pt-2">{links}</div></details>:links;
}

export function LearningOutline({units, sectionId, lessonId, locale}:{
  units:LearningUnit[]; sectionId:string; lessonId?:string; locale:'ar'|'en';
}) {
  const ar=locale==='ar';
  const summary=learningSummary(units);
  const [open,setOpen]=useState(()=>typeof window.matchMedia!=='function'||window.matchMedia('(min-width: 1024px)').matches);
  useEffect(()=>{
    if(typeof window.matchMedia!=='function')return;
    const query=window.matchMedia('(min-width: 1024px)');const change=()=>setOpen(query.matches);
    query.addEventListener('change',change);return()=>query.removeEventListener('change',change);
  },[]);
  return <details open={open} onToggle={event=>setOpen(event.currentTarget.open)} className="rounded-2xl border border-slate-300 bg-white p-4 shadow-sm">
    <summary className="min-h-11 cursor-pointer content-center font-bold text-[#09294D]">
      {ar?'محتويات المقرر':'Course contents'} · {summary.completed}/{summary.total}
    </summary>
    <p className="my-3 text-sm text-slate-600">{ar?'الدروس المكتملة':'Completed lessons'}: {summary.percent}%</p>
    <nav aria-label={ar?'فهرس الدروس':'Lesson outline'} className="space-y-4 lg:max-h-[65vh] lg:overflow-y-auto">
      {orderLearningUnits(units).map(unit=><section key={unit.id}>
        <h3 className="border-b border-slate-200 pb-2 font-bold text-[#09294D]">{ar?unit.titleAr:unit.titleEn}</h3>
        {!unit.lessons.length && <p className="py-3 text-sm text-slate-500">{ar?'لا توجد دروس منشورة بعد.':'No published lessons yet.'}</p>}
        <ol className="mt-2 space-y-1">
          {unit.lessons.map((lesson,index)=><li key={lesson.id}>
            <Link to={`/${locale}/student/courses/${sectionId}/lessons/${lesson.id}`}
              aria-current={lesson.id===lessonId?'page':undefined}
              className={`flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 ${lesson.id===lessonId?'bg-[#09294D] font-bold text-white':'text-slate-700 hover:bg-slate-100'}`}>
              <span className="min-w-0 break-words">{index+1}. {ar?lesson.titleAr:lesson.titleEn}</span>
              <span className="shrink-0 text-xs">{lesson.progressPercent>=100?(ar?'مكتمل':'Complete'):
                lesson.contentType==='video'?(ar?'فيديو':'Video'):lesson.contentType==='document'?'PDF':lesson.contentType==='link'?(ar?'رابط':'Link'):(ar?'شرح':'Read')}</span>
            </Link>
          </li>)}
        </ol>
      </section>)}
    </nav>
  </details>;
}

/** Render a small, safe authoring syntax as React text; never inject HTML or execute examples. */
export function LessonArticle({content,locale}:{content:string;locale:'ar'|'en'}) {
  const blocks:React.ReactNode[]=[];
  const lines=content.replace(/\r\n/g,'\n').split('\n');
  let paragraph:string[]=[];
  const flush=()=>{if(paragraph.length){blocks.push(<p key={`p-${blocks.length}`} className="whitespace-pre-wrap break-words leading-8">{paragraph.join('\n')}</p>);paragraph=[];}};
  for(let i=0;i<lines.length;i++) {
    const line=lines[i];
    if(line.startsWith('```')) {
      flush(); const language=line.slice(3).trim(); const code:string[]=[];
      while(++i<lines.length && !lines[i].startsWith('```'))code.push(lines[i]);
      blocks.push(<section key={`code-${blocks.length}`} className="min-w-0 overflow-hidden rounded-xl border border-slate-300">
        <p className="bg-slate-100 px-4 py-2 text-xs font-bold text-slate-600">{locale==='ar'?'مثال':'Example'}{language?` · ${language}`:''}</p>
        <pre dir="ltr" className="max-w-full overflow-x-auto bg-slate-900 p-4 text-left text-sm leading-7 text-slate-100"><code>{code.join('\n')}</code></pre>
      </section>);
    } else if(/^#{1,3}\s+/.test(line)) {
      flush(); const heading=line.replace(/^#{1,3}\s+/,'');
      blocks.push(<h3 key={`h-${blocks.length}`} className="border-b border-slate-200 pb-3 text-xl font-bold text-[#09294D]">{heading}</h3>);
    } else if(!line.trim())flush();
    else paragraph.push(line);
  }
  flush();
  return <article aria-label={locale==='ar'?'شرح الدرس':'Lesson explanation'} className="min-w-0 space-y-6 text-base text-slate-800">{blocks}</article>;
}
