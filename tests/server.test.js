import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createGameServer} from '../server.js';
import {STORY_CHAPTERS} from '../dist/story-data.js';
import {CAT_LINES,createCatMilestones} from '../dist/cat-commentary.js';
import {createGame} from '../dist/core.js';

async function serve(t,options){
  const server=createGameServer(options);server.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}));
  const origin=`http://127.0.0.1:${server.address().port}`;
  return {origin,post:(body='v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n',headers={})=>fetch(origin+'/api/realtime/session',{method:'POST',headers:{Origin:origin,'Content-Type':'application/sdp',...headers},body})};
}
test('the server serves game assets but never environment files or API keys',async t=>{
  const key='test-secret-not-a-real-key';const {origin}=await serve(t,{apiKey:key,fetchImpl:()=>{throw Error('No network expected');}});
  const page=await fetch(origin);assert.equal(page.status,200);assert.match(await page.text(),/Jurassic Whisperer/);
  for(const [path,expected] of [['/robots.txt',/^User-agent: \*\r?\nDisallow: \/api\//],['/llm.txt',/^# Jurassic Whisperer/]]){
    const response=await fetch(origin+path);assert.equal(response.status,200);assert.equal(response.headers.get('Content-Type'),'text/plain; charset=utf-8');assert.match(await response.text(),expected);
    const head=await fetch(origin+path,{method:'HEAD'});assert.equal(head.status,200);assert.equal(head.headers.get('Content-Type'),'text/plain; charset=utf-8');assert.equal(await head.text(),'');
  }
  const timing=await fetch(origin+'/story-timing.js');assert.equal(timing.status,200);assert.match(await timing.text(),/STORY_TIMING/);
  for(const name of ['echo-raptor','rexcaldera','vox-aegis']){
    const clip=await fetch(`${origin}/assets/evolution/${name}.mp4`,{headers:{Range:'bytes=0-15'}});
    assert.equal(clip.status,206);assert.equal(clip.headers.get('content-type'),'video/mp4');assert.match(Buffer.from(await clip.arrayBuffer()).toString('ascii'),/ftyp/);
    assert.equal((await fetch(`${origin}/assets/evolution/${name}.jpg`,{method:'HEAD'})).status,200);
  }
  const config=await fetch(origin+'/api/voice-config');assert.deepEqual(await config.json(),{configured:true,model:'gpt-realtime-2.1-mini'});
  for(const name of ['raptor','trike','rex']){
    const model=await fetch(origin+`/assets/models/${name}.glb`);assert.equal(model.status,200);assert.equal(model.headers.get('Content-Type'),'model/gltf-binary');
    assert.equal(Buffer.from(await model.arrayBuffer()).toString('ascii',0,4),'glTF');
  }
  const texture=await fetch(origin+'/assets/textures/asphalt_02_diff.jpg');assert.equal(texture.status,200);assert.equal(texture.headers.get('Content-Type'),'image/jpeg');
  const artwork=await fetch(origin+'/assets/story/raptor-zero.png');assert.equal(artwork.status,200);assert.equal(artwork.headers.get('Content-Type'),'image/png');
  for(const shot of STORY_CHAPTERS.flatMap(chapter=>chapter.shots)){
    for(const [path,type]of [[shot.image,null],[shot.animation,'image/gif'],[shot.video,'video/mp4']]){const response=await fetch(origin+'/assets/story/'+path);assert.equal(response.status,200,path);if(type)assert.equal(response.headers.get('Content-Type'),type);assert.ok((await response.arrayBuffer()).byteLength>10000);}
  }
  for(const name of ['fossil','memory','breach','uprising','darkness-is-coming','raptor-roar']){
    const narration=await fetch(origin+`/assets/story/${name}.mp3`);assert.equal(narration.status,200);assert.equal(narration.headers.get('Content-Type'),'audio/mpeg');assert.ok((await narration.arrayBuffer()).byteLength>10000);
  }
  const guide=await fetch(origin+'/assets/tutorial/voice-guide.mp3');assert.equal(guide.status,200);assert.equal(guide.headers.get('Content-Type'),'audio/mpeg');assert.ok((await guide.arrayBuffer()).byteLength>10000);
  const catImage=await fetch(origin+'/assets/cat/coach.jpg',{method:'HEAD'});
  assert.equal(catImage.status,200);assert.equal(catImage.headers.get('Content-Type'),'image/jpeg');
  const credits=await fetch(origin+'/assets/cat/credits.txt');
  assert.equal(credits.status,200);assert.match(await credits.text(),/Wikimedia Commons/);
  for(const key of Object.keys(CAT_LINES)){
    for(const [ext,type] of [['mp3','audio/mpeg'],['gif','image/gif'],['jpg','image/jpeg']]){
      const path=`/assets/cat/${key}.${ext}`;
      const response=await fetch(origin+path,{method:'HEAD'});
      assert.equal(response.status,200,path);assert.equal(response.headers.get('Content-Type'),type);
    }
  }
  assert.equal((await fetch(origin+'/assets/models/../../.env')).status,404);
  for(const path of ['/.env','/.env.example','/server.js','/../.env','/%2eenv','/.git/config']){const response=await fetch(origin+path);assert.equal(response.status,404);assert.ok(!(await response.text()).includes(key));}
});
test('cat commentary greets milestones once and resets with a new hunt',()=>{
  const game=createGame(),cat=createCatMilestones();
  assert.equal(cat.next(game),null);
  game.raids=1;assert.equal(cat.next(game),'raid');
  game.raids=2;assert.equal(cat.next(game),null);
  game.evolutions=1;game.rescued=1;
  assert.equal(cat.next(game),'rescue');assert.equal(cat.next(game),'evolve');assert.equal(cat.next(game),null);
  cat.reset();assert.equal(cat.next(createGame()),null);assert.equal(cat.next(game),'rescue');
});
test('session relay uses server credentials and the exact configured model',async t=>{
  let captured;const {post}=await serve(t,{apiKey:'test-secret',model:'gpt-realtime-2.1-mini',fetchImpl:async(url,options)=>{captured={url,options};return new Response('v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n');}});
  const response=await post();assert.equal(response.status,200);assert.equal(response.headers.get('Content-Type'),'application/sdp');
  assert.equal(captured.url,'https://api.openai.com/v1/realtime/calls');assert.equal(captured.options.headers.Authorization,'Bearer test-secret');
  const session=JSON.parse(captured.options.body.get('session'));assert.equal(session.model,'gpt-realtime-2.1-mini');assert.equal(session.tools[0].name,'control_dinosaur');assert.deepEqual(session.output_modalities,['text']);
  assert.ok(!(await response.text()).includes('test-secret'));
});
test('invalid origin, body, content type and oversized requests never reach OpenAI',async t=>{
  let calls=0;const {post}=await serve(t,{apiKey:'test-secret',fetchImpl:()=>{calls++;throw Error('Should not be called');}});
  assert.equal((await post(undefined,{Origin:'https://unrelated.example'})).status,403);
  assert.equal((await post('bad')).status,400);
  assert.equal((await post('{}',{'Content-Type':'application/json'})).status,415);
  assert.equal((await post('v=0\r\nm=audio'+'.'.repeat(65536))).status,413);assert.equal(calls,0);
});
test('missing credentials and upstream rejections produce redacted errors',async t=>{
  const missing=await serve(t,{apiKey:'',fetchImpl:()=>{throw Error('No key should mean no request');}});assert.equal((await missing.post()).status,503);
  const failing=await serve(t,{apiKey:'test-secret',fetchImpl:async()=>new Response('private upstream diagnostics test-secret',{status:401})});
  const response=await failing.post();assert.equal(response.status,502);assert.deepEqual(await response.json(),{error:'The OpenAI API key was rejected.',code:'upstream_401'});
});

test('animated scene media supports byte ranges and rejects invalid ranges',async t=>{
  const {origin}=await serve(t,{apiKey:''});const url=origin+'/assets/story/'+STORY_CHAPTERS[0].shots[0].video;
  const full=Buffer.from(await(await fetch(url)).arrayBuffer());
  for(const [range,start,end]of [['bytes=0-127',0,127],['bytes=-64',full.length-64,full.length-1],['bytes=128-',128,full.length-1]]){
    const part=await fetch(url,{headers:{Range:range}});assert.equal(part.status,206);assert.equal(part.headers.get('Content-Range'),`bytes ${start}-${end}/${full.length}`);assert.deepEqual(Buffer.from(await part.arrayBuffer()),full.subarray(start,end+1));
  }
  for(const range of ['bytes=999999999-','bytes=9-2','bytes=0-1,3-4','bytes=-0'])assert.equal((await fetch(url,{headers:{Range:range}})).status,416);
});
