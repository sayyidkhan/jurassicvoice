export const MENU_ACTIONS=['start_game','watch_story','show_objectives','show_guide','close_menu','disable_voice'];
export const COMMAND_ACTIONS=['move','stop','attack','start_biting','stop_biting','interact','roar','evolve','pause','resume','switch','sprint','walk','creep','dodge',...MENU_ACTIONS];
export const COMPASS={north:'up',south:'down',east:'right',west:'left',northeast:'up-right',northwest:'up-left',southeast:'down-right',southwest:'down-left'};
export const directionLabel=dir=>dir.replace('up','forward').replace('down','backward').replace('-',' ');
const axisWords={up:'up',forward:'up',forwards:'up',down:'down',back:'down',backward:'down',backwards:'down',left:'left',right:'right',...COMPASS};
const word=Object.keys(axisWords).join('|');
const heading=new RegExp(`\\b(${word})\\b(?:[ -]+(${word})\\b)?`);
export function spokenDirection(text,exact=false){
  const match=heading.exec(text);
  if(!match||(exact&&match[0]!==text))return null;
  const a=axisWords[match[1]],b=axisWords[match[2]];
  if(['up','down'].includes(a)&&['left','right'].includes(b))return a+'-'+b;
  if(['left','right'].includes(a)&&['up','down'].includes(b))return b+'-'+a;
  return b&&exact?null:a;
}
export const VOICE_LESSON=[
  {key:'move:up',phrase:'Go forward',hint:'Move for a few seconds'},
  {key:'stop',phrase:'Stop',hint:'Halt immediately'},
  {key:'attack',phrase:'Attack',hint:'Bite a nearby target'},
];
export const voiceCommandKey=c=>c.type+(c.type==='move'?':'+c.direction:c.type==='switch'?':'+c.species:'');
// Deliberately narrower than final transcript parsing: never speculate from
// words embedded in another phrase (e.g. "stop listening" or "go back").
export function previewSteering(raw){
  const text=raw.trim().toLowerCase().replace(/[.!?]$/,'');
  if(/^(stop|halt|stay)$/.test(text))return {type:'stop'};
  if(text==='back'||text==='go back')return null;
  const direction=spokenDirection(text.replace(/^(go|move|run|walk|sprint|creep) /,''),true);
  if(!direction)return null;
  return text.startsWith('creep ')?{type:'move',direction,pace:'creep'}:{type:'move',direction};
}
export function voiceCommandPhrase(c){
  if(c.type==='move')return ({sprint:'Run',walk:'Walk',creep:'Creep'}[c.pace]||'Go')+' '+directionLabel(c.direction);
  if(c.type==='creep')return 'Creep';
  if(c.type==='start_biting')return 'Keep biting';
  if(c.type==='stop_biting')return 'Stop biting';
  if(c.type==='switch')return{raptor:'Raptor',trike:'Triceratops',rex:'T. rex'}[c.species]||'Switch';
  return{stop:'Stop',attack:'Attack',interact:'Eat / rescue',roar:'Roar',evolve:'Evolve',pause:'Pause',resume:'Resume',sprint:'Sprint',walk:'Walk',dodge:'Dodge',start_game:'Start game',disable_voice:'Stop listening'}[c.type]||'Menu command';
}
export function createVoicePractice(){
  const attempts=[];
  function complete(key,method){
    const step=VOICE_LESSON[attempts.length];
    if(!step||key!==step.key)return false;
    attempts.push(method);return true;
  }
  return {
    reset(){attempts.length=0;},
    record(command){return complete(voiceCommandKey(command),'voice');},
    tryCard(key){return complete(key,'click');},
    method(key){return attempts[VOICE_LESSON.findIndex(item=>item.key===key)];},
    get completed(){return VOICE_LESSON.slice(0,attempts.length).map(item=>item.key);},
    get next(){return VOICE_LESSON[attempts.length];},
  };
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
export function createMenuController({getState,actions,activate=(action)=>action()}){
  return command=>{
    if(!MENU_ACTIONS.includes(command.type))return null;
    const s=getState(),reject=reason=>({accepted:false,reason});
    if(command.type==='disable_voice'){activate(actions.disable_voice,command);return{accepted:true};}
    if(s.story||s.victory)return reject('Use the visible story or victory controls.');
    if(command.type==='close_menu'){
      if(!s.panel)return reject('No menu is open.');
    }else if(['start_game','watch_story'].includes(command.type)){
      if(!s.title||s.panel)return reject('Close the panel and return to the title menu first.');
      if(!s.ready)return reject('The city is still loading.');
    }else if(s.panel)return reject('Say go back to close the current panel first.');
    activate(actions[command.type],command);return{accepted:true};
  };
}
export function normalizeCommand(value){
  if(!value||typeof value!=='object'||Array.isArray(value)||!COMMAND_ACTIONS.includes(value.action))return null;
  if(Object.keys(value).some(k=>!['action','direction','species','pace'].includes(k)))return null;
  if('pace' in value&&(value.action!=='move'||!['walk','sprint','creep'].includes(value.pace)))return null;
  if(value.action==='move'){
    if(typeof value.direction!=='string'||!Object.hasOwn(COMPASS,value.direction))return null;
    const command={type:'move',direction:COMPASS[value.direction]};
    if(value.pace)command.pace=value.pace;
    return command;
  }
  if(value.action==='switch')return ['raptor','trike','rex'].includes(value.species)?{type:'switch',species:value.species}:null;
  return {type:value.action};
}

export function commandCalls(event){
  // A finished tool item can arrive before the response envelope. The transport
  // deduplicates both forms by call_id; never act on streamed argument fragments.
  let items;
  if(event?.type==='response.output_item.done'&&event.item?.status==='completed')items=[event.item];
  else if(event?.type==='response.done'&&event.response?.status==='completed')items=event.response.output;
  if(!Array.isArray(items))return [];
  return items.filter(item=>item?.type==='function_call'&&(!item.status||item.status==='completed')&&item.name==='control_dinosaur'&&typeof item.call_id==='string').map(item=>{
    let command=null;try{command=normalizeCommand(JSON.parse(item.arguments));}catch{}
    return {callId:item.call_id,command};
  });
}
