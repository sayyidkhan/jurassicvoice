import {STORY_CHAPTERS,STORY_GAP,STORY_ENDING,STORY_DURATION,storyShotAt} from './story-data.js';

// Owns audio and chapter timing; no game simulation advances during the prologue.
export function createStoryPlayback({chapters=STORY_CHAPTERS,ending=STORY_ENDING,makeAudio=src=>new Audio(src),onChange=()=>{},onProgress=()=>{},onComplete=()=>{}}={}){
  let active=false,paused=false,muted=false,index=0,media=null,elapsed=0,waiting=0,gap=-1,fallback=false,generation=0,inEnding=false;
  function dispose(){generation++;if(media){media.onended=media.onerror=null;media.pause();media.removeAttribute?.('src');media.load?.();media=null;}}
  function useCaptions(token){if(!active||token!==generation)return;media?.pause();fallback=true;elapsed=Math.max(elapsed,media?.currentTime||0);onChange(snapshot());}
  function play(){const token=generation;try{Promise.resolve(media.play()).catch(()=>{if(!paused)useCaptions(token);});}catch{useCaptions(token);}}
  function snapshot(){return{active,paused,muted,index,chapter:chapters[index],fallback,ending:inEnding,elapsed};}
  function completeMedia(){
    onProgress(index,1);
    if(index===chapters.length-1&&ending&&!inEnding){inEnding=true;load(ending.audio);}
    else gap=STORY_GAP;
  }
  function load(file){
    dispose();elapsed=waiting=0;gap=-1;fallback=false;
    media=makeAudio('assets/story/'+file);media.muted=muted;media.volume=inEnding?.9:.82;media.preload='auto';media.playbackRate=1;media.preservesPitch=true;
    const token=generation;
    media.onended=()=>{if(active&&token===generation)completeMedia();};
    media.onerror=()=>useCaptions(token);
    onChange(snapshot());if(!paused)play();
  }
  function show(){inEnding=false;load(chapters[index].id+'.mp3');}
  function finish(reason){if(!active)return;active=false;dispose();onComplete(reason);}
  function next(){if(!active)return;if(index<chapters.length-1){index++;show();}else finish('ended');}
  return{
    get state(){return snapshot();},
    start({silent=false}={}){active=true;paused=false;muted=silent;index=0;show();},
    next,skip(){finish('skip');},exit(){finish('exit');},
    toggleMute(){muted=!muted;if(media)media.muted=muted;onChange(snapshot());},
    pause(value=true){if(!active||paused===value)return;paused=value;if(value)media?.pause();else if(!fallback&&gap<0)play();onChange(snapshot());},
    tick(dt){
      if(!active||paused)return;dt=Math.min(Math.max(dt,0),.25);
      if(gap>=0){gap-=dt;if(gap<=0)next();return;}
      const expected=inEnding?ending.duration:chapters[index].duration;
      if(fallback){elapsed+=dt;if(elapsed>=expected){completeMedia();return;}}
      else if(media.readyState<2){waiting+=dt;if(waiting>=5)useCaptions(generation);}
      else {waiting=0;elapsed=media.currentTime||0;}
      const duration=!fallback&&Number.isFinite(media?.duration)&&media.duration>0?media.duration:expected;
      onProgress(index,inEnding?1:Math.min(1,elapsed/duration));
    },
  };
}

// A quiet score follows the narration clock, including chapter skips and pauses.
export function createStoryScore({makeAudio,duration=STORY_DURATION}={}){
  let media=null,requested=false,generation=0;
  function stop(){generation++;if(media){media.pause();media.removeAttribute?.('src');media.load?.();media.remove?.();media=null;}requested=false;}
  return{
    start(){stop();media=makeAudio();media.preload='auto';media.playbackRate=1;media.volume=0;},
    sync({position=0,paused=false,muted=false,ducked=false}){
      if(!media)return;
      media.muted=muted;
      const fadeIn=Math.min(1,position/.8),fadeOut=Math.min(1,Math.max(0,duration-position)/1.2);
      media.volume=.24*(ducked?.35:1)*Math.max(0,fadeIn)*fadeOut;
      if(media.readyState>=1&&Math.abs((media.currentTime||0)-position)>.35){
        try{media.currentTime=Math.max(0,Math.min(position,(media.duration||duration)-.01));}catch{}
      }
      if(paused||muted){media.pause();requested=false;return;}
      if(!requested){requested=true;const token=generation;try{Promise.resolve(media.play()).catch(()=>{if(token===generation)media?.pause();});}catch{media.pause();}}
    },
    stop,
  };
}

export function createPrologue({onComplete,getMuted=()=>false}){
  const $=selector=>document.querySelector(selector),dialog=$('#storyDialog');let previousIndex=-1,enterCityAfter=false,lastProgress=0,musicMuted=false;
  const frames=[$('#storyFrameA'),$('#storyFrameB')],allShots=STORY_CHAPTERS.flatMap(c=>c.shots);
  let currentFrame=0,currentShot='',failedShot='',hasFrame=false,blend=false;
  const reduced=()=>document.body.classList.contains('reduced-motion')||matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Warm every distinct image without coupling the narration to network timing.
  const preloads=allShots.map(shot=>{const image=new Image();image.src='assets/story/'+shot.image;return image;});
  const score=createStoryScore({makeAudio(){const audio=document.createElement('audio');audio.id='storyScore';audio.hidden=true;audio.src='assets/story/darkness-is-coming.mp3';dialog.appendChild(audio);return audio;}});
  function syncScore(state){
    const offset=STORY_CHAPTERS.slice(0,state.index).reduce((sum,c)=>sum+c.duration+STORY_GAP,0);
    score.sync({position:offset+lastProgress*state.chapter.duration+(state.ending?state.elapsed:0),paused:state.paused,muted:musicMuted,ducked:state.ending});
    $('#storyMusic').textContent=musicMuted?'MUSIC OFF':'MUSIC ON';$('#storyMusic').setAttribute('aria-pressed',String(!musicMuted));
  }
  function syncMotion(state){
    for(const [i,frame]of frames.entries()){
      const video=frame.querySelector('video');video.playbackRate=1;
      if(!state.active||state.paused||reduced()||i!==currentFrame){video.pause();if(reduced())video.style.opacity=0;}
      else if(video.src){video.style.opacity=video.readyState>=2?1:0;video.play().catch(()=>{});}
    }
  }
  function paintShot(chapter,chapterProgress,instant=false){
    const {shot,progress}=storyShotAt(chapter,chapterProgress);
    if(currentShot!==shot.id){
      currentShot=shot.id;failedShot='';currentFrame=1-currentFrame;blend=hasFrame&&!instant&&!reduced();hasFrame=true;
      const frame=frames[currentFrame],poster=frame.querySelector('img'),video=frame.querySelector('video');
      poster.onload=()=>{if(currentShot===shot.id){$('#storyImageStatus').hidden=true;paintShot(chapter,chapterProgress,instant);}};
      poster.onerror=()=>{if(currentShot===shot.id){failedShot=shot.id;$('#storyImageStatus').hidden=false;}};
      poster.src='assets/story/'+shot.image;poster.alt=shot.name;frame.dataset.shot=shot.id;
      video.pause();video.style.opacity=0;video.onloadeddata=()=>{if(currentShot===shot.id){syncMotion(playback.state);paintShot(chapter,lastProgress,playback.state.paused);}};
      video.onerror=()=>{video.style.opacity=0;};
      if(!reduced()){video.src='assets/story/'+shot.video;video.load();}else{video.removeAttribute('src');video.load();}
      frame.style.setProperty('--focus',shot.focus);frame.style.setProperty('--mobile-focus',shot.mobileFocus);
      dialog.dataset.effect=shot.effect;dialog.dataset.shot=shot.id;
      $('#storyShotName').textContent=shot.name;$('#storyShotCounter').textContent=String(allShots.indexOf(shot)+1).padStart(2,'0')+' / 08';
      $('#storySubtitle').textContent=shot.caption;
      $('#storyGif').href='assets/story/'+shot.animation;$('#storyGif').download=shot.id+'.gif';
      syncMotion(playback.state);
    }
    $('#storySubtitle').textContent=playback.state.ending?STORY_ENDING.caption:shot.caption;
    if(instant)blend=false;
    const active=frames[currentFrame],old=frames[1-currentFrame],poster=active.querySelector('img');
    const ready=poster.complete&&poster.naturalWidth>0||active.querySelector('video').readyState>=2;
    const alpha=ready?(blend&&!instant&&!playback.state.paused?Math.min(1,progress/.12):1):0;
    active.style.opacity=alpha;old.style.opacity=hasFrame?1-alpha:0;
    active.setAttribute('aria-hidden',String(alpha<.5));old.setAttribute('aria-hidden',String(alpha>=.5));
    $('#storyAtmosphere').style.setProperty('--scene-progress',progress);
  }
  const playback=createStoryPlayback({
    makeAudio(src){const audio=document.createElement('audio');audio.id='storyNarration';audio.src=src;$('#storyMedia').replaceChildren(audio);return audio;},
    onChange(state){
      if(previousIndex!==state.index){
        previousIndex=state.index;lastProgress=0;const c=state.chapter;
        $('#storyLabel').textContent=c.label;$('#storyTitle').textContent=c.title;$('#storyAnnotation').textContent=c.annotation;
        dialog.dataset.chapter=c.id;paintShot(c,0,state.paused);
        $('#storyNext').textContent=state.index===STORY_CHAPTERS.length-1?(enterCityAfter?'ENTER THE CITY ↗':'RETURN TO TITLE ↗'):'NEXT CHAPTER →';
        for(const [i,bar]of [...document.querySelectorAll('.story-progress i')].entries())bar.style.setProperty('--progress',i<state.index?'100%':'0%');
      }
      $('#storyPause').textContent=state.paused?'PLAY':'PAUSE';$('#storyPause').setAttribute('aria-label',state.paused?'Play story':'Pause story');
      $('#storyMute').textContent=state.muted?'NARRATION OFF':'NARRATION ON';$('#storyMute').setAttribute('aria-pressed',String(!state.muted));
      $('#storyAudioStatus').textContent=state.fallback?'AUDIO UNAVAILABLE · CAPTIONS ON':state.ending?'RAPTOR ZERO · BREAK CONTAINMENT':'ELEVENLABS · GEORGE · AI NARRATION';
      if(state.ending)$('#storySubtitle').textContent=STORY_ENDING.caption;
      dialog.classList.toggle('story-paused',state.paused);syncMotion(state);syncScore(state);if(state.paused)paintShot(state.chapter,lastProgress,true);
    },
    onProgress(index,value){lastProgress=value;document.querySelectorAll('.story-progress i')[index].style.setProperty('--progress',value*100+'%');paintShot(STORY_CHAPTERS[index],value);syncScore(playback.state);},
    onComplete(reason){score.stop();for(const frame of frames){const v=frame.querySelector('video');v.onloadeddata=v.onerror=null;v.pause();v.removeAttribute('src');v.load();}dialog.close();document.body.classList.remove('story-open');onComplete(reason);},
  });
  $('#storyNext').onclick=()=>playback.next();$('#storySkip').onclick=()=>playback.skip();$('#storyMute').onclick=()=>playback.toggleMute();$('#storyPause').onclick=()=>playback.pause(!playback.state.paused);
  $('#storyExit').onclick=()=>playback.exit();$('#storyMusic').onclick=()=>{musicMuted=!musicMuted;syncScore(playback.state);};
  dialog.addEventListener('cancel',event=>{event.preventDefault();playback.skip();});
  dialog.addEventListener('keydown',event=>{if(event.code==='Space'&&event.target===dialog){event.preventDefault();playback.pause(!playback.state.paused);}});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)playback.pause();});
  addEventListener('pagehide',()=>playback.exit());
  return{
    get active(){return playback.state.active;},
    start({enterCity=false}={}){previousIndex=-1;currentShot='';hasFrame=false;for(const frame of frames)frame.style.opacity=0;enterCityAfter=enterCity;document.body.classList.add('story-open');dialog.showModal();musicMuted=getMuted();score.start();playback.start({silent:getMuted()});$('#storySkip').focus();},
    tick(dt){playback.tick(dt);},
  };
}
