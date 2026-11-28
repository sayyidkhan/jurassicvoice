export const SIZE = 2400;
export const SPECIES = {
  raptor: { name: 'BLUE-STRIPED RAPTOR', speed: 170, damage: 30, health: 100, color: '#72958c' },
  trike: { name: 'TRICERATOPS', speed: 125, damage: 48, health: 175, color: '#b1a578' },
  rex: { name: 'TYRANNOSAURUS REX', speed: 145, damage: 65, health: 220, color: '#9caa79' },
};
export const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
export function parseCommand(raw) {
  const s=raw.toLowerCase().replace(/[^a-z0-9\s]/g,' ').replace(/\s+/g,' ').trim();
  if (/\b(stop|stay|halt)\b/.test(s)) return {type:'stop'};
  if (/\b(resume)\b/.test(s)) return {type:'resume'};
  if (/\b(pause)\b/.test(s)) return {type:'pause'};
  if (/\b(evolve|upgrade|evolution)\b/.test(s)) return {type:'evolve'};
  if (/\b(attack|smash|bite|destroy|fight)\b/.test(s)) return {type:'attack'};
  if (/\b(eat|feed|food|raid|rescue|free|interact)\b/.test(s)) return {type:'interact'};
  if (/\b(roar|rawr|scare)\b/.test(s)) return {type:'roar'};
  if (/\b(dodge|dash|evade)\b/.test(s)) return {type:'dodge'};
  if (/\b(sprint|run faster)\b/.test(s)) return {type:'sprint'};
  if (/\b(walk|slow down)\b/.test(s)) return {type:'walk'};
  if (/\b(north|up|forward)\b/.test(s)) return {type:'move',direction:'up'};
  if (/\b(south|down|back|backward)\b/.test(s)) return {type:'move',direction:'down'};
  if (/\b(east|right)\b/.test(s)) return {type:'move',direction:'right'};
  if (/\b(west|left)\b/.test(s)) return {type:'move',direction:'left'};
  // An action with a named target ("rescue triceratops") is not a species switch.
  if (/\b(triceratops|trike)\b/.test(s)) return {type:'switch',species:'trike'};
  if (/\b(t rex|tyrannosaurus|rex)\b/.test(s)) return {type:'switch',species:'rex'};
  if (/\b(raptor|blue)\b/.test(s)) return {type:'switch',species:'raptor'};
  return null;
}
export const DIRECTIONS={up:{x:-.707,y:-.707},down:{x:.707,y:.707},left:{x:-.707,y:.707},right:{x:.707,y:-.707}};
export function createGame(seed=9) {
  let n=seed;
  const rand=()=>{n=(n*1664525+1013904223)>>>0;return n/4294967296;};
  const g={time:0,score:0,level:1,dead:false,raids:0,evolutions:0,rescued:0,dna:0,unlocked:['raptor'],buildings:[],trees:[],props:[],pickups:[],enemies:[],particles:[],events:[],feedback:[],shots:[],spawnClock:4,
    player:{x:960,y:960,hp:100,hunger:100,stamina:100,sprinting:false,sprintExhausted:false,dodgeCd:0,dodgeTime:0,dodgeX:1,dodgeY:0,species:'raptor',evolution:0,facing:0,moving:false,attackCd:0,roarCd:0,flash:0,attackAnim:0},rand};
  const foods=['RESTAURANT','SUPERMARKET','BUTCHER'];
  for(let y=0;y<8;y++)for(let x=0;x<8;x++){
    const park=(x+y)%5===0;
    if(park){for(let t=0;t<7;t++)g.trees.push({x:x*300+105+rand()*160,y:y*300+105+rand()*160,size:18+rand()*17});continue;}
    const food=(x+y)%3===0;
    g.buildings.push({x:x*300+160,y:y*300+160,w:120+rand()*25,d:112+rand()*30,h:food?45:65+rand()*80,hp:food?110:150,maxHp:food?110:150,food,type:food?foods[(x+2*y)%3]:'RESIDENCE',color:Math.floor(rand()*4),raidedAt:-100,ruined:false});
    for(let t=0;t<2;t++)g.trees.push({x:x*300+90+t*175,y:y*300+265,size:17+rand()*9});
    g.props.push({x:x*300+38,y:y*300+150,w:19,d:40,h:15,hp:40,maxHp:40,type:'car',color:Math.floor(rand()*4),ruined:false});
    if((x+y)%2===0)g.pickups.push({x:x*300+262,y:y*300+120,type:'dna',taken:false});
  }
  // First meal and DNA are within sight of the spawn.
  g.buildings=g.buildings.filter(b=>distance(b,{x:1100,y:1090})>160);
  g.buildings.push({x:1060,y:1060,w:105,d:95,h:45,hp:110,maxHp:110,food:true,type:'RESTAURANT',color:0,raidedAt:-100,ruined:false});
  g.pickups.push({x:940,y:1110,type:'dna',taken:false},{x:1150,y:940,type:'dna',taken:false},{x:920,y:1270,type:'dna',taken:false});
  g.bases=[{x:1800,y:650,species:'trike',rescued:false,cageHp:120},{x:650,y:1850,species:'rex',rescued:false,cageHp:180}];
  for(const [i,b] of g.bases.entries()){
    g.buildings=g.buildings.filter(o=>distance(o,b)>220);
    g.trees=g.trees.filter(o=>distance(o,b)>180);
    for(let k=0;k<3+i;k++){const a=k*Math.PI*2/(3+i);g.enemies.push({x:b.x+Math.cos(a)*125,y:b.y+Math.sin(a)*125,hp:55+i*20,maxHp:55+i*20,tier:2+i,base:i,cd:1+k*.3,fear:0});}
  }
  return g;
}
export function maxHealth(g){return SPECIES[g.player.species].health+g.player.evolution*30;}
export function surfaceDistance(p,o){return Math.hypot(Math.max(0,Math.abs(p.x-o.x)-o.w/2),Math.max(0,Math.abs(p.y-o.y)-o.d/2));}
export function blocked(g,x,y){return x<15||y<15||x>SIZE-15||y>SIZE-15||g.buildings.some(b=>!b.ruined&&Math.abs(x-b.x)<b.w/2+12&&Math.abs(y-b.y)<b.d/2+12);}
function move(g,o,dx,dy){if(!blocked(g,o.x+dx,o.y))o.x+=dx;if(!blocked(g,o.x,o.y+dy))o.y+=dy;}
export function emit(g,text){g.events.push(text);}
function feedback(g,type,detail={}){g.feedback.push({type,...detail});if(g.feedback.length>80)g.feedback.shift();}
export function lineOfSight(g,a,b){
  const samples=Math.max(2,Math.ceil(distance(a,b)/15));
  for(let i=1;i<samples;i++){const t=i/samples;if(blocked(g,a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t))return false;}
  return true;
}
export function burst(g,x,y,color,count=12){for(let i=0;i<count;i++)g.particles.push({x,y,z:15,vx:(g.rand()-.5)*120,vy:(g.rand()-.5)*120,vz:40+g.rand()*90,life:.5+g.rand()*.5,color});}
export function nearestInteract(g){
  const p=g.player;
  const base=g.bases.find(b=>!b.rescued&&distance(p,b)<130);
  if(base)return {type:'base',target:base};
  const food=g.buildings.filter(b=>b.food&&surfaceDistance(p,b)<85&&g.time-b.raidedAt>25).sort((a,b)=>distance(p,a)-distance(p,b))[0];
  if(food)return {type:'food',target:food};
  return null;
}
export function action(g,type,argument){
  if(g.dead)return false;
  const p=g.player;
  if(type==='dodge'){
    if(p.dodgeCd>0||p.stamina<24)return false;
    const dir=argument&&Number.isFinite(argument.x)&&Number.isFinite(argument.y)&&Math.hypot(argument.x,argument.y)>.05?argument:{x:Math.cos(p.facing),y:Math.sin(p.facing)};
    const length=Math.hypot(dir.x,dir.y);p.dodgeX=dir.x/length;p.dodgeY=dir.y/length;p.facing=Math.atan2(dir.y,dir.x);
    p.stamina-=24;p.dodgeCd=1.15;p.dodgeTime=.24;feedback(g,'dodge');return true;
  }
  if(type==='switch'){
    if(!g.unlocked.includes(argument)){emit(g,'Rescue this dinosaur from a military base first.');return false;}
    const ratio=p.hp/maxHealth(g);p.species=argument;p.hp=maxHealth(g)*ratio;emit(g,`${SPECIES[argument].name} selected`);return true;
  }
  if(type==='evolve'){
    if(g.dna<3){emit(g,'Find 3 purple DNA vials to evolve.');return false;}
    g.dna-=3;p.evolution++;g.evolutions++;p.hp=maxHealth(g);p.stamina=100;p.hunger=Math.min(100,p.hunger+25);g.score+=200;burst(g,p.x,p.y,'#c59aff',30);feedback(g,'evolve');emit(g,'EVOLVED · More health, stronger attacks, faster movement.');return true;
  }
  if(type==='interact'){
    const item=nearestInteract(g);
    if(!item){emit(g,'Get closer to a food store or a rescue cage.');return false;}
    const b=item.target;
    if(item.type==='food'){b.raidedAt=g.time;p.hunger=Math.min(100,p.hunger+55);p.hp=Math.min(maxHealth(g),p.hp+20);g.score+=80;g.raids++;burst(g,b.x,b.y,'#c7f56c');feedback(g,'pickup',{value:80});emit(g,`${b.type} raided · +55 food · +20 health`);return true;}
    const index=g.bases.indexOf(b);
    if(g.enemies.some(e=>e.base===index&&e.hp>0)){emit(g,'Defeat the base guards before rescuing the dinosaur.');return false;}
    if(b.cageHp>0){emit(g,'Smash the cage with your attack to free the dinosaur.');return false;}
    b.rescued=true;g.rescued++;g.unlocked.push(b.species);g.score+=600;burst(g,b.x,b.y,'#f6b36e',30);emit(g,`${SPECIES[b.species].name} rescued! Select it below or say its name.`);return true;
  }
  if(type==='roar'){
    if(p.roarCd>0){emit(g,`Roar ready in ${Math.ceil(p.roarCd)}s`);return false;}
    p.roarCd=8;g.enemies.forEach(e=>{if(distance(p,e)<280)e.fear=3;});g.particles.push({x:p.x,y:p.y,life:1,ring:true,color:'#c7f56c'});feedback(g,'roar');emit(g,'ROAR · Nearby enemies retreat for 3 seconds.');return true;
  }
  if(type==='attack'){
    if(p.attackCd>0)return false;
    p.attackCd=.42;p.attackAnim=.25;
    const damage=SPECIES[p.species].damage+p.evolution*12;
    const range=p.species==='rex'?110:p.species==='trike'?95:80;
    feedback(g,'attack');
    const target=g.enemies.filter(e=>e.hp>0&&distance(e,p)<range&&lineOfSight(g,p,e)).sort((a,b)=>distance(a,p)-distance(b,p))[0];
    if(target)p.facing=Math.atan2(target.y-p.y,target.x-p.x);
    for(const e of g.enemies)if(e.hp>0&&distance(e,p)<range&&lineOfSight(g,p,e)){
      const angle=Math.atan2(e.y-p.y,e.x-p.x)-p.facing;
      if(Math.cos(angle)<-.15)continue;
      e.hp-=damage;feedback(g,'hit',{x:e.x,y:e.y,value:damage,killed:e.hp<=0});burst(g,e.x,e.y,'#eac391',6);if(e.hp<=0){g.score+=e.tier*45;if(g.rand()<.28)g.pickups.push({x:e.x,y:e.y,type:'dna',taken:false});}
    }
    for(const b of [...g.buildings,...g.props])if(!b.ruined&&surfaceDistance(p,b)<range-20){b.hp-=damage;feedback(g,'impact',{x:b.x,y:b.y,value:damage});burst(g,b.x,b.y,'#b9b29b',8);if(b.hp<=0){b.ruined=true;g.score+=b.type==='car'?50:120;feedback(g,'destroy');burst(g,b.x,b.y,'#b8aa89',25);}}
    for(const b of g.bases)if(!b.rescued&&b.cageHp>0&&distance(p,b)<130){b.cageHp=Math.max(0,b.cageHp-damage);burst(g,b.x,b.y,'#f4b87e',6);}
    return true;
  }
  return false;
}
export function update(g,dt,input={x:0,y:0}){
  if(g.dead)return;
  dt=Math.min(dt,.05);g.time+=dt;const p=g.player;
  const oldLevel=g.level;g.level=1+Math.floor(g.time/35)+Math.floor(g.score/1800);
  if(g.level!==oldLevel)emit(g,`THREAT ${g.level} · ${g.level<3?'More police patrols':g.level<5?'US infantry deployed':'Elite US soldiers deployed'}`);
  p.attackCd=Math.max(0,p.attackCd-dt);p.attackAnim=Math.max(0,p.attackAnim-dt);p.roarCd=Math.max(0,p.roarCd-dt);p.flash=Math.max(0,p.flash-dt);p.dodgeCd=Math.max(0,p.dodgeCd-dt);
  p.hunger=Math.max(0,p.hunger-dt*(.75+g.level*.06));if(p.hunger===0)p.hp-=dt*5;
  const length=Math.hypot(input.x,input.y);p.moving=length>.01||p.dodgeTime>0;
  if(p.stamina>=22)p.sprintExhausted=false;
  p.sprinting=Boolean(input.sprint&&length>.01&&!p.sprintExhausted&&p.stamina>0&&p.dodgeTime<=0);
  if(p.sprinting){p.stamina=Math.max(0,p.stamina-dt*28);if(p.stamina===0)p.sprintExhausted=true;}
  else if(p.dodgeTime<=0)p.stamina=Math.min(100,p.stamina+dt*20);
  if(p.dodgeTime>0){move(g,p,p.dodgeX*dt*370,p.dodgeY*dt*370);p.dodgeTime=Math.max(0,p.dodgeTime-dt);}
  else if(length>.01){const speed=(SPECIES[p.species].speed+Math.min(40,p.evolution*5))*(p.hunger<15?.75:1)*(p.sprinting?1.65:1)*Math.min(1,length);move(g,p,input.x/length*dt*speed,input.y/length*dt*speed);p.facing=Math.atan2(input.y,input.x);}
  for(const d of g.pickups)if(!d.taken&&distance(p,d)<32){d.taken=true;g.dna++;g.score+=25;feedback(g,'pickup',{value:25});burst(g,d.x,d.y,'#c59aff',9);emit(g,g.dna>=3?'DNA collected · Evolution available! Say “evolve” or press Q.':'DNA collected · '+g.dna+' / 3 to evolve');}
  g.spawnClock-=dt;
  if(g.spawnClock<=0){
    g.spawnClock=Math.max(1.4,6-g.level*.5);
    if(g.enemies.filter(e=>e.hp>0).length<Math.min(35,7+g.level*3)){
      const a=g.rand()*Math.PI*2;let x=Math.max(30,Math.min(SIZE-30,p.x+Math.cos(a)*520)),y=Math.max(30,Math.min(SIZE-30,p.y+Math.sin(a)*520));
      if(!blocked(g,x,y)){const tier=g.level>=5?3:g.level>=3?2:1;const hp=25+tier*13+g.level*3;g.enemies.push({x,y,hp,maxHp:hp,tier,base:-1,cd:1,fear:0});}
    }
  }
  for(const e of g.enemies){
    if(e.hp<=0)continue;
    const d=distance(p,e);e.cd-=dt;e.fear=Math.max(0,e.fear-dt);
    if(e.base>=0&&d>350)continue;
    if(d>700)continue;
    const dx=(p.x-e.x)/(d||1),dy=(p.y-e.y)/(d||1),speed=42+e.tier*12+Math.min(45,g.level*3);
    if(e.fear)move(g,e,-dx*speed*dt*1.8,-dy*speed*dt*1.8);
    else{
      if(d>(e.tier===1?28:115))move(g,e,dx*speed*dt,dy*speed*dt);
      const range=e.tier===1?42:230;
      if(d<range&&e.cd<=0){
        const obstructed=Array.from({length:9},(_,i)=>{const t=(i+1)/10;return blocked(g,e.x+(p.x-e.x)*t,e.y+(p.y-e.y)*t);}).some(Boolean);
        if(!obstructed&&p.dodgeTime<=0){p.hp-=e.tier===1?4:4+e.tier*2+Math.floor(g.level/3);p.flash=.18;feedback(g,'damage',{x:e.x,y:e.y});if(e.tier>1)g.shots.push({x:e.x,y:e.y,tx:p.x,ty:p.y,life:.12});}
        e.cd=e.tier===1?1:1.8;
      }
    }
  }
  g.enemies=g.enemies.filter(e=>e.hp>0&&(e.base>=0||distance(p,e)<1000));
  for(const f of g.particles){f.life-=dt;if(!f.ring){f.x+=f.vx*dt;f.y+=f.vy*dt;f.z+=f.vz*dt;f.vz-=230*dt;}}
  g.particles=g.particles.filter(f=>f.life>0);g.shots=g.shots.filter(s=>(s.life-=dt)>0);
  if(p.hp<=0){p.hp=0;g.dead=true;emit(g,'The city claimed another survivor.');}
}
