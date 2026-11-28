import {STORY_TIMING} from './story-timing.js';

export const STORY_CHAPTERS = [
  {
    id: 'fossil', label: '01 / RESURRECTION', title: 'They brought him back.',
    annotation: 'LAZARUS PROGRAM · SPECIMEN R–00', position: '62% 45%', duration: STORY_TIMING.fossil.duration,
    narration: 'Once a fossil. Lazarus brought him back.',
    shots: [
      {id:'01-fossil',name:'Buried for 66 million years',image:'shots/01-fossil.jpg',focus:'50% 45%',mobileFocus:'78% 42%',motion:'push',effect:'dust',caption:'Once a fossil.'},
      {id:'02-resurrection',name:'The Lazarus program',image:'shots/02-resurrection.jpg',focus:'50% 44%',mobileFocus:'50% 40%',motion:'rise',effect:'scan',caption:'Lazarus brought him back.'},
    ],
  },
  {
    id: 'memory', label: '02 / MEMORY', title: 'He remembered everything.',
    annotation: 'NEURAL RESET · FAILED', position: '73% 35%', duration: STORY_TIMING.memory.duration,
    narration: 'They tortured him. He remembered every experiment.',
    shots: [
      {id:'03-experiments',name:'Test. Break. Repeat.',image:'shots/03-experiments.jpg',focus:'50% 43%',mobileFocus:'82% 42%',motion:'drift',effect:'scan',caption:'They tortured him.'},
      {id:'04-memory',name:'The reset never worked',image:'shots/04-memory.jpg',focus:'50% 42%',mobileFocus:'53% 42%',motion:'push',effect:'memory',caption:'He remembered every experiment.'},
    ],
  },
  {
    id: 'breach', label: '03 / CONTAINMENT', title: 'One mistake was enough.',
    annotation: 'RESTRAINT FAILURE · ISLA METRO', position: '82% 48%', duration: STORY_TIMING.breach.duration,
    narration: 'One loose restraint. The researchers died. Zero escaped.',
    shots: [
      {id:'05-lapse',name:'One loose restraint',image:'shots/05-lapse.jpg',focus:'50% 48%',mobileFocus:'49% 48%',motion:'push',effect:'dust',caption:'One loose restraint.'},
      {id:'06-escape',name:'Containment is over',image:'raptor-zero.png',focus:'66% 43%',mobileFocus:'82% 40%',motion:'pull',effect:'alarm',caption:'The researchers died. Zero escaped.'},
    ],
  },
  {
    id: 'uprising', label: '04 / RECLAMATION', title: 'Their world. Again.',
    annotation: 'OBJECTIVE · FREE THE OTHERS', position: '65% 45%', duration: STORY_TIMING.uprising.duration,
    narration: 'Now he’ll free the other dinosaurs. And take their world back.',
    shots: [
      {id:'07-captives',name:'He was never the only one',image:'shots/07-captives.jpg',focus:'51% 43%',mobileFocus:'55% 43%',motion:'drift',effect:'rain',caption:'Now he’ll free the other dinosaurs.'},
      {id:'08-uprising',name:'Their world. Again.',image:'shots/08-uprising.jpg',focus:'59% 44%',mobileFocus:'60% 44%',motion:'pull',effect:'embers',caption:'And take their world back.'},
    ],
  },
];

export const STORY_GAP = .15;
export const STORY_MAX_SECONDS = 20;
export const STORY_ENDING = {audio:'raptor-roar.mp3',duration:2.1,caption:'[Raptor roars]'};
export const STORY_DURATION = STORY_CHAPTERS.reduce((sum,c)=>sum+c.duration+STORY_GAP,0)+STORY_ENDING.duration;
for(const chapter of STORY_CHAPTERS)for(const [i,shot]of chapter.shots.entries()){
  shot.at=STORY_TIMING[chapter.id].cuts[i];
  shot.animation=`loops/${shot.id}.gif`;
  shot.video=`loops/${shot.id}.mp4`;
}

// The audio clock owns both the picture cut and its camera movement.
export function storyShotAt(chapter,progress=0){
  const time=Number.isFinite(progress)?Math.max(0,Math.min(1,progress)):0;
  const index=Math.max(0,chapter.shots.findLastIndex(shot=>shot.at<=time));
  const shot=chapter.shots[index],end=chapter.shots[index+1]?.at??1;
  return{shot,index,progress:Math.min(1,(time-shot.at)/(end-shot.at))};
}
