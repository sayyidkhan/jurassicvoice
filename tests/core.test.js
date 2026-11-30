import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,action,update,parseCommand,maxHealth,blocked} from '../dist/core.js';
test('voice commands recognize movement, attacks, rescue and species',()=>{
  assert.deepEqual(parseCommand('please go north'),{type:'move',direction:'up'});
  assert.deepEqual(parseCommand('stop moving'),{type:'stop'});
  assert.deepEqual(parseCommand('smash!'),{type:'attack'});
  assert.deepEqual(parseCommand('rescue dinosaur'),{type:'interact'});
  assert.deepEqual(parseCommand('rescue triceratops'),{type:'interact'});
  assert.deepEqual(parseCommand('free T rex'),{type:'interact'});
  assert.deepEqual(parseCommand('raptor go east'),{type:'move',direction:'right'});
  assert.deepEqual(parseCommand('switch to T. rex'),{type:'switch',species:'rex'});
  assert.deepEqual(parseCommand('resume'),{type:'resume'});
  assert.deepEqual(parseCommand('pause'),{type:'pause'});
  assert.equal(parseCommand('hello city'),null);
});
test('food raids restore hunger and health, with restock cooldown',()=>{
  const g=createGame(),b=g.buildings.find(b=>b.food);g.player.x=b.x+b.w/2+20;g.player.y=b.y;g.player.hunger=20;g.player.hp=50;
  assert.equal(action(g,'interact'),true);assert.equal(g.player.hunger,75);assert.equal(g.player.hp,70);assert.equal(g.raids,1);
  assert.equal(action(g,'interact'),false);g.time=26;assert.equal(action(g,'interact'),true);assert.equal(g.player.hunger,100);
});
test('evolution consumes DNA, increases stats and heals; unavailable without DNA',()=>{
  const g=createGame();action(g,'interact');assert.equal(action(g,'evolve'),false);g.dna=3;g.player.hp=20;assert.equal(action(g,'evolve'),true);assert.equal(g.dna,0);assert.equal(g.player.evolution,1);assert.equal(maxHealth(g),130);assert.equal(g.player.hp,130);
});
test('rescue requires defeated guards and broken cage, then unlocks switching',()=>{
  const g=createGame(),b=g.bases[0];g.player.x=b.x;g.player.y=b.y;
  assert.equal(action(g,'switch','trike'),false);assert.equal(action(g,'interact'),false);g.enemies=g.enemies.filter(e=>e.base!==0);assert.equal(action(g,'interact'),false);
  for(let i=0;i<4;i++){g.player.attackCd=0;action(g,'attack');}
  assert.equal(b.cageHp,0);assert.equal(action(g,'interact'),true);assert.equal(g.rescued,1);assert.ok(g.unlocked.includes('trike'));assert.equal(action(g,'switch','trike'),true);assert.equal(g.player.hp,175);
});
test('destruction removes collision and increases score',()=>{
  const g=createGame(),b=g.buildings[0];g.player.x=b.x+b.w/2+15;g.player.y=b.y;assert.ok(blocked(g,b.x,b.y));
  for(let i=0;i<6;i++){g.player.attackCd=0;action(g,'attack');}
  assert.equal(b.ruined,true);assert.equal(blocked(g,b.x,b.y),false);assert.ok(g.score>=120);
});
test('time escalates threat, hunger drains, and starvation ends the run',()=>{
  const g=createGame();g.time=71;update(g,.05);assert.equal(g.level,3);assert.ok(g.player.hunger<100);g.player.hunger=0;g.player.hp=.1;update(g,.05);assert.equal(g.dead,true);assert.equal(g.player.hp,0);
});
test('roar makes enemies retreat and has a cooldown',()=>{
  const g=createGame();g.enemies=[{x:970,y:960,hp:40,maxHp:40,tier:1,base:-1,cd:1,fear:0}];assert.equal(action(g,'roar'),true);assert.equal(g.enemies[0].fear,3);assert.equal(action(g,'roar'),false);update(g,.05);assert.ok(g.enemies[0].x>970);
});
test('walking respects buildings and map bounds',()=>{
  const g=createGame();g.player.x=16;g.player.y=16;update(g,.05,{x:-1,y:-1});assert.ok(g.player.x>=15);assert.ok(g.player.y>=15);
  const b=g.buildings[0];g.player.x=b.x-b.w/2-13;g.player.y=b.y;const x=g.player.x;update(g,.05,{x:1,y:0});assert.equal(g.player.x,x);
});
test('milestones advance one form at a time; spare DNA upgrades do not replay the transformation',()=>{
  const g=createGame();g.dna=2;update(g,.01);assert.equal(g.evolutions,0);
  g.pickups.push({...g.player,type:'dna',taken:false});update(g,.01);
  assert.equal(action(g,'evolve'),false);assert.equal(g.evolutions,0);assert.equal(g.dna,3);
  action(g,'interact');assert.equal(g.evolutions,1);assert.equal(g.dna,3);
  update(g,.01);assert.equal(g.evolutions,2);assert.equal(g.dna,0);
  g.rescued=1;g.dna=3;action(g,'evolve');update(g,.01);assert.equal(g.evolutions,2);
  g.rescued=2;update(g,.01);assert.equal(g.evolutions,3);
  const score=g.score;update(g,.01);assert.equal(g.score,score);assert.equal(g.evolutions,3);
  assert.equal(createGame().evolutions,0);
});
