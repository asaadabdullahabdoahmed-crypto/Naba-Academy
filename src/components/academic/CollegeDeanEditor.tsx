import { useEffect, useState } from 'react';
import { apiClient } from '../../services/apiClient';
type Candidate = {id:string; nameAr:string; nameEn:string; email:string};
export function CollegeDeanEditor({collegeId,isAr}:{collegeId:string;isAr:boolean}) {
  const [current,setCurrent]=useState<Candidate|null>(null);
  const [query,setQuery]=useState('');
  const [results,setResults]=useState<Candidate[]>([]);
  const [selected,setSelected]=useState('');
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const t=(ar:string,en:string)=>isAr?ar:en;
  const path='/admin/college-deans/'+encodeURIComponent(collegeId);
  useEffect(()=>{let active=true; void apiClient.get<Candidate|null>(path).then(v=>{if(active)setCurrent(v);}).catch(()=>{if(active)setMessage(isAr?'تعذر تحميل العميد':'Could not load dean');});return()=>{active=false;};},[path,isAr]);
  async function search(){setBusy(true);setSelected('');setResults([]);setMessage('');try{setResults(await apiClient.get<Candidate[]>('/admin/college-deans/candidates?search='+encodeURIComponent(query.trim())));}catch{setMessage(t('تعذر البحث','Search failed'));}finally{setBusy(false);}}
  async function save(){if(!selected||busy)return;setBusy(true);setMessage('');try{await apiClient.post(path,{userId:selected});setCurrent(await apiClient.get<Candidate|null>(path));setMessage(t('تم حفظ التعيين','Appointment saved'));}catch{setMessage(t('تعذر التعيين أو يوجد تعارض','Appointment failed or conflicts'));}finally{setBusy(false);}}
  return <section className="mt-4 space-y-3 border-t pt-4"><h4 className="font-bold">{t('عميد الكلية','College dean')}</h4><p>{current?(isAr?current.nameAr:current.nameEn):t('لا يوجد تعيين ظاهر','No appointment shown')}</p><label className="block">{t('البحث بالاسم','Search by name')}<input className="block w-full rounded border p-2" value={query} disabled={busy} onChange={e=>{setQuery(e.target.value);setSelected('');setResults([]);}}/></label><button type="button" disabled={busy||query.trim().length<2} onClick={()=>void search()}>{t('بحث','Search')}</button><select aria-label={t('اختيار العميد','Select dean')} className="block w-full rounded border p-2" value={selected} disabled={busy} onChange={e=>setSelected(e.target.value)}><option value="">{t('اختر الاسم','Select name')}</option>{results.map(u=><option key={u.id} value={u.id}>{isAr?u.nameAr:u.nameEn} — {u.email}</option>)}</select><button type="button" className="rounded bg-[#082B50] px-4 py-2 text-white" disabled={busy||!selected} onClick={()=>void save()}>{current?t('استبدال العميد','Replace dean'):t('تعيين العميد','Appoint dean')}</button><p role="status">{message}</p><p className="text-xs">{t('التعيين الإداري لا يمنح صلاحيات الدخول بعد.','Appointment does not yet grant access.')}</p></section>;
}
