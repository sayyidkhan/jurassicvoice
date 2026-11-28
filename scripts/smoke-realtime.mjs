import {loadEnvFile} from 'node:process';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import WebSocket from 'ws';
import {createSessionConfig} from '../realtime-session.js';
import {commandCalls} from '../dist/commands.js';

try{loadEnvFile(fileURLToPath(new URL('../.env',import.meta.url)));}catch(error){if(error.code!=='ENOENT')throw error;}
if(!process.env.OPENAI_API_KEY){console.error('OPENAI_API_KEY is not configured.');process.exit(1);}
const model=process.env.OPENAI_REALTIME_MODEL||'gpt-realtime-2.1-mini';
let cases=[
  ['Go east',{type:'move',direction:'right'}],
  ['Stop',{type:'stop'}],
  ['Rescue the triceratops',{type:'interact'}],
  ['Switch to T rex',{type:'switch',species:'rex'}],
];
const audioIndex=process.argv.indexOf('--audio');
const audioFiles=audioIndex<0?[]:process.argv.slice(audioIndex+1);
function wavPCM(path){
  const wav=readFileSync(path);let valid=false;
  if(wav.toString('ascii',0,4)!=='RIFF'||wav.toString('ascii',8,12)!=='WAVE')throw Error('Expected a WAV file.');
  for(let offset=12;offset+8<=wav.length;){
    const tag=wav.toString('ascii',offset,offset+4),size=wav.readUInt32LE(offset+4),start=offset+8;
    if(tag==='fmt ')valid=wav.readUInt16LE(start)===1&&wav.readUInt16LE(start+2)===1&&wav.readUInt32LE(start+4)===24000&&wav.readUInt16LE(start+14)===16;
    if(tag==='data'){if(!valid)throw Error('Expected mono 24kHz 16-bit PCM audio.');if(size<4800||start+size>wav.length)throw Error('WAV audio is empty, shorter than 100ms, or truncated.');return wav.subarray(start,start+size).toString('base64');}
    offset=start+size+(size%2);
  }
  throw Error('WAV file has no PCM audio.');
}
let audio=[];
if(audioIndex>=0){if(audioFiles.length!==2)throw Error('Provide two WAV files: spoken "Go east", then "Stop".');audio=audioFiles.map(wavPCM);cases=cases.slice(0,2);}
const ws=new WebSocket(`wss://api.openai.com/v1/realtime?model=${encodeURIComponent(model)}`,{headers:{Authorization:`Bearer ${process.env.OPENAI_API_KEY}`}});
let index=0,finished=false;
const timeout=setTimeout(()=>finish(false,'Realtime command test timed out.'),60000);
function finish(ok,message){if(finished)return;finished=true;clearTimeout(timeout);console[ok?'log':'error'](message);ws.close();process.exitCode=ok?0:1;}
function send(value){ws.send(JSON.stringify(value));}
function next(){
  if(index===cases.length){finish(true,`PASS: ${cases.length} live command checks using ${model}.`);return;}
  if(audio.length){send({type:'input_audio_buffer.append',audio:audio[index]});send({type:'input_audio_buffer.commit'});}
  else send({type:'conversation.item.create',item:{type:'message',role:'user',content:[{type:'input_text',text:cases[index][0]}]}});
  send({type:'response.create'});
}
ws.on('open',()=>{const session=createSessionConfig(model);session.audio.input.turn_detection=null;if(audio.length)session.audio.input.format={type:'audio/pcm',rate:24000};send({type:'session.update',session});});
ws.on('message',raw=>{
  let event;try{event=JSON.parse(raw.toString());}catch{return;}
  if(event.type==='error'){
    const detail=String(event.error?.message||'').replaceAll(process.env.OPENAI_API_KEY,'[redacted]').slice(0,500);
    finish(false,`Realtime API rejected the request (${event.error?.code||event.error?.type||'unknown_error'}): ${detail}`);return;
  }
  if(event.type==='session.updated'){next();return;}
  if(event.type!=='response.done')return;
  const calls=commandCalls(event);
  if(calls.length!==1||JSON.stringify(calls[0].command)!==JSON.stringify(cases[index][1])){finish(false,`FAIL: command ${index+1} did not produce the expected game action (response status: ${event.response?.status||'unknown'}).`);return;}
  console.log(`PASS (${audio.length?'audio':'text'}): ${cases[index][0]} → ${calls[0].command.type}`);
  send({type:'conversation.item.create',item:{type:'function_call_output',call_id:calls[0].callId,output:JSON.stringify({accepted:true})}});
  index++;next();
});
ws.on('unexpected-response',(_request,response)=>finish(false,`Realtime connection rejected (HTTP ${response.statusCode}).`));
ws.on('error',()=>finish(false,'Could not connect to the OpenAI Realtime endpoint.'));
ws.on('close',()=>{if(!finished)finish(false,'Realtime connection closed before verification finished.');});
