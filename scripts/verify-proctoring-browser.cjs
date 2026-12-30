/* Chromium with synthetic camera/microphone and intercepted HTTP/signaling.
   Proves browser UI and local WebRTC interoperability, not production TURN/NAT. */
const {chromium,expect}=require('@playwright/test');
const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const out=process.argv[2];const base=process.argv[3]||'http://127.0.0.1:5218';
const examId='33333333-3333-4333-8333-333333333333',attemptId='11111111-1111-4111-8111-111111111111';
const exam={id:examId,sectionId:'s1',titleAr:'اختبار الكاميرا',titleEn:'Camera examination',type:'quiz',durationMinutes:10,maxAttempts:1,totalMarks:10,status:'scheduled',requiresProctoring:true,startsAt:new Date(Date.now()-60000).toISOString(),endsAt:new Date(Date.now()+3600000).toISOString(),instructions:null};
let submitted=false,started=false;const answers={};const peers=new Set();const requests=[];const results=[];
const send=(peer,data)=>{try{peer.ws.send(JSON.stringify(data));}catch{}};
async function setup(browser,role){
 const context=await browser.newContext({permissions:['camera','microphone'],viewport:{width:1280,height:900},serviceWorkers:'block'});const page=await context.newPage();const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await context.addInitScript(()=>{
  window.__mediaTracks=[];window.RTCPeerConnection=function(){throw new Error('Direct peer connections are deliberately disabled in this relay test');};
  if(navigator.mediaDevices?.getUserMedia){const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
   navigator.mediaDevices.getUserMedia=async c=>{const stream=await original(c);window.__mediaTracks.push(...stream.getTracks());return stream;};}
 });
 await context.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),i=url.pathname.indexOf('/api/v1/');
  if(i<0){if(url.origin===base)return route.continue();return route.abort();}
  const p=url.pathname.slice(i+7),method=req.method();
  const json=(data,status=200)=>route.fulfill({status,contentType:'application/json',headers:{'access-control-allow-origin':base,'access-control-allow-credentials':'true','access-control-allow-headers':'content-type,x-csrf-token','access-control-allow-methods':'GET,POST,PUT,OPTIONS'},body:JSON.stringify(status>=400?{success:false,error:{code:'FIXTURE_ERROR',message:'Not included in isolated browser fixture'}}:{success:true,data})});
  if(method==='OPTIONS')return json({});
  if(p==='/auth/me')return json({user:{id:role,email:role+'@example.test',nameAr:'حساب الاختبار',nameEn:'Test account',primaryRole:role,roles:[{code:role}],accountStatus:'active',emailVerifiedAt:new Date().toISOString(),createdAt:new Date().toISOString(),lastLoginAt:null}});
  if(p==='/auth/csrf')return json({csrfToken:'test-csrf'});
  if(p==='/assessments/proctoring-ticket')return json({ticket:'fixture-'+role,expiresAt:new Date(Date.now()+30000).toISOString(),transport:'server',mediaTransport:'websocket-v1'});
  if(p==='/assessments/instructor/examinations')return json([exam]);
  if(p==='/assessments/exams/'+examId)return json(exam);
  if(p==='/assessments/exams/'+examId+'/start'){
   const body=req.postDataJSON();assert.equal(body.consentAccepted,true);assert.equal(body.readiness.camera,true);assert.equal(body.readiness.microphone,true);started=true;
   return json({attemptId,examId,requiresProctoring:true,startTime:new Date().toISOString(),serverEndsAt:new Date(Date.now()+600000).toISOString(),durationMinutes:10,remainingSeconds:600,savedAnswers:[],questions:[{id:'q1',questionNumber:1,questionType:'short_answer',textAr:'اشرح الذكاء الاصطناعي',textEn:'Explain AI',optionsAr:null,optionsEn:null,points:10}]});
  }
  if(p==='/assessments/examinations/'+examId+'/grading')return json(started?[{id:attemptId,studentUserId:'student',status:submitted?'graded':'in_progress',score:null,startedAt:new Date().toISOString(),serverEndsAt:new Date(Date.now()+600000).toISOString()}]:[]);
  if(p==='/assessments/examinations/'+examId+'/proctor-events')return json([]);
  if(p==='/assessments/attempts/'+attemptId+'/proctor-events')return json({recorded:true});
  if(p==='/assessments/attempts/'+attemptId+'/answer'){
   const body=req.postDataJSON();answers[body.questionId]=body.answerPayload;return json({saved:true,questionId:body.questionId,savedAt:new Date().toISOString()});
  }
  if(p==='/assessments/attempts/'+attemptId+'/submit'){
   const body=req.postDataJSON();requests.push(body);submitted=true;return json({attemptId,status:'grading',submittedAt:new Date().toISOString(),scorePublished:false});
  }
  if(p.includes('notifications'))return json([]);return json(null,404);
 });
 await context.routeWebSocket('**/proctoring',ws=>{
  let peer;
  ws.onMessage(raw=>{
   const message=JSON.parse(String(raw)),data=message.data;
   if(message.event==='join'){
    assert.equal(data.attemptId,attemptId);assert.equal(data.ticket,'fixture-'+role);
    peer={ws,role:role==='student'?'student':'proctor'};peers.add(peer);send(peer,{type:'joined',role:peer.role,attemptId});
    for(const other of peers)if(other!==peer)send(other,{type:'peer_joined',role:peer.role,attemptId});return;
   }
   if(!peer)return;
   for(const other of peers)if(other!==peer&&other.role!==peer.role)send(other,message.event==='media'?{type:'media',attemptId,kind:data.kind,data:data.data,sampleRate:data.sampleRate}:message.event==='signal'?{type:'signal',fromRole:peer.role,attemptId,payload:data.payload}:{type:'status',role:peer.role,attemptId,media:data.media});
  });
  ws.onClose(()=>{if(peer){peers.delete(peer);for(const other of peers)send(other,{type:'peer_left',role:peer.role,attemptId});}});
 });
 return {context,page,errors};
}
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']});
 const student=await setup(browser,'student'),teacher=await setup(browser,'instructor');
 try{
  await student.page.goto(base+'/en/student/exams/'+examId+'/attempt');
  const check=student.page.getByRole('button',{name:'Check camera and microphone'});await expect(check).toBeDisabled();
  assert.equal(await student.page.evaluate(()=>window.__mediaTracks.length),0);results.push({name:'explicit-camera-consent',status:'passed'});
  await student.page.getByRole('checkbox',{name:'Consent'}).check();await check.click();
  await expect(student.page.getByRole('button',{name:'Start examination'})).toBeEnabled();
  await student.page.getByRole('button',{name:'Start examination'}).click();await expect(student.page.getByRole('textbox',{name:'Explain AI'})).toBeVisible();
  await teacher.page.goto(base+'/en/instructor/proctoring?examId='+examId);
  await expect(teacher.page.getByRole('combobox',{name:'Active attempt'}).locator('option')).toHaveCount(2);
  await teacher.page.getByRole('combobox',{name:'Active attempt'}).selectOption(attemptId);
  await expect(teacher.page.getByText('Live media connected',{exact:true})).toBeVisible({timeout:45000});
  await expect(student.page.getByText('Live media connected to the monitor.',{exact:true})).toBeVisible({timeout:15000});
  await expect.poll(()=>teacher.page.locator('video').evaluate(v=>v.videoWidth),{timeout:15000}).toBeGreaterThan(0);
  results.push({name:'two-browser-server-relayed-camera-with-direct-rtc-disabled',status:'passed'});
  await student.page.getByRole('textbox',{name:'Explain AI'}).click();
  await teacher.page.locator('video').click();
  await expect(teacher.page.getByText('Live audio is arriving.',{exact:true})).toBeVisible({timeout:15000});
  results.push({name:'server-relayed-microphone-data',status:'passed'});
  // A monitor deliberately leaving must end the old peer connection, not leave live media behind.
  await teacher.page.getByRole('button',{name:'Stop viewing'}).click();
  await expect(student.page.getByText('Waiting for the monitor or reconnecting.',{exact:true})).toBeVisible({timeout:10000});
  await teacher.page.getByRole('combobox',{name:'Active attempt'}).selectOption(attemptId);
  await expect(teacher.page.getByText('Live media connected',{exact:true})).toBeVisible({timeout:45000});
  results.push({name:'monitor-disconnect-and-rejoin',status:'passed'});
  await student.page.getByRole('textbox',{name:'Explain AI'}).fill('Latest unsaved text');
  await student.page.getByRole('button',{name:'Submit examination'}).click();
  await expect(student.page.getByText('Examination submitted. Camera and microphone stopped.',{exact:true})).toBeVisible();
  assert.deepEqual(requests.at(-1).answers,[{questionId:'q1',answerPayload:{text:'Latest unsaved text'}}]);
  assert.equal(await student.page.evaluate(()=>window.__mediaTracks.every(track=>track.readyState==='ended')),true);
  results.push({name:'latest-answer-submission-and-media-stop',status:'passed'});assert.deepEqual(student.errors,[]);assert.deepEqual(teacher.errors,[]);
 }catch(e){console.error(e);results.push({name:'browser-flow',status:'failed',error:e.message});process.exitCode=1;}
 finally{
  await student.page.screenshot({path:path.join(out,'student-camera-fixture.png'),fullPage:true}).catch(()=>{});
  await teacher.page.screenshot({path:path.join(out,'teacher-camera-fixture.png'),fullPage:true}).catch(()=>{});
  fs.writeFileSync(path.join(out,'browser-results.json'),JSON.stringify({scope:'Synthetic camera and microphone, fixture HTTP and WebSocket media relay; RTCPeerConnection disabled. Verifies relayed image/audio handling and session cleanup, not the production host capacity or real-network deployment.',results},null,2));
  console.log(JSON.stringify(results));await student.context.close();await teacher.context.close();await browser.close();
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
