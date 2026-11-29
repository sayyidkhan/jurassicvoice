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
  const state=createInputState();state.steer(parseCommand('forward'),0,2);assert.deepEqual(state.axes(500),{x:0,y:1});assert.deepEqual(state.axes(2000),{x:0,y:0});
  state.steer(parseCommand('right'),2100,0);state.keys.add('KeyW');state.manual();assert.deepEqual(state.axes(2200),{x:0,y:1});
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
test('voice distinguishes a single bite, a held bite, a release, and a full stop',()=>{
  for(const [phrase,type] of [['bite','attack'],['keep biting','start_biting'],['keep attacking','start_biting'],['stop biting','stop_biting'],['stop attacking','stop_biting'],['stop','stop'],['stop listening','disable_voice']]){
    assert.deepEqual(parseCommand(phrase),{type});assert.deepEqual(normalizeCommand({action:type}),{type});
  }
});
test('holding bite uses normal attack cooldowns and releasing it leaves steering and manual attack alone',()=>{
  const g=arena(),s=createInputState();s.steer(parseCommand('left'),0,0);s.voiceAttackHeld=true;
  const bites=[];
  for(let ms=0;ms<=1000;ms+=50){if(s.wantsAttack(ms)&&action(g,'attack'))bites.push(ms);update(g,.05);}
  assert.ok(bites.length>=2);assert.ok(bites[1]-bites[0]>=420);
  s.voiceAttackHeld=false;assert.equal(s.wantsAttack(1000),false);assert.deepEqual(s.axes(1000),{x:-1,y:0});
  s.keys.add('Space');s.voiceAttackHeld=true;s.releaseVoice();assert.equal(s.wantsAttack(1050),true);
  s.keys.clear();assert.equal(s.wantsAttack(1050),false);
  s.voiceAttackHeld=true;s.clear();assert.equal(s.wantsAttack(1100),false);
});
test('both engines express pace and direction as one move',()=>{
  for(const [phrase,direction,pace] of [['run left','west','sprint'],['walk forward','north','walk'],['sprint backwards','south','sprint']]){
    const command=parseCommand(phrase);
    assert.deepEqual(command,normalizeCommand({action:'move',direction,pace}));
    assert.equal(command.pace,pace);
  }
  assert.deepEqual(parseCommand('slow down'),{type:'walk'});
  assert.equal(normalizeCommand({action:'move',direction:'west',pace:'fast'}),null);
  assert.equal(normalizeCommand({action:'attack',pace:'walk'}),null);
});
test('voice steering retains a requested pace across turns until canceled or timed out',()=>{
  const state=createInputState();state.voiceSprint=true;
  assert.deepEqual(state.axes(10),{x:0,y:0});
  state.steer(parseCommand('forward'),20,0);
  assert.deepEqual(state.axes(10000),{x:0,y:1});assert.equal(state.voiceSprint,true);
  state.steer(parseCommand('left'),11000,0);
  assert.deepEqual(state.axes(12000),{x:-1,y:0});assert.equal(state.voiceSprint,true);
  state.steer(parseCommand('walk right'),13000,0);
  assert.deepEqual(state.axes(13200),{x:1,y:0});assert.equal(state.voiceSprint,false);
  state.manual();assert.deepEqual(state.axes(13201),{x:0,y:0});
  state.steer(parseCommand('run forward'),14000,2);
  assert.deepEqual(state.axes(15999),{x:0,y:1});assert.equal(state.voiceSprint,true);
  assert.deepEqual(state.axes(16000),{x:0,y:0});assert.equal(state.voiceSprint,false);
});
test('spoken diagonals share the Realtime heading and ease through a turn independently of frame rate',()=>{
  for(const [phrase,heading] of [['forward right','northeast'],['north west','northwest'],['back-left','southwest'],['southeast','southeast']]){
    assert.deepEqual(parseCommand(phrase),normalizeCommand({action:'move',direction:heading}));
  }
  function turn(frameMs){
    const s=createInputState();s.steer(parseCommand('forward'),0,0);
    assert.ok(s.axes(20).y>0&&s.axes(20).y<1);
    s.steer(parseCommand('forward right'),200,0);
    for(let t=200;t<270;t+=frameMs)s.axes(t);
    const mid=s.axes(270);assert.ok(mid.x>0&&mid.x<Math.SQRT1_2&&mid.y>Math.SQRT1_2);
    const end=s.axes(500);close(end.x,end.y);close(Math.hypot(end.x,end.y),1);
    s.setVoicePace('creep',510);const fine=s.axes(700);close(Math.hypot(fine.x,fine.y),.4);
    s.steer(parseCommand('left'),710,0);close(s.axes(900).x,-.4);
    s.clear();assert.deepEqual(s.axes(901),{x:0,y:0});return mid;
  }
  assert.deepEqual(turn(7),turn(33));
});
