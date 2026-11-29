export function createGameAudio(){
  let context,master,enabled=true,lastStep=0;
  function unlock(){if(!enabled)return;try{context??=new (window.AudioContext||window.webkitAudioContext)();if(!master){master=context.createGain();master.gain.value=.17;master.connect(context.destination);}context.resume().catch(()=>{});}catch{}}
  function tone(frequency,end,duration,volume=.3,type='sine'){
    if(!enabled||!context||context.state!=='running')return;
    const now=context.currentTime,o=context.createOscillator(),g=context.createGain();o.type=type;o.frequency.setValueAtTime(frequency,now);o.frequency.exponentialRampToValueAtTime(Math.max(20,end),now+duration);
    g.gain.setValueAtTime(.001,now);g.gain.exponentialRampToValueAtTime(volume,now+.008);g.gain.exponentialRampToValueAtTime(.001,now+duration);o.connect(g);g.connect(master);o.start();o.stop(now+duration+.02);o.onended=()=>{o.disconnect();g.disconnect();};
  }
  function noise(duration,frequency,volume=.3){
    if(!enabled||!context||context.state!=='running')return;
    const buffer=context.createBuffer(1,Math.ceil(context.sampleRate*duration),context.sampleRate),data=buffer.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*(1-i/data.length);
    const source=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain();source.buffer=buffer;filter.type='lowpass';filter.frequency.value=frequency;gain.gain.value=volume;source.connect(filter);filter.connect(gain);gain.connect(master);source.start();source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();};
  }
  return {unlock,setEnabled(value){enabled=value;if(master)master.gain.value=value?.17:0;},play(type){
    if(type==='countdown')tone(390,350,.13,.44);
    if(type==='countdownStart')tone(530,720,.25,.48);
    if(type==='attack')noise(.13,1100,.28);
    if(['hit','impact'].includes(type)){tone(115,40,.16,.5);noise(.08,1700,.5);}
    if(type==='damage'){tone(72,35,.22,.4);noise(.12,700,.3);}
    if(type==='berserk'){tone(48,110,1.7,.65,'sawtooth');noise(1.5,240,.55);}
    if(type==='berserkEnd')tone(95,26,.65,.3);
    if(type==='roar'){tone(88,32,.85,.45,'sawtooth');noise(.7,380,.5);}
    if(type==='dodge')noise(.22,650,.27);
    if(type==='destroy'){noise(.5,800,.6);tone(70,22,.4,.5);}
    if(['pickup','evolve'].includes(type)){tone(440,880,.19,.18);setTimeout(()=>tone(660,1320,.24,.16),90);}
  },step(time,sprinting){if(time-lastStep>(sprinting?.18:.28)){lastStep=time;tone(95,42,.07,.12);}}};
}
