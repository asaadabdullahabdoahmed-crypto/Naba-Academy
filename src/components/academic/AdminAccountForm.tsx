import React, { useState } from 'react';
import { createAdministrationAccount } from '../../services/completeAcademicClient';
import { Button, Input, Panel } from '../ui/primitives';
export function AdminAccountForm({isAr, onCreated}: {isAr:boolean; onCreated:(id:string)=>void}) {
  const [mode,setMode]=useState<'direct'|'invite'>('invite');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [created,setCreated]=useState('');
  const label=(ar:string,en:string)=>isAr?ar:en;
  return <Panel>
    <h2 className="font-bold">{label('إنشاء حساب','Create account')}</h2>
    <form className="grid gap-3" onSubmit={async event=>{
      event.preventDefault(); if(busy)return;
      const form=event.currentTarget; const data=new FormData(form);
      const value=(key:string)=>String(data.get(key)||'').trim();
      setBusy(true);setError('');setCreated('');
      try {
        const result=await createAdministrationAccount({email:value('email'),fullNameAr:value('nameAr'),fullNameEn:value('nameEn'),nationalId:value('nationalId')||undefined,phone:value('phone')||undefined,mode,...(mode==='direct'?{password:String(data.get('password')||'')}: {})});
        form.reset();setCreated(result.id);onCreated(result.id);
      } catch {setError(label('تعذر إنشاء الحساب. تحقق من البيانات وعدم التكرار.','Unable to create account. Check details and duplicates.'));}
      finally {setBusy(false);}
    }}>
      <label>{label('الاسم بالعربية','Arabic name')}<Input name="nameAr" required maxLength={255}/></label>
      <label>{label('الاسم بالإنجليزية','English name')}<Input name="nameEn" required maxLength={255}/></label>
      <label>{label('البريد الإلكتروني','Email')}<Input name="email" type="email" required maxLength={254}/></label>
      <label>{label('الهوية (اختياري)','National ID (optional)')}<Input name="nationalId" minLength={10} maxLength={20}/></label>
      <label>{label('الهاتف (اختياري)','Phone (optional)')}<Input name="phone" maxLength={30}/></label>
      <label>{label('طريقة كلمة المرور','Password method')}<select className="block w-full border rounded-lg p-2" value={mode} onChange={e=>setMode(e.target.value==='direct'?'direct':'invite')}><option value="invite">{label('عبر البريد الإلكتروني','Via email')}</option><option value="direct">{label('كلمة مرور مؤقتة يحددها المدير','Temporary password set by administrator')}</option></select></label>
      {mode==='direct'?<label>{label('كلمة المرور المؤقتة','Temporary password')}<Input name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={128}/></label>:<p>{label('يفتح المستلم رابط الدعوة ويختار كلمة مروره قبل تفعيل الحساب.','Open the invitation link and choose a password before activating your account.')}</p>}
      <Button type="submit" disabled={busy}>{label('إنشاء الحساب','Create account')}</Button>
      {error&&<p role="alert">{error}</p>}
      {created&&<p role="status">{label('تم إنشاء الحساب. لم يتم تأكيد وصول رسالة التحقق.','Account created. Verification email delivery is not confirmed.')}</p>}
    </form>
  </Panel>;
}
