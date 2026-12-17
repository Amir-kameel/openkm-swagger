const $=s=>document.querySelector(s);
const all=s=>Array.from(document.querySelectorAll(s));
const icons=[
 'M3 6V4h7l2 3h9v13H3z',
 'M6 3h8l5 5v13H6zM14 3v6h5M9 13h7m-7 4h5',
 'M4 5h16v14H4zM4 10h16M10 10v9',
 'M3 11a9 9 0 1 1 2 7M3 4v7h6M12 7v6l4 2',
 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0zm-2 5 6 6'
];
async function start(){
 const [spec,{live}]=await Promise.all(['/openapi.json','/mode'].map(path=>fetch(path).then(r=>r.json())));
 $('#mode').textContent=live?'Live OpenKM':'Local demo';
 $('#mode').classList.toggle('live',!!live);
 $('#tip').textContent=live?'Live requests affect your repository':'Try C-1001 or create C-1002 · Sample files only';
 $('#notice').textContent=live?'Connected to '+live+'. Use Authorize with a restricted HR account. Ensure the parent folder and candidate group exist. Swagger may show credentials in generated curl commands.':'This in-memory demo resets on server restart. No login is required. Use fictional data only. Read and revision examples point to C-1001. Creation examples point to C-1002. Change the paths or use returned UUIDs to work on C-1002.';
 if(!live){delete spec.security;delete spec.components.securitySchemes;}
 else $('#guide').open=true;
 const filter=$('#filter');
 function sections(){return all('.opblock-tag-section')}
 function activate(i){
   all('nav a').forEach((a,j)=>a.classList.toggle('active',i===j));
 }
 function update(){
   const term=filter.value.trim().toLowerCase();
   let count=0;
   sections().forEach((s,i)=>{
     let matches=0;
     s.querySelectorAll('.opblock').forEach(b=>{
       const label=['method','path','description'].map(x=>b.querySelector('.opblock-summary-'+x)?.textContent).join(' ');
       const show=(spec.tags[i].name+' '+label).toLowerCase().includes(term);
       b.hidden=!show;
       if(show)matches++;
     });
     s.hidden=!!term&&!matches;
     if(!term||matches)count+=term?matches:all('nav a')[i].dataset.count*1;
   });
   $('#count').textContent=count+(count===1?' endpoint':' endpoints');
   $('#status').textContent=count?'':'No matching endpoints. Try “upload” or “version”.';
 }
 function scrollNav(){
   let i=sections().findIndex(s=>!s.hidden && s.getBoundingClientRect().bottom>125);
   if(window.scrollY>0&&window.scrollY+innerHeight>=document.documentElement.scrollHeight-3)i=sections().findLastIndex(s=>!s.hidden);
   activate(i);
 }
 spec.tags.forEach(({name},i)=>{
   const link=document.createElement('a');
   link.href='#group-'+i;
   link.dataset.count=Object.values(spec.paths).filter(p=>Object.values(p)[0].tags[0]===name).length;
   link.innerHTML='<svg viewBox="0 0 24 24"><path d="'+icons[i]+'"/></svg>'+name+'<small>'+link.dataset.count+'</small>';
   link.onclick=e=>{
     e.preventDefault();filter.value='';update();
     const tag=sections()[i];
     if(!tag)return;
     if(!tag.classList.contains('is-open'))tag.querySelector('.opblock-tag').click();
     tag.scrollIntoView({block:'start'});activate(i);
   };
   $('#nav').append(link);
 });
 SwaggerUIBundle({
   dom_id:'#swagger-ui',spec,validatorUrl:null,docExpansion:'list',defaultModelsExpandDepth:-1,
   displayRequestDuration:true,persistAuthorization:false,deepLinking:false,
   requestInterceptor(req){
     if(req.url.includes('/folder/createSimple')&&typeof req.body==='string'&&req.body.startsWith('"'))req.body=JSON.parse(req.body);
     return req;
   },
   onComplete(){
     requestAnimationFrame(()=>{
       update();scrollNav();
       filter.oninput=()=>{
         for(const section of sections()){
           if(!section.classList.contains('is-open'))section.querySelector('.opblock-tag').click();
         }
         requestAnimationFrame(()=>{update();scrollNav()});
       };
       window.addEventListener('scroll',scrollNav,{passive:true});
       new MutationObserver(()=>{if(filter.value)update()}).observe($('#swagger-ui'),{childList:true,subtree:true});
     });
   }
 });
}
start().catch(e=>$('#status').textContent='Unable to load Swagger UI. '+e.message);
