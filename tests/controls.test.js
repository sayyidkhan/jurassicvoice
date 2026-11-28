import test from 'node:test';
import assert from 'node:assert/strict';
import {cameraRelativeInput,joystickVector,createInputState} from '../dist/controls.js';
import {createGame,update,action,blocked,parseCommand} from '../dist/core.js';
import {normalizeCommand} from '../dist/commands.js';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} is close to ${b}`);
function arena(){const g=createGame(9);g.buildings=[];g.props=[];g.enemies=[];g.pickups=[];g.spawnClock=999;return g;}

test('movement follows the current camera heading without diagonal speed gain',()=>{
  let v=cameraRelativeInput(0,1,0);close(v.x,0);close(v.y,-1);
  v=cameraRelativeInput(0,1,Math.PI/2);close(v.x,-1);close(v.y,0);
  v=cameraRelativeInput(1,0,Math.PI/2);close(v.x,0);close(v.y,-1);
  v=cameraRelativeInput(1,1,Math.PI/4);close(Math.hypot(v.x,v.y),1);
  v=cameraRelativeInput(.25,0,0);close(Math.hypot(v.x,v.y),.25);
});
test('touch joystick has a stable dead zone and clamps movement outside its radius',()=>{
  assert.deepEqual(joystickVector(2,2),{x:0,y:0});
  const full=joystickVector(200,0);close(full.x,1);close(full.y,0);
  assert.ok(joystickVector(0,-23).y>0&&joystickVector(0,-23).y<1);
});
test('pausing or stopping clears held attacks, queued attacks, movement and sprint',()=>{
  const state=createInputState();state.keys.add('Space');state.keys.add('KeyW');state.attackHeld=true;state.attackUntil=200;state.voice={x:1,y:0};state.voiceUntil=400;state.voiceSprint=true;state.stick={x:1,y:1};state.sprintToggle=true;
  state.clear();assert.deepEqual(state.axes(0),{x:0,y:0});assert.equal(state.keys.size,0);assert.equal(state.attackHeld,false);assert.equal(state.attackUntil,0);assert.equal(state.sprintToggle,false);assert.equal(state.voiceSprint,false);
});
test('manual movement cancels voice movement, and an expired voice lease cannot keep running',()=>{
  const state=createInputState();state.voice={x:0,y:1};state.voiceUntil=100;assert.deepEqual(state.axes(50),{x:0,y:1});assert.deepEqual(state.axes(101),{x:0,y:0});
  state.voice={x:1,y:0};state.voiceUntil=300;state.keys.add('KeyW');state.manual();assert.deepEqual(state.axes(110),{x:0,y:1});
});
test('sprinting is faster, consumes stamina, and cannot stutter-sprint after exhaustion',()=>{
  const walk=arena(),sprint=arena(),x=walk.player.x;update(walk,.05,{x:1,y:0});update(sprint,.05,{x:1,y:0,sprint:true});assert.ok(sprint.player.x-x>(walk.player.x-x)*1.5);assert.ok(sprint.player.stamina<100);
  sprint.player.stamina=.1;update(sprint,.05,{x:1,y:0,sprint:true});assert.equal(sprint.player.stamina,0);update(sprint,.05,{x:1,y:0,sprint:true});assert.equal(sprint.player.sprinting,false);assert.equal(sprint.player.sprintExhausted,true);
  for(let i=0;i<30;i++)update(sprint,.05);assert.equal(sprint.player.sprintExhausted,false);
});
test('dodging respects collision, spends stamina, and prevents damage only during the dodge',()=>{
  const g=arena();g.player.x=16;g.player.y=16;g.enemies=[{x:20,y:16,hp:50,maxHp:50,tier:1,base:-1,cd:0,fear:0}];
  assert.equal(action(g,'dodge',{x:-1,y:0}),true);assert.equal(g.player.stamina,76);assert.equal(action(g,'dodge'),false);update(g,.05);assert.ok(g.player.x>=15);assert.equal(g.player.hp,100);
  for(let i=0;i<6;i++)update(g,.05);g.enemies[0].cd=0;update(g,.05);assert.ok(g.player.hp<100);
  g.player.stamina=5;g.player.dodgeCd=0;assert.equal(action(g,'dodge'),false);
});
test('melee assistance faces a visible nearby enemy and cannot hit through a building',()=>{
  const g=arena(),p=g.player;g.enemies=[{x:p.x-45,y:p.y,hp:40,maxHp:40,tier:1,base:-1,cd:10,fear:0}];action(g,'attack');assert.equal(g.enemies[0].hp,10);close(Math.abs(p.facing),Math.PI);assert.ok(g.feedback.some(f=>f.type==='hit'));
  g.player.attackCd=0;g.buildings=[{x:p.x-22,y:p.y,w:8,d:80,hp:500,maxHp:500,ruined:false}];action(g,'attack');assert.equal(g.enemies[0].hp,10);
});
test('new voice movement assists are recognized and validated',()=>{
  for(const name of ['sprint','walk','dodge']){assert.deepEqual(parseCommand(name),{type:name});assert.deepEqual(normalizeCommand({action:name}),{type:name});}
});
