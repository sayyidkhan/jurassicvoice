// The browser owns microphone capture and speech transcription. This adapter
// keeps late results, permission errors and recognition restarts out of gameplay.
export function createVoiceInput({SpeechRecognition,onTranscript,onState}) {
  let recognition=null,wanted=false,state='off';
  function report(next,error){state=next;onState(next,error);}
  function stop(){
    wanted=false;
    report('off');
    try{recognition?.abort();}catch{}
  }
  function start(){
    if(wanted)return;
    if(!SpeechRecognition){report('unsupported');return;}
    if(!recognition){
      recognition=new SpeechRecognition();
      recognition.continuous=true;
      recognition.interimResults=false;
      recognition.lang='en-US';
      recognition.onstart=()=>{
        if(!wanted){try{recognition.abort();}catch{}return;}
        report('listening');
      };
      recognition.onresult=event=>{
        if(!wanted||state!=='listening')return;
        for(let i=event.resultIndex;i<event.results.length;i++){
          if(event.results[i].isFinal)onTranscript(event.results[i][0].transcript);
        }
      };
      recognition.onerror=event=>{
        if(!wanted||event.error==='no-speech')return;
        wanted=false;
        report('error',event.error);
      };
      recognition.onend=()=>{
        if(!wanted)return;
        report('connecting');
        try{recognition.start();}catch{wanted=false;report('error','restart-failed');}
      };
    }
    wanted=true;
    report('connecting');
    try{recognition.start();}catch{wanted=false;report('error','start-failed');}
  }
  return {start,stop,toggle(){wanted?stop():start();},get state(){return state;}};
}
