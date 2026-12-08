/* Resumable upload: shows progress, retries on weak networks, falls back to a plain upload if the library fails to load. Returns {error} like supabase-js. */
async function upFile(path,file,onPct){
 let wl=null;try{if(navigator.wakeLock)wl=await navigator.wakeLock.request("screen")}catch(e){}
 try{
  if(!window.tus)return await sb.storage.from(BUCKET).upload(path,file,{contentType:file.type});
  const {data:{session}}=await sb.auth.getSession();if(!session)return {error:{message:"Your session expired. Please sign in again."}};
  await new Promise((ok,no)=>{new tus.Upload(file,{
   endpoint:SU+"/storage/v1/upload/resumable",retryDelays:[0,2000,5000,10000,20000,30000],chunkSize:6*1024*1024,
   headers:{authorization:"Bearer "+session.access_token,apikey:SK,"x-upsert":"false"},
   uploadDataDuringCreation:true,removeFingerprintOnSuccess:true,
   metadata:{bucketName:BUCKET,objectName:path,contentType:file.type||"application/octet-stream",cacheControl:"3600"},
   onProgress:(a,t)=>{if(onPct)onPct(Math.min(100,Math.floor(a/t*100)))},onSuccess:ok,onError:no}).start()});
  return {error:null}
 }catch(e){
  let m="",st=0;try{st=e.originalResponse.getStatus();m=JSON.parse(e.originalResponse.getBody()).message}catch(_){}
  console.warn("Resumable upload failed",st,m,e);
  /* fallback: one plain upload of the whole file */
  try{const r=await sb.storage.from(BUCKET).upload(path,file,{contentType:file.type||"application/octet-stream"});if(!r.error){if(onPct)onPct(100);return {error:null}}m=m||r.error.message;console.warn("Plain upload failed",r.error)}catch(e2){console.warn("Plain upload failed",e2)}
  return {error:{message:(m||"Upload failed. Check your connection and try again.")+(st?" (code "+st+")":"")}}
 }finally{try{wl&&wl.release()}catch(e){}}
}
const TY={past_question:"Past question",lecture_note:"Lecture note",textbook:"Textbook",handout:"Handout",assignment:"Assignment",video:"Video"};
const S={res:[],user:null,profile:null,fullAccess:false},isAdmin=()=>S.profile&&S.profile.role==="admin";
const sb=window.supabase?supabase.createClient(SU,SK,{auth:{lock:async(n,t,f)=>await f()}}):null;window.NUASA_SB=sb;
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fs=b=>!b?"":b>1048576?(b/1048576).toFixed(1)+" MB":Math.max(1,Math.round(b/1024))+" KB";
const sessions=()=>{const y=new Date().getFullYear();return Array.from({length:9},(_,i)=>`${y-i}/${y-i+1}`)};
let ppT=0;
function popClose(){const el=document.getElementById("pp");if(el)el.classList.remove("show");clearTimeout(ppT)}
function pop(kind,title,msg,o){o=o||{};let el=document.getElementById("pp");if(!el){el=document.createElement("div");el.id="pp";el.className="pp";document.body.appendChild(el);el.addEventListener("click",e=>{if(e.target===el||e.target.closest(".ppB"))popClose()})}
 const ic={ok:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',pending:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',out:'<path d="M9 4H5v16h4"/><path d="M16 8l4 4-4 4"/><path d="M20 12H9"/>',mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'}[kind]||'<path d="M5 12.5l4.5 4.5L19 7.5"/>',d=o.ms===undefined?3600:o.ms;
 let cf="";if(o.confetti){const cl=["#34e37a","#a3e635","#f5d36b","#22c55e","#e8a317","#86efac"];for(let k=0;k<22;k++){const a=Math.random()*Math.PI*2,r=90+Math.random()*80;cf+='<b style="--x:'+Math.round(Math.cos(a)*r)+'px;--y:'+Math.round(Math.sin(a)*r-30)+'px;--r:'+Math.round(Math.random()*360)+'deg;--c:'+cl[k%cl.length]+';--s:'+(5+Math.round(Math.random()*5))+'px"></b>'}cf='<div class="ppF">'+cf+'</div>'}
 el.innerHTML='<div class="ppC '+kind+'" style="--ppd:'+d+'ms" role="dialog" aria-live="polite">'+cf+'<div class="ppI"><svg viewBox="0 0 24 24" aria-hidden="true">'+ic+'</svg></div><h3>'+esc(title)+'</h3><p>'+esc(msg||"")+'</p><button type="button" class="btn p ppB">'+esc(o.btn||"Continue")+'</button>'+(d?'<i class="ppT"></i>':'')+'</div>';
 el.classList.remove("show");void el.offsetWidth;el.classList.add("show");clearTimeout(ppT);if(d)ppT=setTimeout(popClose,d)}
window.nuasaPop=pop;document.addEventListener("keydown",e=>{if(e.key==="Escape")popClose()});
const pwRules=[["At least 8 characters",p=>p.length>=8],["An uppercase letter",p=>/[A-Z]/.test(p)],["A lowercase letter",p=>/[a-z]/.test(p)],["A number",p=>/\d/.test(p)],["A symbol, e.g. ! @ # $",p=>/[^A-Za-z0-9]/.test(p)]],
pwBad=p=>pwRules.filter(r=>!r[1](p)).map(r=>r[0].toLowerCase()),
pwMsg=p=>{const b=pwBad(p);return b.length?"Choose a stronger password. It still needs: "+b.join(", ")+".":""},
EYE='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
EYEOFF='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.7 10.7 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4"/><path d="M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7c1.7 0 3.2-.4 4.5-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
function pwUi(){document.querySelectorAll("#md input[type=password]:not([data-pw])").forEach(inp=>{inp.dataset.pw="1";
 const w=document.createElement("span");w.className="pwW";inp.parentNode.insertBefore(w,inp);w.appendChild(inp);
 const b=document.createElement("button");b.type="button";b.className="pwEye";b.setAttribute("aria-label","Show password");b.setAttribute("aria-pressed","false");b.innerHTML=EYE;
 b.onclick=()=>{const sh=inp.type==="password";inp.type=sh?"text":"password";b.setAttribute("aria-pressed",String(sh));b.setAttribute("aria-label",sh?"Hide password":"Show password");b.innerHTML=sh?EYEOFF:EYE;inp.focus()};w.appendChild(b);
 if(["aPass","npA","cpA"].indexOf(inp.id)>-1&&inp.getAttribute("autocomplete")==="new-password"){const h=document.createElement("div");h.className="pwHint";w.after(h);
  const draw=()=>{const v=inp.value,ok=pwRules.map(r=>r[1](v)),n=ok.filter(Boolean).length;h.innerHTML='<div class="pwBar"><i style="width:'+(v?Math.max(8,n*20):0)+'%;background:'+(n<3?"#ef4444":n<5?"#f59e0b":"#22c55e")+'"></i></div><ul>'+pwRules.map((r,k)=>'<li class="'+(ok[k]?"ok":"")+'">'+r[0]+'</li>').join("")+'</ul>'};
  inp.addEventListener("input",draw);draw()}})}
const openModal=(h,w)=>{$("#md").innerHTML=h;$("#md").classList.toggle("wide",!!w);$("#bk").classList.add("show");pwUi()},closeModal=()=>$("#bk").classList.remove("show");
$("#bk").onclick=e=>{if(e.target.id==="bk"||e.target.closest("[data-x]"))closeModal()};
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeModal()});
document.addEventListener("click",e=>{if(e.target.closest("[data-cbt]"))cbt();if(e.target.closest("[data-up]"))openUpload()});
const mh=(t,s)=>`<div class="mh"><div><h3>${t}</h3>${s?`<p class="note" style="margin-top:4px">${s}</p>`:""}</div><button class="ib" data-x aria-label="Close">✕</button></div>`;
