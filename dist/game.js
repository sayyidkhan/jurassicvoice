import {createMenuController,handleTutorialCommand,createVoicePractice,voiceCommandKey,voiceCommandPhrase,voiceSuggestions} from './commands.js';
import {RAGE,biteMultiplier,SIZE,SPECIES,createGame,update,action,parseCommand,maxHealth,nearestInteract,distance,lineOfSight,continueEndless} from './core.js';
import {createVoiceInput} from './voice.js';
import {createRealtimeInput} from './realtime.js';
import {createCityRenderer} from './renderer3d.js';
import {cameraRelativeInput,joystickVector,createInputState,SCREEN_DIRECTIONS} from './controls.js';
import {createGameAudio} from './audio.js';
import {createPrologue} from './story.js';
import {CAMPAIGN_STAGES,campaignStage,campaignProgress,campaignChecklist,campaignObjective,siteUnlocked} from './campaign.js';
const $=s=>document.querySelector(s),canvas=$('#world'),input=createInputState(),audio=createGameAudio();
// Read previous saves once under the new product name, preserving earned unlocks.
try{for(const suffix of ['settings','best','origin-v2','origin-v3','campaign-cleared']){const key='jurassic-whisperer-'+suffix,old=localStorage.getItem('jurassic-voice-'+suffix);if(localStorage.getItem(key)===null&&old!==null)localStorage.setItem(key,old);}}catch{}
const defaults={sensitivity:1,sprintMode:'hold',sound:true,reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches,hudDetail:'full',voiceDuration:3};
let settings={...defaults};try{const saved=JSON.parse(localStorage.getItem('jurassic-whisperer-settings')||'{}');settings={sensitivity:Math.min(2,Math.max(.35,Number(saved.sensitivity)||1)),sprintMode:saved.sprintMode==='toggle'?'toggle':'hold',sound:typeof saved.sound==='boolean'?saved.sound:true,reducedMotion:typeof saved.reducedMotion==='boolean'?saved.reducedMotion:defaults.reducedMotion,hudDetail:saved.hudDetail==='minimal'?'minimal':'full',voiceDuration:[2,3,5].includes(saved.voiceDuration)?saved.voiceDuration:3};}catch{}
let g=createGame(9),started=false,paused=false,ended=false,last=performance.now(),lastUI=0,toastUntil=0,hitUntil=0,combatUntil=0,best=0,manualWaypoint=null,lookPointer=null,stickPointer=null,lastInput={x:0,y:0};
const voicePractice=createVoicePractice();let lastVoiceMatch=null;
let panelReturnPaused=false,resumeAfterVoiceConnect=false,voiceEngine='realtime';
try{best=Number(localStorage.getItem('jurassic-whisperer-best'))||0;}catch{}
const cityView=createCityRenderer(canvas);
const compassLabels=['N','NE','E','SE','S','SW','W','NW'];
$('#compassTape').innerHTML=Array.from({length:25},(_,i)=>`<span>${compassLabels[i%8]}</span>`).join('');
function saveSettings(){try{localStorage.setItem('jurassic-whisperer-settings',JSON.stringify(settings));}catch{}applySettings();}
function applySettings(){document.body.classList.toggle('reduced-motion',settings.reducedMotion);document.body.classList.toggle('minimal-hud',settings.hudDetail==='minimal');audio.setEnabled(settings.sound);}
for(const [selector,key,event]of [['#sensitivity','sensitivity','input'],['#sprintMode','sprintMode','change'],['#soundEnabled','sound','change'],['#reducedMotion','reducedMotion','change'],['#hudDetail','hudDetail','change'],['#voiceDuration','voiceDuration','change']]){
  const control=$(selector);if(control.type==='checkbox')control.checked=settings[key];else control.value=settings[key];
  control.addEventListener(event,()=>{settings[key]=control.type==='checkbox'?control.checked:['sensitivity','voiceDuration'].includes(key)?Number(control.value):control.value;saveSettings();});
}
applySettings();
function clearInput(){input.clear();lastInput={x:0,y:0};lookPointer=null;stickPointer=null;$('#joystickKnob').style.transform='';$('#joystick').classList.remove('joystick-active');}
function running(){return started&&!paused&&!g.dead&&!g.won&&!$('#voiceTutorial').open;}
function showToast(message){$('#toast span').textContent=message;$('#toast').classList.add('visible');toastUntil=performance.now()+3500;}
function setPaused(value,menu=true){
  if(!started||g.dead||g.won||(!value&&$('#voiceTutorial').open))return;
  paused=value;clearInput();document.body.classList.toggle('paused',paused);$('#pause').textContent=paused?'▶':'Ⅱ';$('#pause').setAttribute('aria-label',paused?'Resume game':'Pause game');
  if(paused&&menu&&!$('#voiceTutorial').open&&!$('#helpDialog').open&&!$('#mapDialog').open&&!$('#campaignDialog').open&&!$('#pauseDialog').open)$('#pauseDialog').showModal();
  if(!paused){if($('#pauseDialog').open)$('#pauseDialog').close();canvas.focus({preventScroll:true});}
}
function openPanel(id){
  const panel=$(id);if(panel.open)return;
  panelReturnPaused=paused;if(started&&!g.dead)setPaused(true,false);
  if($('#pauseDialog').open)$('#pauseDialog').close();
  if(id==='#mapDialog')drawMap($('#largeMap'),true);
  panel.showModal();
}
for(const id of ['#helpDialog','#mapDialog','#campaignDialog','#voiceTutorial'])$(id).addEventListener('close',()=>{if(started&&!g.dead)setPaused(panelReturnPaused);});
$('#pauseDialog').addEventListener('cancel',event=>{event.preventDefault();setPaused(false);});
$('#resume').onclick=()=>{audio.unlock();setPaused(false);};$('#pause').onclick=()=>setPaused(!paused);
$('#help').onclick=$('#introGuide').onclick=$('#pauseGuide').onclick=()=>openPanel('#helpDialog');
$('#closeHelp').onclick=()=>$('#helpDialog').close();$('#closeMap').onclick=()=>$('#mapDialog').close();
$('#campaignTracker').onclick=$('#introMission').onclick=$('#pauseMission').onclick=()=>{renderCampaign();openPanel('#campaignDialog');};
$('#closeCampaign').onclick=()=>$('#campaignDialog').close();
$('#trackCampaign').onclick=()=>{manualWaypoint=null;$('#campaignDialog').close();};
$('#mapButton').onclick=$('#radarButton').onclick=()=>openPanel('#mapDialog');
$('#clearWaypoint').onclick=()=>{manualWaypoint=null;showToast('Tracking your survival objective.');drawMap($('#largeMap'),true);};
$('#largeMap').addEventListener('click',event=>{
  const rect=event.currentTarget.getBoundingClientRect(),x=(event.clientX-rect.left)/rect.width*900,y=(event.clientY-rect.top)/rect.height*750;
  const pad=35,side=680,left=110,top=35;
  if(x<left||x>left+side||y<top||y>top+side)return;
  manualWaypoint={x:(x-left)/side*SIZE,y:(y-top)/side*SIZE};showToast('Waypoint placed.');$('#mapDialog').close();
});
function openVoiceTutorial(beforeRun=false){
  voicePractice.reset();lastVoiceMatch=null;renderVoicePractice();
  $('#tutorialDuration').textContent=settings.voiceDuration;
  $('#tutorialStart b').textContent=beforeRun?'START THE HUNT':'RESUME THE HUNT';
  $('#tutorialFeedback').textContent='You can skip practice and start whenever you’re ready.';
  openPanel('#voiceTutorial');
}
function finishVoiceTutorial(){panelReturnPaused=false;clearInput();$('#voiceTutorial').close();}
$('#tutorialStart').onclick=finishVoiceTutorial;
$('#tutorialKeyboard').onclick=()=>{voice.stop();finishVoiceTutorial();};
$('#pauseTutorial').onclick=()=>openVoiceTutorial();
$('#voiceTutorial').addEventListener('cancel',event=>{event.preventDefault();$('#tutorialStart').focus();});
function start(mode='campaign',{keepVoice=false}={}){
  audio.unlock();if(!keepVoice)voice.stop();clearInput();g=createGame(Date.now()%10000,{mode});started=true;paused=false;ended=false;manualWaypoint=null;cityView.resetCamera();$('#cameraMode span').textContent='STREET';
  for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
  $('#overlay').style.display='none';document.body.classList.remove('intro-open','paused');$('#pause').textContent='Ⅱ';$('#pause').setAttribute('aria-label','Pause game');canvas.focus({preventScroll:true});
  renderUI(performance.now());openVoiceTutorial(true);
}
let storySeen=false,beginAfterStory=false,resumeVoiceAfterStory=false;
try{storySeen=localStorage.getItem('jurassic-whisperer-origin-v4')==='seen';}catch{}
const prologue=createPrologue({getMuted:()=>!settings.sound,onComplete(reason){
  if(reason!=='exit'){storySeen=true;try{localStorage.setItem('jurassic-whisperer-origin-v4','seen');}catch{}}
  const reconnect=resumeVoiceAfterStory&&!document.hidden;resumeVoiceAfterStory=false;
  if(beginAfterStory&&reason!=='exit')start();else $('#start').focus({preventScroll:true});
  if(reconnect)voice.start();
}});
function showStory(enterCity=false){resumeVoiceAfterStory=voice.state==='listening';voice.stop();beginAfterStory=enterCity;prologue.start({enterCity});}
function beginRun(){audio.unlock();if(storySeen||ended)start('campaign',{keepVoice:true});else showStory(true);}
$('#start').onclick=beginRun;
try{$('#endlessStart').hidden=localStorage.getItem('jurassic-whisperer-campaign-cleared')!=='yes';}catch{}
$('#endlessStart').onclick=()=>start('endless');
$('#campaignReplay').onclick=()=>start();
$('#endlessContinue').onclick=()=>{if(!continueEndless(g))return;ended=false;paused=false;clearInput();$('#victoryDialog').close();document.body.classList.remove('paused');canvas.focus();showToast('ENDLESS RAMPAGE · Keep your pack, upgrades and score.');renderUI(performance.now());};
$('#victoryDialog').addEventListener('cancel',event=>event.preventDefault());
$('#watchStory').onclick=()=>showStory();
if(storySeen){$('#start b').textContent='ENTER THE CITY';$('#start small').textContent='Begin a new survival run';}
function death(){
  voice.stop();clearInput();ended=true;best=Math.max(best,g.score);try{localStorage.setItem('jurassic-whisperer-best',String(best));}catch{}
  document.body.classList.remove('paused');document.body.classList.add('intro-open');$('#overlay').style.display='flex';$('.chapter-label').innerHTML='<i></i> THE HUNT IS OVER';
  $('h1').innerHTML='EXTINCT<br><em>FOR NOW</em><span class="title-dot">.</span>';$('.intro-tagline').textContent=`${Math.floor(g.time/60)}m ${Math.floor(g.time%60)}s survived. ${g.score.toLocaleString()} chaos points.`;
  $('.intro-description').textContent=`${g.mode==='campaign'?campaignProgress(g)+'% campaign complete · ':''}${g.rescued} dinosaurs freed · Best ${best.toLocaleString()}`;$('#start b').textContent='HUNT AGAIN';$('#start small').textContent='New run. Same wild instinct.';$('.specimen').style.display='none';$('#start').focus();
}
function movement(now=performance.now()){const axes=input.axes(now);return cameraRelativeInput(axes.x,axes.y,cityView.getYaw());}
function perform(type,arg){
  if(!started||g.dead||g.won)return false;
  if(type==='pause'||type==='resume'){if(type==='resume'&&($('#voiceTutorial').open||$('#helpDialog').open||$('#mapDialog').open||$('#campaignDialog').open))return false;setPaused(type==='pause');return true;}
  if(paused)return false;
  if(type==='sprint'){input.voiceSprint=true;showToast('Sprint enabled · Say “walk” to slow down.');return true;}
  if(type==='walk'){input.voiceSprint=false;input.sprintToggle=false;return true;}
  const success=action(g,type,type==='dodge'?movement():arg);
  if(type==='dodge'&&!success)showToast(g.player.stamina<24?'Dodge needs 24 stamina.':'Dodge is recovering.');
  return success;
}
function queueAttack(){if(!running())return;input.attackUntil=performance.now()+180;}
$('#attackButton').onclick=queueAttack;$('#dodgeButton').onclick=$('#touchDodge').onclick=()=>perform('dodge');$('#roarButton').onclick=()=>perform('roar');$('#evolve').onclick=()=>perform('evolve');
for(const button of document.querySelectorAll('[data-dino]'))button.onclick=()=>perform('switch',button.dataset.dino);
function toggleCamera(){const mode=cityView.toggleCamera();$('#cameraMode span').textContent=mode;showToast(`${mode==='STREET'?'Street':'Wide'} camera · Right-drag to look`);}
$('#cameraMode').onclick=toggleCamera;
$('#touchSprint').onclick=()=>{if(running()){input.manual();input.sprintToggle=!input.sprintToggle;}};
$('#touchInteract').onclick=()=>perform('interact');
function stopMovement(){clearInput();g.player.dodgeTime=0;g.player.moving=false;showToast('Movement stopped.');}
$('#stopVoice').onclick=stopMovement;
const moveKeys=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'];
addEventListener('keydown',event=>{
  if(document.querySelector('dialog[open]')||event.target.closest?.('input,select,textarea'))return;
  if(['Enter','Space'].includes(event.code)&&event.target.closest?.('button,a'))return;
  if(event.code==='Escape'){event.preventDefault();setPaused(!paused);return;}
  if(event.key==='?'){openPanel('#helpDialog');return;}
  if(event.code==='KeyV'&&!event.repeat){toggleVoice();return;}
  if(!started||g.dead){if(event.code==='Enter'&&!$('#start').disabled){event.preventDefault();beginRun();}return;}
  if(['Space',...moveKeys].includes(event.code))event.preventDefault();
  if(!running())return;
  audio.unlock();input.keys.add(event.code);
  if(moveKeys.includes(event.code))input.manual();
  if(event.repeat)return;
  if(event.code==='Space')queueAttack();
  if(event.code==='ShiftLeft'||event.code==='ShiftRight'){if(settings.sprintMode==='toggle')input.sprintToggle=!input.sprintToggle;}
  if(event.code==='KeyE')perform('interact');if(event.code==='KeyR')perform('roar');if(event.code==='KeyQ')perform('evolve');if(event.code==='KeyF')perform('dodge');
  if(event.code==='KeyC')toggleCamera();if(event.code==='KeyM')openPanel('#mapDialog');if(event.code==='KeyX')stopMovement();
  if(['Digit1','Digit2','Digit3'].includes(event.code))perform('switch',['raptor','trike','rex'][Number(event.code.slice(-1))-1]);
});
addEventListener('keyup',event=>input.keys.delete(event.code));
addEventListener('blur',()=>{clearInput();if(running())setPaused(true);});
document.addEventListener('visibilitychange',()=>{if(document.hidden){resumeVoiceAfterStory=false;voice.stop();clearInput();if(running())setPaused(true);}});
canvas.addEventListener('contextmenu',event=>event.preventDefault());
canvas.addEventListener('pointerdown',event=>{
  if(!running())return;event.preventDefault();audio.unlock();canvas.focus({preventScroll:true});canvas.setPointerCapture(event.pointerId);
  if(event.button===2||event.pointerType==='touch'){lookPointer={id:event.pointerId,x:event.clientX,y:event.clientY};}
  else if(event.button===0){input.attackHeld=true;queueAttack();}
});
canvas.addEventListener('pointermove',event=>{
  if(!running()||lookPointer?.id!==event.pointerId)return;
  cityView.rotate((event.clientX-lookPointer.x)*settings.sensitivity,(event.clientY-lookPointer.y)*settings.sensitivity);lookPointer.x=event.clientX;lookPointer.y=event.clientY;
});
canvas.addEventListener('pointerup',event=>{if(event.button===0)input.attackHeld=false;if(lookPointer?.id===event.pointerId&&(event.button===2||event.pointerType==='touch'))lookPointer=null;});
for(const event of ['pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>{input.attackHeld=false;lookPointer=null;});
canvas.addEventListener('wheel',event=>{if(!running())return;event.preventDefault();cityView.zoom(event.deltaY);},{passive:false});
const stick=$('#joystick');
function moveStick(event){
  if(stickPointer?.id!==event.pointerId)return;const dx=event.clientX-stickPointer.x,dy=event.clientY-stickPointer.y;
  input.stick=joystickVector(dx,dy);input.manual();const factor=Math.min(1,46/(Math.hypot(dx,dy)||1));$('#joystickKnob').style.transform=`translate(${dx*factor}px,${dy*factor}px)`;
}
stick.addEventListener('pointerdown',event=>{if(!running())return;event.preventDefault();stick.setPointerCapture(event.pointerId);const rect=stick.getBoundingClientRect();stickPointer={id:event.pointerId,x:rect.left+rect.width/2,y:rect.top+rect.height/2};stick.classList.add('joystick-active');moveStick(event);});
stick.addEventListener('pointermove',moveStick);
for(const event of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(event,e=>{if(stickPointer?.id!==e.pointerId)return;stickPointer=null;input.stick={x:0,y:0};$('#joystickKnob').style.transform='';stick.classList.remove('joystick-active');});
$('#touchAttack').addEventListener('pointerdown',event=>{if(!running())return;event.preventDefault();event.currentTarget.setPointerCapture(event.pointerId);input.attackHeld=true;queueAttack();});
for(const event of ['pointerup','pointercancel','lostpointercapture'])$('#touchAttack').addEventListener(event,()=>input.attackHeld=false);
const menuController=createMenuController({getState:()=>({title:!started||g.dead,ready:!$('#start').disabled,story:$('#storyDialog').open,victory:g.won,panel:!!document.querySelector('#helpDialog[open],#campaignDialog[open],#mapDialog[open],#pauseDialog[open]')}),actions:{
  start_game:beginRun,watch_story:()=>showStory(),show_objectives:()=>{renderCampaign();openPanel('#campaignDialog');},show_guide:()=>openPanel('#helpDialog'),
  close_menu:()=>{const panel=document.querySelector('#helpDialog[open],#campaignDialog[open],#mapDialog[open]');if(panel)panel.close();else setPaused(false);},disable_voice:()=>voice.stop(),
}});
function renderVoicePractice(){
  const next=voicePractice.next,completed=voicePractice.completed;
  $('#tutorialCueLabel').textContent=completed.length===3?'YOU’VE GOT IT':$('#tutorialVoiceStatus').textContent==='LISTENING'?'SAY THIS NEXT':'ENABLE YOUR MIC TO TRY';
  $('#tutorialNext').textContent=next?'“'+next.phrase+'”':'“Start game”';
  $('#tutorialProgress').textContent=completed.length+' / 3 RECOGNIZED';
  for(const card of document.querySelectorAll('#tutorialCards [data-voice-key]')){
    const done=completed.includes(card.dataset.voiceKey);card.classList.toggle('heard',done);card.classList.toggle('suggested',card.dataset.voiceKey===next?.key);
    card.querySelector('.practice-mark').textContent=done?'✓':String([...card.parentElement.children].indexOf(card)+1).padStart(2,'0');
    card.querySelector('.practice-status').textContent=done?'HEARD ✓':card.dataset.voiceKey===next?.key?'SAY THIS':'TRY NEXT';
  }
  for(const chip of document.querySelectorAll('.tutorial-extra [data-voice-key]'))chip.classList.toggle('heard',chip.dataset.voiceKey===lastVoiceMatch?.key);
}
function handleCommand(command){
  const practicing=$('#voiceTutorial').open,suggestions=voiceSuggestions({near:nearestInteract(g),dna:g.dna}),result=executeVoiceCommand(command);
  lastVoiceMatch={key:voiceCommandKey(command),phrase:suggestions.find(s=>s.key===voiceCommandKey(command))?.phrase||voiceCommandPhrase(command),suggestions,accepted:result?.accepted===true,until:performance.now()+3500};
  if(practicing&&$('#voiceTutorial').open){
    renderVoicePractice();
    $('#tutorialFeedback').textContent=result?.practice?'✓ Heard “'+lastVoiceMatch.phrase+'”. '+(voicePractice.next?'Now try “'+voicePractice.next.phrase+'”.':'All three recognized. Say “start game” when ready.'):(result?.reason||'Microphone turned off.');
  }
  renderVoiceSuggestions(performance.now());return result;
}
function renderVoiceSuggestions(now){
  const recent=lastVoiceMatch&&now<lastVoiceMatch.until?lastVoiceMatch:null,suggestions=[...(recent?.suggestions||voiceSuggestions({near:nearestInteract(g),dna:g.dna}))];
  if(recent&&!suggestions.some(s=>s.key===recent.key))suggestions[2]=recent;
  const html=suggestions.map(s=>{const hit=recent?.key===s.key;return '<span class="voice-chip'+(hit?(recent.accepted?' heard':' unavailable'):'')+'" data-voice-key="'+s.key+'">'+(hit?(recent.accepted?'✓ ':'! '):'')+'“'+s.phrase+'”</span>';}).join('');
  if($('#voiceSuggestions').innerHTML!==html)$('#voiceSuggestions').innerHTML=html;
  $('#voiceSuggestionState').textContent=$('#voiceStatus').textContent==='LISTENING'?'LISTENING':'ENABLE MIC';
  $('#voiceEcho').textContent=recent?(recent.accepted?'✓ Heard: ':'Heard, unavailable here: ')+recent.phrase:'';
}
function executeVoiceCommand(command){
  if(g.player.berserkIntro>0&&!['pause','resume','disable_voice'].includes(command.type))return{accepted:false,reason:"Transformation cinematic — controls return in two seconds."};
  if($('#voiceTutorial').open)return handleTutorialCommand(command,{finish:finishVoiceTutorial,disconnect:()=>voice.stop(),practice:c=>{voicePractice.record(c);}});
  const menuResult=menuController(command);if(menuResult){$('#menuVoiceFeedback').textContent=menuResult.accepted?'Heard: '+command.type.replaceAll('_',' '):menuResult.reason;return menuResult;}
  if(command.type==='stop'){stopMovement();return {accepted:true};}
  if(command.type==='move'){
    if(!running())return{accepted:false,reason:'The game is not running'};
    input.voice=SCREEN_DIRECTIONS[command.direction];input.voiceUntil=performance.now()+settings.voiceDuration*1000;
    $('#voiceMoveLabel').textContent='MOVING '+({up:'FORWARD',down:'BACK',left:'LEFT',right:'RIGHT'}[command.direction]);return{accepted:true};
  }
  return{accepted:perform(command.type,command.species),feedback:g.events.at(-1)||''};
}
function handleVoice(text){$('#transcript').textContent='“'+text+'”';$('#menuVoiceFeedback').textContent='Heard: “'+text+'”';const command=parseCommand(text);if(!command){if($('#voiceTutorial').open)$('#tutorialFeedback').textContent='Not recognized yet. Try saying “'+(voicePractice.next?.phrase||'start game')+'”.';$('#menuVoiceFeedback').textContent='Try “start game”, “show objectives”, “help”, or “go back”.';showToast('Try “go north”, “stop”, “attack”, “eat”, “dodge”, or “roar”.');return;}return handleCommand(command);}
function voiceState(state,error){
  const active=state==='listening',connecting=state==='connecting',signIn=state==='sign-in';
  const signInText='Sign in with ChatGPT to use OpenAI voice, or select Browser speech in the Field Guide.';
  for(const id of ['voiceSignIn','pauseVoiceSignIn','menuVoiceSignIn','tutorialVoiceSignIn'])$('#'+id).hidden=!signIn;
  $('#tutorialVoiceStatus').textContent=state==='listening'?'LISTENING':state==='connecting'?'CONNECTING':state==='error'?'DISCONNECTED':signIn?'SIGN-IN REQUIRED':'OFFLINE';
  $('#tutorialMicLabel').textContent=state==='listening'?'MICROPHONE ON':state==='connecting'?'CANCEL CONNECTION':'ENABLE MICROPHONE';
  $('#tutorialMic').setAttribute('aria-pressed',String(state==='listening'));renderVoicePractice();
  if(['error','unsupported'].includes(state))$('#tutorialFeedback').textContent=state==='unsupported'?'Voice is unavailable here. Try Chrome, or continue with keyboard / touch.':voiceEngine==='realtime'?error:'Check microphone permissions and try again, or continue with keyboard / touch.';
  $('#menuMicLabel').textContent=active?'MENU VOICE ACTIVE':connecting?'CANCEL CONNECTION':'ENABLE MENU VOICE';$('#menuMic').setAttribute('aria-label',active?'Disable menu voice controls':connecting?'Cancel voice connection':'Enable menu voice controls');$('#menuMic').setAttribute('aria-pressed',String(active));
  $('#menuVoiceStatus').textContent=active?'LISTENING':connecting?'CONNECTING':state==='error'?'ERROR':signIn?'SIGN-IN REQUIRED':'OFF';
  $('#menuVoiceFeedback').textContent=active?'Listening. Say “start game” when you’re ready.':connecting?'Connecting your microphone…':state==='error'?(voiceEngine==='realtime'?error:'Microphone unavailable. Check browser permissions or try again.'):state==='unsupported'?'Voice is unavailable in this browser. Try Chrome.':'Enable your microphone once to command the menu.';document.body.classList.toggle('listening',active);
  $('#micLabel').textContent=active?'VOICE ACTIVE':connecting?'CANCEL':'VOICE CONTROL';$('#mic').setAttribute('aria-label',active?'Disable voice controls':connecting?'Cancel voice connection':'Enable voice controls');
  $('#voiceStatus').textContent=active?'LISTENING':connecting?'CONNECTING':signIn?'SIGN-IN REQUIRED':'OFFLINE';$('#pauseVoiceState').textContent=active?'DISCONNECT':connecting?'CANCEL':signIn?'SIGN-IN REQUIRED':'CONNECT';if(!active){input.voice=null;input.voiceSprint=false;}
  if(active&&resumeAfterVoiceConnect){resumeAfterVoiceConnect=false;if(!document.hidden&&!document.querySelector('dialog[open]'))setPaused(false);}
  if(['off','error','unsupported','sign-in'].includes(state)){const wasConnecting=resumeAfterVoiceConnect;resumeAfterVoiceConnect=false;if(wasConnecting&&started&&!g.dead)setPaused(state!=='off'&&!signIn);}
  if(signIn){$('#tutorialFeedback').textContent=signInText;$('#menuVoiceFeedback').textContent=signInText;showToast(signInText);}
  if(state==='unsupported')showToast('Voice is unavailable in this browser. Try Chrome or use keyboard / touch.');
  if(state==='error'){$('#voiceStatus').textContent='DISCONNECTED';showToast(voiceEngine==='realtime'?error:['not-allowed','service-not-allowed'].includes(error)?'Microphone access denied. Allow it in browser settings.':`Voice disconnected (${error}). Try again.`);}
}
const browserVoice=createVoiceInput({SpeechRecognition:window.SpeechRecognition||window.webkitSpeechRecognition,onTranscript:handleVoice,onState:voiceState});
const realtimeVoice=createRealtimeInput({onCommand(command){$('#transcript').textContent=[command.type,command.direction||command.species].filter(Boolean).join(' ').toUpperCase();return handleCommand(command);},onState:voiceState});
let voice=realtimeVoice;
$('#voiceEngine').onchange=event=>{voice.stop();voiceEngine=event.target.value;voice=voiceEngine==='realtime'?realtimeVoice:browserVoice;voiceState('off');};
function toggleVoice(){audio.unlock();if(!['listening','connecting'].includes(voice.state)){resumeAfterVoiceConnect=running();if(resumeAfterVoiceConnect)setPaused(true,false);}voice.toggle();}
$('#mic').onclick=$('#pauseVoice').onclick=$('#menuMic').onclick=$('#tutorialMic').onclick=toggleVoice;addEventListener('pagehide',()=>voice.stop());
function objective(){return campaignObjective(g);}
const clockText=seconds=>String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(Math.ceil(seconds%60)).padStart(2,'0');
function renderCampaign(){
  const stage=campaignStage(g),progress=campaignProgress(g);
  $('#campaignStep').textContent=g.mode==='endless'?'ENDLESS RAMPAGE':g.won?'ISLA METRO RECLAIMED':`${CAMPAIGN_STAGES[stage]} · ${stage+1} / 6`;
  $('#campaignPercent').textContent=g.mode==='endless'?'∞':progress+'%';
  [...$('#campaignSegments').children].forEach((el,i)=>{el.classList.toggle('done',i<stage);el.classList.toggle('current',i===stage);});
  const checklist=campaignChecklist(g).map((item,i)=>`<li class="${item.done?'done':i===stage?'current':''}"><span class="campaign-number">${item.done?'✓':String(i+1).padStart(2,'0')}</span><div><b>${CAMPAIGN_STAGES[i]}</b><span>${item.label}</span></div><strong>${item.value}</strong></li>`).join('');
  if($('#campaignChecklist').innerHTML!==checklist)$('#campaignChecklist').innerHTML=checklist;
  const assaultActive=g.mode==='campaign'&&g.campaign.assaultStarted&&!g.won&&!g.dead;
  $('#assaultBanner').hidden=!assaultActive;document.body.classList.toggle('assault-active',assaultActive);
  $('#assaultTimer').textContent=clockText(Math.ceil(g.campaign.assaultRemaining));$('#assaultWave').textContent=`WAVE ${g.campaign.wavesSpawned} / 3`;
}
function victory(){
  voice.stop();clearInput();ended=true;paused=true;best=Math.max(best,g.score);
  try{localStorage.setItem('jurassic-whisperer-campaign-cleared','yes');localStorage.setItem('jurassic-whisperer-best',String(best));}catch{}
  $('#endlessStart').hidden=false;$('#victoryTime').textContent=clockText(Math.floor(g.campaign.completedAt));$('#victoryScore').textContent=g.score.toLocaleString();
  document.body.classList.add('paused');$('#victoryDialog').showModal();
}
function navigationTarget(){if(manualWaypoint&&distance(manualWaypoint,g.player)<35){manualWaypoint=null;showToast('Waypoint reached.');}return manualWaypoint||objective().target;}
function drawMap(map,full=false){
  const ctx=map.getContext('2d'),w=map.width,h=map.height;ctx.clearRect(0,0,w,h);ctx.fillStyle='#172326';ctx.fillRect(0,0,w,h);
  const scale=full?680/SIZE:.50,cx=full?SIZE/2:g.player.x,cy=full?SIZE/2:g.player.y,ox=w/2-cx*scale,oy=h/2-cy*scale;
  const xy=o=>({x:ox+o.x*scale,y:oy+o.y*scale});
  ctx.save();ctx.strokeStyle='#92a7a31b';ctx.lineWidth=1;for(let i=0;i<=SIZE;i+=150){ctx.beginPath();ctx.moveTo(ox+i*scale,oy);ctx.lineTo(ox+i*scale,oy+SIZE*scale);ctx.stroke();ctx.beginPath();ctx.moveTo(ox,oy+i*scale);ctx.lineTo(ox+SIZE*scale,oy+i*scale);ctx.stroke();}
  for(let i=0;i<8;i++){ctx.fillStyle='#293b3e';ctx.fillRect(ox+i*300*scale,oy,80*scale,SIZE*scale);ctx.fillRect(ox,oy+i*300*scale,SIZE*scale,80*scale);}
  for(const b of g.buildings){ctx.fillStyle=b.ruined?'#34403d':'#576762';ctx.fillRect(ox+(b.x-b.w/2)*scale,oy+(b.y-b.d/2)*scale,b.w*scale,b.d*scale);}
  const marker=(o,color,size=4)=>{const p=xy(o);ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(p.x,p.y-size);ctx.lineTo(p.x+size,p.y);ctx.lineTo(p.x,p.y+size);ctx.lineTo(p.x-size,p.y);ctx.closePath();ctx.fill();};
  for(const b of g.buildings)if(b.food&&g.time-b.raidedAt>25)marker(b,'#bbd7a5',full?5:5);
  for(const d of g.pickups)if(!d.taken)marker(d,'#b8a1e1',full?3:3.5);
  for(const b of g.bases)if(!b.rescued){marker(b,'#e8c083',full?8:7);if(full){const p=xy(b);ctx.font='11px sans-serif';ctx.fillText(b.species==='trike'?'TRICERATOPS':'T. REX',p.x+12,p.y+4);}}
  for(const site of [...g.campaign.relays,g.campaign.hq]){if(site.disabled||site.destroyed)continue;marker(site,siteUnlocked(g,site)?'#f1be74':'#728d9a',full?7:5);if(full){const p=xy(site);ctx.font='10px sans-serif';ctx.fillText(site.name+(siteUnlocked(g,site)?'':' [LOCKED]'),p.x-50,p.y-13);}}
  for(const enemy of g.enemies){const p=xy(enemy);ctx.fillStyle='#ed796b';ctx.beginPath();ctx.arc(p.x,p.y,full?3:4,0,Math.PI*2);ctx.fill();}
  const target=manualWaypoint||objective().target;if(target){const p=xy(target),player=xy(g.player);ctx.strokeStyle='#e8c083aa';ctx.lineWidth=full?1.5:2;ctx.setLineDash([4,6]);ctx.beginPath();ctx.moveTo(player.x,player.y);ctx.lineTo(p.x,p.y);ctx.stroke();ctx.setLineDash([]);ctx.strokeRect(p.x-7,p.y-7,14,14);}
  const p=xy(g.player);ctx.translate(p.x,p.y);ctx.rotate(g.player.facing+Math.PI/2);ctx.fillStyle='#f2f1e7';ctx.shadowColor='#e8c083';ctx.shadowBlur=7;ctx.beginPath();ctx.moveTo(0,-9);ctx.lineTo(6,6);ctx.lineTo(0,3);ctx.lineTo(-6,6);ctx.closePath();ctx.fill();ctx.restore();
  if(full){ctx.strokeStyle='#cddcca55';ctx.strokeRect(110,35,680,680);}else{ctx.strokeStyle='#b9cbbb18';ctx.beginPath();ctx.arc(w/2,h/2,105,0,Math.PI*2);ctx.stroke();}
}
function renderUI(now){
  const p=g.player,mh=maxHealth(g),mission=objective(),target=navigationTarget();renderCampaign();renderVoiceSuggestions(now);
  const cinematic=p.berserkIntro>0&&!g.dead&&!g.won;document.body.classList.toggle('berserk-cinematic',cinematic);document.body.classList.toggle('berserk-active',p.berserkTime>0);$('#berserkCinematic').hidden=!cinematic;
  $('#biteMultiplier').textContent='BITE ×'+biteMultiplier(g);
  $('#rageLabel').textContent=p.berserkTime>0?'BERSERK · '+Math.ceil(p.berserkTime)+'s':p.berserkCooldown>0?'RECOVERING · '+Math.ceil(p.berserkCooldown)+'s':'RAGE · '+p.rageCharges+' / '+RAGE.roars;
  $('#rageHint').textContent=p.berserkTime>0?'10× damage · Make every bite count':p.biteBoostTime>0?'Roar boost · '+Math.ceil(p.biteBoostTime)+'s left':p.berserkCooldown>0?'Roars still boost bites; rage recharges after recovery':'Say “roar” or press R · 3 roars to berserk';
  [...$('#rageMeter').children].forEach((bar,i)=>bar.classList.toggle('charged',p.berserkTime>0||i<p.rageCharges));
  $('#healthText').textContent=Math.ceil(p.hp);$('#healthBar').style.width=p.hp/mh*100+'%';$('#staminaText').textContent=Math.floor(p.stamina);$('#staminaBar').style.width=p.stamina+'%';$('#hungerText').textContent=Math.ceil(p.hunger);$('#hungerBar').style.width=p.hunger+'%';
  document.body.classList.toggle('critical',p.hp/mh<.25);$('#species').textContent=SPECIES[p.species].name;$('#evo').textContent=String(p.evolution+1).padStart(2,'0');$('#dna').textContent=`${g.dna} / 3`;
  $('#evolve').disabled=g.dna<3;$('#evolve').classList.toggle('ready',g.dna>=3);$('#timer').textContent=String(Math.floor(g.time/60)).padStart(2,'0')+':'+String(Math.floor(g.time%60)).padStart(2,'0');$('#score').textContent=String(g.score).padStart(5,'0');$('#threat').textContent=String(g.level).padStart(2,'0');$('#threatName').textContent=g.level<3?'POLICE PATROLS':g.level<5?'US INFANTRY':'ELITE MILITARY';$('.heat-hud').classList.toggle('high',g.level>=5);
  [...$('#heatBars').children].forEach((bar,i)=>bar.classList.toggle('active',i<Math.min(6,g.level)));
  $('#missionChapter').textContent=manualWaypoint?'YOUR WAYPOINT':mission.chapter;$('#missionTitle').textContent=manualWaypoint?'Follow your marker.':mission.title;$('#missionText').textContent=manualWaypoint?'Open the map to change or clear your destination.':mission.description;$('#objectiveDistance').textContent=target?Math.max(1,Math.round(distance(p,target)*.06))+' M':'';
  $('#foodCount').textContent='RAIDS '+g.raids;$('#rescueCount').textContent='PACK '+g.rescued+' / 2';$('#evolveCount').textContent='EVOLUTIONS '+g.evolutions;
  const near=nearestInteract(g);$('#prompt').style.display=running()&&near?'flex':'none';if(near){$('#promptTitle').textContent=near.type==='food'?'RAID '+near.target.type:near.target.cageHp>0?'BREAK THE CAGE':'RESCUE '+(near.target.species==='trike'?'TRICERATOPS':'T. REX');$('#promptSubtitle').textContent=near.type==='food'?'+55 hunger · +20 health':near.target.cageHp>0?'Attack to damage the cage':'Defeat all guards, then interact';$('#prompt>kbd').textContent=near.type==='base'&&near.target.cageHp>0?'SPACE':'E';}
  if(near?.type==='site'){
    const site=near.target,guards=g.enemies.filter(e=>e.hp>0&&e.objectiveId===site.id).length;
    $('#promptTitle').textContent=site.name;$('#promptSubtitle').textContent=!siteUnlocked(g,site)?(site.id==='lazarus'?'Shielded · disable all 3 relays':'Locked · evolve and rescue both captives'):guards?`${guards} guards protect this site`:`Attack · ${Math.ceil(site.hp)} / ${site.maxHp} integrity`;
    $('#prompt>kbd').textContent='SPACE';
  }
  $('#touchInteract').textContent=near?.type==='base'?'RESCUE':near?.type==='site'?'INFO':'RAID';
  $('#location').textContent=g.bases.some(b=>distance(b,p)<300)?'RESTRICTED ZONE':p.x<800?'WEST END':p.y>1500?'SOUTH INDUSTRIAL':'OLD TOWN';
  for(const button of document.querySelectorAll('[data-dino]')){const unlocked=g.unlocked.includes(button.dataset.dino);button.classList.toggle('selected',button.dataset.dino===p.species);button.classList.toggle('locked',!unlocked);button.setAttribute('aria-label',unlocked?'Play as '+button.dataset.dino:'Rescue '+button.dataset.dino+' to unlock');}
  for(const [id,cd,max]of [['roar',p.roarCd,8],['dodge',p.dodgeCd,1.15],['attack',p.attackCd,.42]]){$('#'+id+'Ready').textContent=cd>.05?cd.toFixed(1)+'S':'READY';$('#'+id+'Button').style.setProperty('--cooldown',cd/max*100+'%');}
  $('#roarButton').disabled=p.roarCd>0;$('#dodgeButton').disabled=p.dodgeCd>0||p.stamina<24;$('#touchSprint').classList.toggle('active',input.sprintToggle||p.sprinting);
  $('#voiceMovement').hidden=!input.voice||now>=input.voiceUntil;$('#controlHint').classList.toggle('dismissed',g.time>18);
  const heading=(360-cityView.getYaw()*180/Math.PI)%360;$('#bearing').textContent=String(Math.round(heading)).padStart(3,'0')+'°';$('#compassTape').style.transform=`translateX(${-((heading+360)/45)*56-28}px)`;
  drawMap($('#map'));if($('#mapDialog').open)drawMap($('#largeMap'),true);
}
function worldLabels(){
  const target=navigationTarget();if(target&&running()){const height=target.h?target.h*.08+1.4:1.5,point=cityView.project(target.x,target.y,height);$('#waypoint').style.opacity=point.visible?1:0;$('#waypoint').style.left=Math.max(25,Math.min(innerWidth-25,point.x))+'px';$('#waypoint').style.top=Math.max(135,Math.min(innerHeight-170,point.y))+'px';$('#waypointDistance').textContent=Math.max(1,Math.round(distance(g.player,target)*.06))+' M';}else $('#waypoint').style.opacity=0;
  const enemy=g.enemies.filter(e=>e.hp>0&&distance(e,g.player)<150&&lineOfSight(g,g.player,e)).sort((a,b)=>distance(a,g.player)-distance(b,g.player))[0];
  if(enemy&&running()){const point=cityView.project(enemy.x,enemy.y,2.1);$('#targetHealth').style.display=point.visible?'block':'none';$('#targetHealth').style.left=point.x+'px';$('#targetHealth').style.top=point.y+'px';$('#targetBar').style.width=enemy.hp/enemy.maxHp*100+'%';$('#targetLabel').textContent=enemy.tier===1?'POLICE':enemy.tier===2?'INFANTRY':'ELITE';}else $('#targetHealth').style.display='none';
}
function frame(now){
  const dt=Math.min((now-last)/1000,.05);last=now;prologue.tick(dt);
  if(running()){
    const lookX=(input.keys.has('KeyL')?1:0)-(input.keys.has('KeyJ')?1:0),lookY=(input.keys.has('KeyK')?1:0)-(input.keys.has('KeyI')?1:0);
    if(lookX||lookY)cityView.rotate(lookX*dt*220*settings.sensitivity,lookY*dt*200*settings.sensitivity);
    lastInput=movement(now);const sprint=Boolean((settings.sprintMode==='hold'&&(input.keys.has('ShiftLeft')||input.keys.has('ShiftRight')))||input.sprintToggle||input.voiceSprint);
    if(input.attackHeld||input.keys.has('Space')||now<input.attackUntil){if(action(g,'attack'))input.attackUntil=0;}
    update(g,dt,{...lastInput,sprint});if(g.player.moving)audio.step(g.time,g.player.sprinting);if(g.dead&&!ended)death();else if(g.won&&!ended)victory();
  }
  for(const event of g.feedback.splice(0)){
    audio.play(event.type);
    if(event.type==='berserk'){clearInput();cityView.kick(.15);}
    if(['hit','impact'].includes(event.type)){hitUntil=now+150;$('#hitmarker').classList.toggle('killed',Boolean(event.killed));cityView.kick(event.killed?.25:.12);if(event.killed){$('#combatText').textContent='HOSTILE DOWN';combatUntil=now+900;}}
    if(event.type==='damage')cityView.kick(.3);if(event.type==='destroy')cityView.kick(.45);if(event.type==='roar')cityView.kick(.2);
    if(event.type==='pickup'){$('#combatText').textContent='+'+event.value;combatUntil=now+1000;}
  }
  if(g.events.length){showToast(g.events.at(-1));g.events.length=0;}
  $('#hitmarker').style.opacity=running()&&now<hitUntil?1:0;$('#combatText').style.opacity=running()&&now<combatUntil?1:0;$('#damageVeil').style.opacity=started&&!g.dead?g.player.flash*2.3:0;
  if(now>toastUntil)$('#toast').classList.remove('visible');
  if(!prologue.active)cityView.render(g,{started,paused,now,reducedMotion:settings.reducedMotion});worldLabels();
  if(now-lastUI>90){renderUI(now);lastUI=now;}requestAnimationFrame(frame);
}
renderUI(performance.now());requestAnimationFrame(frame);
