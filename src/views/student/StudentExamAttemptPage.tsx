import React,{useEffect,useRef,useState} from 'react';
import {Link,useParams} from 'react-router-dom';
import {Locale} from '../../i18n/dictionaries';
import {getScheduledExamination,startExamination,saveExaminationAnswer,submitExaminationAttempt,recordProctorEvent,type ScheduledExamination,type ExaminationAttemptBootstrap} from '../../services/assessmentClient';
import {ProctoringClient} from '../../services/proctoringClient';
import {startLiveProctoring,type LiveStatus,type LiveAudioStatus} from '../../services/liveProctoring';

type Answer=Record<string,unknown>;
const button='min-h-11 rounded-xl bg-[#09294D] px-4 py-2 font-bold text-white disabled:opacity-50';
export const StudentExamAttemptPage:React.FC<{locale:Locale}>=({locale})=>{
 const {examId}=useParams<{examId:string}>();const ar=locale==='ar';const t=(en:string,arabic:string)=>ar?arabic:en;
 const [exam,setExam]=useState<ScheduledExamination|null>(null);
 const [attempt,setAttempt]=useState<ExaminationAttemptBootstrap|null>(null);
 const [answers,setAnswers]=useState<Record<string,Answer>>({});const answerRef=useRef<Record<string,Answer>>({});
 const [error,setError]=useState('');const [message,setMessage]=useState('');const [busy,setBusy]=useState(false);
 const [loading,setLoading]=useState(true);const [consent,setConsent]=useState(false);const [ready,setReady]=useState(false);
 const [submitted,setSubmitted]=useState(false);const [remaining,setRemaining]=useState(0);
 const [audioStatus,setAudioStatus]=useState<LiveAudioStatus>('waiting');
 const [mediaStatus,setMediaStatus]=useState<LiveStatus>('waiting');const [mediaRetry,setMediaRetry]=useState(0);
 const streamRef=useRef<MediaStream|null>(null);const videoRef=useRef<HTMLVideoElement|null>(null);
 const stopPeer=useRef<(()=>void)|null>(null);const mounted=useRef(true);const generation=useRef(0);
 const submitting=useRef(false);const deadline=useRef(0);const expiredSubmitted=useRef(false);
 const chains=useRef(new Map<string,Promise<void>>());const failedAnswers=useRef(new Set<string>());const [saveState,setSaveState]=useState('');
 const attemptRef=useRef<ExaminationAttemptBootstrap|null>(null);attemptRef.current=attempt;
 const closeMedia=()=>{stopPeer.current?.();stopPeer.current=null;streamRef.current?.getTracks().forEach(track=>track.stop());streamRef.current=null;};
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;generation.current++;closeMedia();};},[]);
 useEffect(()=>{
  const current=++generation.current;closeMedia();setExam(null);setAttempt(null);setLoading(true);setError('');setMessage('');setConsent(false);setReady(false);setSubmitted(false);setBusy(false);
  answerRef.current={};setAnswers({});chains.current.clear();failedAnswers.current.clear();submitting.current=false;expiredSubmitted.current=false;
  if(!examId){setLoading(false);setError(t('Missing examination.','الاختبار غير محدد.'));return;}
  getScheduledExamination(examId).then(value=>{if(mounted.current&&generation.current===current)setExam(value);})
   .catch(e=>{if(mounted.current&&generation.current===current)setError(e instanceof Error?e.message:t('Unable to load examination.','تعذر تحميل الاختبار.'));})
   .finally(()=>{if(mounted.current&&generation.current===current)setLoading(false);});
 },[examId]);
 useEffect(()=>{
  if(!ready||!videoRef.current||!streamRef.current)return;
  videoRef.current.srcObject=streamRef.current;void videoRef.current.play().catch(()=>{});
 },[ready,attempt?.attemptId]);
 useEffect(()=>{
  if(!attempt||!exam?.requiresProctoring||!ready||submitted||!streamRef.current)return;
  const stop=startLiveProctoring({attemptId:attempt.attemptId,stream:streamRef.current,onStatus:setMediaStatus,onAudioStatus:setAudioStatus});
  stopPeer.current=stop;return()=>{stop();if(stopPeer.current===stop)stopPeer.current=null;};
 },[attempt?.attemptId,exam?.requiresProctoring,ready,submitted,mediaRetry]);
 useEffect(()=>{
  if(!attempt||submitted)return;
  const tick=()=>setRemaining(Math.max(0,Math.ceil((deadline.current-performance.now())/1000)));
  tick();const timer=window.setInterval(tick,500);return()=>window.clearInterval(timer);
 },[attempt?.attemptId,submitted]);
 useEffect(()=>{
  if(!attempt||submitted||!exam?.requiresProctoring)return;
  const record=(type:string,severity:'info'|'warning'|'critical')=>void recordProctorEvent(attempt.attemptId,type,severity).catch(()=>{});
  const visibility=()=>record(document.hidden?'visibility_hidden':'visibility_visible',document.hidden?'warning':'info');
  const online=()=>record('connection_online','info');const offline=()=>record('connection_offline','critical');
  const fullscreen=()=>record(document.fullscreenElement?'fullscreen_entered':'fullscreen_exited',document.fullscreenElement?'info':'warning');
  document.addEventListener('visibilitychange',visibility);document.addEventListener('fullscreenchange',fullscreen);window.addEventListener('online',online);window.addEventListener('offline',offline);
  return()=>{document.removeEventListener('visibilitychange',visibility);document.removeEventListener('fullscreenchange',fullscreen);window.removeEventListener('online',online);window.removeEventListener('offline',offline);};
 },[attempt?.attemptId,exam?.requiresProctoring,submitted]);
 const checkHardware=async()=>{
  if(!consent||busy)return;setBusy(true);setError('');const current=generation.current;
  try{
   if(!navigator.mediaDevices?.getUserMedia)throw new Error(t('Use HTTPS and a browser supporting camera access.','استخدم اتصال HTTPS ومتصفحًا يدعم الكاميرا.'));
   // Check the authenticated monitoring endpoint before consuming an exam attempt.
   const relay=new ProctoringClient(()=>{},()=>{});await relay.checkMediaRelay();relay.disconnect();
   const stream=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640},height:{ideal:480},frameRate:{ideal:15,max:24}},audio:true});
   if(!mounted.current||generation.current!==current){stream.getTracks().forEach(track=>track.stop());return;}
   if(!stream.getVideoTracks().some(track=>track.readyState==='live')||!stream.getAudioTracks().some(track=>track.readyState==='live')){stream.getTracks().forEach(track=>track.stop());throw new Error(t('Camera and microphone are required.','الكاميرا والميكروفون مطلوبان.'));}
   closeMedia();streamRef.current=stream;setReady(true);
   for(const track of stream.getTracks())track.addEventListener('ended',()=>{
    if(streamRef.current!==stream)return;closeMedia();setReady(false);setMediaStatus('error');
    if(attemptRef.current)void recordProctorEvent(attemptRef.current.attemptId,'media_permission_revoked','critical',{track:track.kind}).catch(()=>{});
   },{once:true});
  }catch(e){if(mounted.current&&current===generation.current){setReady(false);setError(e instanceof Error?e.message:t('Grant camera and microphone permission, then retry.','اسمح بالكاميرا والميكروفون ثم أعد المحاولة.'));}}
  finally{if(mounted.current&&current===generation.current)setBusy(false);}
 };
 const begin=async()=>{
  if(!exam||!consent||busy||attempt||exam.requiresProctoring&&!ready)return;
  if(!navigator.onLine){setError(t('Connect to the internet first.','اتصل بالإنترنت أولًا.'));return;}
  setBusy(true);setError('');const current=generation.current;
  try{
   const value=await startExamination(exam.id,{camera:ready,microphone:ready,network:navigator.onLine});
   if(!value.attemptId||!Array.isArray(value.questions))throw new Error(t('This attempt has ended. Return to the exam list.','انتهت هذه المحاولة. عد إلى قائمة الاختبارات.'));
   if(!mounted.current||current!==generation.current)return;
   answerRef.current=Object.fromEntries((value.savedAnswers||[]).map(item=>[item.questionId,item.answerPayload]));setAnswers({...answerRef.current});
   deadline.current=performance.now()+value.remainingSeconds*1000;setRemaining(value.remainingSeconds);expiredSubmitted.current=false;setAttempt(value);
  }catch(e){if(mounted.current&&current===generation.current)setError(e instanceof Error?e.message:t('Unable to start.','تعذر البدء.'));}
  finally{if(mounted.current&&current===generation.current)setBusy(false);}
 };
 const edit=(questionId:string,payload:Answer)=>{if(submitting.current||submitted||remaining<=0)return;answerRef.current={...answerRef.current,[questionId]:payload};setAnswers(answerRef.current);};
 const persist=(questionId:string,payload:Answer)=>{
  if(!attempt||submitted||submitting.current||remaining<=0)return;
  const current=generation.current;const attemptId=attempt.attemptId;setSaveState(t('Saving answers…','جارٍ حفظ الإجابات…'));
  const previous=chains.current.get(questionId)||Promise.resolve();
  const task=previous.catch(()=>{}).then(async()=>{
   for(let retry=0;retry<3;retry++){
    try{await saveExaminationAnswer(attemptId,questionId,payload);if(current===generation.current)failedAnswers.current.delete(questionId);return;}
    catch(e){if(retry===2){if(current===generation.current)failedAnswers.current.add(questionId);throw e;}await new Promise(resolve=>window.setTimeout(resolve,400*(retry+1)));}
   }
  });
  chains.current.set(questionId,task);
  void task.catch(()=>{}).finally(()=>{
   if(mounted.current&&current===generation.current){
    if(chains.current.get(questionId)===task)chains.current.delete(questionId);
    setSaveState(failedAnswers.current.size?t('Some answers are not saved. Retry before leaving.','بعض الإجابات لم تُحفظ؛ أعد المحاولة قبل المغادرة.'):chains.current.size?t('Saving answers…','جارٍ حفظ الإجابات…'):t('Answers saved.','تم حفظ الإجابات.'));
   }
  });
 };
 const finish=async(expired=false)=>{
  if(!attempt||submitting.current||submitted)return;
  submitting.current=true;setBusy(true);setError('');const current=generation.current;
  if(expired)closeMedia();
  try{
   await Promise.allSettled([...chains.current.values()]);
   // Include the latest text even if blur has not fired; server enforces its own deadline.
   const snapshot=Object.entries(answerRef.current).map(([questionId,answerPayload])=>({questionId,answerPayload}));
   await submitExaminationAttempt(attempt.attemptId,snapshot);
   if(!mounted.current||generation.current!==current)return;
   closeMedia();setReady(false);setSubmitted(true);setMessage(t('Examination submitted. Camera and microphone stopped.','تم تسليم الاختبار وإيقاف الكاميرا والميكروفون.'));
  }catch(e){if(mounted.current&&generation.current===current)setError(e instanceof Error?e.message:t('Submission failed. Retry without leaving this page.','تعذر التسليم. أعد المحاولة دون مغادرة الصفحة.'));}
  finally{if(mounted.current&&generation.current===current){submitting.current=false;setBusy(false);}}
 };
 useEffect(()=>{if(attempt&&!submitted&&remaining===0&&!expiredSubmitted.current){expiredSubmitted.current=true;void finish(true);}},[remaining,attempt?.attemptId,submitted]);
 useEffect(()=>{
  if(!attempt||submitted)return;const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};
  window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);
 },[attempt?.attemptId,submitted]);
 return <main dir={ar?'rtl':'ltr'} className="min-h-screen bg-slate-50 p-4 text-slate-800 sm:p-8">
  <div className="mx-auto max-w-4xl space-y-5">
   <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#09294D] p-5 text-white">
    <h1 className="text-xl font-bold">{exam?(ar?exam.titleAr:exam.titleEn):t('Examination','الاختبار')}</h1>
    <Link to={`/${locale}/student/exams`} className="min-h-11 content-center underline">{t('Back to exams','العودة للاختبارات')}</Link>
   </header>
   {error&&<p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">{error}</p>}
   {message&&<p role="status" className="rounded-xl bg-green-50 p-4 text-green-800">{message}</p>}
   {loading?<p role="status">{t('Loading examination…','جارٍ تحميل الاختبار…')}</p>:!exam?<p>{t('Examination unavailable.','الاختبار غير متاح.')}</p>:submitted?<Link to={`/${locale}/student/exams`} className={button}>{t('Return to examinations','العودة للاختبارات')}</Link>:!attempt?<section className="space-y-4 rounded-2xl border bg-white p-5">
    <h2 className="text-lg font-bold">{t('Before you start','قبل البدء')}</h2>
    <p>{t('The server controls the examination time. Once started, the timer cannot be paused.','يحدد الخادم وقت الاختبار. بعد البدء لا يمكن إيقاف المؤقت.')}</p>
    <label className="flex items-start gap-3 leading-7"><input aria-label={t('Consent','الموافقة')} type="checkbox" checked={consent} disabled={busy} onChange={event=>{setConsent(event.target.checked);if(!event.target.checked){closeMedia();setReady(false);}}}/><span>{exam.requiresProctoring?t('I consent to live camera and microphone sharing with an authorized instructor and logging monitoring events. This feature does not record video or make automated misconduct decisions.','أوافق على بث الكاميرا والميكروفون مباشرة للمحاضر المفوض وتسجيل أحداث المراقبة. هذه الميزة لا تسجل الفيديو ولا تتخذ قرارات غش آلية.'):t('I agree to the examination instructions and academic integrity policy.','أوافق على تعليمات الاختبار وميثاق النزاهة الأكاديمية.')}</span></label>
    {exam.requiresProctoring&&<>
     <button className={button} type="button" disabled={!consent||busy} onClick={()=>void checkHardware()}>{ready?t('Retest camera and microphone','إعادة فحص الكاميرا والميكروفون'):t('Check camera and microphone','فحص الكاميرا والميكروفون')}</button>
     {ready&&<video aria-label={t('Camera preview','معاينة الكاميرا')} ref={videoRef} autoPlay playsInline muted className="aspect-video w-full max-w-md rounded-xl bg-black"/>}
    </>}
    <div><button className={button} disabled={!consent||busy||exam.requiresProctoring&&!ready} type="button" onClick={()=>void begin()}>{busy?t('Please wait…','يرجى الانتظار…'):t('Start examination','بدء الاختبار')}</button></div>
   </section>:<>
    <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#09294D] p-4 text-white">
     <p role="timer" aria-label={t('Time remaining','الوقت المتبقي')}>{Math.floor(remaining/60)}:{String(remaining%60).padStart(2,'0')}</p>
     <p role="status">{saveState}</p>
    </div>
    {exam.requiresProctoring&&<section className="space-y-3 rounded-xl border bg-white p-4">
     <p className="text-sm text-slate-600">{t('Camera and audio are relayed through the academy server. Camera updates are limited to two frames per second. No session recording is stored.','تمر الكاميرا والصوت عبر خادم الأكاديمية. تُحدّث الصورة مرتين في الثانية، ولا يُحفظ تسجيل للجلسة.')}</p>
     <p role="status">{mediaStatus==='connected'?t('Live media connected to the monitor.','البث المباشر متصل بالمراقب.'):mediaStatus==='error'?t('Monitoring relay is unavailable. Retry and contact your instructor.','بث المراقبة عبر الخادم غير متاح. أعد المحاولة وتواصل مع المحاضر.'):t('Waiting for the monitor or reconnecting.','بانتظار المراقب أو إعادة الاتصال.')}</p>
     <p className="text-sm text-slate-600">{audioStatus==='active'?t('Microphone audio is being shared.','يُبث صوت الميكروفون.'):audioStatus==='unavailable'?t('Microphone audio unavailable; contact your instructor.','صوت الميكروفون غير متاح؛ تواصل مع المحاضر.'):t('Audio is waiting for capture or the monitor.','الصوت بانتظار الالتقاط أو المراقب.')}</p>
     {ready&&<video aria-label={t('Camera preview','معاينة الكاميرا')} ref={videoRef} autoPlay playsInline muted className="aspect-video w-full max-w-xs rounded-xl bg-black"/>}
     {(!ready||mediaStatus==='error'||mediaStatus==='reconnecting')&&<button type="button" className={button} disabled={busy||remaining<=0} onClick={()=>ready?setMediaRetry(value=>value+1):void checkHardware()}>{t('Reconnect monitoring','إعادة اتصال المراقبة')}</button>}
    </section>}
    <fieldset disabled={busy||remaining<=0} className="space-y-4">
    {attempt.questions.map(question=><section key={question.id} className="space-y-3 rounded-2xl border bg-white p-5">
     <h2 className="font-bold">{question.questionNumber}. {ar?question.textAr:question.textEn} · {question.points} {t('points','درجة')}</h2>
     {question.questionType==='multiple_choice'?(ar?question.optionsAr:question.optionsEn)?.map((option,index)=><label key={index} className="flex min-h-11 items-center gap-3 rounded-lg border p-3"><input type="radio" name={question.id} checked={answers[question.id]?.selectedIndex===index} onChange={()=>{const payload={selectedIndex:index};edit(question.id,payload);persist(question.id,payload);}}/>{option}</label>):question.questionType==='true_false'?<div className="flex gap-4">{[true,false].map(value=><label key={String(value)} className="flex min-h-11 items-center gap-2"><input type="radio" name={question.id} checked={answers[question.id]?.value===value} onChange={()=>{edit(question.id,{value});persist(question.id,{value});}}/>{value?t('True','صحيح'):t('False','خطأ')}</label>)}</div>:<textarea aria-label={ar?question.textAr:question.textEn} className="min-h-32 w-full rounded-xl border p-3" value={String(answers[question.id]?.text||'')} onChange={event=>edit(question.id,{text:event.target.value})} onBlur={()=>persist(question.id,answerRef.current[question.id]||{text:''})}/>}
    </section>)}
    </fieldset>
    <button type="button" className={button} disabled={busy} onClick={()=>void finish(remaining===0)}>{busy?t('Submitting…','جارٍ التسليم…'):t('Submit examination','تسليم الاختبار')}</button>
   </>}
  </div>
 </main>;
};
