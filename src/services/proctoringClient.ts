import { API_BASE_URL, apiRequest } from './apiClient';
export type ProctoringMessage = Record<string, unknown>;
export function createProctoringWebSocketUrl(
  apiBaseUrl = API_BASE_URL,
  pageOrigin = window.location.origin,
): string {
  const backendUrl = new URL(apiBaseUrl, pageOrigin);
  backendUrl.protocol = backendUrl.protocol === 'https:' ? 'wss:' : 'ws:';
  backendUrl.pathname = '/proctoring';
  backendUrl.search = '';
  backendUrl.hash = '';
  return backendUrl.toString();
}


interface Ticket {ticket:string;expiresAt:string;transport?:'direct'|'relay'|'server';mediaTransport?:'websocket-v1';turn?:{username:string;credential:string;urls:string[]}}
export class ProctoringClient {
 private socket:WebSocket|null=null;
 private timer:number|null=null;
 private joinTimeout:number|null=null;
 private generation=0;private retry=0;private closed=true;
 constructor(private readonly onMessage:(message:ProctoringMessage)=>void,private readonly onConnectionChange:(connected:boolean)=>void){}
 async connect(attemptId:string,examinationId?:string):Promise<void>{
  this.closed=false;const generation=++this.generation;
  if(this.timer!==null)window.clearTimeout(this.timer);this.timer=null;
  this.socket?.close();this.socket=null;
  if(this.joinTimeout!==null)window.clearTimeout(this.joinTimeout);
  try{
   const issued=await apiRequest<Ticket>('/assessments/proctoring-ticket',{method:'POST',body:'{}'});
   if(this.closed||generation!==this.generation)return;
   const socket=new WebSocket(createProctoringWebSocketUrl());this.socket=socket;
   const current=()=>!this.closed&&generation===this.generation&&this.socket===socket;
   socket.onopen=()=>{if(current())this.send({type:'join',attemptId,ticket:issued.ticket,...(examinationId?{examinationId}:{})});};
   this.joinTimeout=window.setTimeout(()=>{if(current())socket.close();},10000);
   socket.onmessage=event=>{
    if(!current())return;
    let message:ProctoringMessage;try{message=JSON.parse(String(event.data));if(!message||typeof message!=='object'||Array.isArray(message))return;}catch{return;}
    if(message.type==='joined'){
     if(this.joinTimeout!==null)window.clearTimeout(this.joinTimeout);this.joinTimeout=null;
     this.retry=0;this.onConnectionChange(true);
    }
    this.onMessage(message);
   };
   socket.onclose=()=>{if(current()){this.onConnectionChange(false);this.schedule(attemptId,examinationId);}};
   socket.onerror=()=>{if(current())this.onConnectionChange(false);};
  }catch{if(!this.closed&&generation===this.generation){this.onConnectionChange(false);this.schedule(attemptId,examinationId);}}
 }
 send(message:ProctoringMessage):void{if(message.type==='media'&&this.socket&&this.socket.bufferedAmount>131072)return;if(this.socket?.readyState===WebSocket.OPEN)this.socket.send(JSON.stringify({event:message.type,data:message}));}
 disconnect():void{
  this.closed=true;this.generation++;
  if(this.timer!==null)window.clearTimeout(this.timer);if(this.joinTimeout!==null)window.clearTimeout(this.joinTimeout);
  this.timer=null;this.joinTimeout=null;this.socket?.close();this.socket=null;
 }
 async checkMediaRelay():Promise<void>{
  const issued=await apiRequest<Ticket>('/assessments/proctoring-ticket',{method:'POST',body:'{}'});
  if(issued.mediaTransport!=='websocket-v1')throw new Error('The monitoring backend must be updated before starting a server-relayed examination.');
 }
 async getIceServers():Promise<RTCIceServer[]>{
  const issued=await apiRequest<Ticket>('/assessments/proctoring-ticket',{method:'POST',body:'{}'});
  if(issued.turn?.urls?.length)return [{urls:issued.turn.urls,username:issued.turn.username,credential:issued.turn.credential}];
  if(issued.transport==='direct')return [{urls:['stun:stun.l.google.com:19302','stun:stun1.l.google.com:19302']}];
  throw new Error('Monitoring connection settings are unavailable.');
 }
 private schedule(attemptId:string,examinationId?:string){
  if(this.closed||this.timer!==null)return;
  this.timer=window.setTimeout(()=>{this.timer=null;void this.connect(attemptId,examinationId);},Math.min(30000,1000*2**Math.min(this.retry++,5)));
 }
}
