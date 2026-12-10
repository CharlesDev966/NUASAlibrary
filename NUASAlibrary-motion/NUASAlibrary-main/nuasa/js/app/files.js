/* ---------- Home feed, file manager, offline files ---------- */
/* fast previews: small cached thumbnails, rendered one by one as cards scroll into view */
const PVC="nuasa_pvc2";let pvm={};try{pvm=JSON.parse(localStorage.getItem(PVC)||"{}")}catch(e){}
const pvSave=()=>{try{const k=Object.keys(pvm);if(k.length>36)k.slice(0,k.length-36).forEach(x=>delete pvm[x]);localStorage.setItem(PVC,JSON.stringify(pvm))}catch(e){pvm={}}};
let pvLib=null,pvQ=[],pvBusy=0;
const pvLoad=()=>pvLib||(pvLib=new Promise((res,rej)=>{const sc=document.createElement("script");sc.src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";sc.onload=()=>{pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";res(pdfjsLib)};sc.onerror=rej;document.head.appendChild(sc)}));
const pvPaint=(el,d)=>{el.innerHTML='<img src="'+d+'" alt="" decoding="async">';el.classList.remove("ld")};
const pvDone=(el,d,k)=>{pvm[k]=d;pvSave();pvPaint(el,d)};
async function pvRender(el){const k=el.dataset.k;if(pvm[k])return pvPaint(el,pvm[k]);
 if(el.dataset.pdf){const lib=await pvLoad(),doc=await lib.getDocument({url:el.dataset.pdf,rangeChunkSize:65536,disableAutoFetch:true,disableStream:true}).promise,pg=await doc.getPage(1),v0=pg.getViewport({scale:1}),v=pg.getViewport({scale:360/v0.width}),cv=document.createElement("canvas");cv.width=v.width;cv.height=v.height;await pg.render({canvasContext:cv.getContext("2d"),viewport:v}).promise;pvDone(el,cv.toDataURL("image/jpeg",.6),k);doc.destroy();return}
 const im=new Image();im.crossOrigin="anonymous";im.decoding="async";im.src=el.dataset.img;await im.decode();const w=Math.min(360,im.naturalWidth),cv=document.createElement("canvas");cv.width=w;cv.height=Math.round(im.naturalHeight*w/im.naturalWidth);cv.getContext("2d").drawImage(im,0,0,cv.width,cv.height);pvDone(el,cv.toDataURL("image/jpeg",.65),k)}
function pvPump(){while(pvBusy<2&&pvQ.length){const el=pvQ.shift();pvBusy++;pvRender(el).catch(()=>{el.classList.remove("ld");if(el.dataset.img)el.innerHTML='<img src="'+el.dataset.img+'" alt="" loading="lazy">';else el.innerHTML='<div class="pvph"><b>PDF</b><span>Tap to preview</span></div>'}).finally(()=>{pvBusy--;pvPump()})}}
const pvIO=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){pvIO.unobserve(e.target);pvQ.push(e.target);pvPump()}}),{rootMargin:"300px"});
let pvT;const pvScan=()=>{$$(".pvx[data-k]:not([data-o])").forEach(el=>{el.dataset.o=1;pvIO.observe(el)})};
new MutationObserver(()=>{clearTimeout(pvT);pvT=setTimeout(pvScan,40)}).observe(document.body,{childList:true,subtree:true});
function pvBox(r){const u=url(r),e=ext(r),ok=!r.external_url&&u&&navigator.onLine&&!(navigator.connection&&navigator.connection.saveData),k=r.id+"|"+(r.file_size||""),oc=`onclick="pv('${esc(r.id)}')" role="button" aria-label="Enlarge preview of ${esc(r.title)}"`;
 if(r.external_url)return `<div class="pvx ext"><div class="pvph"><b>LINK</b><span>Opens in a new tab</span></div></div>`;
 if(r.thumb_path&&sb)return `<div class="pvx" ${oc}><img src="${esc(thumbUrl(r))}" alt="" loading="lazy" decoding="async" onerror="this.outerHTML='<div class=&quot;pvph&quot;><b>${esc(e.toUpperCase().slice(0,5))}</b><span>Tap to preview</span></div>'"></div>`;
 if(pvm[k])return `<div class="pvx" ${oc}><img src="${pvm[k]}" alt="" decoding="async"></div>`;
 if(ok&&e==="pdf")return `<div class="pvx ld" data-k="${esc(k)}" data-pdf="${esc(u)}" ${oc}></div>`;
 if(ok&&["png","jpg","jpeg"].includes(e))return `<div class="pvx ld" data-k="${esc(k)}" data-img="${esc(u)}" ${oc}></div>`;
 return `<div class="pvx" ${oc}><div class="pvph"><b>${esc(e.length<=5?e.toUpperCase():"FILE")}</b><span>${["doc","docx","ppt","pptx","xls","xlsx"].includes(e)?"Tap to preview":"No preview"}</span></div></div>`}
/* Study Notebook: only PDF, TXT and MD files can be read */
const studyOk=r=>!r.external_url&&r.file_path&&["pdf","txt","md"].includes(ext(r));
const studyLoad=()=>window.nbkOpen?Promise.resolve():new Promise((ok,no)=>{if(!document.querySelector('link[href="/css/notebook.css"],link[href="/css/app.min.css"]')){const l=document.createElement("link");l.rel="stylesheet";l.href="/css/notebook.css";document.head.appendChild(l)}const sc=document.createElement("script");sc.src="/js/app/notebook.js";sc.onload=ok;sc.onerror=no;document.head.appendChild(sc)});
function studyRes(id){const r=S.res.find(x=>x.id===id);if(!r)return;if(typeof closeModal==="function")closeModal();studyLoad().then(()=>window.nbkOpen?nbkOpen(r.course_id||"",id):toast("The Study Notebook is not available right now.")).catch(()=>toast("Could not load the Study Notebook. Check your connection and try again."))}
function rrow(r,sc){const sv=offHas(r.id);return `<div class="rr" style="flex-wrap:wrap;gap:8px">${pvBox(r)}<div style="flex:1;min-width:180px"><span class="ft">${r.external_url?"LINK":esc(ext(r).length<=5?ext(r).toUpperCase():"FILE")}</span><div style="font-weight:600">${esc(r.title)}</div><div class="note">${sc?esc(cn(r.course_id)[0]||"General")+" · ":""}${TY[r.type]||"Resource"}${r.session?" · "+esc(r.session):""}${r.file_size?" · "+fs(r.file_size):""} · ${(r.downloads||0).toLocaleString()} downloads${sv?" · Saved offline":""}</div></div>${r.external_url?"":`${studyOk(r)?`<button class="btn s nbStudy" style="height:38px" onclick="studyRes('${esc(r.id)}')">&#10022; Study with AI</button>`:""}<button class="btn s" style="height:38px" onclick="pv('${esc(r.id)}')">Preview</button><button class="btn s" style="height:38px" onclick="offToggle('${esc(r.id)}')">${sv?"Remove offline":"Save offline"}</button>`}<button class="btn p" style="height:38px" onclick="get('${esc(r.id)}')">${r.external_url?"Open":"Download"}</button></div>`}

/* ---------- Supabase-hosted thumbnails + local enlarged preview ---------- */
const thumbUrl=r=>r.thumb_path&&sb?sb.storage.from(BUCKET).getPublicUrl(r.thumb_path).data.publicUrl:"";
const gviewHtml=u=>`<iframe src="https://docs.google.com/gview?embedded=1&url=${encodeURIComponent(u)}" style="width:100%;height:68vh;border:1px solid var(--line);border-radius:12px;background:#fff" title="Preview"></iframe>`;
const thumbPathOf=p=>p.replace(/\.[^.\/]+$/,"")+".thumb.jpg";
const canvasBlob=(cv,q)=>new Promise(ok=>cv.toBlob(ok,"image/jpeg",q));
/* src: File/Blob or URL string. Returns a ~480px JPEG blob of a PDF's first page or of an image */
async function thumbBlob(src,e){const W=480;
 if(e==="pdf"){const lib=await pvLoad(),doc=await lib.getDocument(typeof src==="string"?{url:src,rangeChunkSize:65536,disableAutoFetch:true,disableStream:true}:{data:new Uint8Array(await src.arrayBuffer())}).promise,pg=await doc.getPage(1),v0=pg.getViewport({scale:1}),v=pg.getViewport({scale:W/v0.width}),cv=document.createElement("canvas");cv.width=v.width;cv.height=v.height;const cx=cv.getContext("2d");cx.fillStyle="#fff";cx.fillRect(0,0,cv.width,cv.height);await pg.render({canvasContext:cx,viewport:v}).promise;doc.destroy();return canvasBlob(cv,.72)}
 if(["png","jpg","jpeg"].includes(e)){const im=new Image();im.crossOrigin="anonymous";im.decoding="async";const obj=typeof src==="string"?src:URL.createObjectURL(src);im.src=obj;try{await im.decode()}finally{if(typeof src!=="string")setTimeout(()=>URL.revokeObjectURL(obj),3e3)}const w=Math.min(W,im.naturalWidth),cv=document.createElement("canvas");cv.width=w;cv.height=Math.round(im.naturalHeight*w/im.naturalWidth);cv.getContext("2d").drawImage(im,0,0,cv.width,cv.height);return canvasBlob(cv,.75)}
 return null}
/* makes the thumbnail and stores it in the bucket next to the file; returns its path, or null (never throws) */
async function mkThumb(path,src,e,upsert){try{const b=await thumbBlob(src,e);if(!b)return null;const tp=thumbPathOf(path),{error}=await sb.storage.from(BUCKET).upload(tp,b,{contentType:"image/jpeg",cacheControl:"31536000",upsert:!!upsert});return error?null:tp}catch(x){return null}}
async function insRes(row){let r=await sb.from("resources").insert(row);if(r.error&&"thumb_path" in row&&/thumb_path/.test(r.error.message||"")){delete row.thumb_path;r=await sb.from("resources").insert(row)}return r}
/* enlarged PDF preview: rendered here, page by page, with range requests, so page 1 shows almost at once */
async function pvPdf(box,u){if(!box)return;
 try{const lib=await pvLoad(),doc=await lib.getDocument({url:u,rangeChunkSize:131072}).promise,w=Math.max(280,box.clientWidth-16),dpr=Math.min(window.devicePixelRatio||1,2),n=Math.min(doc.numPages,40);
  for(let i=1;i<=n;i++){if(!box.isConnected){doc.destroy();return}
   const pg=await doc.getPage(i),v0=pg.getViewport({scale:1}),v=pg.getViewport({scale:w/v0.width*dpr}),cv=document.createElement("canvas");cv.width=v.width;cv.height=v.height;cv.className="pvpg";
   if(i===1)box.innerHTML="";box.appendChild(cv);await pg.render({canvasContext:cv.getContext("2d"),viewport:v}).promise}
  if(doc.numPages>n&&box.isConnected)box.insertAdjacentHTML("beforeend",`<p class="note" style="text-align:center;padding:10px">Showing the first ${n} of ${doc.numPages} pages. Download the file to read the rest.</p>`)}
 catch(e){if(box.isConnected)box.outerHTML=gviewHtml(u)}}
let mmLib=null;const mmLoad=()=>mmLib||(mmLib=new Promise((res,rej)=>{const sc=document.createElement("script");sc.src="https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.4.2/mammoth.browser.min.js";sc.onload=()=>res(window.mammoth);sc.onerror=rej;document.head.appendChild(sc)}));
async function pvDocx(box,u){if(!box)return;
 try{const [m,buf]=await Promise.all([mmLoad(),fetch(u).then(r=>{if(!r.ok)throw 0;return r.arrayBuffer()})]),out=await m.convertToHtml({arrayBuffer:buf}),d=new DOMParser().parseFromString(out.value,"text/html");
  d.querySelectorAll("script,iframe,object,embed,style").forEach(n=>n.remove());d.querySelectorAll("*").forEach(n=>{[...n.attributes].forEach(a=>{if(/^on/i.test(a.name)||/^\s*javascript:/i.test(a.value))n.removeAttribute(a.name)})});d.querySelectorAll("a").forEach(a=>{a.target="_blank";a.rel="noopener"});
  if(!box.isConnected)return;box.innerHTML=d.body.innerHTML||'<p class="mut">This document has no readable text.</p>'}
 catch(e){if(box.isConnected)box.outerHTML=gviewHtml(u)}}
/* admin: create thumbnails for files uploaded before this feature */
document.addEventListener("click",async e=>{const b=e.target.closest("#tbGo");if(!b||!isAdmin())return;
 const todo=S.res.filter(r=>r.file_path&&!r.thumb_path&&["pdf","png","jpg","jpeg"].includes(ext(r))),msg=$("#tbMsg");
 if(!todo.length)return msg.textContent="Every PDF and image already has a fast preview.";
 b.disabled=true;let ok=0,bad=0,why="";
 for(const r of todo){msg.textContent=`Working… ${ok+bad} of ${todo.length}`;
  const tp=await mkThumb(r.file_path,url(r),ext(r),true);if(!tp){bad++;why=why||"A thumbnail could not be stored (check the storage policy in the SQL file).";continue}
  const {error}=await sb.from("resources").update({thumb_path:tp}).eq("id",r.id);if(error){bad++;why=error.message;if(/thumb_path/.test(error.message))break;continue}r.thumb_path=tp;ok++}
 b.disabled=false;msg.textContent=`${ok} preview${ok===1?"":"s"} created${bad?`, ${bad} failed. ${why}`:"."}`;rrec();rc()});
let recN=8;
function rrec(){const el=$("#rec"),sec=$("#latest");if(!el||!sec)return;sec.style.display=S.res.length?"":"none";el.innerHTML=S.res.slice(0,recN).map(r=>rrow(r,1)).join("")+(S.res.length>recN?'<button class="btn s" id="recMore" style="margin-top:12px;width:100%">Show more</button>':"");const b=$("#recMore");if(b)b.onclick=()=>{recN+=12;rrec()}}

/* admin: file manager */
const MF={q:"",f:"all",sel:new Set()};
function destOpts(cur){const o=(v,l)=>`<option value="${esc(v)}" ${v===cur?"selected":""}>${l}</option>`;
 return o("lib:","General / All (no specific course)")+Object.entries(LVLS).map(([ex,ls])=>`<optgroup label="${ex} classes">${ls.map(l=>o("prep:"+ex+":"+l,ex+" · "+l)).join("")}</optgroup>`).join("")+[100,200,300,400].map(l=>`<optgroup label="${l} level courses">${C.filter(c=>c[2]===l).map(c=>o("lib:"+c[4],esc(c[0])+" · "+esc(c[1]))).join("")}</optgroup>`).join("")}
function mfShown(){const q=MF.q.toLowerCase();return S.res.filter(r=>(MF.f==="all"||!r.course_id)&&((r.title||"")+" "+(cn(r.course_id)[0]||"General")).toLowerCase().includes(q))}
function mfCount(){const m=$("#mfMove");if(!m)return;MF.sel=new Set([...MF.sel].filter(id=>S.res.some(r=>r.id===id)));const n=MF.sel.size,d=$("#mfDest").value;$("#mfSel").textContent=n?n+" selected":"None selected";m.disabled=!n||!d;$("#mfPaper").style.display=d.startsWith("prep:")?"":"none"}
function mfRender(){const l=$("#mfList");if(!l)return;const L=mfShown(),sh=L.slice(0,60);
 l.innerHTML=(sh.map(r=>`<div class="ar"><label style="display:flex;align-items:center;flex:none"><input type="checkbox" data-mfc="${esc(r.id)}" ${MF.sel.has(r.id)?"checked":""} style="width:20px;height:20px" aria-label="Select"></label><div style="flex:1;min-width:0"><div style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.title)}</div><div class="note">${esc(cn(r.course_id)[0]||"General")} · ${TY[r.type]||""} · ${r.downloads||0} downloads</div></div><button class="btn s" style="height:36px" data-mfe="${esc(r.id)}">Edit</button><button class="btn s dng" style="height:36px" data-del="${esc(r.id)}">Delete</button></div>`).join("")||'<p class="mut">No files match.</p>')+(L.length>60?`<p class="note">Showing 60 of ${L.length}. Use the search to narrow it down.</p>`:"");
 $("#mfAll").checked=!!sh.length&&sh.every(r=>MF.sel.has(r.id));mfCount()}
function mfInit(){const q=$("#mfQ");if(!q)return;q.value=MF.q;q.oninput=()=>{MF.q=q.value;mfRender()};
 $$("#mfF button").forEach(b=>{b.classList.toggle("on",b.dataset.mf===MF.f);b.onclick=()=>{MF.f=b.dataset.mf;$$("#mfF button").forEach(x=>x.classList.toggle("on",x===b));mfRender()}});
 $("#mfDest").innerHTML='<option value="">Send selected to…</option>'+destOpts("");$("#mfDest").onchange=mfCount;
 $("#mfAll").onchange=e=>{mfShown().slice(0,60).forEach(r=>e.target.checked?MF.sel.add(r.id):MF.sel.delete(r.id));mfRender()};
 $("#mfList").onchange=e=>{const id=e.target.dataset.mfc;if(id){e.target.checked?MF.sel.add(id):MF.sel.delete(id);mfCount()}};
 $("#mfList").onclick=e=>{const b=e.target.closest("[data-mfe]");if(b)mfEdit(b.dataset.mfe)};
 $("#mfMove").onclick=async()=>{const ids=[...MF.sel],d=$("#mfDest").value,prep=d.startsWith("prep:");if(!ids.length||!d)return;
  if(!await dconfirm(prep?`Move ${ids.length} file${ids.length===1?"":"s"} to ${d.split(":")[1]} · ${d.split(":")[2]}? They will leave the library and appear under Materials in that class.`:`Move ${ids.length} file${ids.length===1?"":"s"} to this course?`))return;
  const b=$("#mfMove");b.disabled=true;b.textContent="Moving...";const r=await mfMoveTo(ids,d,{paper:$("#mfPaper").value.trim()});MF.sel.clear();
  toast(r.fail?`${r.ok} moved, ${r.fail} failed: ${r.msg}`:`${r.ok} file${r.ok===1?"":"s"} moved.`);await load();radm()};
 mfRender()}
async function mfMoveTo(ids,dest,o){o=o||{};let ok=0,fail=0,msg="";
 for(const id of ids){const r=S.res.find(x=>x.id===id);if(!r)continue;
  try{
   if(dest.startsWith("lib:")){const u={course_id:dest.slice(4)||null};if(o.title)u.title=o.title;if(o.type)u.type=o.type;if(o.session)u.session=o.session;const {error}=await sb.from("resources").update(u).eq("id",id);if(error)throw error}
   else{const [,ex,lv]=dest.split(":");if(!r.file_path)throw new Error("“"+r.title+"” is a link, so it cannot be moved into classes.");
    const title=(o.title||r.title).trim(),ins=await sb.from("prep_classes").insert({exam:ex,level:lv,paper:o.paper||null,title,material_path:r.file_path,material_name:title.replace(/[^\w\- ]+/g,"").trim()+"."+ext(r),created_by:S.user.id});if(ins.error)throw ins.error;
    const del=await sb.from("resources").delete().eq("id",id);if(del.error)throw new Error("Added to the class, but it could not be removed from the library: "+del.error.message)}
   ok++}catch(e){fail++;msg=(e&&e.message)||String(e)}}
 return {ok,fail,msg}}
function mfEdit(id){const r=S.res.find(x=>x.id===id);if(!r)return;const cur="lib:"+(r.course_id||""),ses=sessions();if(r.session&&!ses.includes(r.session))ses.push(r.session);
 openModal(mh("Edit file",esc(cn(r.course_id)[0]||"General"))+`<div class="form" style="border:0;padding:18px 0 0;background:none"><label>File name<input class="inp" id="meT" maxlength="200" value="${esc(r.title)}"></label>
 <label>Type<select class="inp" id="meY">${Object.entries(TY).map(([k,v])=>`<option value="${k}" ${k===r.type?"selected":""}>${v}</option>`).join("")}</select></label>
 <label>Session<select class="inp" id="meS">${ses.map(x=>`<option ${x===r.session?"selected":""}>${esc(x)}</option>`).join("")}</select></label>
 <label>Where should it go?<select class="inp" id="meD">${destOpts(cur)}</select></label>
 <label id="meP" style="display:none">Paper or subject (optional)<input class="inp" id="mePp" maxlength="120" placeholder="e.g. Financial Reporting"></label>
 <p class="note" id="meN" style="display:none">Sending a file to a class moves it out of the library. Students will find it under Materials on that class.</p>
 <p class="note" id="meE" style="color:var(--r)"></p><button class="btn p" id="meGo">Save changes</button></div>`);
 const tg=()=>{const p=$("#meD").value.startsWith("prep:");$("#meP").style.display=p?"":"none";$("#meN").style.display=p?"":"none";$("#meGo").textContent=p?"Save and send to class":"Save changes"};tg();$("#meD").onchange=tg;
 $("#meGo").onclick=async()=>{const t=$("#meT").value.trim(),d=$("#meD").value,er=m=>$("#meE").textContent=m;if(!t)return er("Give the file a name.");
  const b=$("#meGo");b.disabled=true;b.textContent="Saving...";
  const res=await mfMoveTo([id],d,{title:t,type:$("#meY").value,session:$("#meS").value,paper:$("#mePp").value.trim()});
  if(res.fail){b.disabled=false;tg();return er(res.msg)}closeModal();toast(d.startsWith("prep:")?"Sent to class.":"Saved.");await load();radm()}}

/* offline files */
const OFFC="nuasa-files";
const offMeta=()=>{try{return JSON.parse(localStorage.getItem("nuasaOff")||"{}")}catch(e){return {}}},offSet=m=>{try{localStorage.setItem("nuasaOff",JSON.stringify(m))}catch(e){}};
function offHas(id){return !!offMeta()[id]}
async function offBlob(id){try{const r=await (await caches.open(OFFC)).match("/_off/"+id);return r?await r.blob():null}catch(e){return null}}
async function offOpen(id){const b=await offBlob(id),m=offMeta()[id];if(!b||!m){toast("This file is no longer saved.");return false}
 const a=document.createElement("a");a.href=URL.createObjectURL(b);a.download=(m.t||"file").replace(/[^\w\- ]+/g,"").trim()+"."+m.e;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),6e4);toast("Opening saved file...");return true}
async function offRemove(id){try{await (await caches.open(OFFC)).delete("/_off/"+id)}catch(e){}const m=offMeta();delete m[id];offSet(m);offRefresh()}
async function offToggle(id){const r=S.res.find(x=>x.id===id);if(!r||r.external_url)return;
 if(offHas(id)){await offRemove(id);return toast("Removed from offline files.")}
 if(!("caches" in window))return toast("Offline saving is not supported on this browser.");
 if(!navigator.onLine)return toast("You are offline. Save files while you have internet.");
 toast("Saving for offline...");
 try{const res=await fetch(url(r));if(!res.ok)throw new Error("bad");const b=await res.blob();await (await caches.open(OFFC)).put("/_off/"+id,new Response(b,{headers:{"Content-Type":b.type||"application/octet-stream"}}));
  const m=offMeta();m[id]={t:r.title,e:ext(r),s:b.size,c:cn(r.course_id)[0]||"General",at:Date.now()};offSet(m);toast("Saved. You can open it without internet.")}
 catch(e){toast("Could not save this file. Check your connection or free up space on your phone.")}
 offRefresh()}
function offRefresh(){rc();rrec();menuOff();if($("#offList"))offUI()}
function offUI(){const m=offMeta(),ids=Object.keys(m).sort((a,b)=>(m[b].at||0)-(m[a].at||0)),tot=ids.reduce((x,i)=>x+(m[i].s||0),0);
 openModal(mh("Saved offline",ids.length?`${ids.length} file${ids.length===1?"":"s"} · ${fs(tot)} on this device`:"Files you save open without internet.")+`<div id="offList" style="margin-top:14px">`+(ids.length?ids.map(i=>`<div class="rr" style="flex-wrap:wrap;gap:8px"><div style="flex:1;min-width:160px"><div style="font-weight:600">${esc(m[i].t)}</div><div class="note">${esc(m[i].c)} · ${fs(m[i].s)}</div></div><button class="btn p" style="height:38px" onclick="offOpen('${esc(i)}')">Open</button><button class="btn s dng" style="height:38px" onclick="offRemove('${esc(i)}')">Remove</button></div>`).join(""):'<p class="mut" style="padding:14px 0">Nothing saved yet. Tap "Save offline" on any file while you have internet.</p>')+`</div>`)}
$("#dOff").onclick=e=>{e.preventDefault();if(typeof od==="function")od(false);offUI()};
function offBar(){let b=$("#offBar");if(!b){b=document.createElement("div");b.id="offBar";b.setAttribute("role","status");b.style.cssText="position:fixed;left:0;right:0;bottom:0;z-index:150;background:#1f2937;color:#fff;text-align:center;padding:10px 14px calc(10px + env(safe-area-inset-bottom,0px));font-size:14px";b.textContent="You are offline. Showing the last loaded library. Saved files still open.";document.body.appendChild(b)}b.style.display=navigator.onLine?"none":""}
addEventListener("online",()=>{offBar();load()});addEventListener("offline",offBar);offBar();
