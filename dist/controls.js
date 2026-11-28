export const SCREEN_DIRECTIONS={up:{x:0,y:1},down:{x:0,y:-1},left:{x:-1,y:0},right:{x:1,y:0}};
export function cameraRelativeInput(x,y,yaw=Math.PI/4){
  const length=Math.hypot(x,y),scale=length>1?1/length:1;
  return {x:(Math.cos(yaw)*x-Math.sin(yaw)*y)*scale,y:(-Math.sin(yaw)*x-Math.cos(yaw)*y)*scale};
}
export function joystickVector(dx,dy,radius=46){
  const length=Math.hypot(dx,dy);if(length<radius*.13)return{x:0,y:0};
  const strength=Math.min(1,(length/radius-.13)/.87);return{x:dx/length*strength,y:-dy/length*strength};
}
export function createInputState(){
  const state={keys:new Set(),stick:{x:0,y:0},attackHeld:false,attackUntil:0,voice:null,voiceUntil:0,sprintToggle:false,voiceSprint:false};
  state.clear=()=>{state.keys.clear();state.stick={x:0,y:0};state.attackHeld=false;state.attackUntil=0;state.voice=null;state.voiceUntil=0;state.sprintToggle=false;state.voiceSprint=false;};
  state.manual=()=>{state.voice=null;state.voiceSprint=false;};
  state.axes=now=>{
    let x=state.stick.x,y=state.stick.y;
    for(const key of state.keys){if(['KeyW','ArrowUp'].includes(key))y++;if(['KeyS','ArrowDown'].includes(key))y--;if(['KeyD','ArrowRight'].includes(key))x++;if(['KeyA','ArrowLeft'].includes(key))x--;}
    if(state.voice&&now<state.voiceUntil){x+=state.voice.x;y+=state.voice.y;}else {state.voice=null;state.voiceSprint=false;}
    const length=Math.hypot(x,y);return length>1?{x:x/length,y:y/length}:{x,y};
  };
  return state;
}
