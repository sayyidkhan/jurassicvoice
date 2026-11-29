const d=Math.SQRT1_2,center={x:0,y:0};
export const SCREEN_DIRECTIONS={up:{x:0,y:1},down:{x:0,y:-1},left:{x:-1,y:0},right:{x:1,y:0},'up-left':{x:-d,y:d},'up-right':{x:d,y:d},'down-left':{x:-d,y:-d},'down-right':{x:d,y:-d}};
export function cameraRelativeInput(x,y,yaw=Math.PI/4){
  const length=Math.hypot(x,y),scale=length>1?1/length:1;
  return {x:(Math.cos(yaw)*x-Math.sin(yaw)*y)*scale,y:(-Math.sin(yaw)*x-Math.cos(yaw)*y)*scale};
}
export function joystickVector(dx,dy,radius=46){
  const length=Math.hypot(dx,dy);if(length<radius*.13)return{x:0,y:0};
  const strength=Math.min(1,(length/radius-.13)/.87);return{x:dx/length*strength,y:-dy/length*strength};
}
export function createInputState(){
  let preview=null,pressure=1,from=center,target=center,changedAt=0;
  const state={keys:new Set(),stick:{x:0,y:0},attackHeld:false,voiceAttackHeld:false,attackUntil:0,voice:null,voiceUntil:0,sprintToggle:false,voiceSprint:false};
  function sample(now){
    const t=Math.min(1,Math.max(0,(now-changedAt)/140));
    if(t===1||from===target)return target;
    const remaining=(1-t)**2;
    return {x:target.x+(from.x-target.x)*remaining,y:target.y+(from.y-target.y)*remaining};
  }
  function syncStick(now){
    if(state.voice&&now>=state.voiceUntil){state.voice=null;state.voiceSprint=false;pressure=1;}
    const partial=preview&&!preview.canceled&&now<preview.until&&preview.vector;
    const vector=partial||state.voice||center,strength=partial&&preview.creeping?0.4:pressure;
    const x=vector.x*strength,y=vector.y*strength;
    if(!x&&!y){from=target=center;return center;}
    // Retarget from the current position, not the previous destination. Sample
    // by elapsed time so frame rate and extra reads (e.g. dodge) don't affect it.
    if(x!==target.x||y!==target.y){from=sample(now);target={x,y};changedAt=now;}
    return sample(now);
  }
  state.wantsAttack=now=>state.voiceAttackHeld||state.attackHeld||state.keys.has('Space')||now<state.attackUntil;
  state.releaseVoice=()=>{state.manual();state.voiceAttackHeld=false;};
  state.clear=()=>{state.releaseVoice();state.keys.clear();state.stick={x:0,y:0};state.attackHeld=false;state.attackUntil=0;state.voiceUntil=0;state.sprintToggle=false;};
  state.manual=()=>{state.voice=null;state.voiceSprint=false;pressure=1;from=target=center;if(preview)preview.canceled=true;};
  // Preview only steering: no permanent lease, pace change or gameplay action
  // until speech is final. Revisions share one budget, even in continuous mode.
  state.previewSteer=(index,command,now)=>{
    if(!preview&&command)preview={index,until:now+600,canceled:false};
    if(preview?.index===index){preview.vector=command?.type==='move'?SCREEN_DIRECTIONS[command.direction]:command?.type==='stop'?center:null;preview.creeping=command?.pace==='creep';}
    syncStick(now);
  };
  state.finishPreview=index=>{
    const canceled=preview&&preview.index===index&&preview.canceled;
    preview=null;return !canceled;
  };
  state.setVoicePace=(pace,now)=>{
    pressure=pace==='creep'?0.4:1;state.voiceSprint=pace==='sprint';
    if(!state.voiceSprint)state.sprintToggle=false;
    syncStick(now);
  };
  state.steer=(command,now,seconds)=>{
    state.voice=SCREEN_DIRECTIONS[command.direction];
    state.voiceUntil=seconds===0?Infinity:now+seconds*1000;
    if(command.pace)state.setVoicePace(command.pace,now);else syncStick(now);
  };
  state.axes=now=>{
    let x=state.stick.x,y=state.stick.y;
    for(const key of state.keys){if(['KeyW','ArrowUp'].includes(key))y++;if(['KeyS','ArrowDown'].includes(key))y--;if(['KeyD','ArrowRight'].includes(key))x++;if(['KeyA','ArrowLeft'].includes(key))x--;}
    const voice=syncStick(now);x+=voice.x;y+=voice.y;
    const length=Math.hypot(x,y);return length>1?{x:x/length,y:y/length}:{x,y};
  };
  return state;
}
