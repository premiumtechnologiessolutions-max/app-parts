import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root=fileURLToPath(new URL('../',import.meta.url));
const manifest=JSON.parse(readFileSync(path.join(root,'manifest.json')));
function webpSize(buffer) {
  assert.equal(buffer.toString('ascii',0,4),'RIFF');
  assert.equal(buffer.toString('ascii',8,12),'WEBP');
  assert.equal(buffer.readUInt32LE(4)+8,buffer.length);
  let offset=12;
  while(offset+8<=buffer.length) {
    const kind=buffer.toString('ascii',offset,offset+4);
    const size=buffer.readUInt32LE(offset+4);
    const p=offset+8;
    assert.ok(p+size<=buffer.length,'truncated WebP chunk');
    if(kind==='VP8X'){assert.ok(size>=10);return [1+buffer.readUIntLE(p+4,3),1+buffer.readUIntLE(p+7,3)];}
    if(kind==='VP8 '){assert.ok(size>=10);assert.deepEqual([...buffer.subarray(p+3,p+6)],[0x9d,0x01,0x2a]);return [buffer.readUInt16LE(p+6)&0x3fff,buffer.readUInt16LE(p+8)&0x3fff];}
    if(kind==='VP8L'){assert.ok(size>=5);assert.equal(buffer[p],0x2f);const n=buffer.readUInt32LE(p+1);return [1+(n&0x3fff),1+((n>>>14)&0x3fff)];}
    offset=p+size+(size%2);
  }
  assert.fail('WebP image chunk missing');
}
function glbDocument(buffer) {
  assert.equal(buffer.toString('ascii',0,4),'glTF');
  assert.equal(buffer.readUInt32LE(4),2);
  assert.equal(buffer.readUInt32LE(8),buffer.length);
  const length=buffer.readUInt32LE(12);
  assert.equal(buffer.readUInt32LE(16),0x4e4f534a);
  assert.ok(20+length<=buffer.length);
  const json=JSON.parse(buffer.toString('utf8',20,20+length));
  const bin=20+length;
  assert.equal(buffer.readUInt32LE(bin+4),0x004e4942);
  assert.equal(bin+8+buffer.readUInt32LE(bin),buffer.length);
  return json;
}

test('manifest is complete and has unique, versioned asset paths',()=>{
  assert.equal(manifest.schemaVersion,1);
  const ids=new Set(),paths=new Set();
  for(const asset of manifest.assets) {
    assert.match(asset.id,/^AP-[A-Z0-9-]+$/);
    assert.ok(!ids.has(asset.id)); ids.add(asset.id);
    assert.ok(!paths.has(asset.path)); paths.add(asset.path);
    assert.match(asset.path,/^(images|models|icons)\/[a-z0-9-]+-v[1-9][0-9]*\.(webp|glb|svg)$/);
    assert.ok(asset.path.includes('-v'+asset.version+'.'));
    assert.ok(asset.alt.length>12 && asset.provenance && asset.use.length);
    assert.ok(existsSync(path.join(root,asset.source.split('#')[0])));
    assert.ok(['candidate','approved','retired'].includes(asset.reviewState));
    if(asset.reviewState==='approved') assert.equal(asset.rightsReview,'approved');
  }
  const disk=['images','models','icons'].flatMap(dir=>readdirSync(path.join(root,dir)).filter(name=>/\.(webp|glb|svg)$/.test(name)).map(name=>dir+'/'+name));
  assert.deepEqual([...paths].sort(),disk.sort());
});

for(const asset of manifest.assets) test(asset.id+' integrity, budget and format',()=>{
  const bytes=readFileSync(path.join(root,asset.path));
  assert.ok(bytes.length<=asset.maxBytes);
  assert.equal(bytes.length,asset.bytes);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),asset.sha256);
  if(asset.mediaType==='image/webp') {
    assert.deepEqual(webpSize(bytes),[asset.width,asset.height]);
  } else if(asset.mediaType==='image/svg+xml') {
    const svg=bytes.toString('utf8');
    assert.match(svg,/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 24 24"/);
    assert.deepEqual([asset.width,asset.height],[24,24]);
    assert.doesNotMatch(svg,/<(?:script|foreignObject|image|style|a)\b|\bon\w+\s*=|\bhref\s*=|url\(/i);
    assert.match(svg,/<(?:path|circle)\b/);
  } else {
    assert.equal(asset.mediaType,'model/gltf-binary');
    const model=glbDocument(bytes);
    assert.equal(model.asset.version,'2.0');
    assert.ok(model.meshes.length>0 && model.materials.length>0);
    assert.ok(!model.buffers.some(x=>x.uri),'external model buffer');
    assert.ok(!(model.images??[]).some(x=>x.uri),'external model texture');
    const components=new Set(model.nodes.filter(n=>n.mesh!==undefined).map(n=>n.extras?.componentId));
    assert.deepEqual([...components].sort(),[...asset.componentIds].sort());
    assert.ok(manifest.assets.some(x=>x.id===asset.fallback && x.mediaType==='image/webp'));
  }
});
