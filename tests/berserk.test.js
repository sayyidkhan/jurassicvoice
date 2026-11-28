import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,action,update,biteDamage,biteMultiplier,RAGE} from '../dist/core.js';
function arena(){const g=createGame(9);g.buildings=[];g.props=[];g.bases=[];g.enemies=[];g.pickups=[];g.spawnClock=9999;return g;}
function advance(g,seconds){for(let i=0;i<Math.ceil(seconds/.05);i++)update(g,.05);}
function trigger(g){for(let i=0;i<3;i++){assert.equal(action(g,'roar'),true);if(i<2)advance(g,1);}}
test('roar is blocked before one second and ready again at one second',()=>{
 const g=arena();assert.equal(action(g,'roar'),true);
 advance(g,.95);assert.equal(action(g,'roar'),false);assert.equal(g.player.rageCharges,1);
 advance(g,.05);assert.equal(action(g,'roar'),true);assert.equal(g.player.rageCharges,2);
});
test('roar boosts actual bite damage, cannot stack during cooldown, and expires',()=>{
 const g=arena(),p=g.player;assert.equal(biteDamage(g),30);action(g,'roar');assert.equal(biteDamage(g),45);assert.equal(p.rageCharges,1);assert.equal(action(g,'roar'),false);assert.equal(p.rageCharges,1);
 g.enemies=[{x:p.x+30,y:p.y,hp:100,maxHp:100,tier:1,base:-1,cd:99,fear:3}];action(g,'attack');assert.equal(g.enemies[0].hp,55);
 advance(g,8.05);assert.equal(biteMultiplier(g),1);
});
test('third successful roar freezes combat for two seconds before ten seconds of 10x damage',()=>{
 const g=arena(),p=g.player;trigger(g);assert.equal(p.berserkIntro,2);assert.equal(p.berserkTime,10);assert.equal(p.rageCharges,0);assert.equal(biteDamage(g),300);
 g.enemies=[{x:p.x+20,y:p.y,hp:1000,maxHp:1000,tier:3,base:-1,cd:0,fear:0}];
 const enemyX=g.enemies[0].x;g.campaign.assaultStarted=true;const assault=g.campaign.assaultRemaining;
 const before={time:g.time,hp:p.hp,hunger:p.hunger,x:p.x,roar:p.roarCd};
 assert.equal(action(g,'attack'),false);assert.equal(action(g,'switch','raptor'),false);advance(g,1.95);
 assert.deepEqual({time:g.time,hp:p.hp,hunger:p.hunger,x:p.x,roar:p.roarCd},before);assert.equal(p.berserkTime,10);assert.equal(g.enemies[0].x,enemyX);assert.equal(g.campaign.assaultRemaining,assault);g.campaign.assaultStarted=false;
 advance(g,.05);assert.equal(p.berserkIntro,0);g.enemies=[{x:p.x+30,y:p.y,hp:1000,maxHp:1000,tier:1,base:-1,cd:99,fear:3}];action(g,'attack');assert.equal(g.enemies[0].hp,700);
 advance(g,10);assert.equal(p.berserkTime,0);assert.equal(p.berserkCooldown,30);assert.equal(biteDamage(g),30);
});
test('active roars cannot extend berserk, and recovery prevents building another charge',()=>{
 const g=arena(),p=g.player;trigger(g);advance(g,2);advance(g,8.05);const left=p.berserkTime;action(g,'roar');assert.equal(p.berserkTime,left);assert.equal(p.rageCharges,0);
 advance(g,2);assert.ok(p.berserkCooldown>29);advance(g,6.1);action(g,'roar');assert.equal(p.rageCharges,0);assert.equal(biteMultiplier(g),1.5);
 advance(g,24.1);action(g,'roar');assert.equal(p.rageCharges,1);
});
test('berserk multiplies evolved species damage by exactly 10 and new runs clear all rage',()=>{
 const g=arena();g.player.species='rex';g.player.evolution=2;assert.equal(biteDamage(g),89);trigger(g);assert.equal(biteDamage(g),890);
 const fresh=createGame(9);assert.equal(fresh.player.berserkTime,0);assert.equal(fresh.player.berserkCooldown,0);assert.equal(fresh.player.rageCharges,0);
 g.dead=true;const time=g.player.berserkIntro;update(g,.05);assert.equal(g.player.berserkIntro,time);
});
