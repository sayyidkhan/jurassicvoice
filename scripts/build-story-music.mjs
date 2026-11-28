// Supply the CC BY 4.0 source MP3 documented in docs/MUSIC.md.
import {spawnSync} from 'node:child_process';
import {STORY_DURATION} from '../dist/story-data.js';
const source=process.argv[2];
if(!source)throw Error('Usage: node scripts/build-story-music.mjs /path/to/Darkness-is-Coming.mp3');
const duration=STORY_DURATION;
const credit='Darkness is Coming by Kevin MacLeod (incompetech.com), CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ — excerpt, normalized; playback adds fades.';
const r=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',source,'-t',String(duration),'-af','loudnorm=I=-20:TP=-3:LRA=8','-ar','44100','-c:a','libmp3lame','-b:a','128k','-metadata','title=Darkness is Coming — prologue excerpt','-metadata','artist=Kevin MacLeod','-metadata','comment='+credit,'dist/assets/story/darkness-is-coming.mp3'],{stdio:'inherit'});
if(r.status!==0)throw Error('Music excerpt encoding failed.');
console.log(`Prepared ${duration.toFixed(2)}s music bed; runtime mixes at 24% with fades.`);
