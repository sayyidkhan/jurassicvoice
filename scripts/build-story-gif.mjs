// Reproduce the natural-speed intro as a real looping GIF and narrated MP4 preview.
import {mkdtemp,mkdir,rm,stat,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawn} from 'node:child_process';
import {STORY_CHAPTERS,STORY_GAP,STORY_ENDING,STORY_DURATION} from '../dist/story-data.js';
const work=await mkdtemp(join(tmpdir(),'jurassic-story-')),out=resolve('docs/previews');
function run(args){return new Promise((yes,no)=>{const p=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y',...args],{stdio:['ignore','ignore','pipe']});let err='';p.stderr.on('data',x=>err+=x);p.on('error',no);p.on('close',code=>code?no(Error(err)):yes());});}
try{
 await mkdir(out,{recursive:true});const clips=[];
 for(const chapter of STORY_CHAPTERS)for(const [i,shot]of chapter.shots.entries()){
  const end=chapter.shots[i+1]?.at??1,duration=(chapter.duration*(end-shot.at)+(i===chapter.shots.length-1?STORY_GAP+(chapter===STORY_CHAPTERS.at(-1)?STORY_ENDING.duration:0):0));
  const clip=join(work,shot.id+'.mp4');clips.push(clip);
  await run(['-stream_loop','-1','-i',resolve('dist/assets/story',shot.video),'-vf','fps=24','-t',String(duration),'-an','-c:v','libx264','-preset','fast','-crf','20',clip]);
 }
 await writeFile(join(work,'clips.txt'),clips.map(p=>`file '${p}'`).join('\n'));
 const inputs=STORY_CHAPTERS.flatMap(c=>['-i',resolve('dist/assets/story',c.id+'.mp3')]);
 const total=STORY_DURATION,roarAt=total-STORY_ENDING.duration-STORY_GAP;
 const audio=STORY_CHAPTERS.map((c,i)=>`[${i+1}:a]apad,atrim=duration=${c.duration+STORY_GAP+(i===STORY_CHAPTERS.length-1?STORY_ENDING.duration:0)},asetpts=PTS-STARTPTS[a${i}]`).join(';')+';'+STORY_CHAPTERS.map((_,i)=>`[a${i}]`).join('')+`concat=n=4:v=0:a=1,volume=0.82[voice];[5:a]volume='if(gte(t,${roarAt}),0.084,0.24)':eval=frame,afade=t=in:d=0.8,afade=t=out:st=${total-1.2}:d=1.2[score];[6:a]volume=0.9,adelay=${Math.round(roarAt*1000)}:all=1[roar];[voice][score][roar]amix=inputs=3:duration=first:normalize=0,alimiter=limit=0.95:level=false[audio]`;
 const mp4=join(out,'raptor-zero-intro.mp4'),gif=join(out,'raptor-zero-storyboard.gif');
 await run(['-f','concat','-safe','0','-i',join(work,'clips.txt'),...inputs,'-i',resolve('dist/assets/story/darkness-is-coming.mp3'),'-i',resolve('dist/assets/story',STORY_ENDING.audio),'-filter_complex',audio,'-map','0:v','-map','[audio]','-c:v','copy','-c:a','aac','-b:a','128k','-movflags','+faststart','-metadata','comment=Music: Darkness is Coming — Kevin MacLeod (incompetech.com). CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ ; excerpt, level adjustment and fades.','-shortest',mp4]);
 await run(['-i',mp4,'-filter_complex','fps=8,scale=480:270:flags=lanczos,split[a][b];[a]palettegen=max_colors=64[p];[b][p]paletteuse=dither=bayer:bayer_scale=4[out]','-map','[out]','-loop','0',gif]);
 console.log(`Saved narrated MP4 and animated GIF (${((await stat(gif)).size/1048576).toFixed(1)}MB).`);
}finally{await rm(work,{recursive:true,force:true});}
