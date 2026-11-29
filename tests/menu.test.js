import test from 'node:test';
import assert from 'node:assert/strict';
import {MENU_ACTIONS,normalizeCommand,createMenuController} from '../dist/commands.js';
import {parseCommand} from '../dist/core.js';
import {createVoiceInput} from '../dist/voice.js';
import {createSessionConfig} from '../realtime-session.js';
function setup(overrides={}){
  const state={title:true,ready:true,panel:false,story:false,victory:false,...overrides},calls=[];
  const route=createMenuController({getState:()=>state,actions:Object.fromEntries(MENU_ACTIONS.map(type=>[type,()=>calls.push(type)]))});
  return{state,calls,route};
}
test('menu speech and Realtime tool actions share the same validated commands',()=>{
  for(const [phrase,type] of [['start game','start_game'],['enter the city','start_game'],['watch the story','watch_story'],['show objectives','show_objectives'],['open field guide','show_guide'],['go back','close_menu'],['stop listening','disable_voice']]){
    assert.deepEqual(parseCommand(phrase),normalizeCommand({action:type}));
    assert.ok(createSessionConfig().tools[0].parameters.properties.action.enum.includes(type));
  }
  assert.deepEqual(parseCommand('go backward'),{type:'move',direction:'down'});
  assert.deepEqual(parseCommand('stop'),{type:'stop'});
  assert.deepEqual(parseCommand('disable the relay'),{type:'attack'});
  assert.equal(normalizeCommand({action:'start_game',script:'anything'}),null);
});
test('final browser speech can open title objectives, close them, and start the game',()=>{
  const h=setup();let recognition;
  class Recognition{constructor(){recognition=this;}start(){this.onstart();}abort(){}}
  const voice=createVoiceInput({SpeechRecognition:Recognition,onState(){},onTranscript:text=>h.route(parseCommand(text))});voice.start();
  const confirmed=[];
  const say=(text,isFinal=true)=>{const result=Object.assign([{transcript:text}],{isFinal});recognition.onresult({resultIndex:confirmed.length,results:[...confirmed,result]});if(isFinal)confirmed.push(result);};
  say('start game',false);assert.deepEqual(h.calls,[]);
  say('show objectives');h.state.panel=true;say('start game');say('go back');h.state.panel=false;say('start game');
  assert.deepEqual(h.calls,['show_objectives','close_menu','start_game']);
  voice.stop();say('watch the story');assert.equal(h.calls.length,3,'Late speech cannot act after disconnection');
});
test('start and replay narration cannot reset an active run or bypass loading',()=>{
  const h=setup({ready:false});assert.equal(h.route({type:'start_game'}).accepted,false);
  h.state.ready=true;h.state.title=false;
  for(const type of ['start_game','watch_story'])assert.equal(h.route({type}).accepted,false);
  assert.deepEqual(h.calls,[]);
  assert.equal(h.route({type:'show_objectives'}).accepted,true);
  assert.equal(h.route({type:'attack'}),null,'Gameplay remains handled by the game rules');
});
test('only valid menu commands reach the selection feedback before acting',()=>{
  const state={title:true,ready:false},selected=[],actions=[];
  const route=createMenuController({
    getState:()=>state,
    actions:{start_game:()=>actions.push('started')},
    activate:(action,command)=>selected.push({action,command}),
  });
  assert.equal(route(parseCommand('enter the city')).accepted,false);
  assert.equal(selected.length,0);
  state.ready=true;
  assert.equal(route(parseCommand('enter the city')).accepted,true);
  assert.equal(selected[0].command.type,'start_game');
  assert.deepEqual(actions,[]);
  selected[0].action();
  assert.deepEqual(actions,['started']);
});
test('story and victory block menu actions while microphone disconnect stays available',()=>{
  for(const mode of ['story','victory']){
    const h=setup({[mode]:true});
    for(const type of MENU_ACTIONS.filter(t=>t!=='disable_voice'))assert.equal(h.route({type}).accepted,false);
    assert.equal(h.route({type:'disable_voice'}).accepted,true);assert.deepEqual(h.calls,['disable_voice']);
  }
});
test('closing a menu requires an open panel and panel navigation cannot stack dialogs',()=>{
  const h=setup();assert.equal(h.route({type:'close_menu'}).accepted,false);
  h.state.panel=true;
  for(const type of ['show_guide','show_objectives','watch_story'])assert.equal(h.route({type}).accepted,false);
  assert.equal(h.route({type:'close_menu'}).accepted,true);assert.deepEqual(h.calls,['close_menu']);
});

test('voice tutorial treats gameplay speech as practice and only starts on an explicit start command',async()=>{
  const {handleTutorialCommand}=await import('../dist/commands.js');
  const calls=[],handlers={finish:()=>calls.push('finish'),disconnect:()=>calls.push('disconnect'),practice:command=>calls.push(command.type)};
  for(const phrase of ['go forward','stop','attack','eat','evolve','pause','resume']){
    const result=handleTutorialCommand(parseCommand(phrase),handlers);assert.equal(result.practice,true);assert.equal(result.accepted,true);
  }
  assert.equal(calls.includes('finish'),false,'Practice and resume never dismiss onboarding');
  assert.equal(handleTutorialCommand({type:'show_guide'},handlers).accepted,false);
  assert.equal(handleTutorialCommand({type:'unknown'},handlers).accepted,false);
  handleTutorialCommand(parseCommand('stop listening'),handlers);assert.equal(calls.at(-1),'disconnect');
  handleTutorialCommand(parseCommand('start game'),handlers);assert.equal(calls.at(-1),'finish');
});

test('voice practice highlights exact recognized commands, counts each once, and advances suggestions',async()=>{
  const {createVoicePractice,voiceCommandKey}=await import('../dist/commands.js');const p=createVoicePractice();
  assert.equal(p.next.phrase,'Go forward');
  p.record(parseCommand('go left'));assert.equal(p.completed.length,0,'Other directions do not complete forward');
  assert.equal(p.record(parseCommand('stop')),false,'Later cards wait for their turn');
  assert.equal(voiceCommandKey(normalizeCommand({action:'move',direction:'north'})),'move:up');
  p.record(parseCommand('go forward'));p.record(parseCommand('go north'));
  assert.deepEqual(p.completed,['move:up']);assert.equal(p.next.phrase,'Stop');
  p.record(parseCommand('halt'));assert.equal(p.next.phrase,'Attack');
  p.record(parseCommand('bite'));assert.equal(p.completed.length,3);assert.equal(p.next,undefined);
  p.reset();assert.equal(p.completed.length,0);assert.equal(p.next.phrase,'Go forward');
});
test('in-game voice suggestions follow nearby food, cages and available DNA',async()=>{
  const {voiceSuggestions}=await import('../dist/commands.js');
  assert.equal(voiceSuggestions()[2].phrase,'Attack');
  assert.equal(voiceSuggestions({near:{type:'food'}})[2].phrase,'Eat');
  assert.equal(voiceSuggestions({near:{type:'base',target:{cageHp:0}}})[2].phrase,'Rescue');
  assert.equal(voiceSuggestions({near:{type:'base',target:{cageHp:100}}})[2].phrase,'Attack');
  assert.equal(voiceSuggestions({dna:3})[2].phrase,'Evolve');
});
test('tapping the current card advances practice without recording a voice match',async()=>{
  const {createVoicePractice}=await import('../dist/commands.js');
  const practice=createVoicePractice();
  assert.equal(practice.tryCard('attack'),false);
  assert.equal(practice.tryCard('move:up'),true);
  assert.equal(practice.method('move:up'),'click');
  assert.equal(practice.next.key,'stop');
  assert.equal(practice.record(parseCommand('stop')),true);
  assert.equal(practice.method('stop'),'voice');
  assert.equal(practice.tryCard('attack'),true);
  assert.equal(practice.next,undefined);
  practice.reset();assert.equal(practice.method('move:up'),undefined);
});
