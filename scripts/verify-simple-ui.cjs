const {chromium,expect}=require('@playwright/test');
const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const out=process.argv[2],base=process.argv[3]||'http://127.0.0.1:5219';
const section={id:'s1',courseOfferingId:'o1',code:'AI101-T1',status:'open',capacity:30,schedule:[],enrollmentOpensAt:null,enrollmentClosesAt:null,course:{id:'c1',code:'AI101',nameAr:'الذكاء الاصطناعي',nameEn:'AI',departmentId:'d1'},term:{id:'t1',code:'T1',nameAr:'الفصل الأول',nameEn:'Term One',startsOn:'2026-01-01',endsOn:'2027-12-31',status:'active'},instructors:[]};
const unit={id:'m1',sectionId:'s1',titleAr:'الوحدة الأولى',titleEn:'First unit',displayOrder:1,status:'published',descriptionAr:null,descriptionEn:null};
async function fixture(browser,opts={}){
 const role=opts.role||'student',context=await browser.newContext({viewport:opts.mobile?{width:390,height:844}:{width:1440,height:1000},serviceWorkers:'block'}),page=await context.newPage();
 let progress=0,saves=0;const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await context.route('**/*',route=>{
  const req=route.request(),url=new URL(req.url()),i=url.pathname.indexOf('/api/v1/');
  if(i<0){if(url.origin===base)return route.continue();return route.abort();}
  const p=url.pathname.slice(i+7),method=req.method();
  const json=(data,status=200)=>route.fulfill({status,contentType:'application/json',headers:{'access-control-allow-origin':base,'access-control-allow-credentials':'true','access-control-allow-headers':'content-type,x-csrf-token','access-control-allow-methods':'GET,POST,OPTIONS'},body:JSON.stringify(status>=400?{success:false,error:{code:'FIXTURE_ERROR',message:'Save unavailable'}}:{success:true,data})});
  if(method==='OPTIONS')return json({});
  if(p==='/auth/me')return json({user:{id:'u1',email:'fixture@example.test',nameAr:'حساب تجريبي',nameEn:'Test account',accountStatus:'active',primaryRole:role,roles:[{code:role}],emailVerifiedAt:'2026-01-01',createdAt:'2026-01-01',lastLoginAt:null}});
  if(p==='/auth/csrf')return json({csrfToken:'fixture-csrf'});
  if(p==='/students/me/academic-enrollments')return json({data:[{enrollmentId:'e1',status:'active',section,enrolledAt:'2026-01-01',cancelledAt:null}],meta:{page:1,pageSize:100,totalItems:1,totalPages:1}});
  if(p==='/academic/sections/my')return json({data:[section],meta:{page:1,pageSize:100,totalItems:1,totalPages:1}});
  if(p==='/academic/learning/sections/s1/modules'||p==='/academic/learning/sections/s1/manage/modules')return json([unit]);
  if(p==='/academic/learning/modules/m1/manage/lessons')return json([]);
  if(p==='/academic/learning/modules/m1/lessons')return json([
   {id:'l1',moduleId:'m1',titleAr:'الدرس الأول',titleEn:'First lesson',contentType:'text',textContent:'# Introduction\n\nFirst body',displayOrder:1,progressPercent:progress},
   {id:'l2',moduleId:'m1',titleAr:'الدرس الثاني',titleEn:'Second lesson',contentType:'text',textContent:'Next lesson body',displayOrder:2,progressPercent:0}
  ]);
  if(p==='/academic/learning/lessons/l1/progress'&&method==='POST'){
   saves++;assert.equal(req.postDataJSON().progressPercent,100);if(opts.failSave)return json(null,500);progress=100;return json({id:'p1',progressPercent:100,status:'completed'});
  }
  if(p==='/assessments/instructor/examinations')return json([]);
  if(p.includes('notifications'))return json([]);return json({},404);
 });
 return {context,page,errors,stats:()=>({saves})};
}
(async()=>{
 const browser=await chromium.launch({headless:true});const results=[];
 async function run(name,options,check){const f=await fixture(browser,options);
  try{await check(f);assert.deepEqual(f.errors,[]);results.push({name,status:'passed'});console.log('PASS:',name);}
  catch(e){console.error('FAIL:',name,e);results.push({name,status:'failed',error:e.message});}
  finally{await f.page.screenshot({path:path.join(out,name+'.png'),fullPage:true}).catch(()=>{});await f.context.close();}
 }
 await run('desktop-compact-navigation',{},async({page,stats})=>{
  await page.goto(base+'/en/student/courses/s1/lessons/l1');await expect(page.getByRole('heading',{name:'Introduction'})).toBeVisible();
  const nav=page.getByRole('navigation',{name:'Primary navigation'});await expect(nav.locator('[data-primary-navigation] > a')).toHaveCount(4);
  assert.equal(await nav.locator('details').evaluate(el=>el.open),false);
  await nav.locator('summary').click();await expect(nav.getByRole('link',{name:'Assignments',exact:true})).toBeVisible();await nav.locator('summary').click();
  await page.getByRole('button',{name:'Complete and continue'}).click();await expect(page.getByText('Next lesson body',{exact:true})).toBeVisible();assert.equal(stats().saves,1);
 });
 await run('mobile-arabic-collapsed-outline',{mobile:true},async({page})=>{
  await page.goto(base+'/ar/student/courses/s1/lessons/l1');await expect(page.getByRole('heading',{name:'Introduction'})).toBeVisible();
  await expect(page.getByRole('navigation',{name:'فهرس الدروس'})).toBeHidden();
  await page.locator('summary').filter({hasText:'محتويات المقرر'}).click();await expect(page.getByRole('navigation',{name:'فهرس الدروس'})).toBeVisible();
  await page.locator('summary').filter({hasText:'محتويات المقرر'}).click();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),true);
  await page.locator('button[aria-controls="portal-navigation"]').click();
  await expect(page.getByRole('navigation',{name:'التنقل الرئيسي'}).locator('[data-primary-navigation] > a')).toHaveCount(4);
  await page.locator('#portal-navigation button').first().click();
 });
 await run('failed-save-does-not-advance',{failSave:true},async({page,stats})=>{
  await page.goto(base+'/en/student/courses/s1/lessons/l1');await page.getByRole('button',{name:'Complete and continue'}).click();
  await expect(page.getByText('Save unavailable',{exact:true})).toBeVisible();await expect(page).toHaveURL(/lessons\/l1$/);assert.equal(stats().saves,1);
 });
 await run('instructor-single-add-menu',{role:'instructor'},async({page})=>{
  await page.goto(base+'/en/instructor/content?sectionId=s1');await expect(page.getByRole('button',{name:/First unit/})).toBeVisible();
  await expect(page.getByLabel('Arabic lesson title',{exact:true})).toHaveCount(0);await expect(page.getByLabel('Arabic module title',{exact:true})).toHaveCount(0);
  const tools=page.getByRole('navigation',{name:'Course tools'});await expect(tools.locator(':scope > a')).toHaveCount(3);
  await tools.getByText('Add',{exact:true,selector:'summary'}).click();await tools.getByRole('link',{name:'Text lesson',exact:true}).click();
  await expect(page.getByLabel('Arabic lesson title',{exact:true})).toBeVisible();await expect(page.getByLabel('Arabic module title',{exact:true})).toHaveCount(0);
  await tools.getByText('Add',{exact:true,selector:'summary'}).click();await tools.getByRole('link',{name:'Unit',exact:true}).click();
  await expect(page.getByLabel('Arabic module title',{exact:true})).toBeVisible();await expect(page.getByLabel('Arabic lesson title',{exact:true})).toHaveCount(0);
 });
 await run('exam-creation-from-shared-add',{role:'instructor'},async({page})=>{
  await page.goto(base+'/en/instructor/exams?sectionId=s1');const tools=page.getByRole('navigation',{name:'Course tools'});await expect(tools).toBeVisible();
  await expect(page.getByLabel('Exam title (Arabic)',{exact:true})).toHaveCount(0);
  await tools.getByText('Add',{exact:true,selector:'summary'}).click();await tools.getByRole('link',{name:'Examination',exact:true}).click();
  await expect(page.getByLabel('Exam title (Arabic)',{exact:true})).toBeVisible();
 });
 fs.writeFileSync(path.join(out,'browser-results.json'),JSON.stringify({scope:'Simplified navigation and lesson flow using fixture APIs. No production data or credentials.',results},null,2));
 await browser.close();if(results.some(result=>result.status!=='passed'))process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1;});
