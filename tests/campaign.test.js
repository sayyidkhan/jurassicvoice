import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,action,update,continueEndless,blocked} from '../dist/core.js';
import {campaignStage,campaignProgress,campaignChecklist,campaignObjective,ASSAULT_SECONDS} from '../dist/campaign.js';

const liberate=g=>{g.raids=1;g.evolutions=1;g.rescued=2;update(g,.05);};
test('campaign objectives advance from actual milestones and expose measurable progress',()=>{
  const g=createGame();assert.equal(campaignStage(g),0);assert.equal(campaignProgress(g),0);
  action(g,'interact');assert.equal(campaignStage(g),1);assert.match(campaignObjective(g).description,/3 more DNA/);
  g.dna=3;action(g,'evolve');assert.equal(campaignStage(g),2);
  g.rescued=2;assert.equal(campaignStage(g),3);assert.equal(campaignChecklist(g)[3].value,'0 / 3');
  g.campaign.relays.forEach(r=>r.disabled=true);assert.equal(campaignStage(g),4);
  g.campaign.hq.destroyed=true;assert.equal(campaignStage(g),5);assert.ok(campaignProgress(g)<100);
});
test('relays and headquarters cannot be destroyed before their prerequisites',()=>{
  const g=createGame();
  for(const site of [...g.campaign.relays,g.campaign.hq]){
    Object.assign(g.player,{x:site.x,y:site.y,attackCd:0});action(g,'attack');assert.equal(site.hp,site.maxHp);
  }
  liberate(g);assert.equal(g.enemies.filter(e=>e.objectiveId).length,9);
  update(g,.05);assert.equal(g.enemies.filter(e=>e.objectiveId).length,9,'Guards spawn once');
  const hq=g.campaign.hq;Object.assign(g.player,{x:hq.x,y:hq.y,attackCd:0});action(g,'attack');assert.equal(hq.hp,hq.maxHp);
});
test('site guards protect their power unit, disabled relays reward once, and remote guards persist',()=>{
  const g=createGame();liberate(g);const site=g.campaign.relays[0];
  Object.assign(g.player,{x:site.x,y:site.y,attackCd:0});action(g,'attack');assert.equal(site.hp,site.maxHp);
  assert.equal(g.enemies.filter(e=>e.objectiveId===g.campaign.relays[2].id).length,3);
  for(const enemy of g.enemies)if(enemy.objectiveId===site.id)enemy.hp=0;
  site.hp=1;g.player.attackCd=0;const dna=g.dna;action(g,'attack');assert.equal(site.disabled,true);assert.equal(g.dna,dna+1);
  const score=g.score;g.player.attackCd=0;action(g,'attack');assert.equal(g.score,score);assert.equal(g.dna,dna+1);
  g.player.x=2380;g.player.y=2380;update(g,.05);assert.equal(g.enemies.filter(e=>e.objectiveId===g.campaign.relays[2].id).length,3);
});
test('Lazarus destruction starts the counterattack, and defeat takes priority over a simultaneous timeout',()=>{
  const g=createGame();liberate(g);g.campaign.relays.forEach(r=>r.disabled=true);update(g,.05);
  const hq=g.campaign.hq;for(const enemy of g.enemies)if(enemy.objectiveId===hq.id)enemy.hp=0;
  Object.assign(g.player,{x:hq.x,y:hq.y,attackCd:0});hq.hp=1;action(g,'attack');
  assert.equal(hq.destroyed,true);assert.equal(g.campaign.assaultRemaining,ASSAULT_SECONDS);assert.equal(g.won,false);
  g.campaign.assaultRemaining=.01;g.player.hunger=0;g.player.hp=.1;update(g,.05);
  assert.equal(g.dead,true);assert.equal(g.won,false);assert.equal(g.campaign.completedAt,null);assert.equal(continueEndless(g),false);
});
test('victory awards once, freezes time and combat, and endless continues the same earned pack',()=>{
  const g=createGame();liberate(g);g.campaign.relays.forEach(r=>{r.disabled=true;r.guardsSpawned=true;});
  Object.assign(g.campaign.hq,{destroyed:true,guardsSpawned:true});Object.assign(g.campaign,{assaultStarted:true,assaultRemaining:.01,wavesSpawned:3});
  g.unlocked=['raptor','trike','rex'];g.enemies=[];g.spawnClock=100;update(g,.05);
  assert.equal(g.won,true);assert.equal(campaignProgress(g),100);assert.equal(campaignStage(g),6);
  const time=g.time,score=g.score;update(g,.05);assert.equal(g.time,time);assert.equal(g.score,score);assert.equal(action(g,'attack'),false);
  assert.equal(continueEndless(g),true);assert.deepEqual(g.unlocked,['raptor','trike','rex']);assert.equal(g.score,score);update(g,.05);assert.ok(g.time>time);assert.equal(campaignStage(g),7);
});
test('all campaign sites and their guarded approaches are clear across city seeds',()=>{
  for(const seed of [1,9,42,555,9999]){const g=createGame(seed);for(const site of [...g.campaign.relays,g.campaign.hq]){
    assert.equal(blocked(g,site.x,site.y),false);
    for(const [x,y]of [[110,0],[-110,0],[0,110],[0,-110]])assert.equal(blocked(g,site.x+x,site.y+y),false);
  }}
});
