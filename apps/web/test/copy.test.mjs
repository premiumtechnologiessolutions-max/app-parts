import test from 'node:test';import assert from 'node:assert/strict';
import {dictionaries} from '../public/js/i18n.js';import {html,raw} from '../public/js/html.js';
import {symptoms} from '../public/js/symptoms.js';import {partArt} from '../public/js/drawings.js';
import * as domain from '../../../packages/domain/src/taxonomy.mjs';import {governorates} from '../../api/src/customer.mjs';
const shape=o=>Object.entries(o).map(([k,v])=>typeof v==='object'&&!Array.isArray(v)?[k,shape(v)]:[k,Array.isArray(v)?v.length:typeof v]).sort((a,b)=>a[0]<b[0]?-1:1);
test('Arabic and English have the same strings',()=>assert.deepEqual(shape(dictionaries.ar),shape(dictionaries.en)));
test('client vocabulary matches the domain',()=>{
 assert.deepEqual(symptoms,[...domain.symptoms]);
 for(const d of Object.values(dictionaries)){assert.deepEqual(Object.keys(d.zone).sort(),[...domain.zones].sort());assert.deepEqual(Object.keys(d.gov).sort(),[...governorates].sort());}
});
test('every part kind has its own drawing',()=>{const all=Object.keys(domain.kinds).map(k=>String(partArt(k)));assert.equal(new Set(all).size,all.length);});
test('templates escape everything except explicit markup',()=>{
 assert.equal(String(html`<b title="${'"><script>'}">${'<i>'}</b>`),'<b title="&quot;&gt;&lt;script&gt;">&lt;i&gt;</b>');
 assert.equal(String(html`${[raw('<i>'),null,false,0]}`),'<i>0');
});
