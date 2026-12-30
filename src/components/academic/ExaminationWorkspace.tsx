import React,{useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {addExaminationQuestion,scheduleExamination,getInstructorExamination,getExaminationAttempts,getManualAnswers,gradeManualAnswer,approveAttempt,publishExamination,type InstructorExamQuestion,type ScheduledExamination,type GradingAttempt} from '../../services/assessmentClient';
const button='min-h-11 rounded-xl border border-slate-300 px-4 py-2 font-bold text-[#09294D] disabled:opacity-50';
const input='min-h-11 w-full rounded-xl border border-slate-300 p-3';
function ManualReview({attemptId,ar,onUpdated}:{attemptId:string;ar:boolean;onUpdated:()=>void}){
 const [data,setData]=useState<Awaited<ReturnType<typeof getManualAnswers>>|null>(null);const [error,setError]=useState('');const [busy,setBusy]=useState(false);
 const load=()=>getManualAnswers(attemptId).then(setData).catch(e=>setError(e instanceof Error?e.message:'Unable to load answers'));
 useEffect(()=>{void load();},[attemptId]);
 return <div className="space-y-3 rounded-xl bg-slate-50 p-4">
  {error&&<p role="alert" className="text-red-700">{error}</p>}
  {!data?<p>{ar?'جارٍ تحميل الإجابات…':'Loading answers…'}</p>:data.answers.length===0?<p>{ar?'لا توجد إجابات نصية للتصحيح.':'No text answers to grade.'}</p>:data.answers.map(answer=><form key={answer.answerId} className="space-y-3 rounded-xl border bg-white p-4" onSubmit={async event=>{
   event.preventDefault();const form=new FormData(event.currentTarget);setBusy(true);setError('');
   try{await gradeManualAnswer(answer.answerId,Number(form.get('points')),String(form.get('notes')||''));await load();onUpdated();}catch(e){setError(e instanceof Error?e.message:'Unable to save grade');}finally{setBusy(false);}
  }}>
   <h4 className="font-bold">{ar?answer.question.textAr:answer.question.textEn}</h4>
   <p className="whitespace-pre-wrap break-words">{answer.answerPayload.text||'—'}</p>
   <label className="block">{ar?'الدرجة':'Points'}<input className={input} name="points" type="number" min={0} max={answer.question.points} step="1" required defaultValue={answer.awardedPoints??''}/></label>
   <label className="block">{ar?'ملاحظات التصحيح':'Grading notes'}<textarea className={input} name="notes" defaultValue={answer.graderNotes||''}/></label>
   <button className={button} disabled={busy}>{ar?'حفظ الدرجة':'Save grade'}</button>
  </form>)}
 </div>;
}
export function ExaminationWorkspace({examId,locale,onChanged}:{examId:string;locale:'ar'|'en';onChanged:()=>void}){
 const ar=locale==='ar';const t=(en:string,arabic:string)=>ar?arabic:en;
 const [exam,setExam]=useState<ScheduledExamination|null>(null);const [questions,setQuestions]=useState<InstructorExamQuestion[]>([]);
 const [attempts,setAttempts]=useState<GradingAttempt[]>([]);const [review,setReview]=useState('');
 const [error,setError]=useState('');const [message,setMessage]=useState('');const [busy,setBusy]=useState(false);
 const [type,setType]=useState<InstructorExamQuestion['questionType']>('multiple_choice');
 const load=async()=>{
  const detail=await getInstructorExamination(examId);setExam(detail.examination);setQuestions(detail.questions);
  setAttempts(await getExaminationAttempts(examId));
 };
 useEffect(()=>{void load().catch(e=>setError(e instanceof Error?e.message:t('Unable to load examination.','تعذر تحميل الاختبار.')));},[examId]);
 const act=async(action:()=>Promise<unknown>,success:string)=>{
  if(busy)return;setBusy(true);setError('');setMessage('');
  try{await action();setMessage(success);await load();onChanged();}catch(e){setError(e instanceof Error?e.message:t('Operation failed.','تعذر تنفيذ العملية.'));}finally{setBusy(false);}
 };
 return <section className="space-y-4 rounded-2xl border border-slate-300 bg-white p-5">
  <h2 className="text-lg font-bold text-[#09294D]">{exam?(ar?exam.titleAr:exam.titleEn):t('Examination workspace','إدارة الاختبار')}</h2>
  {error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-red-700">{error}<button type="button" className="ms-3 underline" onClick={()=>void act(load,t('Refreshed.','تم التحديث.'))}>{t('Retry','إعادة المحاولة')}</button></p>}
  {message&&<p role="status" className="rounded-xl bg-green-50 p-3 text-green-800">{message}</p>}
  {exam&&<>
   <p>{t('Status','الحالة')}: {exam.status} · {questions.reduce((sum,q)=>sum+Number(q.points),0)}/{exam.totalMarks} {t('points','درجة')}</p>
   {exam.requiresProctoring&&<Link className={button+' inline-flex items-center'} to={`/${locale}/instructor/proctoring?examId=${encodeURIComponent(exam.id)}`}>{t('Open live monitoring','فتح المراقبة المباشرة')}</Link>}
   <ol className="space-y-2">{questions.map(q=><li key={q.id} className="rounded-xl bg-slate-50 p-3"><strong>{q.displayOrder}. {ar?q.textAr:q.textEn}</strong><span className="ms-3 text-sm">{q.points} {t('points','درجة')}</span></li>)}</ol>
   {exam.status==='draft'&&<>
    <form className="grid gap-3 rounded-xl border p-4 sm:grid-cols-2" onSubmit={event=>{
     event.preventDefault();const form=event.currentTarget;const data=new FormData(form);
     const textAr=String(data.get('textAr')||'').trim(),textEn=String(data.get('textEn')||'').trim();
     const optionsAr=String(data.get('optionsAr')||'').split('\n').map(x=>x.trim()).filter(Boolean);
     const optionsEn=String(data.get('optionsEn')||'').split('\n').map(x=>x.trim()).filter(Boolean);
     const selectedIndex=Number(data.get('correctIndex'))-1;
     if(type==='multiple_choice'&&(optionsAr.length<2||optionsAr.length!==optionsEn.length||!Number.isInteger(selectedIndex)||selectedIndex<0||selectedIndex>=optionsAr.length)){
      setError(t('Provide matching Arabic and English options and a valid correct option number.','أدخل خيارات عربية وإنجليزية متطابقة العدد، ورقم الإجابة الصحيحة ضمن الخيارات.'));return;
     }
     const points=Number(data.get('points'));
     if(!textAr||!textEn||!Number.isFinite(points)||points<=0)return;
     void act(async()=>{
      await addExaminationQuestion(examId,{questionType:type,textAr,textEn,points,displayOrder:Math.max(0,...questions.map(q=>q.displayOrder))+1,
       ...(type==='multiple_choice'?{optionsAr,optionsEn,correctAnswer:{selectedIndex}}:type==='true_false'?{correctAnswer:{value:data.get('correctValue')==='true'}}:{})});form.reset();
     },t('Question saved.','تم حفظ السؤال.'));
    }}>
     <h3 className="font-bold sm:col-span-2">{t('Add question','إضافة سؤال')}</h3>
     <label>{t('Question type','نوع السؤال')}<select aria-label={t('Question type','نوع السؤال')} className={input} value={type} onChange={e=>setType(e.target.value as typeof type)}><option value="multiple_choice">{t('Multiple choice','اختيار متعدد')}</option><option value="true_false">{t('True / false','صح أو خطأ')}</option><option value="short_answer">{t('Written answer','إجابة نصية')}</option></select></label>
     <label>{t('Points','درجة السؤال')}<input className={input} name="points" type="number" min="1" max={exam.totalMarks} step="1" required defaultValue={1}/></label>
     <label>{t('Arabic question','السؤال بالعربية')}<textarea className={input} name="textAr" required maxLength={5000}/></label>
     <label>{t('English question','السؤال بالإنجليزية')}<textarea className={input} name="textEn" required maxLength={5000}/></label>
     {type==='multiple_choice'&&<>
      <label>{t('Arabic options: one per line','الخيارات بالعربية: خيار في كل سطر')}<textarea className={input} name="optionsAr" required/></label>
      <label>{t('English options: same order','الخيارات بالإنجليزية: بالترتيب نفسه')}<textarea className={input} name="optionsEn" required/></label>
      <label>{t('Correct option number (starting at 1)','رقم الخيار الصحيح (يبدأ من ١)')}<input className={input} name="correctIndex" type="number" min={1} step={1} required defaultValue={1}/></label>
     </>}
     {type==='true_false'&&<label>{t('Correct answer','الإجابة الصحيحة')}<select className={input} name="correctValue"><option value="true">{t('True','صحيح')}</option><option value="false">{t('False','خطأ')}</option></select></label>}
     <button disabled={busy} className={button}>{t('Save question','حفظ السؤال')}</button>
    </form>
    <p className="text-sm text-slate-600">{t('Question points must equal the total. Scheduling makes the examination available during its specified window.','يجب أن يساوي مجموع درجات الأسئلة الدرجة الكلية. تتيح الجدولة الاختبار خلال الوقت المحدد.')}</p>
    <button type="button" className={button} disabled={busy||!questions.length} onClick={()=>void act(()=>scheduleExamination(examId),t('Examination scheduled.','تمت جدولة الاختبار.'))}>{t('Schedule examination','جدولة الاختبار')}</button>
   </>}
   {exam.status!=='draft'&&<>
    <h3 className="font-bold">{t('Attempts and grading','المحاولات والتصحيح')}</h3>
    <button type="button" className={button} disabled={busy} onClick={()=>void act(load,t('Updated.','تم التحديث.'))}>{t('Refresh attempts','تحديث المحاولات')}</button>
    {!attempts.length&&<p>{t('No attempts yet.','لا توجد محاولات بعد.')}</p>}
    {attempts.map(a=><div key={a.id} className="space-y-3 rounded-xl border p-4">
     <p className="break-all">{t('Attempt','المحاولة')}: {a.id} · {a.status} · {a.score??'—'}</p>
     {a.status!=='in_progress'&&<div className="flex flex-wrap gap-2">
      <button type="button" className={button} onClick={()=>setReview(review===a.id?'':a.id)}>{t('Review written answers','تصحيح الإجابات النصية')}</button>
      <button type="button" className={button} disabled={busy||a.status!=='graded'} onClick={()=>void act(()=>approveAttempt(a.id),t('Result approved.','تم اعتماد النتيجة.'))}>{t('Approve result','اعتماد النتيجة')}</button>
     </div>}
     {review===a.id&&<ManualReview key={a.id} attemptId={a.id} ar={ar} onUpdated={()=>void load().catch(()=>{})}/>}
    </div>)}
    <button type="button" className={button} disabled={busy||!attempts.length||exam.status==='published'} onClick={()=>void act(()=>publishExamination(examId),t('Approved results published.','تم نشر النتائج المعتمدة.'))}>{t('Publish results','نشر النتائج')}</button>
   </>}
  </>}
 </section>;
}
