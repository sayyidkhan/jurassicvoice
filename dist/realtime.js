import {commandCalls} from './commands.js';

export function createRealtimeInput({onCommand,onState,onActivity=()=>{},fetchImpl=globalThis.fetch,mediaDevices=globalThis.navigator?.mediaDevices,PeerConnection=globalThis.RTCPeerConnection,setTimer=setTimeout,clearTimer=clearTimeout}){
  let active=null,state='off',inputMuted=false;
  const report=(next,error)=>{state=next;onState(next,error);};
  function release(session){
    session.abort.abort();clearTimer(session.timeout);
    session.stream?.getTracks().forEach(track=>track.stop());
    session.channel?.close();session.pc?.close();
  }
  function finish(session,next,error){if(active!==session)return;active=null;release(session);report(next,error);}
  function stop(){if(active){const s=active;active=null;release(s);}report('off');}
  function setInputMuted(muted){
    inputMuted=muted;
    for(const track of active?.stream?.getTracks()||[])track.enabled=!muted;
  }
  async function start(){
    if(active)return;
    if(!mediaDevices?.getUserMedia||!PeerConnection){report('unsupported');return;}
    const session={abort:new AbortController(),seen:new Set()};active=session;report('connecting');
    session.timeout=setTimer(()=>finish(session,'error','Voice connection timed out. Please try again.'),25000);
    try{
      // Check configuration before requesting access to the microphone.
      const configResponse=await fetchImpl('/api/voice-config',{signal:session.abort.signal});
      const config=await configResponse.json().catch(()=>null);
      if(configResponse.status===401&&config?.code==='sign_in_required'){finish(session,'sign-in');return;}
      if(!configResponse.ok||!config)throw new Error(config?.error||'OpenAI voice is unavailable. Choose Browser speech in the field guide.');
      if(!config.configured)throw new Error('Add your OpenAI API key to .env and restart the game server, or choose Browser speech in the field guide.');
      if(active!==session)return;
      const stream=await mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
      if(active!==session){stream.getTracks().forEach(track=>track.stop());return;}
      session.stream=stream;
      for(const track of stream.getTracks()){
        track.enabled=!inputMuted;
        track.onended=()=>finish(session,'error','Microphone disconnected. Enable voice to reconnect.');
      }
      const pc=new PeerConnection();session.pc=pc;
      for(const track of stream.getTracks())pc.addTrack(track,stream);
      const channel=pc.createDataChannel('oai-events');session.channel=channel;
      channel.onmessage=event=>{
        if(active!==session)return;
        let message;try{message=JSON.parse(event.data);}catch{return;}
        if(message.type==='session.created'){clearTimer(session.timeout);report('listening');return;}
        if(message.type==='error'){finish(session,'error','OpenAI voice reported a session error. Reconnect to try again.');return;}
        if(state!=='listening')return;
        if(message.type==='input_audio_buffer.speech_started'){if(!inputMuted)onActivity('hearing');return;}
        if(message.type==='input_audio_buffer.speech_stopped'){if(!inputMuted)onActivity('processing');return;}
        if(message.type==='response.done'&&message.response?.status==='failed'){finish(session,'error','OpenAI could not process that command. Check project usage limits and reconnect.');return;}
        for(const call of commandCalls(message)){
          if(active!==session)break;
          if(session.seen.has(call.callId))continue;
          session.seen.add(call.callId);
          if(session.seen.size>1000)session.seen.delete(session.seen.values().next().value);
          let result={accepted:false,reason:'Invalid command'};
          if(inputMuted)result={accepted:false,reason:'Voice input is paused during narration.'};
          else if(call.command){try{result=onCommand(call.command)||{accepted:true};}catch{result={accepted:false,reason:'Game could not execute the command'};}}
          if(active===session&&channel.readyState==='open')channel.send(JSON.stringify({type:'conversation.item.create',item:{type:'function_call_output',call_id:call.callId,output:JSON.stringify(result)}}));
        }
      };
      channel.onerror=()=>finish(session,'error','Voice data connection failed. Enable voice to reconnect.');
      channel.onclose=()=>finish(session,'error','Voice connection ended. Enable voice to reconnect.');
      pc.onconnectionstatechange=()=>{if(['failed','closed','disconnected'].includes(pc.connectionState))finish(session,'error','Voice connection lost. Enable voice to reconnect.');};
      const offer=await pc.createOffer();if(active!==session)return;
      await pc.setLocalDescription(offer);if(active!==session)return;
      const response=await fetchImpl('/api/realtime/session',{method:'POST',headers:{'Content-Type':'application/sdp'},body:pc.localDescription.sdp,signal:session.abort.signal});
      if(!response.ok){
        const failure=await response.json().catch(()=>null);
        if(response.status===401&&failure?.code==='sign_in_required'){finish(session,'sign-in');return;}
        throw new Error(failure?.error||'OpenAI voice could not connect. Please try again.');
      }
      const answer=await response.text();if(active!==session)return;
      await pc.setRemoteDescription({type:'answer',sdp:answer});
    }catch(error){if(active===session)finish(session,'error',error.name==='NotAllowedError'?'Microphone permission denied. Allow access in browser settings and try again.':error.name==='NotFoundError'?'No microphone was found. Connect one and try again.':error.message||'Could not start OpenAI voice.');}
  }
  return {start,stop,setInputMuted,toggle(){return active?stop():start();},get state(){return state;}};
}
