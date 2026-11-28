import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('all playable dinosaurs ship valid, self-contained GLB geometry with animation pivots',async()=>{
  for(const species of ['raptor','rex','trike']){
    const bytes=await readFile(new URL(`../dist/assets/models/${species}.glb`,import.meta.url));
    assert.equal(bytes.toString('ascii',0,4),'glTF');
    assert.equal(bytes.readUInt32LE(4),2);assert.equal(bytes.readUInt32LE(8),bytes.length);
    const document=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
    assert.ok(document.scenes[document.scene].nodes.length>0);
    assert.ok(document.meshes.some(m=>m.primitives.some(p=>p.attributes.COLOR_0!==undefined)),'skin pigment must survive export');
    assert.ok(document.nodes.some(n=>n.name?.startsWith('hip_L')),'runtime walking needs leg pivots');
    assert.ok(document.nodes.some(n=>n.name?.startsWith('hip_R')));
    assert.ok(document.buffers.every(b=>!b.uri),'model must not depend on external source files');
    for(const accessor of document.accessors)for(const bound of ['min','max'])if(accessor[bound])assert.ok(accessor[bound].every(Number.isFinite));
  }
});
