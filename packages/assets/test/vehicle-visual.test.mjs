import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createVehicleVisualIndex} from '../../../prototypes/vehicle-visual.mjs';
const manifest=JSON.parse(readFileSync(new URL('../manifest.json',import.meta.url),'utf8'));
const index=createVehicleVisualIndex(manifest);
test('each local reference resolves uniquely, never implies coverage of the entire market',()=>{
 const candidates=manifest.assets.filter(a=>a.market==='LB');
 assert.equal(index.coverage.referenceCount,candidates.length);
 assert.equal(index.coverage.ambiguousCount,0);
 assert.equal(index.coverage.marketCompleteness,null);
 for(const a of candidates) assert.equal(index.resolve({make:a.referenceMake,model:a.referenceModel,year:a.referenceYear}),a);
});
test('normalizes common spellings and supported Arabic aliases',()=>{
 assert.equal(index.resolve({make:' VW ',model:'Golf',year:'2015'}).referenceGeneration,'Mk7');
 assert.equal(index.resolve({make:'Mercedes Benz',model:'E class',year:2011}).referenceGeneration,'W212 sedan');
 assert.equal(index.resolve({make:'تويوتا',model:'كورولا',year:2016}).referenceYear,2016);
 assert.equal(index.resolve({make:'Toyota',model:'Prado',year:2018}).referenceModel,'Land Cruiser Prado');
});
test('unknown years, other variants, empty and malicious input safely miss',()=>{
 for(const vehicle of [null,{make:'Toyota',model:'Corolla',year:2002},{make:'BMW',model:'M3',year:2016},{make:'Toyota',model:'Corolla',year:'2016.0'},{make:'<script>',model:'Corolla',year:2016}]) assert.equal(index.resolve(vehicle),null);
});
test('suggestions reflect reference availability, not an exhaustive catalog',()=>{
 assert.ok(index.makes.includes('BMW'));
 assert.deepEqual(index.years('Toyota','Corolla'),[2001,2016]);
 assert.deepEqual(index.models('no brand'),[]);
});
test('ambiguous entries fail closed and retired/unsafe entries are excluded',()=>{
 const a=manifest.assets.find(a=>a.market==='LB');
 const v={make:a.referenceMake,model:a.referenceModel,year:a.referenceYear};
 assert.equal(createVehicleVisualIndex({assets:[a,{...a,id:'other'}]}).resolve(v),null);
 for(const bad of [{...a,reviewState:'retired'},{...a,path:'../../x.webp'},{...a,fitmentEvidence:true}]) assert.equal(createVehicleVisualIndex({assets:[bad]}).resolve(v),null);
});
