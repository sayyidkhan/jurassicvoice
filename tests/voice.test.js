import test from 'node:test';
import assert from 'node:assert/strict';
import {createVoiceInput} from '../dist/voice.js';
import {createGame,parseCommand,action} from '../dist/core.js';

function setup(onTranscript=()=>{}) {
  let instance;const states=[];
  class Recognition {
    starts=0;aborts=0;
    constructor(){instance=this;}
    start(){this.starts++;}
    abort(){this.aborts++;}
    result(transcript,isFinal=true){this.onresult({resultIndex:0,results:[Object.assign([{transcript}],{isFinal})]});}
  }
  const voice=createVoiceInput({SpeechRecognition:Recognition,onTranscript,onState:(...args)=>states.push(args)});
  return {voice,states,get recognition(){return instance;}};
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
test('canceling a microphone connection cannot later activate it',()=>{
  const h=setup();h.voice.toggle();h.voice.toggle();h.recognition.onstart();h.recognition.onend();
  assert.equal(h.voice.state,'off');assert.equal(h.recognition.starts,1);assert.ok(h.recognition.aborts>=1);
});
test('normal speech session endings reconnect while voice is enabled',()=>{
  const h=setup();h.voice.start();h.recognition.onstart();h.recognition.onerror({error:'no-speech'});h.recognition.onend();
  assert.equal(h.voice.state,'connecting');assert.equal(h.recognition.starts,2);h.recognition.onstart();assert.equal(h.voice.state,'listening');
});
test('permission and network errors stop the session and allow an explicit retry',()=>{
  for(const error of ['not-allowed','service-not-allowed','network','audio-capture']){
    const h=setup();h.voice.start();h.recognition.onerror({error});h.recognition.onend();
    assert.equal(h.voice.state,'error');assert.equal(h.recognition.starts,1);assert.deepEqual(h.states.at(-1),['error',error]);
    h.voice.start();h.recognition.onstart();assert.equal(h.voice.state,'listening');assert.equal(h.recognition.starts,2);
  }
});
test('unsupported browsers and failed starts produce actionable states',()=>{
  const states=[];const v=createVoiceInput({onTranscript(){},onState:state=>states.push(state)});v.start();assert.deepEqual(states,['unsupported']);
  const h=setup();h.voice.start();h.recognition.start=()=>{throw new Error('not ready');};h.recognition.onend();
  assert.deepEqual(h.states.at(-1),['error','restart-failed']);h.voice.start();assert.deepEqual(h.states.at(-1),['error','start-failed']);
});
