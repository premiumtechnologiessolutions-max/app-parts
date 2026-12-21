import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {copy} from '../customer-copy.mjs';
const html=readFileSync(new URL('../customer-mobile.html',import.meta.url),'utf8');
test('all explicitly localized HTML keys have complete English and Arabic copy',()=>{
  const keys=[...html.matchAll(/data-copy(?:-[a-z-]+)?="([^"]+)"/g)].map(match=>match[1]);
  assert.ok(keys.length>65);
  for(const key of keys){
    assert.ok(Object.hasOwn(copy,key),key);
    assert.ok(copy[key].en.trim() && copy[key].ar.trim(),key);
    assert.match(copy[key].ar,/\p{Script=Arabic}/u,key);
  }
});
test('all locale entries have nonempty strings and no HTML injection markers',()=>{
  for(const [key,value] of Object.entries(copy)){
    assert.deepEqual(Object.keys(value).sort(),['ar','en']);
    for(const sentence of Object.values(value)){
      assert.ok(sentence.trim(),key);assert.doesNotMatch(sentence, /<[^>]+>/);
    }
  }
});
