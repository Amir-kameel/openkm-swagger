import http from 'node:http';
import {readFileSync} from 'node:fs';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {createDemo} from './demo.mjs';

const read = file=>readFileSync(new URL('./'+file,import.meta.url));
const spec=JSON.parse(read('openapi.json'));
const base=spec.servers[0].url;
const live=process.env.OPENKM_BASE_URL?.replace(/\/+$/,'');
if(live){
  const u=new URL(live);
  if(u.username||u.password||u.search||u.hash||!(u.protocol==='https:'||(u.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(u.hostname))))
    throw Error('Use an HTTPS OpenKM REST URL without credentials, query or fragment. HTTP is allowed only on loopback.');
}
const demo=live?null:createDemo(spec);
const port=Number(process.env.PORT || 8766);
const types={'/':'text/html; charset=utf-8','/ui.css':'text/css','/ui.js':'text/javascript','/vendor/swagger-ui.css':'text/css','/vendor/swagger-ui-bundle.js':'text/javascript','/openapi.json':'application/json','/candidate-group.xml':'application/xml'};
const host='127.0.0.1:'+port;
http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'");
  function send(status,value,type='text/plain; charset=utf-8'){
    res.writeHead(status,{'Content-Type':type});
    res.end(value);
  }
  try {
    if(req.headers.host!==host)return send(403,'Use http://'+host);
    const url=new URL(req.url,'http://'+host);
    const path=url.pathname;
    if(req.method==='GET'&&Object.hasOwn(types,path))return send(200,read(path==='/'?'index.html':path.slice(1)),types[path]);
    if(req.method==='GET'&&path==='/mode')return send(200,JSON.stringify({live:live||null}),'application/json');
    if(!path.startsWith(base+'/'))return send(404,'Unknown path.');
    const op=path.slice(base.length);
    if(!spec.paths[op]?.[req.method.toLowerCase()])return send(404,'Unknown operation.');
    if((req.headers.origin&&req.headers.origin!=='http://'+host) ||
      (req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'))return send(403,'Use the local Swagger UI.');
    const headers={accept:req.headers.accept||'*/*'};
    const type=req.headers['content-type'];
    if(type)headers['content-type']=type;
    if(live){
      if(!/^Basic /i.test(req.headers.authorization||''))return send(401,'Use Authorize first.');
      headers.authorization=req.headers.authorization;
      const upstream=await fetch(live+op+url.search,{method:req.method,headers,redirect:'error',
        ...(req.method==='GET'?{}:{body:req,duplex:'half'}),signal:AbortSignal.timeout(120000)});
      const contentType=upstream.headers.get('content-type')||'text/plain';
      res.writeHead(upstream.status,{'Content-Type':contentType.includes('text/html')?'text/plain':contentType});
      if(upstream.body)await pipeline(Readable.fromWeb(upstream.body),res);
      else res.end();
      return;
    }
    const chunks=[];let size=0;
    for await (const chunk of req){
      if((size+=chunk.length)>16*1024*1024)return send(413,'Demo request limit is 16 MiB.');
      chunks.push(chunk);
    }
    const result=await demo(op,Object.fromEntries(url.searchParams),Buffer.concat(chunks),type);
    if(result===undefined)return send(204);
    if(typeof result==='boolean')return send(200,String(result));
    if(Buffer.isBuffer(result)){
      res.setHeader('Content-Disposition','attachment; filename="CV.pdf"');
      return send(200,result,'application/octet-stream');
    }
    send(200,JSON.stringify(result),'application/json');
  }catch(e){
    if(res.headersSent)return res.destroy();
    send(e.status||502,e.status?e.message:'Request failed. Check the OpenKM REST address, TLS certificate and network.');
  }
}).listen(port,'127.0.0.1',()=>console.log('Swagger UI  http://'+host+'  '+(live?'Live OpenKM':'In-memory demo')));
