/* ---------- Admin Console (edit anything) ---------- */
const ET=[
 {k:"resources",g:"Content",l:"Files",one:"file",t:"resources",o:"created_at",c:["title","type","course_id","session","status","downloads","created_at"],s:["title","session"],
  f:[["All",0],["Pending",q=>q.eq("status","pending")],["Approved",q=>q.eq("status","approved")],["General / All",q=>q.is("course_id",null)]],
  sel:{status:["pending","approved","rejected"],type:Object.keys(TY)},bulk:[["Approve",{status:"approved"}],["Mark pending",{status:"pending"}]]},
 {k:"courses",g:"Content",l:"Courses",one:"course",t:"courses",o:"code",asc:1,c:["code","title","level","semester","units"],s:["code","title"],sel:{level:[100,200,300,400],semester:[1,2]}},
 {k:"prep_classes",g:"Content",l:"Professional Certification classes",one:"class",t:"prep_classes",o:"created_at",c:["exam","level","paper","title","video_url","material_name"],s:["title","paper","exam","level"],sel:{exam:Object.keys(LVLS)}},
 {k:"notebooks",g:"Content",l:"Notebooks",one:"notebook",t:"notebooks",o:"created_at"},
 {k:"opportunities",g:"Content",l:"Opportunities",one:"opportunity",t:"opportunities",o:"created_at"},
 {k:"cbt_questions",g:"Content",l:"CBT questions",one:"question",t:"cbt_questions",o:"created_at"},
 {k:"cbt_reports",g:"Content",l:"CBT error reports",one:"report",t:"cbt_reports",o:"created_at",c:["course_code","question","note","created_at"]},
 {k:"profiles",g:"People",l:"Users",one:"user",t:"profiles",o:"created_at",users:1},
 {k:"page_stats",g:"Analytics",l:"Most visited",one:"section",t:"page_stats",o:"views",c:["section","views","visitors","sessions","last_seen"],s:["section"]},
 {k:"page_views",g:"Analytics",l:"All visits",one:"visit",t:"page_views",o:"created_at",c:["section","device","referrer","created_at"],s:["section","referrer","device"]},
 {k:"referral_clicks",g:"People",l:"Referral clicks",one:"click",t:"referral_clicks",o:"created_at",c:["code","created_at"],s:["code"]},
 {k:"referrals",g:"People",l:"Referrals",one:"referral",t:"referrals_admin",w:"referrals",o:"created_at",c:["referrer_name","referrer_code","referee_name","user_type","status","reward","created_at"],s:["referrer_name","referrer_code","referee_name","referrer_email"],
  f:[["All",0],["Normal users",q=>q.eq("user_type","Normal user")],["Paid users",q=>q.eq("user_type","Paid user")],["Charles (4D9EAFC1)",q=>q.eq("referrer_code","4D9EAFC1")]],
  sel:{status:["pending","confirmed","paid"]},bulk:[["Mark confirmed",{status:"confirmed"}],["Mark paid",{status:"paid"}]]}];
const E={cur:"home",st:{},tmp:[],counts:{}};
const eRO=k=>/^(id|created_at|updated_at|created_by|uploaded_by|user_id|referrer_name|referrer_email|referee_name|referee_id|referrer_code|user_type)$/.test(k),
 eLb=k=>{const s=k.replace(/_id$/,"").replace(/_/g," ");return s[0].toUpperCase()+s.slice(1)},
 eCfg=k=>ET.concat(E.tmp).find(x=>x.k===k),
 eSt=k=>E.st[k]||(E.st[k]={page:0,size:25,q:"",f:0,o:eCfg(k).o,asc:!!eCfg(k).asc,rows:[],n:0,sel:new Set(),err:"",loading:false,sample:null}),
 eNums=/^(downloads|units|level|semester|file_size|position|sort|order|year|score|marks?|duration|price|amount)$/i,
 eBools=/^(is_|has_)|^(featured|published|active|verified|approved|pinned)$/i;
function eType(k,v,cfg){if(cfg.sel&&cfg.sel[k])return"sel";if(k==="course_id")return"course";if(typeof v==="boolean"||(v==null&&eBools.test(k)))return"bool";
 if(typeof v==="number"||(v==null&&eNums.test(k)))return"num";if(v&&typeof v==="object")return"json";
 if(/(description|body|text|question|explain|note|content|bio|details|summary|answer|options|message)/i.test(k)||(typeof v==="string"&&v.length>90))return"area";return"text"}
function eCols(cfg,st){if(cfg.c)return cfg.c;const r=st.sample||st.rows[0]||{};return Object.keys(r).filter(k=>k!=="id"&&!/_at$/.test(k)||k==="created_at").filter(k=>{const v=r[k];return !(typeof v==="string"&&v.length>120)&&!(v&&typeof v==="object")}).slice(0,6)}
function eSearch(cfg,st){if(cfg.s)return cfg.s;const r=st.sample||st.rows[0]||{};return Object.keys(r).filter(k=>typeof r[k]==="string"&&!/(^id$|_id$|_at$|url|path)/i.test(k)&&r[k].length<300).slice(0,4)}
async function eFetch(cfg,st,all){
 const build=ord=>{let q=sb.from(cfg.t).select("*",{count:"exact"});const f=cfg.f&&cfg.f[st.f];if(f&&f[1])q=f[1](q);
  const sc=eSearch(cfg,st),t=(st.q||"").replace(/[,()%*\\"']/g," ").trim();if(t&&sc.length)q=q.or(sc.map(c=>c+".ilike.%"+t+"%").join(","));
  if(ord&&st.o)q=q.order(st.o,{ascending:st.asc});return all?q.range(0,999):q.range(st.page*st.size,st.page*st.size+st.size-1)};
 let r=await build(true);if(r.error&&/column|order/i.test(r.error.message||""))r=await build(false);return r}
function eCell(k,v,r){if(v===null||v===undefined||v==="")return'<span class="mut">–</span>';
 if(typeof v==="boolean")return`<button class="eTg ${v?"on":""}" data-tg="${esc(k)}" aria-pressed="${v}" aria-label="${esc(eLb(k))}"></button>`;
 if(k==="status")return`<span class="ePill s-${esc(String(v))}">${esc(String(v))}</span>`;
 if(k==="course_id")return esc(cn(v)[0]||String(v));
 if(typeof v==="object")return esc(JSON.stringify(v).slice(0,70));
 if(/_at$/.test(k)&&!isNaN(Date.parse(v)))return new Date(v).toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric"});
 return esc(String(v))}
function erpOpen(){if(!isAdmin())return;$("#erp").classList.add("show");document.body.style.overflow="hidden";erpShell();eGo(E.cur||"home")}
function erpClose(){$("#erp").classList.remove("show");if(!$("#pjp").classList.contains("show")&&!$("#adm").classList.contains("show"))document.body.style.overflow=""}
function erpShell(){const groups=["Content","People","Analytics"].concat([...new Set(E.tmp.map(x=>x.g))]);
 $("#erp").innerHTML=`<div class="eTop"><b>Admin console</b><span class="note" style="flex:1">Edit anything on the site</span><button class="btn s" id="eBack" style="height:38px">Back to site</button></div>
 <div class="eBody"><nav class="eSide" aria-label="Admin sections"><a data-m="home" id="m-home">Dashboard</a>${groups.map(g=>`<div class="gl">${g}</div>${ET.concat(E.tmp).filter(x=>x.g===g).map(x=>`<a data-m="${x.k}" id="m-${x.k}">${esc(x.l)}${E.counts[x.k]!=null?`<em>${E.counts[x.k]}</em>`:""}</a>`).join("")}`).join("")}
 <div class="gl">Tools</div><a data-m="@review">Review queue and uploads</a><a data-m="@other">Open another table…</a></nav><main class="eMain" id="eMain"></main></div>`}
async function eGo(k){if(k==="@review"){erpClose();openAdmin();return}
 if(k==="@other"){const n=(await dprompt("Table name (as it appears in Supabase):","")||"").trim();if(!/^[a-z_][a-z0-9_]*$/i.test(n))return n&&toast("That is not a valid table name.");
  if(!eCfg("x:"+n))E.tmp.push({k:"x:"+n,g:"Other tables",l:n,t:n,o:"created_at"});erpShell();k="x:"+n}
 E.cur=k;$$("#erp .eSide a").forEach(a=>a.classList.toggle("on",a.dataset.m===k));const side=$("#erp .eSide .on");if(side&&side.scrollIntoView)side.scrollIntoView({block:"nearest",inline:"nearest"});
 if(k==="home")eHome();else eList(true)}
async function eHome(){const m=$("#eMain");const dl=S.res.reduce((s,r)=>s+(r.downloads||0),0),gen=S.res.filter(r=>!r.course_id).length;
 m.innerHTML=`<h2 class="eH">Dashboard</h2><div class="eK" id="eK">${ET.map(c=>`<button class="card eKc" data-m="${c.k}"><span class="note">${esc(c.l)}</span><b id="ek-${c.k}">…</b></button>`).join("")}<div class="card eKc"><span class="note">Total downloads</span><b>${dl.toLocaleString()}</b></div></div>
 <div class="eTwo"><div class="card" style="padding:18px"><h3 class="eH3">Needs attention</h3>
 <div class="eRow"><span>${S.pending.length} file${S.pending.length===1?"":"s"} waiting for review</span><button class="btn s" style="height:36px" id="eGoPend">Review</button></div>
 <div class="eRow"><span>${gen} published file${gen===1?"":"s"} in General / All</span><button class="btn s" style="height:36px" id="eGoGen">Sort them</button></div></div>
 <div class="card" style="padding:18px"><h3 class="eH3">Recently published</h3>${S.res.slice(0,6).map(r=>`<div class="eRow"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.title)}</span><span class="note" style="flex:none">${esc(cn(r.course_id)[0]||"General")}</span></div>`).join("")||'<p class="mut">Nothing published yet.</p>'}</div></div>
 <p class="note" style="margin-top:18px">Everything in the left menu can be edited: open a section, click any row, and change it. Changes go live straight away.</p>`;
 $("#eGoPend").onclick=()=>{eSt("resources").f=1;eSt("resources").page=0;eGo("resources")};$("#eGoGen").onclick=()=>{eSt("resources").f=3;eSt("resources").page=0;eGo("resources")};
 await Promise.all(ET.map(async c=>{try{const r=await sb.from(c.t).select("*",{count:"exact",head:true});E.counts[c.k]=r.error?null:r.count;const el=document.getElementById("ek-"+c.k);if(el)el.textContent=r.error?"–":r.count}catch(e){}}));
 $$("#erp .eSide a[data-m]").forEach(a=>{const c=E.counts[a.dataset.m];if(c!=null&&!a.querySelector("em")&&eCfg(a.dataset.m))a.insertAdjacentHTML("beforeend",`<em>${c}</em>`)})}
async function eList(first){const cfg=eCfg(E.cur),st=eSt(E.cur),m=$("#eMain");
 if(first||!$("#eTbl")){m.innerHTML=`<div class="eHd"><h2 class="eH">${esc(cfg.l)}</h2><span class="note" id="eCnt"></span><span style="flex:1"></span><button class="btn s" id="eExp" style="height:38px">Export CSV</button><button class="btn p" id="eNew" style="height:38px">Add new</button></div>
 <div class="eBar"><input class="inp" id="eQ" placeholder="Search ${esc(cfg.l.toLowerCase())}" style="flex:1;min-width:180px;max-width:360px" value="${esc(st.q)}">${cfg.f?`<div class="seg" id="eF">${cfg.f.map((f,i)=>`<button data-f="${i}" class="${st.f===i?"on":""}">${f[0]}</button>`).join("")}</div>`:""}<button class="btn s" id="eRef" style="height:38px">Refresh</button></div>
 <div id="eBulk"></div><div id="eTbl"><p class="mut">Loading…</p></div><div class="ePg" id="ePg"></div>`}
 st.loading=true;const r=await eFetch(cfg,st);st.loading=false;
 if(r.error){st.err=r.error.message;$("#eTbl").innerHTML=`<div class="card" style="padding:18px"><b>This table can't be read.</b><p class="note" style="margin-top:6px">${esc(r.error.message)}</p><p class="note" style="margin-top:6px">If it says permission denied, run admin-permissions.sql in Supabase.</p></div>`;$("#ePg").innerHTML="";return}
 st.err="";st.rows=r.data||[];st.n=r.count!=null?r.count:st.rows.length;if(st.rows[0])st.sample=st.rows[0];eDraw()}
function eDraw(){const cfg=eCfg(E.cur),st=eSt(E.cur),cols=eCols(cfg,st),tb=$("#eTbl");if(!tb)return;
 const a=st.n?st.page*st.size+1:0,b=Math.min(st.n,(st.page+1)*st.size);$("#eCnt").textContent=st.n?`${a}-${b} of ${st.n}`:"";
 tb.innerHTML=st.rows.length?`<div class="eTblW"><table class="eGrid"><thead><tr><th style="width:38px"><input type="checkbox" id="eAll" aria-label="Select all"></th>${cols.map(c=>`<th data-o="${esc(c)}" tabindex="0">${esc(eLb(c))}${st.o===c?(st.asc?" ▲":" ▼"):""}</th>`).join("")}<th></th></tr></thead><tbody>${st.rows.map(r=>`<tr data-id="${esc(r.id)}"><td><input type="checkbox" data-sel ${st.sel.has(String(r.id))?"checked":""} aria-label="Select row"></td>${cols.map(c=>`<td data-l="${esc(eLb(c))}">${eCell(c,r[c],r)}</td>`).join("")}<td class="eAct"><button class="btn s" data-ed style="height:34px">Edit</button></td></tr>`).join("")}</tbody></table></div>`
  :`<div class="card" style="padding:22px"><b>${st.q||st.f?"Nothing matches.":"This table is empty."}</b></div>`;
 const pages=Math.max(1,Math.ceil(st.n/st.size));$("#ePg").innerHTML=st.n>st.size?`<button class="btn s" id="ePrev" ${st.page?"":"disabled"} style="height:38px">Previous</button><span class="note">Page ${st.page+1} of ${pages}</span><button class="btn s" id="eNext" ${st.page+1<pages?"":"disabled"} style="height:38px">Next</button><select class="inp" id="eSz" style="width:auto;height:38px">${[25,50,100].map(n=>`<option ${n===st.size?"selected":""}>${n}</option>`).join("")}</select>`:"";
 eBulk()}
function eBulk(){const cfg=eCfg(E.cur),st=eSt(E.cur),n=st.sel.size,bx=$("#eBulk");if(!bx)return;
 bx.innerHTML=n?`<div class="eBk"><b>${n} selected</b>${(cfg.bulk||[]).map((x,i)=>`<button class="btn s" data-bk="${i}" style="height:36px">${x[0]}</button>`).join("")}<button class="btn s dng" id="eDelSel" style="height:36px">Delete</button><button class="btn s" id="eClr" style="height:36px">Clear</button></div>`:""}
function eRefresh(){return eList(false)}
function eSync(cfg){if(["resources","courses","prep_classes","notebooks","opportunities","cbt_questions"].includes(cfg.t)){try{load();loadPending()}catch(e){}}}
function eFields(cfg,row,isNew){const st=eSt(cfg.k),keys=row?Object.keys(row):Object.keys(st.sample||{});
 return keys.filter(k=>!(isNew&&eRO(k))).map(k=>{const v=row?row[k]:null,t=eType(k,v,cfg),ro=!isNew&&eRO(k),lb=esc(eLb(k)),d=`data-k="${esc(k)}" data-t="${t}" ${t==="sel"&&typeof cfg.sel[k][0]==="number"?'data-n="1"':""} ${ro?"disabled":""}`;let inp;
  if(t==="bool")return`<label class="eCb"><input type="checkbox" ${d} ${v?"checked":""}> ${lb}</label>`;
  if(t==="sel"||t==="course"){const opts=t==="course"?[["","General / none"]].concat(C.map(c=>[c[4],c[0]+" · "+c[1]])):cfg.sel[k].map(x=>[String(x),String(x)]);if(v!=null&&v!==""&&!opts.some(o=>o[0]===String(v)))opts.push([String(v),String(v)]);
   inp=`<select class="inp" ${d}>${(t==="sel"&&(v==null||v===""))?'<option value=""></option>':""}${opts.map(o=>`<option value="${esc(o[0])}" ${String(v==null?"":v)===o[0]?"selected":""}>${esc(o[1])}</option>`).join("")}</select>`}
  else if(t==="json")inp=`<textarea class="inp eTa mono" rows="4" ${d}>${esc(v==null?"":JSON.stringify(v,null,2))}</textarea>`;
  else if(t==="area")inp=`<textarea class="inp eTa" rows="4" ${d}>${esc(v==null?"":v)}</textarea>`;
  else inp=`<input class="inp" ${t==="num"?'type="number" step="any"':""} ${d} value="${esc(v==null?"":v)}">`;
  return`<label>${lb}${inp}</label>`}).join("")}
function eRead(row,isNew){const out={};for(const el of $$("#md [data-k]")){if(el.disabled)continue;const k=el.dataset.k,t=el.dataset.t;let v;
  if(t==="bool")v=el.checked;else if(t==="num")v=el.value===""?null:Number(el.value);
  else if(t==="json"){try{v=el.value.trim()?JSON.parse(el.value):null}catch(e){throw new Error(eLb(k)+" is not valid JSON.")}}
  else if(t==="course")v=el.value||null;else if(t==="sel"){v=el.value;if(v==="")v=null;else if(el.dataset.n==="1")v=Number(v)}else{v=el.value;if(v==="")v=(isNew||row[k]==null)?null:""}
  if(isNew){if(v===null||v===""||v===false)continue;out[k]=v}else if(JSON.stringify(v)!==JSON.stringify(row[k]===undefined?null:row[k]))out[k]=v}return out}
function eEdit(id){const cfg=eCfg(E.cur),row=eSt(E.cur).rows.find(r=>String(r.id)===String(id));if(!row)return;
 openModal(mh("Edit "+esc(cfg.one||cfg.l.toLowerCase()),"Changes go live straight away.")+`<div class="form" style="border:0;padding:16px 0 0;background:none;max-height:62vh;overflow:auto">${eFields(cfg,row,false)}</div><p class="note" id="eMsg" style="color:var(--r);margin-top:10px"></p><div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap"><button class="btn p" id="eSave">Save changes</button><button class="btn s" data-x>Cancel</button><button class="btn s dng" id="eDel" style="margin-left:auto">Delete</button></div>`,true);
 $("#eSave").onclick=async()=>{const msg=m=>$("#eMsg").textContent=m;let patch;try{patch=eRead(row,false)}catch(e){return msg(e.message)}
  if(!Object.keys(patch).length){closeModal();return toast("No changes.")}
  if(cfg.users&&String(row.id)===String(S.user.id)&&patch.role&&patch.role!=="admin")return msg("You can't remove your own admin access.");
  const b=$("#eSave");b.disabled=true;b.textContent="Saving...";const r=await sb.from(cfg.w||cfg.t).update(patch).eq("id",row.id);
  if(r.error){b.disabled=false;b.textContent="Save changes";return msg(r.error.message+" (if this says permission denied, run admin-permissions.sql in Supabase)")}
  closeModal();toast("Saved.");await eRefresh();eSync(cfg)};
 $("#eDel").onclick=async()=>{closeModal();await eDelete(cfg,[row])}}
function eAdd(){const cfg=eCfg(E.cur),st=eSt(E.cur),known=Object.keys(st.sample||{}).length;
 openModal(mh("Add "+esc(cfg.one?"a "+cfg.one:"to "+cfg.l.toLowerCase()),known?"Leave a field empty to skip it.":"This table is empty, so paste the new row as JSON.")+`<div class="form" style="border:0;padding:16px 0 0;background:none;max-height:62vh;overflow:auto">${known?eFields(cfg,null,true):'<label>Row as JSON<textarea class="inp eTa mono" rows="8" id="eJson" placeholder=\'{"title":"Example"}\'></textarea></label>'}</div><p class="note" id="eMsg" style="color:var(--r);margin-top:10px"></p><div style="display:flex;gap:10px;margin-top:14px"><button class="btn p" id="eSave">Add</button><button class="btn s" data-x>Cancel</button></div>`,true);
 $("#eSave").onclick=async()=>{const msg=m=>$("#eMsg").textContent=m;let row;try{row=known?eRead(null,true):JSON.parse($("#eJson").value||"{}")}catch(e){return msg(e.message)}
  if(!Object.keys(row).length)return msg("Fill in at least one field.");if(S.user&&cfg.t==="resources"&&!row.status)row.status="approved";
  const b=$("#eSave");b.disabled=true;b.textContent="Adding...";const r=await sb.from(cfg.w||cfg.t).insert(row);
  if(r.error){b.disabled=false;b.textContent="Add";return msg(r.error.message)}closeModal();toast("Added.");await eRefresh();eSync(cfg)}}
async function eDelete(cfg,rows){if(!rows.length)return;if(!await dconfirm(`Delete ${rows.length} ${rows.length===1?"row":"rows"} from ${cfg.l}? This cannot be undone.`))return;
 const paths=rows.flatMap(r=>Object.keys(r).filter(k=>/_path$/.test(k)&&r[k]).map(k=>r[k]));
 const r=await sb.from(cfg.w||cfg.t).delete().in("id",rows.map(x=>x.id));if(r.error)return toast(r.error.message);
 if(paths.length&&await dconfirm(`Also delete the ${paths.length} stored file${paths.length===1?"":"s"} that belonged to ${rows.length===1?"it":"them"}?`)){try{await sb.storage.from(BUCKET).remove(paths)}catch(e){}}
 eSt(cfg.k).sel.clear();toast("Deleted.");await eRefresh();eSync(cfg)}
async function eExport(){const cfg=eCfg(E.cur),st=eSt(E.cur),r=await eFetch(cfg,st,true);if(r.error)return toast(r.error.message);const rows=r.data||[];if(!rows.length)return toast("Nothing to export.");
 const keys=[...new Set(rows.flatMap(x=>Object.keys(x)))],q=v=>{if(v==null)return"";const s=typeof v==="object"?JSON.stringify(v):String(v);return/[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
 const csv=[keys.join(",")].concat(rows.map(x=>keys.map(k=>q(x[k])).join(","))).join("\n"),a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\ufeff"+csv],{type:"text/csv"}));a.download=cfg.t+".csv";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5e3)}
$("#erp").addEventListener("click",async e=>{const t=e.target,c=s=>t.closest(s);let b;
 if(c("#eBack"))return erpClose();
 if(b=c("[data-m]")){if(c("tr"))return;return eGo(b.dataset.m)}
 if(c("#eNew"))return eAdd();if(c("#eExp"))return eExport();if(c("#eRef"))return eRefresh();
 if(c("#ePrev")){eSt(E.cur).page--;return eRefresh()}if(c("#eNext")){eSt(E.cur).page++;return eRefresh()}
 if(b=c("#eF [data-f]")){const st=eSt(E.cur);st.f=+b.dataset.f;st.page=0;$$("#eF button").forEach(x=>x.classList.toggle("on",x===b));return eRefresh()}
 if(b=c("th[data-o]")){const st=eSt(E.cur),k=b.dataset.o;st.asc=st.o===k?!st.asc:true;st.o=k;st.page=0;return eRefresh()}
 if(c("#eAll")){const st=eSt(E.cur),on=c("#eAll").checked;st.rows.forEach(r=>on?st.sel.add(String(r.id)):st.sel.delete(String(r.id)));$$("#eTbl [data-sel]").forEach(x=>x.checked=on);return eBulk()}
 if(b=c("[data-sel]")){const st=eSt(E.cur),id=String(b.closest("tr").dataset.id);b.checked?st.sel.add(id):st.sel.delete(id);return eBulk()}
 if(c("#eClr")){eSt(E.cur).sel.clear();$$("#eTbl [data-sel]").forEach(x=>x.checked=false);const a=$("#eAll");if(a)a.checked=false;return eBulk()}
 if(c("#eDelSel")){const st=eSt(E.cur);return eDelete(eCfg(E.cur),st.rows.filter(r=>st.sel.has(String(r.id))))}
 if(b=c("[data-bk]")){const cfg=eCfg(E.cur),st=eSt(E.cur),act=cfg.bulk[+b.dataset.bk],ids=[...st.sel];b.disabled=true;const r=await sb.from(cfg.w||cfg.t).update(act[1]).in("id",ids);if(r.error){b.disabled=false;return toast(r.error.message)}st.sel.clear();toast("Updated "+ids.length+".");await eRefresh();return eSync(cfg)}
 if(b=c("[data-tg]")){const tr=b.closest("tr"),cfg=eCfg(E.cur),row=eSt(E.cur).rows.find(r=>String(r.id)===tr.dataset.id),k=b.dataset.tg;b.disabled=true;const r=await sb.from(cfg.w||cfg.t).update({[k]:!row[k]}).eq("id",row.id);if(r.error){b.disabled=false;return toast(r.error.message)}row[k]=!row[k];b.disabled=false;b.classList.toggle("on",row[k]);b.setAttribute("aria-pressed",row[k]);return eSync(cfg)}
 if(b=c("[data-ed]")){const tr=b.closest("tr");if(tr)return eEdit(tr.dataset.id)}
 if(b=c("tr[data-id]")){if(c("input,button,a,select"))return;return eEdit(b.dataset.id)}});
$("#erp").addEventListener("input",e=>{if(e.target.id==="eQ"){const st=eSt(E.cur);st.q=e.target.value;st.page=0;clearTimeout(E._q);E._q=setTimeout(eRefresh,300)}});
$("#erp").addEventListener("change",e=>{if(e.target.id==="eSz"){const st=eSt(E.cur);st.size=+e.target.value;st.page=0;eRefresh()}});
$("#admBtn").onclick=erpOpen;$("#dAdm").onclick=e=>{e.preventDefault();od(false);erpOpen()};
document.addEventListener("keydown",e=>{if(e.key!=="Escape"||$("#bk").classList.contains("show"))return;if($("#erp").classList.contains("show"))erpClose();else if($("#pjp").classList.contains("show"))pjClose()});
