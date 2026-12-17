import { randomUUID } from 'node:crypto';

const root = '/okm:root/HR/Candidates';
const folder = root + '/C-1001';
const group = 'okg:candidate';
const fail = (message, status = 400) => { throw Object.assign(new Error(message), {status}); };

function samplePDF() {
  const page = 'BT /F1 20 Tf 64 725 Td (Sam Example - Sample CV) Tj 0 -42 Td /F1 13 Tf (Data analyst   /   Python and SQL) Tj 0 -32 Td (Synthetic example for OpenKM testing.) Tj ET';
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+page.length+' >>\nstream\n'+page+'\nendstream'];
  let pdf='%PDF-1.4\n', table='xref\n0 6\n0000000000 65535 f \n';
  objects.forEach((v,i) => {
    table+=String(pdf.length).padStart(10,'0')+' 00000 n \n';
    pdf+=(i+1)+' 0 obj\n'+v+'\nendobj\n';
  });
  return Buffer.from(pdf+table+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+pdf.length+'\n%%EOF\n');
}

// The simulator only understands the flat, text-only candidate XML example.
function readFields(xml, allowed) {
  const rows = [], field = /<simplePropertyGroup>\s*<name>([^<]+)<\/name>\s*<value>([^<]*)<\/value>\s*<\/simplePropertyGroup>/g;
  const remainder = xml.replace(field, (_,name,value) => {
    if (!allowed.has(name)) fail('Unknown candidate field '+name);
    rows.push({name,value:value.replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&quot;','"').replaceAll('&apos;',"'").replaceAll('&amp;','&')});
    return '';
  });
  if (!rows.length || !/^\s*<simplePropertiesGroup>\s*<\/simplePropertiesGroup>\s*$/.test(remainder)) fail('Use the supplied simplePropertiesGroup XML format.');
  return rows;
}

export function createDemo(spec) {
  const seed = spec.paths['/propertyGroup/getPropertiesSimple'].get.responses[200].content['application/json'].example.simplePropertiesGroup.simplePropertyGroup;
  const allowed = new Set(seed.map(x=>x.name));
  const nodes = new Map();
  let bytes = 0;
  function add(path, file=false) {
    if (nodes.has(path)) fail('Path already exists. Use checkout and check-in for a revision.',409);
    if (nodes.size>=500) fail('Restart the demo to free space.',413);
    const n = {path,uuid:randomUUID(),author:'hr_demo',...(file?{versions:[],checkedOut:false}:{})};
    nodes.set(path,n);
    return n;
  }
  function find(id) { return nodes.get(id) || [...nodes.values()].find(n=>n.uuid===id); }
  function get(id,file) {
    const n = find(id);
    if(!n || (file!==undefined && !!n.versions!==file)) fail('Check the '+(file?'document':'folder')+' path or UUID.',404);
    return n;
  }
  const children = n => [...nodes.values()].filter(x=>x.path.slice(0,x.path.lastIndexOf('/'))===n.path);
  const describe = ({uuid,path,author})=>({uuid,path,author});
  const profile = n=>({...describe(n),hasChildren:children(n).length>0});
  const doc = n=>({...describe(n),mimeType:n.mimeType,actualVersion:n.versions.at(-1).info,checkedOut:n.checkedOut});
  const revise = (n,buffer,mimeType,comment)=>{
    bytes+=buffer.length;
    if(n.versions.length)n.versions.at(-1).info.actual=false;
    const info={name:'1.'+n.versions.length,actual:true,author:n.author,created:new Date().toISOString(),size:buffer.length,comment};
    n.versions.push({info,buffer});
    n.mimeType=mimeType;
    n.checkedOut=false;
    return info;
  };
  add(root);
  add(folder).fields=structuredClone(seed);
  revise(add(folder+'/CV.pdf',true),samplePDF(),'application/pdf','Initial CV');
  return async (op,q,body,type)=>{
    if(op==='/repository/hasNode')return !!find(q.nodeId);
    if(op==='/folder/createSimple'){
      const path=body.toString().trim();
      if(!path.startsWith(root+'/') || !/^[\w-]+$/.test(path.slice(root.length+1)))fail('Use a candidate ID below '+root);
      return {folder:profile(add(path))};
    }
    if(op==='/folder/getProperties')return {folder:profile(get(q.fldId,false))};
    if(op==='/folder/getChildren')return {folders:{folder:children(get(q.fldId,false)).filter(n=>!n.versions).map(profile)}};
    if(op==='/document/getChildren')return {documents:{document:children(get(q.fldId,false)).filter(n=>n.versions).map(doc)}};
    if(op.startsWith('/propertyGroup/')){
      if(op.endsWith('/getAllGroups'))return {propertyGroups:{propertyGroup:[{name:group,label:'Candidate'}]}};
      if(q.grpName!==group)fail('Unknown group.');
      const n=get(q.nodeId,false);
      if(op.endsWith('/hasGroup'))return !!n.fields;
      if(op.endsWith('/addGroup')){
        if(n.fields)fail('Already attached.',409);
        n.fields=[];return;
      }
      if(!n.fields)fail('Attach the group to the folder first.',409);
      if(op.endsWith('/setPropertiesSimple')){
        for(const row of readFields(body.toString(),allowed)){
          n.fields=n.fields.filter(f=>f.name!==row.name);n.fields.push(row);
        }
        return;
      }
      return {simplePropertiesGroup:{simplePropertyGroup:n.fields}};
    }
    if(op==='/document/createSimple'||op==='/document/checkin'){
      let form;
      try{form=await new Response(body,{headers:{'Content-Type':type}}).formData()}catch{fail('Expected multipart form data.')}
      const file=form.get('content');
      if(!file?.size)fail('Choose a nonempty file.');
      const buffer=Buffer.from(await file.arrayBuffer());
      if(bytes+buffer.length>64*1024*1024)fail('Demo storage full. Restart to clear.',413);
      if(op.endsWith('/checkin')){
        const n=get(form.get('docId'),true);
        if(!n.checkedOut)fail('Check out this document first.',409);
        return {version:revise(n,buffer,file.type,form.get('comment')||'')};
      }
      const path=form.get('docPath')||'';
      const parent=path.slice(0,path.lastIndexOf('/'));
      if(!parent.startsWith(root+'/') || !path.split('/').at(-1))fail('Provide the full path to a file inside a candidate folder.');
      get(parent,false);
      const n=add(path,true);
      revise(n,buffer,file.type,'Initial CV');
      return {document:doc(n)};
    }
    if(op==='/search/findPaginated'){
      const all=[...nodes.values()].filter(n=>n.versions && n.path.startsWith(q.path+'/') &&
        (!q.name||n.path.endsWith('/'+q.name)) && (!q.mimeType||n.mimeType===q.mimeType) &&
        (!q.content||n.versions.at(-1).buffer.toString().toLowerCase().includes(q.content.toLowerCase())));
      const start=Number(q.offset||0);
      return {resultSet:{total:all.length,results:all.slice(start,start+Number(q.limit||20)).map(n=>({document:doc(n)}))}};
    }
    const n=get(q.docId,true);
    switch(op){
      case '/document/getProperties': return {document:doc(n)};
      case '/document/getContent': return n.versions.at(-1).buffer;
      case '/document/getContentByVersion': return n.versions.find(v=>v.info.name===q.versionId)?.buffer ?? fail('Unknown version.',404);
      case '/document/getVersionHistory':return {versions:{version:n.versions.map(v=>v.info)}};
      case '/document/isCheckedOut':return n.checkedOut;
      case '/document/checkout':
        if(n.checkedOut)fail('Already checked out.',409);
        n.checkedOut=true;return;
      case '/document/cancelCheckout':n.checkedOut=false;return;
      default:fail('Unsupported operation.',404);
    }
  };
}
