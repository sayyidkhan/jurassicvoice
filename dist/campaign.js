export const ASSAULT_SECONDS=90;
export const CAMPAIGN_STAGES=['SURVIVE','EVOLVE','LIBERATE','RETALIATE','LAZARUS','RECLAIM'];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export function createCampaign(){
  return {relays:[
    {id:'relay-west',name:'WEST RELAY',x:350,y:360,hp:180,maxHp:180,disabled:false,guardsSpawned:false},
    {id:'relay-east',name:'EAST RELAY',x:2060,y:1200,hp:180,maxHp:180,disabled:false,guardsSpawned:false},
    {id:'relay-south',name:'SOUTH RELAY',x:350,y:2150,hp:180,maxHp:180,disabled:false,guardsSpawned:false},
  ],hq:{id:'lazarus',name:'LAZARUS CORE',x:2060,y:2070,hp:650,maxHp:650,destroyed:false,guardsSpawned:false},assaultRemaining:ASSAULT_SECONDS,assaultStarted:false,wavesSpawned:0,completedAt:null};
}
export function campaignStage(g){
  if(g.mode==='endless')return 7;
  if(g.won)return 6;
  if(!g.raids)return 0;
  if(!g.evolutions)return 1;
  if(g.rescued<2)return 2;
  if(g.campaign.relays.some(r=>!r.disabled))return 3;
  if(!g.campaign.hq.destroyed)return 4;
  return 5;
}
export function siteUnlocked(g,site){
  if(g.mode==='endless')return false;
  const stage=campaignStage(g);return site.id==='lazarus'?stage>=4:stage>=3;
}
export function campaignProgress(g){
  const c=g.campaign;
  return Math.min(100,Math.floor((Number(g.raids>0)+Number(g.evolutions>0)+Math.min(2,g.rescued)+c.relays.filter(r=>r.disabled).length+Number(c.hq.destroyed)+(c.assaultStarted?1-c.assaultRemaining/ASSAULT_SECONDS:0))/9*100));
}
export function campaignChecklist(g){
  const c=g.campaign;
  return [
    {label:'Raid your first food store',value:`${Math.min(1,g.raids)} / 1`,done:g.raids>0},
    {label:'Evolve with stolen DNA',value:`${Math.min(1,g.evolutions)} / 1`,done:g.evolutions>0},
    {label:'Rescue the triceratops and T. rex',value:`${g.rescued} / 2`,done:g.rescued>=2},
    {label:'Disable the military relays',value:`${c.relays.filter(r=>r.disabled).length} / 3`,done:c.relays.every(r=>r.disabled)},
    {label:'Destroy the Lazarus core',value:c.hq.destroyed?'DESTROYED':siteUnlocked(g,c.hq)?'ACTIVE':'LOCKED',done:c.hq.destroyed},
    {label:'Survive the counterattack',value:c.assaultStarted?`${Math.ceil(c.assaultRemaining)}s remaining`:`${ASSAULT_SECONDS} seconds`,done:c.completedAt!==null},
  ];
}
export function campaignObjective(g){
  const stage=campaignStage(g),c=g.campaign;
  const nearest=list=>list.slice().sort((a,b)=>dist(a,g.player)-dist(b,g.player))[0];
  const food=()=>nearest(g.buildings.filter(b=>b.food&&g.time-b.raidedAt>25));
  const siteMission=(target,chapter,title)=>{
    const guards=g.enemies.filter(e=>e.hp>0&&e.objectiveId===target.id).length;
    return{chapter,title,description:guards?`Defeat ${guards} ${guards===1?'guard':'guards'}, then attack the ${target.id==='lazarus'?'core':'relay'}.`:`Attack the ${target.id==='lazarus'?'core':'relay'} · ${Math.ceil(target.hp)} / ${target.maxHp} integrity.`,target,kind:'site'};
  };
  if(stage===0)return{chapter:'01 / SURVIVE',title:'Find your first meal.',description:'Raid a food store. Stay alive to free your pack.',target:food(),kind:'food'};
  if(stage===1)return g.dna>=3?{chapter:'02 / EVOLVE',title:'Turn their work against them.',description:'Press Q or say “evolve” to grow stronger.'}:{chapter:'02 / EVOLVE',title:'Collect stolen DNA.',description:`Find ${3-g.dna} more DNA vials, then evolve.`,target:nearest(g.pickups.filter(p=>!p.taken)),kind:'dna'};
  if(stage===2)return{chapter:'03 / LIBERATE',title:'Free the other captives.',description:`Pack ${g.rescued}/2 · Defeat guards, break the cage, then rescue.`,target:nearest(g.bases.filter(b=>!b.rescued)),kind:'base'};
  if(stage===3)return siteMission(nearest(c.relays.filter(r=>!r.disabled)),'04 / RETALIATE',`Disable military control · ${c.relays.filter(r=>r.disabled).length}/3`);
  if(stage===4)return siteMission(c.hq,'05 / LAZARUS','End the resurrection program.');
  if(stage===5)return{chapter:'06 / RECLAIM',title:'Survive the counterattack.',description:`${Math.ceil(c.assaultRemaining)}s left · Three military waves. Keep moving and raid food.`,target:food(),kind:'food'};
  if(stage===6)return{chapter:'CAMPAIGN COMPLETE',title:'Isla Metro is yours.',description:'The captives are free. Lazarus is gone.'};
  return{chapter:'ENDLESS RAMPAGE',title:'How long can you reign?',description:'Your campaign is complete. Survive and beat your chaos record.',target:food(),kind:'food'};
}
