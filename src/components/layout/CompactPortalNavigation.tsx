import React from 'react';
import {Link} from 'react-router-dom';
import type {NavItem} from '../../config/portalNavigation';
const primaryIds:Record<string,string[]>={
 student:['st-dash','st-courses','st-exams','st-prof'],
 instructor:['inst-dash','inst-sections','inst-exams','inst-prof'],
 admin:['adm-dash','adm-users','adm-dept','adm-roles'],
 department:['dept-dash','dept-prog','dept-courses','dept-stud'],
 alumni:['alm-dash','alm-cert','alm-trans','alm-prof'],
};
/** Group only the already-visible items; authorization and route availability remain authoritative. */
export function groupPortalNavigation(portalKey:string,items:NavItem[]){
 const ids=primaryIds[portalKey]||items.slice(0,4).map(item=>item.id);
 return {primary:ids.flatMap(id=>items.filter(item=>item.id===id)),secondary:items.filter(item=>!ids.includes(item.id))};
}
export function CompactPortalNavigation(p:{portalKey:string;locale:'ar'|'en';items:NavItem[];currentPath:string;onNavigate:()=>void;translate:(key:string)=>string;settingsPath?:string}){
 const ar=p.locale==='ar';const {primary,secondary}=groupPortalNavigation(p.portalKey,p.items);
 const active=(item:NavItem)=>p.currentPath===`/${p.locale}${item.path}`||p.currentPath.startsWith(`/${p.locale}${item.path}/`);
 const label=(item:NavItem)=>{
  if(item.id.endsWith('-dash'))return ar?'الرئيسية':'Home';
  if(item.id==='st-courses'||item.id==='inst-sections')return ar?'مقرراتي':'My courses';
  if(item.id==='st-exams'||item.id==='inst-exams')return ar?'الاختبارات':'Exams';
  if(item.id==='st-prof'||item.id==='inst-prof'||item.id==='alm-prof')return ar?'حسابي':'My account';
  if(item.id==='adm-dept')return ar?'الكليات':'Colleges';
  if(item.id==='adm-users')return ar?'المستخدمون':'Users';
  if(item.id==='adm-roles')return ar?'الصلاحيات':'Permissions';
  const translated=p.translate(item.titleKey);return translated===item.titleKey?(ar?item.titleAr:item.titleEn):translated;
 };
 const render=(item:NavItem)=><Link key={item.id} to={`/${p.locale}${item.path}`} onClick={p.onNavigate} aria-current={active(item)?'page':undefined}
  className={`flex min-h-11 items-center justify-between gap-2 rounded-xl px-3 py-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${active(item)?'border-s-4 border-sky-100 bg-sky-700 font-bold text-white':'text-white/85 hover:bg-white/10'}`}>
  <span className="min-w-0 break-words">{label(item)}</span>{item.badge&&<span className="text-xs">{item.badge}</span>}
 </Link>;
 const expanded=secondary.some(active)||Boolean(p.settingsPath&&p.currentPath===p.settingsPath);
 return <nav aria-label={ar?'التنقل الرئيسي':'Primary navigation'} className="portal-sidebar__nav min-h-0 flex-1 space-y-2 overflow-y-auto overflow-x-hidden px-3 py-3">
  <div data-primary-navigation="true" className="space-y-1">{primary.map(render)}</div>
  {(secondary.length>0||p.settingsPath)&&<details key={`${p.portalKey}-${expanded}`} open={expanded||undefined} className="border-t border-white/15 pt-2">
   <summary className="min-h-11 cursor-pointer content-center rounded-xl px-3 text-sm font-bold text-white/85 hover:bg-white/10">{ar?'المزيد':'More'}</summary>
   <div className="mt-1 space-y-1">{secondary.map(render)}{p.settingsPath&&<Link to={p.settingsPath} onClick={p.onNavigate} className="flex min-h-11 items-center rounded-xl px-3 text-sm text-white/85 hover:bg-white/10">{ar?'الإعدادات':'Settings'}</Link>}</div>
  </details>}
 </nav>;
}
