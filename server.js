import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {loadEnvFile} from 'node:process';
import {exchangeRealtimeOffer,isVoiceOffer} from './realtime-session.js';
import {STORY_CHAPTERS} from './dist/story-data.js';
import {CAT_LINES} from './dist/cat-commentary.js';

const assets=new Map([
  ['/','index.html'],['/index.html','index.html'],['/style.css','style.css'],
  ['/robots.txt','robots.txt'],['/llm.txt','llm.txt'],
  ...['game','core','voice','realtime','commands','renderer3d','controls','audio','story','story-data','story-timing','campaign','cat-commentary'].map(name=>[`/${name}.js`,`${name}.js`]),
]);
for(const name of ['raptor','trike','rex'])assets.set(`/assets/models/${name}.glb`,`assets/models/${name}.glb`);
for(const name of ['asphalt_02','concrete_wall_003'])for(const map of ['diff','normal','rough'])assets.set(`/assets/textures/${name}_${map}.jpg`,`assets/textures/${name}_${map}.jpg`);
for(const shot of STORY_CHAPTERS.flatMap(chapter=>chapter.shots))for(const path of [shot.image,shot.animation,shot.video])assets.set(`/assets/story/${path}`,`assets/story/${path}`);
for(const name of ['fossil','memory','breach','uprising','darkness-is-coming','raptor-roar'])assets.set(`/assets/story/${name}.mp3`,`assets/story/${name}.mp3`);
assets.set('/assets/tutorial/voice-guide.mp3','assets/tutorial/voice-guide.mp3');
for(const form of ['echo-raptor','rexcaldera','vox-aegis'])for(const ext of ['mp4','jpg']){
  const path=`assets/evolution/${form}.${ext}`;assets.set('/'+path,path);
}
assets.set('/assets/cat/coach.jpg','assets/cat/coach.jpg');
assets.set('/assets/cat/credits.txt','assets/cat/credits.txt');
for(const key of Object.keys(CAT_LINES))for(const ext of ['mp3','gif','jpg']){
  const path=`assets/cat/${key}.${ext}`;
  assets.set(`/${path}`,path);
}
const contentTypes={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'text/javascript; charset=utf-8',txt:'text/plain; charset=utf-8',glb:'model/gltf-binary',jpg:'image/jpeg',png:'image/png',mp3:'audio/mpeg',gif:'image/gif',mp4:'video/mp4'};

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
        if(!isVoiceOffer(sdp)){send(400,{error:'Invalid voice session offer.'});return;}
        const now=Date.now();requests=requests.filter(t=>now-t<60000);
        if(requests.length>=10){send(429,{error:'Too many voice connection attempts. Wait a minute and retry.'});return;}requests.push(now);
        const controller=new AbortController();
        const cancel=()=>{if(!res.writableEnded)controller.abort();};res.on('close',cancel);
        try{
          const {status,body}=await exchangeRealtimeOffer({apiKey,model,sdp,fetchImpl,signal:controller.signal});
          send(status,body,status===200?'application/sdp':'application/json');
        }
        finally{res.off('close',cancel);}
        return;
      }
      if(req.method!=='GET'&&req.method!=='HEAD'){send(405,{error:'Method not allowed.'});return;}
      const asset=assets.get(url.pathname);
      if(!asset){send(404,{error:'Not found.'});return;}
      const data=await readFile(new URL(`./dist/${asset}`,import.meta.url));
      const type=contentTypes[asset.split('.').at(-1)];
      const headers={'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Accept-Ranges':'bytes'};
      let start=0,end=data.length-1,status=200;
      if(req.headers.range&&req.method==='GET'){
        const range=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
        if(range&&(range[1]||range[2])){
          start=range[1]?Number(range[1]):Math.max(0,data.length-Number(range[2]));
          end=range[1]&&range[2]?Math.min(Number(range[2]),data.length-1):data.length-1;
        }else start=-1;
        if(start<0||start>=data.length||end<start){res.writeHead(416,{...headers,'Content-Range':`bytes */${data.length}`});res.end();return;}
        status=206;headers['Content-Range']=`bytes ${start}-${end}/${data.length}`;
      }
      headers['Content-Length']=end-start+1;
      res.writeHead(status,headers);res.end(req.method==='HEAD'?undefined:data.subarray(start,end+1));
    }catch{send(500,{error:'The game server could not complete this request.'});}
  });
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{loadEnvFile(fileURLToPath(new URL('./.env',import.meta.url)));}catch(error){if(error.code!=='ENOENT')throw error;}
  const port=Number(process.env.PORT||4173);
  const server=createGameServer();
  server.listen(port,'127.0.0.1',()=>console.log(`Jurassic Whisperer: http://localhost:${port}\nOpenAI voice: ${process.env.OPENAI_API_KEY?.trim()?'configured':'not configured (browser voice is available in controls)'}`));
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>server.close(()=>process.exit(0)));
}
