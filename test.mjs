// Run only against an isolated, temporary demo, regardless of live environment settings.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
const spec=JSON.parse(readFileSync(new URL('./openapi.json',import.meta.url)));
const PORT='18765';
const proc=spawn(process.execPath,['server.mjs'],{cwd:import.meta.dirname,env:{...process.env,PORT,OPENKM_BASE_URL:''},stdio:['ignore','pipe','inherit']});
let proxy;
try {
 await Promise.race([once(proc.stdout,'data'),once(proc,'exit').then(()=>{throw Error('Test server stopped')})]);
 const base='http://127.0.0.1:'+PORT;
 assert.deepEqual(await fetch(base+'/mode').then(r=>r.json()),{live:null});
 proxy=spawn(process.execPath,['server.mjs'],{cwd:import.meta.dirname,env:{...process.env,PORT:'18766',OPENKM_BASE_URL:base+spec.servers[0].url},stdio:['ignore','pipe','inherit']});
 await Promise.race([once(proxy.stdout,'data'),once(proxy,'exit').then(()=>{throw Error('Test proxy stopped')})]);
 const gateway='http://127.0.0.1:18766'+spec.servers[0].url;
 assert.equal((await fetch(gateway+'/folder/getChildren')).status,401);
 assert.equal((await fetch(gateway+'/document/delete',{method:'DELETE'})).status,404);
 const covered=new Set();
 async function call(op,params={},body,status=200){
   const path='/'+op;
   const [method,operation]=Object.entries(spec.paths[path])[0];
   const type=Object.keys(operation.requestBody?.content||{})[0];
   const headers=type&&typeof body==='string'?{'Content-Type':type}:{};
   headers.Authorization='Basic '+Buffer.from('synthetic:demo').toString('base64');
   const r=await fetch(gateway+path+'?'+new URLSearchParams(params),{method:method.toUpperCase(),body,headers});
   const s=await r.text();
   assert.equal(r.status,status,op+' '+s.slice(0,180));
   if(r.ok)covered.add(path);
   return r.headers.get('content-type').includes('application/json')?JSON.parse(s):s;
 }
 const root='/okm:root/HR/Candidates',path=root+'/Test-42';
 assert.equal((await call('folder/getChildren',{fldId:root})).folders.folder.length,1);
 assert.equal(await call('repository/hasNode',{nodeId:path}),'false');
 const fldId=(await call('folder/createSimple',{},path)).folder.uuid;
 assert.equal((await call('folder/getProperties',{fldId})).folder.path,path);
 await call('folder/createSimple',{},path,409);
 const group={nodeId:fldId,grpName:'okg:candidate'};
 await call('propertyGroup/getAllGroups');
 assert.equal(await call('propertyGroup/hasGroup',group),'false');
 await call('propertyGroup/addGroup',group,undefined,204);
 const xml=spec.paths['/propertyGroup/setPropertiesSimple'].put.requestBody.content['application/xml'].example.replace('C-1001','Test-42');
 await call('propertyGroup/setPropertiesSimple',group,xml,204);
 assert.equal((await call('propertyGroup/getPropertiesSimple',group)).simplePropertiesGroup.simplePropertyGroup[0].value,'Test-42');
 const form=(name,value,data)=>{
   const f=new FormData();
   f.set(name,value);
   f.set('content',new Blob([data],{type:'application/pdf'}),'CV.pdf');
   return f;
 };
 const docId=(await call('document/createSimple',{},form('docPath',path+'/CV.pdf','First'))).document.uuid;
 assert.equal((await call('document/getChildren',{fldId})).documents.document[0].uuid,docId);
 assert.equal((await call('document/getProperties',{docId})).document.actualVersion.name,'1.0');
 await call('document/checkin',{},form('docId',docId,'New'),409);
 await call('document/checkout',{docId},undefined,204);
 assert.equal(await call('document/isCheckedOut',{docId}),'true');
 await call('document/cancelCheckout',{docId},undefined,204);
 await call('document/checkout',{docId},undefined,204);
 assert.equal((await call('document/checkin',{},form('docId',docId,'Revised'))).version.name,'1.1');
 assert.equal((await call('document/getVersionHistory',{docId})).versions.version.length,2);
 assert.equal(await call('document/getContentByVersion',{docId,versionId:'1.0'}),'First');
 assert.equal(await call('document/getContent',{docId}),'Revised');
 assert.equal((await call('search/findPaginated',{path:root,name:'CV.pdf',content:'Revised'})).resultSet.total,1);
 assert.equal(covered.size,Object.keys(spec.paths).length);
 console.log('All '+covered.size+' demo operations passed, including revision retrieval and conflict checks.');
} finally {proxy?.kill();proc.kill()}
