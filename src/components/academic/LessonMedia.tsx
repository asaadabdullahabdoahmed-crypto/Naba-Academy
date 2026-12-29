import React, { useEffect, useId, useState } from 'react';
import {
  uploadLearningMedia, getStudentLessonMedia,
  type InstructorLearningLesson,
} from '../../services/remainingAcademicClient';
import { ApiError } from '../../services/apiClient';

export function LessonMediaUploadForm(p: {
  moduleId:string; displayOrder:number; locale:'ar'|'en'; disabled?:boolean;
  onBusyChange:(busy:boolean)=>void;
  onCreated:(lesson:InstructorLearningLesson)=>void;
}) {
  const ar=p.locale==='ar', id=useId();
  const [title,setTitle]=useState(''), [english,setEnglish]=useState('');
  const [file,setFile]=useState<File>();
  const [busy,setBusy]=useState(false), [error,setError]=useState('');
  const [message,setMessage]=useState(''), [inputKey,setInputKey]=useState(0);
  const field='mt-1 min-h-11 w-full rounded-xl border border-[#CBD5E1] px-3 text-sm';

  async function submit(event:React.FormEvent) {
    event.preventDefault();
    if(busy||p.disabled||!file||!title.trim()) return;
    setError(''); setMessage('');

    if(!file.size||file.size>25*1024*1024||!/\.(pdf|mp4|webm)$/i.test(file.name)) {
      setError(ar?'اختر PDF أو MP4 أو WebM غير فارغ، حتى 25 ميجابايت.':'Choose a non-empty PDF, MP4 or WebM up to 25 MiB.');
      return;
    }

    setBusy(true);
    p.onBusyChange(true);

    try {
      const result=await uploadLearningMedia(p.moduleId,{
        titleAr:title.trim(),
        titleEn:english.trim()||title.trim(),
        displayOrder:p.displayOrder,
      },file);

      p.onCreated(result);
      setTitle('');
      setEnglish('');
      setFile(undefined);
      setInputKey(v=>v+1);
      setMessage(ar?'حُفظ الملف كمسودة. اضغط نشر الدرس ليظهر للطلاب.':'Saved as a draft. Publish the lesson to show it to students.');
    } catch(cause) {
      setError(cause instanceof ApiError&&cause.status===503
        ?(ar?'تخزين الملفات غير متاح. راجع مدير النظام.':'File storage is unavailable. Contact the administrator.')
        :(ar?'تعذر تأكيد الرفع. حدّث قائمة الدروس قبل إعادة المحاولة.':'Upload not confirmed. Refresh the lesson list before retrying.'));
    } finally {
      setBusy(false);
      p.onBusyChange(false);
    }
  }

  return <form onSubmit={submit} className="mt-5 space-y-3 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-4">
    <h3 className="font-bold text-[#09294D]">
      {ar?'إضافة ملف للدرس':'Add a lesson file'}
    </h3>

    <div className="grid gap-3 sm:grid-cols-2">
      <label htmlFor={`${id}-title`} className="text-sm">
        {ar?'عنوان الدرس':'Lesson title'}
        <input id={`${id}-title`} required maxLength={255} value={title}
          disabled={busy||p.disabled}
          onChange={e=>setTitle(e.target.value)}
          className={field}/>
      </label>

      <label htmlFor={`${id}-en`} className="text-sm">
        {ar?'العنوان بالإنجليزية، اختياري':'English title, optional'}
        <input id={`${id}-en`} maxLength={255} value={english}
          disabled={busy||p.disabled}
          onChange={e=>setEnglish(e.target.value)}
          className={field}/>
      </label>
    </div>

    <label htmlFor={`${id}-file`} className="block text-sm">
      {ar?'ملف الدرس':'Lesson file'}
      <input key={inputKey} id={`${id}-file`} required type="file"
        accept=".pdf,.mp4,.webm"
        disabled={busy||p.disabled}
        className="mt-2 block w-full min-w-0 text-sm"
        onChange={e=>{
          setFile(e.target.files?.[0]);
          setError('');
          setMessage('');
        }}/>
    </label>

    <p className="text-xs text-slate-600">
      {ar?'PDF أو MP4 أو WebM، حتى 25 ميجابايت.':'PDF, MP4 or WebM, up to 25 MiB.'}
    </p>

    {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
    {message&&<p role="status" className="text-sm text-green-800">{message}</p>}

    <button type="submit"
      disabled={busy||p.disabled||!file||!title.trim()}
      className="min-h-11 rounded-xl bg-[#09294D] px-4 py-2 text-sm font-bold text-white disabled:opacity-60">
      {busy?(ar?'جارٍ الرفع…':'Uploading…'):(ar?'رفع وحفظ الدرس':'Upload lesson')}
    </button>
  </form>;
}

export function LessonMediaViewer(p:{
  lessonId:string;
  kind:'document'|'video';
  locale:'ar'|'en';
}) {
  const ar=p.locale==='ar';
  const [media,setMedia]=useState<{url:string;contentType:string}|null>(null);
  const [error,setError]=useState('');
  const [retry,setRetry]=useState(0);
  const [loading,setLoading]=useState(true);

  useEffect(()=>{
    const controller=new AbortController();
    setMedia(null);
    setError('');
    setLoading(true);

    getStudentLessonMedia(p.lessonId,controller.signal)
      .then(result=>{
        if(controller.signal.aborted)return;

        const url=new URL(result.url);
        const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
        const safe=url.protocol==='https:'||(url.protocol==='http:'&&local);
        const types=p.kind==='document'
          ?['application/pdf']
          :['video/mp4','video/webm'];

        if(!safe||url.username||url.password||!types.includes(result.contentType)) {
          throw new Error('Invalid media response');
        }

        setMedia(result);
      })
      .catch(()=>{
        if(!controller.signal.aborted) {
          setError(ar
            ?'تعذر فتح الملف. أعد المحاولة أو تواصل مع المدرس.'
            :'Unable to open the file. Retry or contact your instructor.');
        }
      })
      .finally(()=>{
        if(!controller.signal.aborted)setLoading(false);
      });

    return ()=>controller.abort();
  },[p.lessonId,p.kind,p.locale,retry]);

  return <div className="space-y-4">
    {loading&&<p role="status">{ar?'جارٍ فتح الملف…':'Opening file…'}</p>}
    {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}

    {!error&&media&&(p.kind==='video'
      ?<video key={media.url} controls playsInline preload="metadata"
        src={media.url}
        className="w-full rounded-xl bg-black"
        onError={()=>setError(ar
          ?'تعذر تشغيل الفيديو. حدّث الرابط وأعد المحاولة.'
          :'Unable to play the video. Refresh the link and retry.')}/>
      :<a href={media.url} target="_blank" rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center rounded-xl bg-[#09294D] px-4 py-2 font-semibold text-white">
        {ar?'فتح ملف PDF':'Open PDF'}
      </a>)}

    <button type="button"
      disabled={loading}
      onClick={()=>setRetry(v=>v+1)}
      className="min-h-11 rounded-lg border px-3 py-2 text-sm disabled:opacity-50">
      {ar?'تحديث رابط الملف':'Refresh file link'}
    </button>
  </div>;
}
