/* opportunities: internships, scholarships, jobs */
const OPK={internship:["Internship","#3b82f6"],scholarship:["Scholarship","#22c55e"],job:["Job","#f59e0b"]};
S.opps=[];let opk="all",oppErr=false;
const safeUrl=u=>/^https?:\/\//i.test(u||"")?u:"#",daysLeft=d=>d?Math.ceil((new Date(d+"T23:59:59")-Date.now())/864e5):null;
async function loadOpps(){if(!sb)return;try{const {data,error}=await sb.from("opportunities").select("*").order("created_at",{ascending:false});S.opps=data||[];oppErr=!!error}catch(e){oppErr=true}}
function rop(){const g=$("#opg");if(!g)return;
 $("#opc").innerHTML=[["all","All"],["internship","Internships"],["scholarship","Scholarships"],["job","Jobs"]].map(([k,l])=>`<button class="${opk===k?"on":""}" data-opk="${k}">${l}</button>`).join("");
 $("#opAdd").style.display=isAdmin()?"":"none";
 const L=S.opps.filter(o=>opk==="all"||o.kind===opk).sort((a,b)=>{const ca=daysLeft(a.deadline)<0?1:0,cb=daysLeft(b.deadline)<0?1:0;return ca-cb||(b.featured?1:0)-(a.featured?1:0)||new Date(b.created_at)-new Date(a.created_at)});
 g.innerHTML=L.length?L.map(o=>{const k=OPK[o.kind]||OPK.job,dl=daysLeft(o.deadline),cl=dl!==null&&dl<0,when=dl===null?"Rolling deadline":cl?"Closed":dl===0?"Closes today":`Closes in ${dl} day${dl>1?"s":""}`;
  return `<div class="card cc" style="${cl?"opacity:.6":""}"><div style="display:flex;justify-content:space-between;gap:8px"><span class="pill"><i style="background:${k[1]};box-shadow:none"></i>${k[0]}</span>${o.featured?'<span class="note" style="color:var(--g);font-weight:600">Featured</span>':""}</div>
  <div><div class="c" style="font-size:18px">${esc(o.title)}</div><div class="note">${esc(o.organization||"")}${o.location?" · "+esc(o.location):""}</div></div>${o.description?`<p class="note" style="font-size:14px">${esc(o.description)}</p>`:""}
  <div class="row" style="align-items:center;flex-wrap:wrap"><span class="note" style="flex:1 1 100%;${cl?"color:var(--r)":""}">${when}</span><a class="btn p" target="_blank" rel="noopener noreferrer" href="${esc(safeUrl(o.apply_url))}">${cl?"View":"Apply"}</a>${isAdmin()?`<button class="btn s" data-opfeat="${esc(o.id)}">${o.featured?"Unfeature":"Feature"}</button><button class="btn s dng" data-opdel="${esc(o.id)}">Delete</button>`:""}</div></div>`}).join("")
 :`<div class="card" style="padding:32px;grid-column:1/-1;text-align:center"><b>${oppErr?"Opportunities are not set up yet":"Nothing here yet"}</b><p class="mut" style="margin-top:6px">${oppErr?"Create the opportunities table in Supabase.":"New internships, scholarships and jobs will be posted here."}</p></div>`}
function openOppForm(){openModal(mh("Post an opportunity")+`<div class="form" style="border:0;padding:18px 0 0;background:none"><label>Type<select class="inp" id="ofK"><option value="internship">Internship</option><option value="scholarship">Scholarship</option><option value="job">Job</option></select></label>
 <label>Title<input class="inp" id="ofT" maxlength="150" placeholder="Audit Intern, 2027 Cohort"></label><label>Organization<input class="inp" id="ofO" maxlength="120" placeholder="Company or sponsor"></label>
 <label>Location (optional)<input class="inp" id="ofL" maxlength="100" placeholder="Lagos, Uyo, Remote"></label><label>Apply link<input class="inp" id="ofU" type="url" placeholder="https://"></label>
 <label>Deadline (optional)<input class="inp" id="ofD" type="date"></label><label>Short description<textarea class="inp" id="ofX" rows="3" maxlength="600" style="height:auto;padding:10px 14px"></textarea></label>
 <label style="display:flex;gap:8px;align-items:center;font-weight:500"><input id="ofF" type="checkbox" style="width:auto"> Feature at the top</label><button class="btn p" data-opsave>Publish</button></div>`)}
document.addEventListener("click",async e=>{const g=a=>e.target.closest(`[data-${a}]`)?.dataset[a],k=g("opk"),fe=g("opfeat"),de=g("opdel");
 if(k){opk=k;rop()}if(e.target.closest("#opAdd"))openOppForm();
 if(e.target.closest("[data-opsave]")){const row={kind:$("#ofK").value,title:$("#ofT").value.trim(),organization:$("#ofO").value.trim(),location:$("#ofL").value.trim()||null,apply_url:$("#ofU").value.trim(),deadline:$("#ofD").value||null,description:$("#ofX").value.trim()||null,featured:$("#ofF").checked};
  if(!row.title||!row.organization||!/^https?:\/\//i.test(row.apply_url))return toast("Add a title, organization and a link starting with https://");
  const {error}=await sb.from("opportunities").insert(row);if(error)return toast(error.message);closeModal();toast("Published.");await loadOpps();rop()}
 if(fe){const o=S.opps.find(x=>x.id===fe),{error}=await sb.from("opportunities").update({featured:!o.featured}).eq("id",fe);if(error)return toast(error.message);await loadOpps();rop()}
 if(de){if(!await dconfirm("Delete this opportunity?"))return;const {error}=await sb.from("opportunities").delete().eq("id",de);if(error)return toast(error.message);await loadOpps();rop()}});
