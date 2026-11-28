export const COMMAND_ACTIONS=['move','stop','attack','interact','roar','evolve','pause','resume','switch','sprint','walk','dodge'];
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
