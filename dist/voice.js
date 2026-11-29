// Each recognition cycle owns its callbacks and result indices. Events from a
// mic that was stopped (even if another has since started) are harmless.
export function createVoiceInput({SpeechRecognition,onTranscript,onInterim=()=>{},onState}) {
  let active=null,state='off',wanted=false,inputMuted=false;
  function report(next,error){state=next;onState(next,error);}
  function releaseMic(){
    const previous=active;active=null;
    try{previous?.abort();}catch{}
  }
  function stop(){
    wanted=false;releaseMic();
    report('off');
  }
  function setInputMuted(muted){
    if(inputMuted===muted)return;
    inputMuted=muted;
    if(muted)releaseMic();
    else if(wanted)connect(true);
  }
  function connect(restarting){
    report('connecting');
    try{
      const mic=new SpeechRecognition();active=mic;
      let finals=0,previewIndex=-1,previewText='';
      mic.continuous=true;mic.interimResults=true;mic.lang='en-US';
      mic.onstart=()=>{if(active===mic)report('listening');};
      mic.onresult=event=>{
        if(active!==mic||state!=='listening')return;
        // Final results form an immutable prefix. Preview just the first
        // unfinished slot so later words never overtake earlier commands.
        const results=event.results;
        while(finals<results.length&&results[finals].isFinal){
          const index=finals++;previewIndex=-1;
          onTranscript(results[index][0].transcript,index);
          if(active!==mic)return;
        }
        const text=results[finals]?.[0]?.transcript.trim()||'';
        if(text&&(finals!==previewIndex||text!==previewText)){
          previewIndex=finals;previewText=text;onInterim(text,finals);
        }else if(!text&&previewIndex!==-1){
          onInterim('',previewIndex);previewIndex=-1;
        }
      };
      mic.onerror=event=>{
        if(active!==mic||event.error==='no-speech')return;
        wanted=false;releaseMic();report('error',event.error);
      };
      mic.onend=()=>{if(active===mic){active=null;connect(true);}};
      mic.start();
    }catch{wanted=false;releaseMic();report('error',restarting?'restart-failed':'start-failed');}
  }
  function start(){
    if(wanted)return;
    if(!SpeechRecognition){report('unsupported');return;}
    wanted=true;if(!inputMuted)connect(false);
  }
  return {start,stop,setInputMuted,toggle(){wanted?stop():start();},get state(){return state;}};
}
