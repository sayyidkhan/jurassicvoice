// Opt-in ElevenLabs sound-effect generation; no provider calls during play.
import {loadEnvFile} from 'node:process';
import {mkdtemp,writeFile,access,rm,copyFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
try{loadEnvFile(new URL('../.env',import.meta.url));}catch(e){if(e.code!=='ENOENT')throw e;}
if(!process.env.ELEVENLABS_API_KEY?.trim())throw Error('Configure ELEVENLABS_API_KEY in .env first.');
const output=new URL('../dist/assets/story/raptor-roar.mp3',import.meta.url);
try{await access(output);if(!process.argv.includes('--replace'))throw Error('Roar exists; pass --replace to regenerate.');}catch(e){if(e.code!=='ENOENT')throw e;}
const model='eleven_text_to_sound_v3';
const prompt='One single cinematic velociraptor territorial roar, an agile predatory dinosaur. Close and powerful: a short throaty rasp swells into a fierce high reptilian screech layered with a low chest growl, then decays naturally. Organic animal vocalization, detailed breath and throat texture, dry studio isolation, clean attack and complete tail within two seconds. No human voice, no words, no music, no other animals, no background ambience.';
const work=await mkdtemp(join(tmpdir(),'jv-roar-'));
try{
 const r=await fetch('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128',{method:'POST',headers:{'xi-api-key':process.env.ELEVENLABS_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({text:prompt,model_id:model,duration_seconds:2,loop:false,prompt_influence:.55}),signal:AbortSignal.timeout(90000)});
 if(!r.ok){await r.body?.cancel();throw Error(`ElevenLabs sound effect failed: HTTP ${r.status}.`);}
 const raw=join(work,'source.mp3'),encoded=join(work,'roar.mp3');await writeFile(raw,Buffer.from(await r.arrayBuffer()));
 const ff=spawnSync('ffmpeg',['-v','error','-y','-i',raw,'-af','apad,atrim=duration=2,highpass=f=55,loudnorm=I=-16:TP=-2:LRA=8,afade=t=out:st=1.8:d=0.2,adelay=100:all=1','-t','2.1','-ar','44100','-c:a','libmp3lame','-b:a','128k',encoded],{encoding:'utf8'});
 if(ff.status!==0)throw Error('Roar encoding failed. '+ff.stderr.slice(-300));
 await copyFile(encoded,output);
 await writeFile(new URL('../dist/assets/story/roar.json',import.meta.url),JSON.stringify({provider:'ElevenLabs',model,prompt,duration:2.1,leadIn:.1,processing:'2s sound effect; normalized -16 LUFS / -2 dBTP, high-pass 55Hz, 0.2s tail fade, 0.1s lead-in',playbackRate:1},null,2)+'\n');
 console.log('Generated the final raptor roar: 2.1 seconds including its breath before the attack.');
}finally{await rm(work,{recursive:true,force:true});}
