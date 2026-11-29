export const CAT_LINES={
  'lock-in':{moment:'Getting started',headline:'LOCK IN, BRO.',caption:'One command at a time. You’ve got this.'},
  'practice':{moment:'Practice complete',headline:'CERTIFIED DINO WHISPERER',caption:'Three commands down. The cat approves.'},
  'raid':{moment:'First food raid',headline:'SNACK ACQUIRED',caption:'Excellent. Never rampage on an empty stomach.'},
  'evolve':{moment:'First evolution',headline:'BIG BRAIN, BIGGER CLAWS',caption:'You evolved. The city would like a word.'},
  'rescue':{moment:'First rescue',headline:'THE GROUP CHAT GREW',caption:'You freed a dinosaur. Now that’s a rescue.'},
  'berserk':{moment:'Berserk mode',headline:'ABSOLUTE MENACE MODE',caption:'Ten times the bite? Okay, bro. Go off.'},
  'assault':{moment:'Final counterattack',headline:'HOLD THE LINE, BRO',caption:'Ninety seconds. Keep moving. I believe in you.'},
  'retry':{moment:'Run ends',headline:'NINE LIVES. NEXT TRY.',caption:'A little setback. Lock in and go again.'},
  'victory':{moment:'Campaign victory',headline:'EXTINCTION? SKILL ISSUE.',caption:'You reclaimed the city. The cat demands credit.'},
};

const milestones=[
  ['assault',game=>game.campaign.assaultStarted],
  ['berserk',game=>game.player.berserkTime>0],
  ['rescue',game=>game.rescued>0],
  ['evolve',game=>game.evolutions>0],
  ['raid',game=>game.raids>0],
];

export function createCatMilestones(){
  const shown=new Set();
  return {
    reset(){shown.clear();},
    next(game){
      const hit=milestones.find(([key,reached])=>!shown.has(key)&&reached(game));
      if(!hit)return null;
      shown.add(hit[0]);
      return hit[0];
    },
  };
}
