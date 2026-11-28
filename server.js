import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {loadEnvFile} from 'node:process';
import {createSessionConfig} from './realtime-session.js';

const assets=new Map([
  ['/','index.html'],['/index.html','index.html'],['/style.css','style.css'],
  ...['game','core','voice','realtime','commands','renderer3d','controls','audio'].map(name=>[`/${name}.js`,`${name}.js`]),
]);
for(const name of ['raptor','trike','rex'])assets.set(`/assets/models/${name}.glb`,`assets/models/${name}.glb`);
for(const name of ['asphalt_02','concrete_wall_003'])for(const map of ['diff','normal','rough'])assets.set(`/assets/textures/${name}_${map}.jpg`,`assets/textures/${name}_${map}.jpg`);
const contentTypes={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'text/javascript; charset=utf-8',glb:'model/gltf-binary',jpg:'image/jpeg'};

export function createGameServer({apiKey=process.env.OPENAI_API_KEY||'',model=process.env.OPENAI_REALTIME_MODEL||'gpt-realtime-2.1-mini',fetchImpl=fetch}={}){
  let requests=[];
  return createServer(async(req,res)=>{
    const send=(status,body,type='application/json')=>{
      if(res.destroyed)return;
      res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
      res.end(type==='application/json'?JSON.stringify(body):body);
    };
    try{
      const host=req.headers.host||'';
      const port=req.socket.localPort;
      if(![`localhost:${port}`,`127.0.0.1:${port}`].includes(host)){send(403,{error:'This server accepts local requests only.'});return;}
      const url=new URL(req.url,`http://${host}`);
      if(req.method==='GET'&&url.pathname==='/api/voice-config'){
        send(200,{configured:Boolean(apiKey.trim()),model});return;
      }
      if(url.pathname==='/api/realtime/session'){
        if(req.method!=='POST'){send(405,{error:'Use POST to start a voice session.'});return;}
        if(req.headers.origin!==`http://${host}`){send(403,{error:'Voice sessions must start from this game.'});return;}
        if(req.headers['content-type']?.split(';')[0]!=='application/sdp'){send(415,{error:'Expected an SDP offer.'});return;}
        if(!apiKey.trim()){send(503,{error:'OpenAI voice is not configured. Add OPENAI_API_KEY to .env and restart the server.',code:'missing_api_key'});return;}
        let bytes=0;const chunks=[];
        for await(const chunk of req){bytes+=chunk.length;if(bytes>65536){send(413,{error:'Voice session offer is too large.'});return;}chunks.push(chunk);}
        const sdp=Buffer.concat(chunks).toString('utf8');
        if(!sdp.startsWith('v=0')||!sdp.includes('m=audio')){send(400,{error:'Invalid voice session offer.'});return;}
        const now=Date.now();requests=requests.filter(t=>now-t<60000);
        if(requests.length>=10){send(429,{error:'Too many voice connection attempts. Wait a minute and retry.'});return;}requests.push(now);
        const controller=new AbortController();
        const cancel=()=>{if(!res.writableEnded)controller.abort();};res.on('close',cancel);
        try{
          const form=new FormData();form.set('sdp',sdp);form.set('session',JSON.stringify(createSessionConfig(model)));
          const upstream=await fetchImpl('https://api.openai.com/v1/realtime/calls',{
            method:'POST',headers:{Authorization:`Bearer ${apiKey}`},body:form,
            signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)]),
          });
          if(!upstream.ok){
            // Do not forward upstream payloads, request details, or credentials.
            await upstream.body?.cancel();
            const errors={401:'The OpenAI API key was rejected.',403:'This OpenAI project does not have access to the requested model.',429:'OpenAI usage or rate limit reached. Check project billing and limits.'};
            send(502,{error:errors[upstream.status]||'OpenAI could not start the voice session. Check the model and project configuration.',code:`upstream_${upstream.status}`});return;
          }
          const answer=await upstream.text();
          if(!answer.startsWith('v=0')){send(502,{error:'OpenAI returned an invalid voice connection answer.'});return;}
          send(200,answer,'application/sdp');
        }catch{send(502,{error:'Could not connect to OpenAI. Check the connection and try again.'});}
        finally{res.off('close',cancel);}
        return;
      }
      if(req.method!=='GET'&&req.method!=='HEAD'){send(405,{error:'Method not allowed.'});return;}
      const asset=assets.get(url.pathname);
      if(!asset){send(404,{error:'Not found.'});return;}
      const data=await readFile(new URL(`./dist/${asset}`,import.meta.url));
      send(200,req.method==='HEAD'?'':data,contentTypes[asset.split('.').at(-1)]);
    }catch{send(500,{error:'The game server could not complete this request.'});}
  });
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{loadEnvFile(fileURLToPath(new URL('./.env',import.meta.url)));}catch(error){if(error.code!=='ENOENT')throw error;}
  const port=Number(process.env.PORT||4173);
  const server=createGameServer();
  server.listen(port,'127.0.0.1',()=>console.log(`Jurassic Voice: http://localhost:${port}\nOpenAI voice: ${process.env.OPENAI_API_KEY?.trim()?'configured':'not configured (browser voice is available in controls)'}`));
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>server.close(()=>process.exit(0)));
}
