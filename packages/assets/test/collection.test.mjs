import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const manifest=JSON.parse(readFileSync(new URL('../manifest.json',import.meta.url)));
const collection=JSON.parse(readFileSync(new URL('../visual-collection.json',import.meta.url)));
const byId=new Map(manifest.assets.map(x=>[x.id,x]));
test('visual library references versioned assets and complete localized copy',()=>{
 assert.equal(collection.schemaVersion,1);
 const images=new Set();
 for(const item of collection.items){
  assert.ok(['lebanon','vehicles','parts','models','brand'].includes(item.group));
  assert.ok(item.en.trim()&&/\p{Script=Arabic}/u.test(item.ar));
  assert.ok(!images.has(item.image));images.add(item.image);
  const asset=byId.get(item.image);assert.equal(asset.mediaType,'image/webp');
  if(item.model){const model=byId.get(item.model);assert.equal(model.mediaType,'model/gltf-binary');assert.equal(model.fallback,item.image)}
  if(item.group==='lebanon'){
   assert.equal(asset.market,'LB');assert.equal(asset.fitmentEvidence,false);
   assert.equal(asset.reviewState,'candidate');assert.ok(asset.referenceMake&&asset.referenceModel&&asset.referenceGeneration);
   assert.ok(Number.isInteger(asset.referenceYear));assert.ok(existsSync(new URL('../'+asset.marketSource,import.meta.url)));
  }
 }
 assert.equal(collection.items.filter(x=>x.group==='lebanon').length,36);
 assert.equal(collection.items.filter(x=>x.group==='models').length,3);
});
