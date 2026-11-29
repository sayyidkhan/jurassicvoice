import test from 'node:test';
import assert from 'node:assert/strict';
import {createVoiceInput} from '../dist/voice.js';
import {createGame,parseCommand,action} from '../dist/core.js';
import {createInputState} from '../dist/controls.js';
import {previewSteering} from '../dist/commands.js';

function setup(onTranscript=()=>{},onInterim) {
  let instance,fail=false;const states=[];
  class Recognition {
    starts=0;aborts=0;results=[];
    constructor(){instance=this;}
    start(){this.starts++;if(fail)throw Error('not ready');}
    abort(){this.aborts++;}
    result(transcript,isFinal=true){const index=this.results.filter(r=>r.isFinal).length;this.results[index]=Object.assign([{transcript}],{isFinal});this.onresult({resultIndex:index,results:this.results});}
  }
  const voice=createVoiceInput({SpeechRecognition:Recognition,onTranscript,onInterim,onState:(...args)=>states.push(args)});
  return {voice,states,failStarts(){fail=true;},get recognition(){return instance;}};
}

test('recognized final speech reaches gameplay; partial results do not',()=>{
  const g=createGame(9);
  const h=setup(text=>{const c=parseCommand(text);if(c)action(g,c.type,c.species);});
  h.voice.start();assert.equal(h.voice.state,'connecting');h.recognition.onstart();
  h.recognition.result('eat',false);assert.equal(g.raids,0);
  h.recognition.result('eat');assert.equal(g.raids,1);assert.equal(g.score,80);
});
test('disabling voice ignores late results and prevents reconnection',()=>{
  const heard=[],h=setup(text=>heard.push(text));h.voice.start();h.recognition.onstart();
  h.voice.stop();h.recognition.result('attack');h.recognition.onend();
  assert.deepEqual(heard,[]);assert.equal(h.voice.state,'off');assert.equal(h.recognition.starts,1);assert.equal(h.recognition.aborts,1);
});
test('narration temporarily suspends browser speech and discards late transcripts',()=>{
  const heard=[],h=setup(text=>heard.push(text));h.voice.start();const first=h.recognition;first.onstart();
  h.voice.setInputMuted(true);assert.equal(first.aborts,1);first.result('go forward');first.onend();
  h.voice.setInputMuted(false);assert.notEqual(h.recognition,first);h.recognition.onstart();h.recognition.result('go forward');
  assert.deepEqual(heard,['go forward']);
  h.voice.setInputMuted(true);const last=h.recognition;h.voice.stop();h.voice.setInputMuted(false);
  assert.equal(h.recognition,last);assert.equal(h.voice.state,'off');
});
test('canceling a microphone connection cannot later activate it',()=>{
  const h=setup();h.voice.toggle();h.voice.toggle();h.recognition.onstart();h.recognition.onend();
  assert.equal(h.voice.state,'off');assert.equal(h.recognition.starts,1);assert.ok(h.recognition.aborts>=1);
});
test('normal speech session endings reconnect while voice is enabled',()=>{
  const heard=[],h=setup(text=>heard.push(text));h.voice.start();const first=h.recognition;first.onstart();first.onerror({error:'no-speech'});first.onend();
  assert.equal(h.voice.state,'connecting');h.recognition.onstart();assert.equal(h.voice.state,'listening');
  first.result('attack');first.onerror({error:'network'});first.onend();h.recognition.result('stop');assert.deepEqual(heard,['stop']);
});
test('permission and network errors stop the session and allow an explicit retry',()=>{
  for(const error of ['not-allowed','service-not-allowed','network','audio-capture']){
    const h=setup();h.voice.start();h.recognition.onerror({error});h.recognition.onend();
    assert.equal(h.voice.state,'error');assert.equal(h.recognition.starts,1);assert.deepEqual(h.states.at(-1),['error',error]);
    h.voice.start();h.recognition.onstart();assert.equal(h.voice.state,'listening');assert.equal(h.recognition.starts,1);
  }
});
test('unsupported browsers and failed starts produce actionable states',()=>{
  const states=[];const v=createVoiceInput({onTranscript(){},onState:state=>states.push(state)});v.start();assert.deepEqual(states,['unsupported']);
  const h=setup();h.voice.start();h.failStarts();h.recognition.onend();
  assert.deepEqual(h.states.at(-1),['error','restart-failed']);h.voice.start();assert.deepEqual(h.states.at(-1),['error','start-failed']);
});

test('interim steering responds before final, honors revisions, expires, and yields to manual input',()=>{
  const input=createInputState(),committed=[];let now=10;
  const h=setup((text,i)=>{if(input.finishPreview(i)){committed.push(text);const c=parseCommand(text);if(c.type==='move')input.steer(c,now,0);}},(text,i)=>input.previewSteer(i,previewSteering(text),now));
  h.voice.start();h.recognition.onstart();const r=h.recognition;
  assert.equal(r.interimResults,true);
  r.result('go left',false);now+=30;assert.ok(input.axes(now).x<0);assert.deepEqual(committed,[]);
  r.result('go right',false);now+=150;assert.deepEqual(input.axes(now),{x:1,y:0});
  now+=1000;assert.deepEqual(input.axes(now),{x:0,y:0});
  r.result('go right');r.onresult({results:r.results,resultIndex:0});assert.deepEqual(committed,['go right']);
  r.result('stop',false);assert.deepEqual(input.axes(now),{x:0,y:0});
  r.result('stop listening',false);now+=150;assert.deepEqual(input.axes(now),{x:1,y:0});
  input.manual();r.result('left',false);r.result('left');assert.deepEqual(committed,['go right']);assert.deepEqual(input.axes(now),{x:0,y:0});
  for(const phrase of ['attack','start game','go back','please do not go left'])assert.equal(previewSteering(phrase),null);
});
