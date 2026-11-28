// Opt-in asset generation. Uses the configured Realtime model once per chapter.
import {loadEnvFile} from 'node:process';
import {fileURLToPath} from 'node:url';
import {mkdir,writeFile,access} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import WebSocket from 'ws';
import {STORY_CHAPTERS} from '../dist/story-data.js';

try{loadEnvFile(fileURLToPath(new URL('../.env',import.meta.url)));}catch(error){if(error.code!=='ENOENT')throw error;}
if(!process.env.OPENAI_API_KEY?.trim())throw Error('Configure OPENAI_API_KEY in .env first.');
const model=process.env.OPENAI_REALTIME_MODEL||'gpt-realtime-2.1-mini';
const dir=fileURLToPath(new URL('../dist/assets/story/',import.meta.url));
await mkdir(dir,{recursive:true});
const normalize=text=>text.toLowerCase().replace(/[^a-z0-9]/g,'');
const manifest=[];
for(const chapter of STORY_CHAPTERS){
  const output=dir+chapter.id+'.mp3';
  try{await access(output);if(!process.argv.includes('--replace'))throw Error(`${chapter.id}.mp3 exists; pass --replace to regenerate.`);}catch(error){if(error.code!=='ENOENT')throw error;}
  const {pcm,transcript}=await new Promise((resolve,reject)=>{
    const ws=new WebSocket(`wss://api.openai.com/v1/realtime?model=${encodeURIComponent(model)}`,{headers:{Authorization:`Bearer ${process.env.OPENAI_API_KEY}`}});
    let settled=false,transcript='';const chunks=[];
    const timeout=setTimeout(()=>finish(Error('Narration request timed out.')),60000);
    function finish(error){if(settled)return;settled=true;clearTimeout(timeout);ws.close();error?reject(error):resolve({pcm:Buffer.concat(chunks),transcript});}
    const send=event=>ws.send(JSON.stringify(event));
    ws.on('open',()=>send({type:'session.update',session:{type:'realtime',model,output_modalities:['audio'],
      instructions:'Read the provided game narration verbatim, with no introduction or extra words. Voice direction: low, measured, intimate thriller narrator. Restrained intensity, natural English, clear diction, quiet anger. Brief pauses between short sentences. Do not shout, whisper inaudibly, imitate an actor, or add sound effects.',
      audio:{input:{turn_detection:null},output:{format:{type:'audio/pcm',rate:24000},voice:'cedar'}}}}));
    ws.on('message',raw=>{
      const event=JSON.parse(raw.toString());
      if(event.type==='error'){finish(Error(`Narration rejected (${event.error?.code||'API error'}).`));return;}
      if(event.type==='session.updated'){
        send({type:'conversation.item.create',item:{type:'message',role:'user',content:[{type:'input_text',text:'Read exactly: '+chapter.narration}]}});
        send({type:'response.create'});
      }
      if(event.type==='response.output_audio.delta')chunks.push(Buffer.from(event.delta,'base64'));
      if(event.type==='response.output_audio_transcript.delta')transcript+=event.delta;
      if(event.type==='response.done')finish(event.response?.status==='completed'&&chunks.length?null:Error('Narration did not complete.'));
    });
    ws.on('error',()=>finish(Error('Narration connection failed.')));
    ws.on('unexpected-response',(_request,response)=>finish(Error(`Narration HTTP ${response.statusCode}.`)));
    ws.on('close',()=>{if(!settled)finish(Error('Narration connection closed early.'));});
  });
  if(normalize(transcript)!==normalize(chapter.narration))throw Error(`Narration text mismatch for ${chapter.id}. No asset saved.`);
  const encoded=spawnSync('ffmpeg',['-v','error','-f','s16le','-ar','24000','-ac','1','-i','pipe:0','-af','loudnorm=I=-18:TP=-2:LRA=8','-codec:a','libmp3lame','-b:a','96k','-f','mp3','pipe:1'],{input:pcm,maxBuffer:10*1024*1024});
  if(encoded.status!==0)throw Error('ffmpeg could not encode narration.');
  await writeFile(output,encoded.stdout);
  manifest.push({id:chapter.id,model,voice:'cedar',duration:pcm.length/48000,transcript});
  console.log(`${chapter.id}: ${(pcm.length/48000).toFixed(1)} seconds, transcript verified.`);
}
await writeFile(dir+'narration.json',JSON.stringify(manifest,null,2)+'\n');
