import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {createPreviewServer} from '../dev-server.mjs';import {createHttpApp} from '../server/http.mjs';
// cache.addAll() rejects on any 404, which would stop the service worker from installing.
const assets=[...(await readFile(new URL('../sw.js',import.meta.url),'utf8')).match(/ASSETS=\[([^\]]*)\]/)[1].matchAll(/'\.\/([^']*)'/g)].map(m=>m[1]).filter(Boolean);
const serve=async(server,fn)=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));try{await fn(server.address().port)}finally{await new Promise(r=>server.close(r))}};
const check=port=>async()=>{for(const name of assets){const res=await fetch(`http://127.0.0.1:${port}/${name}`);assert.equal(res.status,200,`${name} must be served`);await res.arrayBuffer()}};
test('service worker precache list is non-empty and includes the icons',()=>{assert.ok(assets.length>8);assert.ok(assets.includes('assets/icon.svg')&&assets.includes('assets/icon-maskable.svg'))});
test('local preview server serves every precached asset',()=>serve(createPreviewServer(),async port=>check(port)()));
test('SQLite HTTP server serves every precached asset',()=>serve(createHttpApp({store:{},password:'precache-password-1',secret:'p'.repeat(48),host:'127.0.0.1'}),async port=>check(port)()));
