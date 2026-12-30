import {ProctoringClient} from './proctoringClient';
export type LiveStatus='waiting'|'connected'|'reconnecting'|'error';
export type LiveAudioStatus='waiting'|'active'|'unavailable';
/** Authenticated WSS relay: 320x240 JPEG at up to 2 fps + 16-kHz mono PCM.
 * No RTCPeerConnection, TURN, recording, storage, or automated misconduct classification.
 * Source tracks belong to the examination page; receiver tracks belong to this session.
 */
export function startLiveProctoring(p:{attemptId:string;examinationId?:string;stream?:MediaStream;onStream?:(stream:MediaStream|null)=>void;onStatus:(status:LiveStatus)=>void;onAudioStatus?:(status:LiveAudioStatus)=>void}){
 const student=Boolean(p.stream);let closed=false,joined=false,viewer=false,lastFrame=0,lastAck=0,lastAckSent=0;
 let lastStatus:LiveStatus|undefined;let lastAudio:LiveAudioStatus|undefined;
 const status=(value:LiveStatus)=>{if(!closed&&lastStatus!==value){lastStatus=value;p.onStatus(value);}};
 const audioStatus=(value:LiveAudioStatus)=>{if(!closed&&lastAudio!==value){lastAudio=value;p.onAudioStatus?.(value);}};
 const canvas=document.createElement('canvas');canvas.width=320;canvas.height=240;
 const ctx=canvas.getContext('2d',{alpha:false});
 const video=student?document.createElement('video'):null;
 let audio:AudioContext|null=null,processor:AudioWorkletNode|null=null,source:MediaStreamAudioSourceNode|null=null;
 let destination:MediaStreamAudioDestinationNode|null=null,receiver:MediaStream|null=null;
 let nextAudioTime=0,decoding=false;let pendingFrame:string|null=null;let decodeGeneration=0;
 const clearReceiver=()=>{
  decodeGeneration++;pendingFrame=null;lastFrame=0;nextAudioTime=0;
  receiver?.getTracks().forEach(track=>track.stop());receiver=null;p.onStream?.(null);
 };
 const ready=()=>client.send({type:'status',attemptId:p.attemptId,media:{transport:'ready'}});
 const bytesToBase64=(bytes:Uint8Array)=>{
  let value='';for(let i=0;i<bytes.length;i++)value+=String.fromCharCode(bytes[i]);return btoa(value);
 };
 const resumeAudio=()=>{if(audio?.state==='suspended')void audio.resume().catch(()=>audioStatus('unavailable'));};
 document.addEventListener('pointerdown',resumeAudio,{passive:true});document.addEventListener('keydown',resumeAudio);
 const ensureAudio=()=>{
  if(audio)return audio;
  const Constructor=window.AudioContext||(window as unknown as {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
  if(!Constructor){audioStatus('unavailable');return null;}
  audio=new Constructor();resumeAudio();return audio;
 };
 const receiveAudio=(data:string)=>{
  const context=ensureAudio();if(!context||!destination||context.state!=='running'){audioStatus('waiting');return;}
  try{
   const binary=atob(data);if(binary.length%2||binary.length>7500)return;
   const bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
   const view=new DataView(bytes.buffer),buffer=context.createBuffer(1,binary.length/2,16000),channel=buffer.getChannelData(0);
   for(let i=0;i<channel.length;i++)channel[i]=view.getInt16(i*2,true)/32768;
   const now=context.currentTime;if(nextAudioTime<now||nextAudioTime>now+0.5)nextAudioTime=now+0.06;
   const node=context.createBufferSource();node.buffer=buffer;node.connect(destination);node.onended=()=>node.disconnect();node.start(nextAudioTime);nextAudioTime+=buffer.duration;audioStatus('active');
  }catch{audioStatus('unavailable');}
 };
 const showFrame=(data:string)=>{
  if(closed||!joined||student||!ctx)return;
  if(decoding){pendingFrame=data;return;}decoding=true;const generation=decodeGeneration;const image=new Image();
  const finish=()=>{decoding=false;const pending=pendingFrame;pendingFrame=null;if(pending&&!closed)showFrame(pending);};
  image.onload=()=>{
   if(closed||!joined||generation!==decodeGeneration){finish();return;}
   try{
    ctx.drawImage(image,0,0,320,240);
    if(!receiver){
     if(typeof canvas.captureStream!=='function')throw new Error('Canvas video output unavailable');
     receiver=canvas.captureStream(2);const context=ensureAudio();
     if(context){destination=context.createMediaStreamDestination();for(const track of destination.stream.getAudioTracks())receiver.addTrack(track);}
     p.onStream?.(receiver);
    }
    lastFrame=Date.now();status('connected');
    if(lastFrame-lastAckSent>1500){lastAckSent=lastFrame;client.send({type:'status',attemptId:p.attemptId,media:{transport:'receiving'}});}
   }catch{status('error');}finally{finish();}
  };
  image.onerror=()=>{if(!closed)status('reconnecting');finish();};image.src=data;
 };
 const client=new ProctoringClient(message=>{
  if(closed)return;
  if(message.type==='error'){joined=false;viewer=false;clearReceiver();client.disconnect();status('error');return;}
  if(message.type==='joined'){joined=true;viewer=false;status('waiting');ready();return;}
  if(message.type==='peer_joined'){if(!student)ready();else status('waiting');return;}
  if(message.type==='peer_left'){viewer=false;lastAck=0;clearReceiver();audioStatus('waiting');status('waiting');return;}
  if(message.type==='status'){
   const media=message.media as {transport?:string;audio?:LiveAudioStatus}|undefined;
   if(student&&message.role==='proctor'){
    if(media?.transport==='ready'){viewer=true;processor?.port.postMessage(true);if(!lastAck||Date.now()-lastAck>10000)status('waiting');}
    if(media?.transport==='receiving'){viewer=true;lastAck=Date.now();status('connected');}
   }else if(!student&&message.role==='student'){
    if(media?.transport==='ready')ready();
    if(media?.audio==='unavailable')audioStatus('unavailable');
   }
   return;
  }
  if(!student&&message.type==='media'&&message.attemptId===p.attemptId&&typeof message.data==='string'){
   if(message.kind==='camera'&&message.data.startsWith('data:image/jpeg;base64,')&&message.data.length<=24000)showFrame(message.data);
   else if(message.kind==='audio'&&message.sampleRate===16000&&message.data.length<=10000)receiveAudio(message.data);
  }
 },connected=>{
  if(!closed&&!connected){joined=false;viewer=false;clearReceiver();audioStatus('waiting');status('reconnecting');}
 });
 if(video&&p.stream){
  video.muted=true;video.playsInline=true;video.srcObject=p.stream;void video.play().catch(()=>status('error'));
  void (async()=>{
   try{
    const context=ensureAudio();
    if(!context?.audioWorklet||!p.stream?.getAudioTracks().length){audioStatus('unavailable');return;}
    const code=`class NabaPcmSender extends AudioWorkletProcessor {
      constructor(){super();this.enabled=false;this.phase=0;this.index=0;this.bytes=new Uint8Array(2720);this.view=new DataView(this.bytes.buffer);this.port.onmessage=e=>{this.enabled=e.data===true;if(!this.enabled){this.index=0;this.phase=0;}};}
      process(inputs,outputs){
        if(outputs[0])for(const channel of outputs[0])channel.fill(0);
        const input=inputs[0]&&inputs[0][0];if(!this.enabled||!input)return true;
        for(let i=0;i<input.length;i++){
          this.phase+=16000;if(this.phase<sampleRate)continue;this.phase-=sampleRate;
          this.view.setInt16(this.index*2,Math.round(Math.max(-1,Math.min(1,input[i]))*32767),true);this.index++;
          if(this.index===1360){this.port.postMessage(this.bytes.buffer,[this.bytes.buffer]);this.bytes=new Uint8Array(2720);this.view=new DataView(this.bytes.buffer);this.index=0;}
        }
        return true;
      }
    } registerProcessor('naba-pcm-sender',NabaPcmSender);`;
    const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
    try{await context.audioWorklet.addModule(url);}finally{URL.revokeObjectURL(url);}
    if(closed||!p.stream)return;
    processor=new AudioWorkletNode(context,'naba-pcm-sender',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]});
    source=context.createMediaStreamSource(p.stream);source.connect(processor);processor.connect(context.destination);
    processor.port.onmessage=event=>{
     if(closed||!joined||!viewer||!(event.data instanceof ArrayBuffer)||event.data.byteLength>4096)return;
     client.send({type:'media',attemptId:p.attemptId,kind:'audio',sampleRate:16000,data:bytesToBase64(new Uint8Array(event.data))});audioStatus('active');
    };
    processor.port.postMessage(joined&&viewer);
   }catch{audioStatus('unavailable');}
  })();
 }
 const frameTimer=window.setInterval(()=>{
  if(closed||!student||!joined||!viewer||!video||!ctx||video.readyState<2)return;
  try{
   ctx.drawImage(video,0,0,320,240);let data=canvas.toDataURL('image/jpeg',0.45);
   if(data.length>24000)data=canvas.toDataURL('image/jpeg',0.2);
   if(data.length<=24000)client.send({type:'media',attemptId:p.attemptId,kind:'camera',data});
  }catch{status('error');}
 },500);
 const heartbeat=window.setInterval(()=>{
  if(closed||!joined)return;
  processor?.port.postMessage(joined&&viewer);
  if(!student){ready();if(lastFrame&&Date.now()-lastFrame>6000)status('reconnecting');}
  else if(viewer&&lastAck&&Date.now()-lastAck>10000)status('reconnecting');
  if(student&&audio?.state!=='running')audioStatus('waiting');
 },4000);
 void client.checkMediaRelay().then(()=>{if(!closed)return client.connect(p.attemptId,p.examinationId);}).catch(()=>{if(!closed)status('error');});
 return ()=>{
  if(closed)return;closed=true;joined=false;viewer=false;
  window.clearInterval(frameTimer);window.clearInterval(heartbeat);client.disconnect();
  document.removeEventListener('pointerdown',resumeAudio);document.removeEventListener('keydown',resumeAudio);
  if(processor){processor.port.onmessage=null;processor.port.close();processor.disconnect();}source?.disconnect();
  destination?.disconnect();if(audio&&audio.state!=='closed')void audio.close().catch(()=>{});
  if(video){video.pause();video.srcObject=null;}clearReceiver();
 };
}
