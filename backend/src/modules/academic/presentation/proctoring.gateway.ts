import { WebSocketGateway, OnGatewayConnection, OnGatewayDisconnect, SubscribeMessage } from '@nestjs/websockets';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { WebSocket } from 'ws';
import { DataSource } from 'typeorm';
import { randomBytes } from 'crypto';
import { SessionService } from '../../identity/application/services/session.service';
import { UserEntity } from '../../identity/infrastructure/persistence/entities/user.entity';
import { AssessmentService } from '../application/assessment.service';

type Role='student'|'proctor';
interface Peer {socket:WebSocket;role:Role;user:UserEntity;token:string;attemptId:string;examinationId?:string; timer:ReturnType<typeof setInterval>;mediaWindow?:number;mediaBytes?:number;lastCamera?:number;lastAudio?:number}
@Injectable()
@WebSocketGateway({path:'/proctoring',maxPayload:32768})
export class ProctoringGateway implements OnGatewayConnection, OnGatewayDisconnect {
 private readonly peers=new Map<WebSocket,Peer>();
 private readonly tickets=new Map<string,{token:string;expiresAt:number}>();
 private readonly waiting=new Map<WebSocket,ReturnType<typeof setTimeout>>();
 private readonly joining=new Set<WebSocket>();
 constructor(private readonly sessions:SessionService,private readonly assessments:AssessmentService,private readonly dataSource:DataSource){}
 handleConnection(client:WebSocket):void {
  const timer=setTimeout(()=>{if(!this.peers.has(client))client.close(4401,'Join timeout');this.waiting.delete(client);},10000);
  timer.unref?.();this.waiting.set(client,timer);
 }
 handleDisconnect(client:WebSocket):void {
  const timeout=this.waiting.get(client);if(timeout)clearTimeout(timeout);this.waiting.delete(client);
  const peer=this.peers.get(client);if(peer){clearInterval(peer.timer);this.peers.delete(client);this.relay(peer,{type:'peer_left',role:peer.role,attemptId:peer.attemptId});}
 }
 issueTicket(rawSessionToken:string):{ticket:string;expiresAt:string;transport:'server';mediaTransport:'websocket-v1'}{
  const now=Date.now();for(const [ticket,value] of this.tickets)if(value.expiresAt<=now)this.tickets.delete(ticket);
  if(this.tickets.size>=10000)throw new ServiceUnavailableException('Monitoring ticket capacity reached.');
  const ticket=randomBytes(32).toString('hex');const expiresAt=now+30000;
  this.tickets.set(ticket,{token:rawSessionToken,expiresAt});
  return {ticket,expiresAt:new Date(expiresAt).toISOString(),transport:'server',mediaTransport:'websocket-v1'};
 }
 @SubscribeMessage('join')
 async onJoin(client:WebSocket,payload:Record<string,unknown>):Promise<void>{
  if(this.peers.has(client)||this.joining.has(client)){client.close(4400,'Already joined');return;}
  this.joining.add(client);
  try{
   const ticket=typeof payload.ticket==='string'?payload.ticket:'';
   const issued=this.tickets.get(ticket);this.tickets.delete(ticket);
   if(!issued||issued.expiresAt<=Date.now())throw new Error('Invalid ticket');
   const user=(await this.sessions.validateSession(issued.token)).user;
   const attemptId=typeof payload.attemptId==='string'?payload.attemptId:'';
   const examinationId=typeof payload.examinationId==='string'?payload.examinationId:undefined;
   if(!/^[a-f0-9-]{36}$/i.test(attemptId))throw new Error('Invalid attempt');
   // Scope authorization determines the requested role, not the user's latest role assignment.
   const role:Role=examinationId?'proctor':'student';
   if(examinationId)await this.assessments.authorizeProctoringExamination(examinationId,attemptId,user);
   else await this.assessments.authorizeProctoringAttempt(attemptId,user);
   if(client.readyState!==WebSocket.OPEN)return;
   const duplicate=[...this.peers.values()].find(p=>p.attemptId===attemptId&&p.role===role);
   if(duplicate){
    if(duplicate.user.id!==user.id)throw new Error('Monitoring seat is occupied');
    duplicate.socket.close(4000,'Replaced by new connection');this.handleDisconnect(duplicate.socket);
   }
   const timer=setInterval(()=>{const p=this.peers.get(client);if(p)void this.authorize(p).catch(()=>client.close(4403,'Authorization expired'));},30000);
   timer.unref?.();
   const peer:Peer={socket:client,role,user,token:issued.token,attemptId,examinationId,timer};
   this.peers.set(client,peer);const timeout=this.waiting.get(client);if(timeout)clearTimeout(timeout);this.waiting.delete(client);
   this.send(client,{type:'joined',role,attemptId});
   this.relay(peer,{type:'peer_joined',role,attemptId});
  }catch{
   this.send(client,{type:'error',code:'FORBIDDEN_JOIN'});client.close(4403,'Monitoring authorization failed');
  }finally{this.joining.delete(client);}
 }
 @SubscribeMessage('signal')
 async onSignal(client:WebSocket,payload:Record<string,unknown>):Promise<void>{
  const peer=this.peers.get(client);if(!peer)return;
  try{
   await this.authorize(peer);
   if(payload.attemptId!==peer.attemptId||!payload.payload||typeof payload.payload!=='object')return;
   if(JSON.stringify(payload.payload).length>24000)return;
   if(this.peers.get(client)!==peer)return;
   this.relay(peer,{type:'signal',fromRole:peer.role,attemptId:peer.attemptId,payload:payload.payload});
  }catch{client.close(4403,'Monitoring authorization expired');}
 }

 @SubscribeMessage('media')
 onMedia(client:WebSocket,payload:Record<string,unknown>):void{
  const peer=this.peers.get(client);
  if(!peer||peer.role!=='student'||payload.attemptId!==peer.attemptId)return;
  // Join and the periodic authorization timer bind media to one active owned attempt.
  // Per-frame database lookups would make the capture rate depend on database latency.
  const now=Date.now();
  if(!peer.mediaWindow||now-peer.mediaWindow>=1000){peer.mediaWindow=now;peer.mediaBytes=0;}
  const data=typeof payload.data==='string'?payload.data:'';
  if(!data||data.length>24000||(peer.mediaBytes||0)+data.length>160000)return;
  const kind=payload.kind;
  if(kind==='camera'){
   if(peer.lastCamera&&now-peer.lastCamera<450)return;
   const prefix='data:image/jpeg;base64,';
   if(!data.startsWith(prefix)||! /^[A-Za-z0-9+/]+={0,2}$/.test(data.slice(prefix.length)))return;
   const bytes=Buffer.from(data.slice(prefix.length),'base64');
   if(bytes.length<4||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255)return;
   peer.lastCamera=now;
  }else if(kind==='audio'){
   if(payload.sampleRate!==16000||data.length>10000||peer.lastAudio&&now-peer.lastAudio<40||! /^[A-Za-z0-9+/]+={0,2}$/.test(data))return;
   const length=Buffer.from(data,'base64').length;
   if(length<2||length%2!==0||length>7500)return;
   peer.lastAudio=now;
  }else return;
  peer.mediaBytes=(peer.mediaBytes||0)+data.length;
  for(const viewer of this.peers.values()){
   if(viewer.attemptId===peer.attemptId&&viewer.role==='proctor'&&viewer.socket.bufferedAmount<131072){
    this.send(viewer.socket,{type:'media',attemptId:peer.attemptId,kind,data,...(kind==='audio'?{sampleRate:16000}:{})});
   }
  }
 }

 @SubscribeMessage('status')
 async onStatus(client:WebSocket,payload:Record<string,unknown>):Promise<void>{
  const peer=this.peers.get(client);if(!peer||payload.attemptId!==peer.attemptId)return;
  try{await this.authorize(peer);if(this.peers.get(client)!==peer)return;
   this.relay(peer,{type:'status',role:peer.role,attemptId:peer.attemptId,media:payload.media});
  }catch{client.close(4403,'Monitoring authorization expired');}
 }
 private async authorize(peer:Peer){
  const user=(await this.sessions.validateSession(peer.token)).user;
  if(peer.role==='proctor')await this.assessments.authorizeProctoringExamination(peer.examinationId!,peer.attemptId,user);
  else await this.assessments.authorizeProctoringAttempt(peer.attemptId,user);
 }
 private relay(sender:Peer,message:Record<string,unknown>){for(const p of this.peers.values())if(p.attemptId===sender.attemptId&&p.role!==sender.role)this.send(p.socket,message);}
 private send(client:WebSocket,message:Record<string,unknown>){if(client.readyState===WebSocket.OPEN)client.send(JSON.stringify(message));}
}
