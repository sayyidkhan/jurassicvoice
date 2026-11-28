export const MENU_ACTIONS=['start_game','watch_story','show_objectives','show_guide','close_menu','disable_voice'];
export const COMMAND_ACTIONS=['move','stop','attack','interact','roar','evolve','pause','resume','switch','sprint','walk','dodge',...MENU_ACTIONS];
export const VOICE_LESSON=[
  {key:'move:up',phrase:'Go forward',hint:'Move for a few seconds'},
  {key:'stop',phrase:'Stop',hint:'Halt immediately'},
  {key:'attack',phrase:'Attack',hint:'Bite a nearby target'},
];
export const voiceCommandKey=c=>c.type+(c.type==='move'?':'+c.direction:c.type==='switch'?':'+c.species:'');
export function voiceCommandPhrase(c){
  if(c.type==='move')return{up:'Go forward',down:'Go backward',left:'Go left',right:'Go right'}[c.direction]||'Move';
  if(c.type==='switch')return{raptor:'Raptor',trike:'Triceratops',rex:'T. rex'}[c.species]||'Switch';
  return{stop:'Stop',attack:'Attack',interact:'Eat / rescue',roar:'Roar',evolve:'Evolve',pause:'Pause',resume:'Resume',sprint:'Sprint',walk:'Walk',dodge:'Dodge',start_game:'Start game',disable_voice:'Stop listening'}[c.type]||'Menu command';
}
export function createVoicePractice(){
  const heard=new Set();
  return{reset(){heard.clear();},record(command){const key=voiceCommandKey(command);if(VOICE_LESSON.some(step=>step.key===key))heard.add(key);return key;},get completed(){return [...heard];},get next(){return VOICE_LESSON.find(step=>!heard.has(step.key));}};
}
export function voiceSuggestions({near,dna=0}={}){
  const contextual=near?.type==='food'?{key:'interact',phrase:'Eat'}:near?.type==='base'&&near.target.cageHp<=0?{key:'interact',phrase:'Rescue'}:dna>=3?{key:'evolve',phrase:'Evolve'}:{key:'attack',phrase:'Attack'};
  return[VOICE_LESSON[0],VOICE_LESSON[1],contextual];
}
export function handleTutorialCommand(command,{finish,disconnect,practice}){
  if(command.type==='start_game'){finish();return{accepted:true};}
  if(command.type==='disable_voice'){disconnect();return{accepted:true};}
  if(MENU_ACTIONS.includes(command.type))return{accepted:false,reason:'Say start game or select Start the hunt when ready.'};
  if(!COMMAND_ACTIONS.includes(command.type))return{accepted:false,reason:'Unknown command'};
  practice(command);return{accepted:true,practice:true,feedback:'Command recognized. The tutorial is paused; no gameplay action was performed.'};
}
export function parseMenuCommand(raw){
  const text=String(raw).toLowerCase().replace(/[.!?,]/g,'').trim().replace(/^please\s+/, '');
  const phrases={start_game:/^(start( the)?( game| campaign)?|play( the game)?|begin( the breakout)?|enter( the)? city)$/,watch_story:/^(watch|play|show|replay)( the)? (story|origin|intro|backstory)$/,show_objectives:/^(show|open|view)( my| the)? (mission|objectives|campaign objectives)$/,show_guide:/^(help|learn the hunt|(show|open)( the)? (controls|field guide|guide))$/,close_menu:/^(go back|back|close( the)?( menu| guide| objectives)?)$/,disable_voice:/^(disable voice|turn off( the)? (mic|microphone|voice)|stop listening|mute microphone)$/};
  for(const [type,pattern] of Object.entries(phrases))if(pattern.test(text))return{type};
  return null;
}
export function createMenuController({getState,actions}){
  return command=>{
    if(!MENU_ACTIONS.includes(command.type))return null;
    const s=getState(),reject=reason=>({accepted:false,reason});
    if(command.type==='disable_voice'){actions.disable_voice();return{accepted:true};}
    if(s.story||s.victory)return reject('Use the visible story or victory controls.');
    if(command.type==='close_menu'){
      if(!s.panel)return reject('No menu is open.');
    }else if(['start_game','watch_story'].includes(command.type)){
      if(!s.title||s.panel)return reject('Close the panel and return to the title menu first.');
      if(!s.ready)return reject('The city is still loading.');
    }else if(s.panel)return reject('Say go back to close the current panel first.');
    actions[command.type]();return{accepted:true};
  };
}
export function normalizeCommand(value){
  if(!value||typeof value!=='object'||Array.isArray(value)||!COMMAND_ACTIONS.includes(value.action))return null;
  if(Object.keys(value).some(k=>!['action','direction','species'].includes(k)))return null;
  if(value.action==='move'){
    const direction={north:'up',south:'down',east:'right',west:'left'}[value.direction];
    return direction?{type:'move',direction}:null;
  }
  if(value.action==='switch')return ['raptor','trike','rex'].includes(value.species)?{type:'switch',species:value.species}:null;
  return {type:value.action};
}

export function commandCalls(event){
  if(event?.type!=='response.done'||event.response?.status!=='completed')return [];
  return (event.response.output||[]).filter(item=>item.type==='function_call'&&item.name==='control_dinosaur'&&typeof item.call_id==='string').map(item=>{
    let command=null;try{command=normalizeCommand(JSON.parse(item.arguments));}catch{}
    return {callId:item.call_id,command};
  });
}
