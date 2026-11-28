import test from 'node:test';
import assert from 'node:assert/strict';
import {createStoryPlayback,createStoryScore} from '../dist/story.js';
import {STORY_CHAPTERS,STORY_GAP,STORY_MAX_SECONDS,STORY_ENDING,STORY_DURATION,storyShotAt} from '../dist/story-data.js';

function fixture(options={}){
  const media=[],changes=[],completed=[];
  const playback=createStoryPlayback({ending:null,chapters:[{id:'one',duration:1},{id:'two',duration:1}],makeAudio(src){
    const audio={src,readyState:4,duration:1,currentTime:0,paused:true,play(){this.paused=false;return Promise.resolve();},pause(){this.paused=true;},...options};media.push(audio);return audio;
  },onChange:state=>changes.push(state),onComplete:reason=>completed.push(reason)});
  return{playback,media,changes,completed};
}
test('story pauses and resumes audio, and waits for audio completion before advancing',()=>{
  const {playback:p,media,completed}=fixture();p.start();
  p.tick(.25);p.pause();assert.equal(media[0].paused,true);p.tick(.25);assert.equal(p.state.index,0);
  p.pause(false);assert.equal(media[0].paused,false);media[0].onended();p.tick(.25);p.tick(.25);
  assert.equal(p.state.index,1);assert.equal(media[0].paused,true);
  media[1].onended();p.tick(.25);p.tick(.25);assert.deepEqual(completed,['ended']);assert.equal(p.state.active,false);
});
test('skip stops narration exactly once and ignores stale ended callbacks',()=>{
  const {playback:p,media,completed}=fixture();p.start();const late=media[0].onended;p.skip();p.skip();late();p.tick(.25);
  assert.equal(media[0].paused,true);assert.equal(media[0].onended,null);assert.deepEqual(completed,['skip']);
});
test('blocked or missing audio falls back to timed captions without blocking the game',async()=>{
  const {playback:p,completed}=fixture({play:()=>Promise.reject(Error('Autoplay denied'))});p.start();await Promise.resolve();await Promise.resolve();assert.equal(p.state.fallback,true);
  for(let i=0;i<5;i++)p.tick(.25);await Promise.resolve();await Promise.resolve();assert.equal(p.state.index,1);
  for(let i=0;i<5;i++)p.tick(.25);assert.deepEqual(completed,['ended']);
});
test('replay starts from chapter one and muting persists across chapters',()=>{
  const {playback:p,media,completed}=fixture();p.start();p.toggleMute();p.next();assert.equal(media[1].muted,true);
  p.exit();assert.deepEqual(completed,['exit']);p.start({silent:false});assert.equal(p.state.index,0);assert.equal(p.state.muted,false);assert.equal(p.state.active,true);
});
test('a stale rejected play promise cannot change a later chapter',async()=>{
  let reject;const {playback:p}=fixture({play:()=>new Promise((_resolve,r)=>{reject=r;})});p.start();const staleReject=reject;p.next();staleReject(Error('Old playback interrupted'));await Promise.resolve();await Promise.resolve();assert.equal(p.state.fallback,false);
});

test('the montage cuts on the narration clock and clamps the last frame',()=>{
  const chapter=STORY_CHAPTERS[0];
  assert.equal(storyShotAt(chapter,0).shot.id,'01-fossil');
  assert.equal(storyShotAt(chapter,chapter.shots[1].at-.001).shot.id,'01-fossil');
  assert.equal(storyShotAt(chapter,chapter.shots[1].at).shot.id,'02-resurrection');
  assert.equal(storyShotAt(chapter,chapter.shots[1].at).progress,0);
  assert.equal(storyShotAt(chapter,10).progress,1);
  assert.equal(storyShotAt(chapter,NaN).shot.id,'01-fossil');
});

test('every story beat has its own illustration and complete caption coverage',()=>{
  const shots=STORY_CHAPTERS.flatMap(c=>c.shots);
  assert.equal(shots.length,8);assert.equal(new Set(shots.map(s=>s.image)).size,8);
  for(const chapter of STORY_CHAPTERS){
    assert.equal(chapter.shots[0].at,0);
    assert.equal(chapter.shots.map(s=>s.caption).join(' '),chapter.narration);
    for(let i=1;i<chapter.shots.length;i++)assert.ok(chapter.shots[i].at>chapter.shots[i-1].at&&chapter.shots[i].at<1);
  }
});

test('short intro preserves natural speaking speed and remains within its duration budget',async()=>{
  const {readFile}=await import('node:fs/promises');
  const manifest=JSON.parse(await readFile(new URL('../dist/assets/story/narration.json',import.meta.url),'utf8'));
  const total=STORY_DURATION;assert.ok(total<=STORY_MAX_SECONDS);
  for(const [i,chapter]of STORY_CHAPTERS.entries()){
    const clip=manifest[i];assert.equal(clip.script,chapter.narration);assert.equal(clip.playbackRate,1);assert.equal(clip.duration,chapter.duration);assert.ok(Math.abs(clip.duration-clip.sourceDuration)<.1);
  }
  const {playback:p,media}=fixture();p.start();assert.equal(media[0].playbackRate,1);p.next();assert.equal(media[1].playbackRate,1);
});
test('caption fallback runs at normal speed, freezes when paused, and includes chapter gaps',async()=>{
  const {playback:p}=fixture({play:()=>Promise.reject(Error('missing'))});
  p.start();await Promise.resolve();await Promise.resolve();p.tick(.25);p.pause();p.tick(.25);p.pause(false);
  p.tick(.25);assert.equal(p.state.index,0);p.tick(.25);p.tick(.25);assert.equal(p.state.index,0);p.tick(STORY_GAP);assert.equal(p.state.index,1);
});
function scoreFixture(options={}){
  const audio={readyState:4,currentTime:0,duration:18,paused:true,play(){this.paused=false;return Promise.resolve();},pause(){this.paused=true;},removeAttribute(){this.removed=true;},load(){},...options};
  const score=createStoryScore({duration:18,makeAudio:()=>audio});return{score,audio};
}
test('score stays quiet, fades at both ends, follows scene skips and pauses with narration',()=>{
  const {score:s,audio:a}=scoreFixture();s.start();s.sync({position:0});assert.equal(a.volume,0);assert.equal(a.playbackRate,1);
  s.sync({position:2});assert.equal(a.volume,.24);assert.equal(a.currentTime,2);assert.equal(a.paused,false);
  s.sync({position:10,paused:true});assert.equal(a.paused,true);assert.equal(a.currentTime,10);
  s.sync({position:10});assert.equal(a.paused,false);s.sync({position:17.4});assert.ok(a.volume>.1&&a.volume<.13);
  s.stop();assert.equal(a.paused,true);assert.equal(a.removed,true);
});
test('muting the score is independent and a blocked score does not stop the story',async()=>{
  const {score:s,audio:a}=scoreFixture({play(){return Promise.reject(Error('Autoplay blocked'));}});
  s.start();s.sync({position:2,muted:true});assert.equal(a.muted,true);assert.equal(a.paused,true);
  s.sync({position:2,muted:false});await Promise.resolve();await Promise.resolve();assert.equal(a.muted,false);assert.equal(a.paused,true);s.stop();
});

test('the final roar follows the last spoken word, pauses, and cleans up before completion',()=>{
  const media=[],done=[];
  const p=createStoryPlayback({chapters:[{id:'final',duration:1}],makeAudio(src){const a={src,readyState:4,currentTime:0,duration:src.endsWith(STORY_ENDING.audio)?STORY_ENDING.duration:1,paused:true,play(){this.paused=false;},pause(){this.paused=true;}};media.push(a);return a;},onComplete:r=>done.push(r)});
  p.start();p.tick(.25);assert.equal(media.length,1);const oldEnded=media[0].onended;media[0].onended();
  assert.equal(p.state.ending,true);assert.equal(media.length,2);assert.equal(media[0].paused,true);assert.match(media[1].src,/raptor-roar.mp3$/);assert.equal(media[1].playbackRate,1);assert.deepEqual(done,[]);
  oldEnded();assert.equal(media.length,2);p.pause();assert.equal(media[1].paused,true);p.tick(.25);assert.deepEqual(done,[]);
  p.toggleMute();assert.equal(media[1].muted,true);p.pause(false);assert.equal(media[1].paused,false);
  media[1].onended();p.tick(STORY_GAP);assert.deepEqual(done,['ended']);assert.equal(media[1].paused,true);
  p.start();assert.equal(p.state.ending,false);p.skip();assert.deepEqual(done,['ended','skip']);
});
test('an unavailable roar uses a bounded ending and skip prevents any late cue',async()=>{
  const media=[],done=[];const p=createStoryPlayback({chapters:[{id:'final',duration:1}],makeAudio(src){const a={src,readyState:4,currentTime:0,duration:1,pause(){},play(){return src.endsWith(STORY_ENDING.audio)?Promise.reject(Error('missing cue')):Promise.resolve();}};media.push(a);return a;},onComplete:r=>done.push(r)});
  p.start();media[0].onended();await Promise.resolve();await Promise.resolve();assert.equal(p.state.fallback,true);
  for(let i=0;i<10;i++)p.tick(.25);assert.deepEqual(done,['ended']);
  p.start();const stale=media.at(-1).onended;p.skip();stale();assert.equal(p.state.active,false);assert.deepEqual(done,['ended','skip']);
});
test('the music ducks for the final roar',()=>{
  const {score:s,audio:a}=scoreFixture();s.start();s.sync({position:12});const normal=a.volume;s.sync({position:12,ducked:true});assert.ok(a.volume<normal/2);s.stop();
});
