import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {readFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import {fileURLToPath} from 'node:url';

// A real MCP client: all modelling requests go through the community server.
const client = new Client({name:'jurassic-whisperer-art',version:'1.0.0'});
const transport = new StdioClientTransport({
  command:process.env.BLENDER_MCP_COMMAND || `${homedir()}/.local/bin/mcp-for-blender`,
  env:{...process.env,DISABLE_TELEMETRY:'true',BLENDER_HOST:'127.0.0.1',BLENDER_PORT:'9876'},
  stderr:'inherit',
});
try {
  await client.connect(transport);
  if(process.argv.includes('--list')) console.log(JSON.stringify((await client.listTools()).tools.map(t=>({name:t.name,inputSchema:t.inputSchema})),null,2));
  else {
    const code=await readFile(process.argv[2] || new URL('../art/blender/build_dinosaurs.py',import.meta.url),'utf8');
    const source=`JURASSIC_ROOT = ${JSON.stringify(fileURLToPath(new URL('../',import.meta.url)))}\n${code}`;
    const result=await client.callTool({name:'execute_blender_code',arguments:{code:source,user_prompt:'use threejs and blender mcp. if dont have download blender. then 3d model of the realistic dinosaur, and realstic scene the gta-6.'}},undefined,{timeout:300000});
    for(const item of result.content || []) if(item.type==='text') console.log(item.text);
    if(result.isError || result.content?.some(item=>item.text?.startsWith('Error executing')))process.exitCode=1;
  }
} finally {await client.close();}
