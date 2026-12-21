import test from 'node:test';import assert from 'node:assert/strict';import {createApi} from '../src/server.mjs';
test('HTTP boundary',async t=>{
 const server=createApi();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
 const base='http://127.0.0.1:'+server.address().port;
 const live=await fetch(base+'/health/live');assert.equal(live.status,200);assert.deepEqual(await live.json(),{status:'alive'});assert.ok(live.headers.get('x-request-id'));assert.equal(live.headers.get('cache-control'),'no-store');
 const unknown=await fetch(base+'/v1/orders');assert.equal(unknown.status,404);assert.equal((await unknown.json()).error.code,'NOT_FOUND');
 const wrong=await fetch(base+'/health/live',{method:'POST'});assert.equal(wrong.status,405);assert.equal(wrong.headers.get('allow'),'GET');
});
