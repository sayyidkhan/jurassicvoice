// Render real GIF loops plus smaller, controllable MP4 equivalents. No API calls.
import {mkdir,mkdtemp,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawn} from 'node:child_process';
import {STORY_CHAPTERS} from '../dist/story-data.js';
const output=resolve('dist/assets/story/loops'),work=await mkdtemp(join(tmpdir(),'jv-loops-'));
function run(args){return new Promise((yes,no)=>{const p=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y',...args],{stdio:['ignore','ignore','pipe']});let err='';p.stderr.on('data',x=>err+=x);p.on('error',no);p.on('close',code=>code?no(Error(err)):yes());});}
function atmosphere(shot){
  const t='T',pi='PI';let a;
  if(shot.id==='02-resurrection'){
    // Rising bubbles confined to the central tank.
    a=Array.from({length:14},(_,i)=>{const x=114+(i*29)%96,y=`mod(${i*37}+180-${t}*45,180)`;return `if(lt(abs(hypot(X-${x},Y-(${y}))-${1+i%2}),.7),${45+i%3*12},0)`;}).join('+');
  }else if(shot.effect==='rain'||shot.effect==='alarm'){
    a=`if(lt(mod(X+Y*.25+${t}*20,43),.9)*lt(mod(Y-${t}*180+X*3,63),17),65,0)`;
    if(shot.effect==='alarm')a+=`+22*(1+sin(${t}*${pi}))*exp(-pow((X-290)/80,2)-pow(Y/95,2))`;
  }else{
    a=Array.from({length:16},(_,i)=>{const x=`mod(${i*79}+${t}*${i%2?4:-4}+320,320)`,y=`mod(${i*47}+180-${t}*45,180)`;return `if(lt(hypot(X-(${x}),Y-(${y})),${i%3===0?1:.5}),${shot.effect==='embers'?95:35},0)`;}).join('+');
  }
  if(shot.effect==='scan')a+=`+18*exp(-pow((Y-mod(${t}*45,180))/5,2))`;
  if(shot.effect==='memory')a+=`+12*(1+sin(${t}*${pi}))*exp(-pow((X-170)/80,2)-pow((Y-70)/70,2))`;
  const tint=shot.effect==='alarm'?[1,.22,.1]:shot.effect==='embers'||shot.effect==='dust'?[1,.7,.35]:[.4,.8,1];
  return tint.map((v,i)=>`${['r','g','b'][i]}='min(255,(${a})*${v})'`).join(':');
}
try{
 await mkdir(output,{recursive:true});
 for(const shot of STORY_CHAPTERS.flatMap(c=>c.shots)){
  const sign=shot.motion==='pull'?'-':'+',zoom=`1.06${sign}.025*sin(on*2*PI/48)`,x=shot.motion==='drift'?'(iw-iw/zoom)/2+8*sin(on*2*PI/48)':'(iw-iw/zoom)/2';
  const filter=`[0:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,zoompan=z='${zoom}':x='${x}':y='(ih-ih/zoom)/2':d=48:s=960x540:fps=12,format=gbrp[base];[1:v]geq=${atmosphere(shot)},scale=960:540,format=gbrp[fx];[base][fx]blend=all_mode=screen,format=yuv420p[out]`;
  const mp4=join(output,shot.id+'.mp4'),gif=join(output,shot.id+'.gif');
  await run(['-i',resolve('dist/assets/story',shot.image),'-f','lavfi','-i','nullsrc=s=320x180:r=12:d=4','-filter_complex',filter,'-map','[out]','-frames:v','48','-an','-c:v','libx264','-preset','fast','-crf','20','-movflags','+faststart',mp4]);
  await run(['-i',mp4,'-filter_complex','fps=12,scale=640:360:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer:bayer_scale=3[out]','-map','[out]','-loop','0',gif]);
  console.log(`${shot.id}: 48 animated frames, GIF ${((await stat(gif)).size/1048576).toFixed(1)}MB, MP4 ${Math.round((await stat(mp4)).size/1024)}KB`);
 }
}finally{await rm(work,{recursive:true,force:true});}
