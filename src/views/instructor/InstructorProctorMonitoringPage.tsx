import React,{useEffect,useRef,useState} from 'react';
import {useSearchParams} from 'react-router-dom';
import {PortalPage} from '../../components/scaffold/PortalPage';
import type {Locale} from '../../i18n/dictionaries';
import {listInstructorExaminations,getExaminationAttempts,getProctorEvents,reviewProctorEvent,type ScheduledExamination,type GradingAttempt} from '../../services/assessmentClient';
import {startLiveProctoring,type LiveStatus,type LiveAudioStatus} from '../../services/liveProctoring';
const button='min-h-11 rounded-xl border border-slate-300 px-4 py-2 font-bold text-[#09294D] disabled:opacity-50';
export const InstructorProctorMonitoringPage:React.FC<{locale:Locale}>=({locale})=>{
 const ar=locale==='ar';const t=(en:string,arabic:string)=>ar?arabic:en;const [params]=useSearchParams();
 const [exams,setExams]=useState<ScheduledExamination[]>([]);const [examId,setExamId]=useState('');const [attempts,setAttempts]=useState<GradingAttempt[]>([]);
 const [attemptId,setAttemptId]=useState('');const [events,setEvents]=useState<Awaited<ReturnType<typeof getProctorEvents>>>([]);
 const [audioStatus,setAudioStatus]=useState<LiveAudioStatus>('waiting');
 const [error,setError]=useState('');const [status,setStatus]=useState<LiveStatus>('waiting');const [retry,setRetry]=useState(0);const [mediaRetry,setMediaRetry]=useState(0);
 const video=useRef<HTMLVideoElement|null>(null);const [stream,setStream]=useState<MediaStream|null>(null);
 useEffect(()=>{let active=true;listInstructorExaminations().then(items=>{
  if(!active)return;const available=items.filter(item=>item.requiresProctoring);setExams(available);
  const requested=params.get('examId');setExamId(available.some(item=>item.id===requested)?requested!:available[0]?.id||'');
 }).catch(e=>{if(active)setError(e instanceof Error?e.message:'Unable to load exams');});return()=>{active=false;};},[]);
 useEffect(()=>{
  setAttemptId('');setAttempts([]);setEvents([]);setStream(null);
 },[examId]);
 useEffect(()=>{
  if(!examId)return;let active=true;
  const load=async()=>{
   try{const [rows,log]=await Promise.all([getExaminationAttempts(examId),getProctorEvents(examId)]);
    if(!active)return;const now=Date.now();const ongoing=rows.filter(row=>row.status==='in_progress'&&new Date(row.serverEndsAt).getTime()>now);
    setAttempts(ongoing);setEvents(log);setError('');setAttemptId(current=>ongoing.some(row=>row.id===current)?current:'');
   }catch(e){if(active){setError(e instanceof Error?e.message:'Unable to refresh monitoring');setAttemptId('');setAttempts([]);}}
  };
  void load();const timer=window.setInterval(()=>void load(),10000);return()=>{active=false;window.clearInterval(timer);};
 },[examId,retry]);
 useEffect(()=>{
  setStream(null);setStatus('waiting');if(!examId||!attemptId)return;
  return startLiveProctoring({examinationId:examId,attemptId,onStream:setStream,onStatus:setStatus,onAudioStatus:setAudioStatus});
 },[examId,attemptId,mediaRetry]);
 useEffect(()=>{if(video.current){video.current.srcObject=stream;if(stream)void video.current.play().catch(()=>{});}},[stream]);
 const review=async(id:string,reviewStatus:'reviewed'|'dismissed')=>{
  try{await reviewProctorEvent(id,reviewStatus);setRetry(value=>value+1);}catch(e){setError(e instanceof Error?e.message:'Review failed');}
 };
 return <PortalPage locale={locale} title={t('Live examination monitoring','المراقبة المباشرة للاختبار')} subtitle={t('One student at a time. Camera and microphone live sharing; no video recording or automated misconduct decisions.','متابعة طالب واحد في كل مرة. بث مباشر للكاميرا والميكروفون دون تسجيل الفيديو أو إصدار أحكام غش آلية.')}>
  <div className="space-y-5">
   {error&&<p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">{error}</p>}
   <div className="grid gap-3 rounded-2xl border bg-white p-4 sm:grid-cols-2">
    <label>{t('Examination','الاختبار')}<select aria-label={t('Examination','الاختبار')} className="mt-2 min-h-11 w-full rounded-xl border p-3" value={examId} onChange={e=>setExamId(e.target.value)}><option value="">{t('Select examination','اختر الاختبار')}</option>{exams.map(exam=><option key={exam.id} value={exam.id}>{ar?exam.titleAr:exam.titleEn}</option>)}</select></label>
    <label>{t('Active attempt','المحاولة النشطة')}<select aria-label={t('Active attempt','المحاولة النشطة')} className="mt-2 min-h-11 w-full rounded-xl border p-3" value={attemptId} onChange={e=>setAttemptId(e.target.value)}><option value="">{t('Select a student attempt','اختر محاولة الطالب')}</option>{attempts.map((attempt,index)=><option key={attempt.id} value={attempt.id}>{index+1} · {attempt.studentUserId} · {attempt.id.slice(0,8)}</option>)}</select></label>
    {error&&<button type="button" className={button} onClick={()=>setRetry(value=>value+1)}>{t('Retry','إعادة المحاولة')}</button>}
   </div>
   {attemptId&&<section className="space-y-3 rounded-2xl border bg-white p-4">
    <p role="status">{status==='connected'?t('Live media connected','البث المباشر متصل'):status==='error'?t('Server-relayed monitoring is unavailable. Reconnect or contact support.','بث المراقبة عبر الخادم غير متاح. أعد الاتصال أو تواصل مع الدعم.'):t('Waiting for the student or reconnecting.','بانتظار الطالب أو إعادة الاتصال.')}</p>
    <video ref={video} aria-label={t('Authorized student stream','بث الطالب المصرح به')} autoPlay playsInline muted controls className="aspect-video w-full rounded-xl bg-black"/>
    <p className="text-sm text-slate-600">{t('Server-relayed camera: up to two updates per second. Live media is not stored.','كاميرا عبر الخادم: حتى تحديثين في الثانية. لا يُخزّن البث المباشر.')}</p>
    <p className="text-sm text-slate-600">{audioStatus==='active'?t('Live audio is arriving.','يصل الصوت المباشر.'):audioStatus==='unavailable'?t('Audio unavailable; ask the student to check the microphone.','الصوت غير متاح؛ اطلب من الطالب فحص الميكروفون.'):t('Audio waiting. Click the player to enable audio playback.','الصوت قيد الانتظار. انقر المشغّل لتفعيل تشغيل الصوت.')}</p>
    <p className="text-sm text-slate-600">{t('Audio is muted initially. Enable it using the player controls.','الصوت مكتوم مبدئيًا. يمكنك تفعيله من أدوات المشغّل.')}</p>
    {(status==='error'||status==='reconnecting')&&<button type="button" className={button} onClick={()=>setMediaRetry(value=>value+1)}>{t('Reconnect','إعادة الاتصال')}</button>}
    <button type="button" className={button} onClick={()=>setAttemptId('')}>{t('Stop viewing','إيقاف المشاهدة')}</button>
   </section>}
   <section className="space-y-3 rounded-2xl border bg-white p-4"><h2 className="font-bold">{t('Events for human review','أحداث للمراجعة البشرية')}</h2>
    {!events.length&&<p>{t('No recorded events.','لا توجد أحداث مسجلة.')}</p>}
    {events.filter(event=>!attemptId||event.attemptId===attemptId).map(event=><div key={event.id} className="space-y-2 rounded-xl border p-3">
     <p>{event.eventType} · {event.severity} · {new Date(event.occurredAt).toLocaleString(ar?'ar':'en')}</p>
     <p className="break-all text-xs">{event.attemptId} · {event.reviewStatus}</p>
     {event.reviewStatus==='pending'&&<div className="flex flex-wrap gap-2"><button type="button" className={button} onClick={()=>void review(event.id,'reviewed')}>{t('Reviewed','تمت المراجعة')}</button><button type="button" className={button} onClick={()=>void review(event.id,'dismissed')}>{t('Dismiss event','استبعاد الحدث')}</button></div>}
    </div>)}
   </section>
  </div>
 </PortalPage>;
};
