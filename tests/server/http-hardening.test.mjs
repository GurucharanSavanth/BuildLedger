import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createHttpApp} from '../../server/http.mjs';

const password='HardeningPassword-1',secret='h'.repeat(48);
async function withApp(store,fn){
 const app=createHttpApp({store,password,secret,host:'0.0.0.0',trustedProxyIps:['127.0.0.1']});
 await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
 try{await fn(app.address().port)}finally{await new Promise(resolve=>app.close(resolve))}
}
function request(port,route,{method='GET',headers={},body}={}){
 return new Promise((resolve,reject)=>{
  const req=http.request({hostname:'127.0.0.1',port,path:route,method,headers:{Host:'ledger.example','X-Forwarded-Proto':'https',...headers}},res=>{
   let data='';res.on('data',chunk=>data+=chunk);res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,data:JSON.parse(data)}));
  });
  req.once('error',reject);req.end(body);
 });
}
const login=(port,client,pass)=>request(port,'/api/v1/login',{method:'POST',headers:{'X-Forwarded-For':client},body:JSON.stringify({password:pass})});
const store={async listProjects(){return [{id:'p1'}]},async read(){const e=new TypeError('internal');e.code='ERR_INTERNAL_DETAIL';throw e}};

test('a malformed cookie cannot break authentication or other cookies',()=>withApp(store,async port=>{
 const session=(await login(port,'203.0.113.1',password)).headers['set-cookie'][0].split(';')[0];
 assert.equal((await request(port,'/api/v1/projects',{headers:{Cookie:session}})).status,200);
 assert.equal((await request(port,'/api/v1/projects',{headers:{Cookie:`x=%; ${session}`}})).status,200);
 assert.equal((await request(port,'/api/v1/session',{headers:{Cookie:'x=%'}})).status,200);
 assert.equal((await request(port,'/api/v1/logout',{method:'POST',headers:{Cookie:'x=%'}})).status,200);
}));

test('null login bodies are rejected credentials, invalid Host headers are client errors, and no internal codes leak',()=>withApp(store,async port=>{
 for(const body of ['null','5','"x"']){const response=await request(port,'/api/v1/login',{method:'POST',body});assert.equal(response.status,401)}
 const badHost=await request(port,'/api/v1/session',{headers:{Host:'a b'}});assert.equal(badHost.status,400);assert.equal(badHost.data.code,'ERROR');
 const session=(await login(port,'203.0.113.3',password)).headers['set-cookie'][0].split(';')[0];
 const failed=await request(port,'/api/v1/state',{headers:{Cookie:session}});assert.equal(failed.status,500);assert.equal(failed.data.code,'ERROR');
}));

test('unauthenticated health probes reuse one database check for ten seconds',async()=>{
 let checks=0;
 await withApp({async health(){checks++;return true}},async port=>{
  for(let i=0;i<5;i++)assert.equal((await request(port,'/api/v1/health')).status,200);
  assert.equal(checks,1);
 });
});
