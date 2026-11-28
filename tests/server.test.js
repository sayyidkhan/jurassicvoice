import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createGameServer} from '../server.js';

async function serve(t,options){
  const server=createGameServer(options);server.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}));
  const origin=`http://127.0.0.1:${server.address().port}`;
  return {origin,post:(body='v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n',headers={})=>fetch(origin+'/api/realtime/session',{method:'POST',headers:{Origin:origin,'Content-Type':'application/sdp',...headers},body})};
}
test('the server serves game assets but never environment files or API keys',async t=>{
  const key='test-secret-not-a-real-key';const {origin}=await serve(t,{apiKey:key,fetchImpl:()=>{throw Error('No network expected');}});
  const page=await fetch(origin);assert.equal(page.status,200);assert.match(await page.text(),/Jurassic Voice/);
  const config=await fetch(origin+'/api/voice-config');assert.deepEqual(await config.json(),{configured:true,model:'gpt-realtime-2.1-mini'});
  for(const name of ['raptor','trike','rex']){
    const model=await fetch(origin+`/assets/models/${name}.glb`);assert.equal(model.status,200);assert.equal(model.headers.get('Content-Type'),'model/gltf-binary');
    assert.equal(Buffer.from(await model.arrayBuffer()).toString('ascii',0,4),'glTF');
  }
  const texture=await fetch(origin+'/assets/textures/asphalt_02_diff.jpg');assert.equal(texture.status,200);assert.equal(texture.headers.get('Content-Type'),'image/jpeg');
  assert.equal((await fetch(origin+'/assets/models/../../.env')).status,404);
  for(const path of ['/.env','/.env.example','/server.js','/../.env','/%2eenv','/.git/config']){const response=await fetch(origin+path);assert.equal(response.status,404);assert.ok(!(await response.text()).includes(key));}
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
