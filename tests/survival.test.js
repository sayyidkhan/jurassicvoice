import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,action,update,blocked,distance,parseCommand,maxHealth,nearestInteract,continueEndless} from '../dist/core.js';

// A deterministic player drives only public movement/action rules. No teleporting,
// guard deletion, free DNA, invulnerability, or cooldown resets are used in this run.
function route(g,goal) {
  const step=20,side=121;
  const key=(x,y)=>y*side+x;
  const point=id=>({x:(id%side)*step,y:Math.floor(id/side)*step});
  const start=key(Math.round(g.player.x/step),Math.round(g.player.y/step));
  const end=key(Math.round(goal.x/step),Math.round(goal.y/step));
  const queue=[start],parents=new Map([[start,null]]);
  for(let head=0;head<queue.length;head++){
    const current=queue[head];
    if(current===end){const path=[];let id=current;while(id!==start){path.push(point(id));id=parents.get(id);}return path.reverse();}
    const p=point(current);
    for(const [dx,dy] of [[step,0],[-step,0],[0,step],[0,-step]]){
      const x=p.x+dx,y=p.y+dy,next=key(x/step,y/step);
      if(x<20||y<20||x>2380||y>2380||parents.has(next)||blocked(g,x,y))continue;
      parents.set(next,current);queue.push(next);
    }
  }
  throw new Error(`No walkable route to ${goal.x}, ${goal.y}`);
}

test('a normal campaign run raids, evolves, rescues, disables relays, destroys Lazarus and wins',()=>{
  const g=createGame(9);
  const say=text=>{const c=parseCommand(text);assert.ok(c,`Recognized ${text}`);return action(g,c.type,c.species);};
  function tick(input={x:0,y:0}){
    if(nearestInteract(g)?.type==='food')action(g,'interact');
    if(g.rescued>=2&&g.dna>=3&&g.player.hp<maxHealth(g)*.7)action(g,'evolve');
    action(g,'attack');
    // Roar at its full fear radius, before ranged enemies can fire.
    if(g.enemies.some(e=>distance(e,g.player)<280)&&g.player.roarCd===0)action(g,'roar');
    update(g,.05,input);
    assert.equal(g.dead,false,`Survived at ${g.time.toFixed(1)}s with ${g.rescued} rescues, hunger ${g.player.hunger.toFixed(1)}, evolution ${g.player.evolution}, level ${g.level}, assault ${g.campaign.assaultRemaining.toFixed(1)}`);
  }
  function walk(goal){
    for(const waypoint of route(g,goal)){
      let steps=0;
      while(distance(g.player,waypoint)>7&&!g.won){
        assert.ok(++steps<100,`Movement reaches ${waypoint.x}, ${waypoint.y}`);
        tick({x:waypoint.x-g.player.x,y:waypoint.y-g.player.y,sprint:g.campaign.assaultStarted});
      }
    }
  }
  assert.equal(say('eat'),true);
  for(const target of [{x:1150,y:940},{x:940,y:1110},{x:920,y:1270}])walk(target);
  assert.equal(g.evolutions,2,'After the first meal, picking up the third vial triggers Rexcaldera');
  assert.equal(g.player.evolution,1);
  const beforeHealth=maxHealth(g);
  assert.ok(beforeHealth>100);
  // Attack a nearby car using the same cooldown-driven tick as combat.
  const car=g.props.filter(c=>!c.ruined).sort((a,b)=>distance(a,g.player)-distance(b,g.player))[0];
  walk({x:car.x+30,y:car.y});
  for(let i=0;i<20&&!car.ruined;i++)tick();
  assert.equal(car.ruined,true);

  for(const [index,base] of g.bases.entries()){
    walk(base);
    let frames=0;
    while(g.enemies.some(e=>e.base===index)||base.cageHp>0){
      assert.ok(++frames<2000,'Base can be cleared without a deadlock');
      const guard=g.enemies.filter(e=>e.base===index).sort((a,b)=>distance(a,g.player)-distance(b,g.player))[0];
      const target=guard||base;
      tick(distance(g.player,target)>40?{x:target.x-g.player.x,y:target.y-g.player.y}:{x:0,y:0});
    }
    walk(base);
    assert.equal(say(`rescue ${base.species==='trike'?'triceratops':'T rex'}`),true);
    assert.equal(say(base.species==='trike'?'triceratops':'T rex'),true);
    assert.equal(g.player.species,base.species);
  }
  assert.equal(g.rescued,2);
  tick();assert.equal(g.evolutions,3,'Reuniting the pack unlocks the final form');
  assert.deepEqual(g.unlocked,['raptor','trike','rex']);
  assert.ok(g.score>=1500);
  assert.ok(g.level>=2,'Survival time and chaos increase the threat');
  for(const site of [...g.campaign.relays,g.campaign.hq]){
    walk(site);
    let attempts=0;
    while(site.hp>0){
      assert.ok(++attempts<2000,'Campaign site can be cleared');
      const guard=g.enemies.filter(e=>e.hp>0&&e.objectiveId===site.id).sort((a,b)=>distance(a,g.player)-distance(b,g.player))[0];
      const target=guard||site;
      tick(distance(g.player,target)>40?{x:target.x-g.player.x,y:target.y-g.player.y}:{x:0,y:0});
    }
  }
  assert.equal(g.campaign.assaultStarted,true);
  const assaultStart=g.time;
  // Move between the nearby supply store and core, using normal food restocks.
  const hq=g.campaign.hq;
  while(!g.won){
    for(const point of [{x:hq.x-140,y:hq.y},{x:1800,y:1800},{x:2380,y:1800},{x:2380,y:2380},{x:1800,y:2380}]){if(g.won)break;walk(point);}
    assert.ok(g.time-assaultStart<92,'Counterattack has a bounded duration');
  }
  assert.equal(g.dead,false);assert.equal(g.campaign.wavesSpawned,3);
  assert.equal(g.campaign.assaultRemaining,0);assert.ok(g.campaign.completedAt>0);
  const snapshot={time:g.time,score:g.score,hp:g.player.hp};update(g,.05,{x:1,y:0});
  assert.deepEqual({time:g.time,score:g.score,hp:g.player.hp},snapshot,'Victory freezes the run');
  assert.equal(continueEndless(g),true);update(g,.05);assert.equal(g.mode,'endless');assert.equal(g.won,false);assert.ok(g.time>snapshot.time);

});

test('all three food businesses can be raided',()=>{
  for(const type of ['RESTAURANT','SUPERMARKET','BUTCHER']){
    const g=createGame(9),store=g.buildings.find(b=>b.type===type);
    assert.ok(store,`${type} exists in the city`);
    g.player.x=store.x+store.w/2+20;g.player.y=store.y;g.player.hunger=20;
    assert.equal(action(g,'interact'),true);
    assert.equal(g.player.hunger,75);
    assert.equal(store.raidedAt,g.time);
  }
});

test('police, infantry and elite waves scale health, pressure and damage',()=>{
  const waves=[];
  for(const seconds of [0,71,141,281]){
    const g=createGame(9);g.time=seconds;
    // Sample a patrol under the chosen threat without relying on one spawn angle.
    for(let i=0;i<100&&!g.enemies.some(e=>e.base===-1);i++){g.spawnClock=0;update(g,.05);}
    const patrol=g.enemies.find(e=>e.base===-1);assert.ok(patrol);
    g.player.x=patrol.x;g.player.y=patrol.y;patrol.cd=0;
    const hp=g.player.hp;update(g,.05);
    waves.push({tier:patrol.tier,hp:patrol.maxHp,interval:g.spawnClock,damage:hp-g.player.hp});
  }
  assert.deepEqual(waves.map(w=>w.tier),[1,2,3,3]);
  for(let i=1;i<waves.length;i++){
    assert.ok(waves[i].hp>waves[i-1].hp,'Later enemies have more health');
    assert.ok(waves[i].interval<waves[i-1].interval,'Later enemies arrive more frequently');
    assert.ok(waves[i].damage>waves[i-1].damage,'Later enemies inflict more damage');
  }
});
