import React, { useEffect, useState } from 'react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { useToast } from '../../components/ui/toast';
import { getNotifications,getCalendarFeed,getTicketInbox,createSupportTicket,getAlumniDirectory,getGpa,updateAlumniProfile } from '../../services/remainingAcademicClient';

export const RemainingAcademicWorkflowPage: React.FC<{locale:Locale;module:'notifications'|'calendar'|'support'|'alumni'|'gpa';portalKey:'student'|'instructor'|'department'|'admin'|'alumni'}> = ({locale,module,portalKey}) => {
  const {isAr}=useTranslation(); const {toast}=useToast(); const [items,setItems]=useState<Array<{title:string;detail:string}>>([]); const [text,setText]=useState(''); const [secondary,setSecondary]=useState('');
  useEffect(()=>{const load=async()=>{try{
    if(module==='notifications'){const r=await getNotifications();setItems(r.map(x=>({title:x.title,detail:x.body})));}
    if(module==='calendar'){const r=await getCalendarFeed();setItems(r.map(x=>({title:x.title,detail:`${new Date(x.startsAt).toLocaleString()} — ${new Date(x.endsAt).toLocaleString()}`})));}
    if(module==='support'){const r=await getTicketInbox();setItems(r.map(x=>({title:x.subject,detail:`${x.status} · ${x.priority} · ${x.description}`})));}
    if(module==='alumni'){const r=await getAlumniDirectory();setItems(r.map(x=>({title:x.employer|| (isAr?'خريج':'Alumni'),detail:x.jobTitle||x.employmentStatus||''})));}
    if(module==='gpa'){const r=await getGpa();setItems([{title:isAr?'المعدل التراكمي':'GPA',detail:r.calculated?`${r.gpa} / ${r.scale||''}`:(r.reason||'Unavailable')}]);}
  }catch(error){toast.error(error instanceof Error?error.message:'Unable to load data.')}};void load();},[module,isAr,toast]);
  const submit=async()=>{try{
    if(module==='support'){await createSupportTicket('general',text|| (isAr?'طلب دعم':'Support request'),secondary||text,'normal');toast.success(isAr?'تم إنشاء التذكرة.':'Ticket created.');}
    if(module==='alumni'){await updateAlumniProfile({directoryVisible:true,employmentStatus:text||undefined,employer:secondary||undefined});toast.success(isAr?'تم تحديث الملف المهني.':'Alumni profile updated.');}
  }catch(error){toast.error(error instanceof Error?error.message:'Unable to submit.')}};
  const title=({notifications:isAr?'الإشعارات':'Notifications',calendar:isAr?'التقويم الأكاديمي':'Academic Calendar',support:isAr?'الدعم الفني':'Support Tickets',alumni:isAr?'دليل الخريجين':'Alumni Directory',gpa:isAr?'المعدل التراكمي':'GPA'} as Record<string,string>)[module];
  return <PortalPage title={title} subtitle={isAr?'بيانات ملحقة بالنظام الفعلي':'Operational data connected to the backend'} breadcrumbs={[{label:title}]} locale={locale}>
    {(module==='support'||module==='alumni')&&<div className="mb-4 grid gap-3 rounded-2xl border border-[#DCE3EB] bg-white p-4 sm:grid-cols-3"><input value={text} onChange={e=>setText(e.target.value)} placeholder={module==='support'?(isAr?'عنوان التذكرة':'Ticket subject'):(isAr?'حالة التوظيف':'Employment status')} className="rounded-lg border border-[#DCE3EB] px-3 py-2 text-xs"/><input value={secondary} onChange={e=>setSecondary(e.target.value)} placeholder={module==='support'?(isAr?'تفاصيل الطلب':'Request details'):(isAr?'جهة العمل':'Employer')} className="rounded-lg border border-[#DCE3EB] px-3 py-2 text-xs"/><button type="button" onClick={submit} className="rounded-lg bg-[#082B50] px-4 py-2 text-xs font-bold text-white">{isAr?'حفظ':'Submit'}</button></div>}
    <div className="grid gap-3">{items.map((item,index)=><div key={index} className="rounded-xl border border-[#DCE3EB] bg-white p-4"><div className="text-xs font-bold text-[#082B50]">{item.title}</div><div className="mt-1 text-xs text-[#607086] break-words">{item.detail}</div></div>)}</div>
  </PortalPage>;
};
