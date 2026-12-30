import {Test} from '@nestjs/testing';
import {INestApplication} from '@nestjs/common';
import {WsAdapter} from '@nestjs/platform-ws';
import {DataSource} from 'typeorm';
import {WebSocket} from 'ws';
import {ProctoringGateway} from './proctoring.gateway';
import {SessionService} from '../../identity/application/services/session.service';
import {AssessmentService} from '../application/assessment.service';
const attempt='11111111-1111-4111-8111-111111111111';const other='22222222-2222-4222-8222-222222222222';
const exam='33333333-3333-4333-8333-333333333333';
function inbox(socket:WebSocket){
 const queue:Record<string,unknown>[]=[];const listeners:Array<{type:string;resolve:(m:Record<string,unknown>)=>void;reject:(e:Error)=>void;timer:ReturnType<typeof setTimeout>}>=[];
 socket.on('message',raw=>{const m=JSON.parse(raw.toString());const i=listeners.findIndex(x=>x.type===m.type);if(i>=0){const [l]=listeners.splice(i,1);clearTimeout(l.timer);l.resolve(m);}else queue.push(m);});
 return {queue,next:(type:string)=>{const i=queue.findIndex(m=>m.type===type);if(i>=0)return Promise.resolve(queue.splice(i,1)[0]);return new Promise<Record<string,unknown>>((resolve,reject)=>{const item={type,resolve,reject,timer:setTimeout(()=>{const i=listeners.indexOf(item);if(i>=0)listeners.splice(i,1);reject(new Error('Timed out waiting for '+type));},3000)};listeners.push(item);});}};
}
describe('Proctoring WebSocket isolation',()=>{
 let app:INestApplication;let gateway:ProctoringGateway;let port:number;const sockets:WebSocket[]=[];
 const original={secret:process.env.TURN_SHARED_SECRET,urls:process.env.TURN_URLS};
 const sessions={validateSession:jest.fn(async(token:string)=>({user:{id:token,accountStatus:'active',emailVerifiedAt:new Date()}}))};
 const assessment={authorizeProctoringAttempt:jest.fn(async(id:string,user:{id:string})=>{if(user.id!=='student-'+id)throw new Error('Not owned');}),authorizeProctoringExamination:jest.fn(async(id:string,_attempt:string,user:{id:string})=>{if(id!==exam||user.id!=='teacher')throw new Error('Not assigned');})};
 beforeAll(async()=>{
  process.env.TURN_SHARED_SECRET='isolated-test-relay-secret';process.env.TURN_URLS='turn:relay.example.test:3478';
  const module=await Test.createTestingModule({providers:[ProctoringGateway,{provide:SessionService,useValue:sessions},{provide:AssessmentService,useValue:assessment},{provide:DataSource,useValue:{}}]}).compile();
  app=module.createNestApplication();app.useWebSocketAdapter(new WsAdapter(app));await app.listen(0,'127.0.0.1');port=app.getHttpServer().address().port;gateway=app.get(ProctoringGateway);
 });
 afterEach(()=>{for(const s of sockets.splice(0))s.terminate();});
 afterAll(async()=>{await app.close();if(original.secret===undefined)delete process.env.TURN_SHARED_SECRET;else process.env.TURN_SHARED_SECRET=original.secret;if(original.urls===undefined)delete process.env.TURN_URLS;else process.env.TURN_URLS=original.urls;});
 async function connect(token:string,id=attempt,asTeacher=false){
  const issued=gateway.issueTicket(token);const socket=new WebSocket(`ws://127.0.0.1:${port}/proctoring`);sockets.push(socket);const box=inbox(socket);
  await new Promise<void>((resolve,reject)=>{socket.once('open',()=>resolve());socket.once('error',reject);});
  socket.send(JSON.stringify({event:'join',data:{attemptId:id,ticket:issued.ticket,...(asTeacher?{examinationId:exam}:{})}}));
  return {socket,box,issued};
 }
 it('joins a multi-role teacher by assignment authorization, not a latest role lookup',async()=>{
  const teacher=await connect('teacher',attempt,true);expect((await teacher.box.next('joined')).role).toBe('proctor');
  expect(assessment.authorizeProctoringExamination).toHaveBeenCalled();
 });
 it('rejects a student joining another student attempt',async()=>{
  const intruder=await connect('student-'+other);expect((await intruder.box.next('error')).code).toBe('FORBIDDEN_JOIN');
 });
 it('routes signaling only to the opposite authorized peer and not to another attempt',async()=>{
  const student=await connect('student-'+attempt);await student.box.next('joined');
  const teacher=await connect('teacher',attempt,true);await teacher.box.next('joined');
  const unrelated=await connect('student-'+other,other);await unrelated.box.next('joined');
  student.socket.send(JSON.stringify({event:'signal',data:{attemptId:attempt,payload:{type:'offer',sdp:'fixture-offer'}}}));
  expect((await teacher.box.next('signal')).fromRole).toBe('student');
  teacher.socket.send(JSON.stringify({event:'signal',data:{attemptId:attempt,payload:{type:'answer',sdp:'fixture-answer'}}}));
  const response=await student.box.next('signal');expect(response.fromRole).toBe('proctor');
  expect(unrelated.box.queue.some(m=>m.type==='signal')).toBe(false);
  expect(teacher.box.queue.some(m=>m.type==='signal'&&m.fromRole==='proctor')).toBe(false);
 });
 it('keeps authentication tickets short lived independently of the media carrier',()=>{
  const issued=gateway.issueTicket('test-session');expect(issued.mediaTransport).toBe('websocket-v1');
  const lifetime=new Date(issued.expiresAt).getTime()-Date.now();expect(lifetime).toBeGreaterThan(0);expect(lifetime).toBeLessThanOrEqual(30000);
 });
 it('relays camera media only to the authorized monitor in the same attempt',async()=>{
  const student=await connect('student-'+attempt);await student.box.next('joined');
  const teacher=await connect('teacher',attempt,true);await teacher.box.next('joined');
  const unrelated=await connect('student-'+other,other);await unrelated.box.next('joined');
  const data='data:image/jpeg;base64,/9j/AA==';
  student.socket.send(JSON.stringify({event:'media',data:{attemptId:other,kind:'camera',data}}));
  student.socket.send(JSON.stringify({event:'media',data:{attemptId:attempt,kind:'camera',data}}));
  const frame=await teacher.box.next('media');expect(frame.attemptId).toBe(attempt);expect(frame.kind).toBe('camera');
  expect(unrelated.box.queue.some(m=>m.type==='media')).toBe(false);
  teacher.socket.send(JSON.stringify({event:'media',data:{attemptId:attempt,kind:'camera',data}}));
  teacher.socket.send(JSON.stringify({event:'status',data:{attemptId:attempt,media:{transport:'test-barrier'}}}));
  await student.box.next('status');expect(student.box.queue.some(m=>m.type==='media')).toBe(false);
 });
});
