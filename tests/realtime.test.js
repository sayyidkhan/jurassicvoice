import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeCommand,commandCalls} from '../dist/commands.js';
import {createRealtimeInput} from '../dist/realtime.js';

const result=(args,callId='call_1')=>({type:'response.done',response:{status:'completed',output:[{type:'function_call',name:'control_dinosaur',call_id:callId,arguments:JSON.stringify(args)}]}});

function setup({configured=true,mediaPromise,configResponse,sessionResponse}={}){
  const states=[],commands=[],requests=[],tracks=[{stopped:false,stop(){this.stopped=true;}}];
  const stream={getTracks:()=>tracks};let pc,micRequests=0;
  class Peer {
    connectionState='new';localDescription=null;closed=false;
    constructor(){pc=this;}
    addTrack(){}
    createDataChannel(){this.channel={readyState:'open',sent:[],send(data){this.sent.push(JSON.parse(data));},close(){this.readyState='closed';this.onclose?.();}};return this.channel;}
    async createOffer(){return {type:'offer',sdp:'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n'};}
    async setLocalDescription(value){this.localDescription=value;}
    async setRemoteDescription(value){this.remoteDescription=value;this.channel.onmessage({data:JSON.stringify({type:'session.created'})});}
    close(){this.closed=true;this.connectionState='closed';this.onconnectionstatechange?.();}
  }
  const voice=createRealtimeInput({
    PeerConnection:Peer,mediaDevices:{getUserMedia(){micRequests++;return mediaPromise||Promise.resolve(stream);}},
    async fetchImpl(url,options){requests.push({url,options});return url==='/api/voice-config'?(configResponse||Response.json({configured,model:'gpt-realtime-2.1-mini'})):sessionResponse||new Response('v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n');},
    onState:(...args)=>states.push(args),onCommand:command=>{commands.push(command);return {accepted:true};},
    setTimer:()=>1,clearTimer(){},
  });
  return {voice,states,commands,tracks,requests,stream,get pc(){return pc;},get micRequests(){return micRequests;}};
}

test('narration disables Realtime audio and command delivery without replacing its connection',async()=>{
  const h=setup();h.voice.setInputMuted(true);await h.voice.start();const peer=h.pc;
  assert.equal(h.tracks[0].enabled,false);
  peer.channel.onmessage({data:JSON.stringify(result({action:'move',direction:'north'},'narrator'))});
  assert.deepEqual(h.commands,[]);
  h.voice.setInputMuted(false);assert.equal(h.pc,peer);assert.equal(h.tracks[0].enabled,true);
  peer.channel.onmessage({data:JSON.stringify(result({action:'move',direction:'north'},'player'))});
  assert.deepEqual(h.commands,[{type:'move',direction:'up'}]);h.voice.stop();
});
test('Realtime command validation only accepts known game actions and parameters',()=>{
  assert.deepEqual(normalizeCommand({action:'move',direction:'east'}),{type:'move',direction:'right'});
  assert.deepEqual(normalizeCommand({action:'switch',species:'rex'}),{type:'switch',species:'rex'});
  for(const value of [{action:'eval',code:'anything'},{action:'move',direction:'up'},{action:'switch',species:'human'},null,[],{action:'attack',script:'bad'}])assert.equal(normalizeCommand(value),null);
  assert.deepEqual(commandCalls({type:'response.function_call_arguments.delta',delta:'partial'}),[]);
  const cancelled=result({action:'attack'});cancelled.response.status='cancelled';assert.deepEqual(commandCalls(cancelled),[]);
});
test('Realtime connects, dispatches completed commands once, and returns tool feedback',async()=>{
  const h=setup();await h.voice.start();assert.equal(h.voice.state,'listening');
  assert.deepEqual(h.requests.map(r=>r.url),['/api/voice-config','/api/realtime/session']);
  assert.equal(h.requests[1].options.headers['Content-Type'],'application/sdp');
  const event={data:JSON.stringify(result({action:'move',direction:'east'}))};
  h.pc.channel.onmessage(event);h.pc.channel.onmessage(event);
  assert.deepEqual(h.commands,[{type:'move',direction:'right'}]);
  assert.equal(h.pc.channel.sent.length,1);assert.equal(h.pc.channel.sent[0].item.type,'function_call_output');
  assert.deepEqual(JSON.parse(h.pc.channel.sent[0].item.output),{accepted:true});
  h.voice.stop();assert.ok(h.tracks.every(t=>t.stopped));assert.equal(h.pc.closed,true);
  h.pc.channel.onmessage({data:JSON.stringify(result({action:'attack'},'late'))});assert.equal(h.commands.length,1);
});
test('missing server configuration is reported before opening the microphone',async()=>{
  const h=setup({configured:false});await h.voice.start();assert.equal(h.voice.state,'error');assert.equal(h.micRequests,0);assert.equal(h.requests.length,1);
});
test('a completed tool item moves immediately; the response summary does not replay it',async()=>{
  const h=setup();await h.voice.start();
  const send=message=>h.pc.channel.onmessage({data:JSON.stringify(message)});
  const summary=result({action:'move',direction:'north'}),item=summary.response.output[0];
  send({type:'response.output_item.done',item:{...item,status:'incomplete'}});
  assert.deepEqual(h.commands,[]);
  send({type:'response.output_item.done',item:{...item,status:'completed'}});
  assert.deepEqual(h.commands,[{type:'move',direction:'up'}]);
  send(summary);assert.equal(h.commands.length,1);assert.equal(h.pc.channel.sent.length,1);
  h.voice.stop();
});
test('Realtime dispatches menu actions once through the same command channel',async()=>{
  const h=setup();await h.voice.start();
  for(const action of ['show_objectives','close_menu','watch_story','start_game','disable_voice']){
    const event={data:JSON.stringify(result({action},'menu_'+action))};
    h.pc.channel.onmessage(event);h.pc.channel.onmessage(event);
  }
  assert.deepEqual(h.commands.map(c=>c.type),['show_objectives','close_menu','watch_story','start_game','disable_voice']);
  assert.equal(h.pc.channel.sent.length,5);h.voice.stop();
});
test('canceling while microphone permission is pending stops any late microphone stream',async()=>{
  let resolve;const h=setup({mediaPromise:new Promise(r=>{resolve=r;})});const starting=h.voice.start();
  for(let i=0;i<20&&!h.micRequests;i++)await Promise.resolve();
  assert.equal(h.micRequests,1);h.voice.stop();resolve(h.stream);await starting;
  assert.equal(h.voice.state,'off');assert.ok(h.tracks.every(t=>t.stopped));assert.equal(h.pc,undefined);
});
test('upstream failures release microphone and connection resources',async()=>{
  const h=setup({sessionResponse:Response.json({error:'OpenAI usage limit reached.'},{status:502})});await h.voice.start();
  assert.equal(h.voice.state,'error');assert.equal(h.states.at(-1)[1],'OpenAI usage limit reached.');assert.ok(h.tracks.every(t=>t.stopped));assert.equal(h.pc.closed,true);
});
test('connection loss and malformed tool calls cannot leave movement streaming',async()=>{
  const h=setup();await h.voice.start();
  h.pc.channel.onmessage({data:'not json'});
  h.pc.channel.onmessage({data:JSON.stringify(result({action:'move',direction:'invalid'}))});
  assert.deepEqual(h.commands,[]);assert.equal(JSON.parse(h.pc.channel.sent[0].item.output).accepted,false);
  h.pc.connectionState='disconnected';h.pc.onconnectionstatechange();
  assert.equal(h.voice.state,'error');assert.ok(h.tracks.every(t=>t.stopped));
});

test('hosted sign-in is requested before the microphone is opened',async()=>{
  const h=setup({configResponse:Response.json({code:'sign_in_required'},{status:401})});
  await h.voice.start();
  assert.equal(h.voice.state,'sign-in');
  assert.equal(h.micRequests,0);
  assert.equal(h.requests.length,1);
});
