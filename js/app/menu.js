/* ---------- Menu: account block, badges, current-section marker ---------- */
const avUrl=u=>{const m=(u&&u.user_metadata)||{};return m.avatar_path&&sb?sb.storage.from(BUCKET).getPublicUrl(m.avatar_path).data.publicUrl+"?v="+(m.avatar_v||0):""};
const avBlob=f=>new Promise((res,rej)=>{const i=new Image(),o=URL.createObjectURL(f);i.onload=()=>{URL.revokeObjectURL(o);const s=Math.min(i.width,i.height),c=document.createElement("canvas");c.width=c.height=400;c.getContext("2d").drawImage(i,(i.width-s)/2,(i.height-s)/2,s,s,0,0,400,400);c.toBlob(b=>b?res(b):rej(new Error("Could not read that image.")),"image/jpeg",.85)};i.onerror=()=>{URL.revokeObjectURL(o);rej(new Error("Choose a JPG, PNG or WebP image."))};i.src=o});
function menuAcct(){const el=$("#mAcct");if(!el)return;const u=S.user;
 if(!u)el.innerHTML='<div class="rl" style="flex:1 1 100%;white-space:normal;font-size:14px;line-height:1.45;color:var(--fg)">Sign in to upload files, take CBTs and use Project AI.</div><button class="btn p" id="mSign" style="flex:1 1 100%;height:42px">Sign in</button>';
 else{const n=(S.profile&&S.profile.full_name)||(u.email||"").split("@")[0]||"Student",ini=n.trim().split(/\s+/).map(w=>w[0]).slice(0,2).join("").toUpperCase()||"N";
  el.innerHTML=`<span class="av">${avUrl(u)?`<img src="${esc(avUrl(u))}" alt="">`:esc(ini)}</span><div style="min-width:0;flex:1"><div class="nm">${esc(n)}</div><div class="rl">${isAdmin()?"Admin account":esc(u.email||"")}</div></div><button class="btn s" id="mEdit" style="height:34px;padding:0 12px;font-size:13px">Edit</button>`;const me=$("#mEdit");if(me)me.onclick=()=>{od(false);openProfile()}}
 const so=$("#dOut");if(so)so.style.display=u?"":"none";const ms=$("#mSign");if(ms)ms.onclick=()=>{od(false);$("#authBtn").click()}}
$("#dOut").onclick=e=>{e.preventDefault();od(false);$("#authBtn").click()};
function openChangePass(){const u=S.user;if(!u||!sb)return openAuth("in");
 openModal(mh("Change password","Enter your current password, then choose a new one.")+`<div class="form" style="border:0;padding:18px 0 0;background:none"><label>Current password<input class="inp" id="cpO" type="password" autocomplete="current-password"></label><label>New password<input class="inp" id="cpA" type="password" autocomplete="new-password"></label><label>Confirm new password<input class="inp" id="cpB" type="password" autocomplete="new-password"></label><p class="note" id="cpE" style="color:var(--r)"></p><button class="btn p" id="cpGo">Update password</button><p class="note" style="text-align:center"><a href="#" id="cpF" style="color:var(--g)">Forgot your current password?</a></p></div>`);
 $("#cpF").onclick=async e=>{e.preventDefault();const r=await sb.auth.resetPasswordForEmail(u.email,{redirectTo:RD()});if(r.error)return $("#cpE").textContent=r.error.message;closeModal();pop("mail","Reset link sent","Check "+u.email+" and open the link to choose a new password.",{ms:0,btn:"Got it"})};
 $("#cpGo").onclick=async()=>{const er=m=>$("#cpE").textContent=m,o=$("#cpO").value,a=$("#cpA").value,b=$("#cpB").value;er("");
  if(!o)return er("Enter your current password.");{const pm=pwMsg(a);if(pm)return er(pm)}if(a!==b)return er("The new passwords do not match.");if(a===o)return er("Choose a password different from your current one.");
  const g=$("#cpGo");g.disabled=true;g.textContent="Updating...";
  try{const v=await sb.auth.signInWithPassword({email:u.email,password:o});if(v.error)throw new Error("Your current password is incorrect.");
   const x=await sb.auth.updateUser({password:a});if(x.error)throw x.error;closeModal();pop("ok","Password updated","Use your new password the next time you sign in.")}catch(e){g.disabled=false;g.textContent="Update password";er(e.message||"Could not update password.")}}}
function openProfile(){const u=S.user;if(!u||!sb)return openAuth("in");const p=S.profile||{};
 openModal(mh("Edit profile","Update how you appear in the library.")+`<div class="form" style="border:0;padding:18px 0 0;background:none"><div style="display:flex;align-items:center;gap:14px"><span class="epav" id="epAv">${avUrl(u)?`<img src="${esc(avUrl(u))}" alt="">`:esc(((p.full_name||u.email||"N").trim().split(/\s+/).map(w=>w[0]).slice(0,2).join("")||"N").toUpperCase())}</span><div style="display:grid;gap:8px"><button type="button" class="btn s" id="epPick" style="height:36px;padding:0 14px;font-size:13px">${avUrl(u)?"Change photo":"Upload photo"}</button><button type="button" class="btn s" id="epRm" style="height:36px;padding:0 14px;font-size:13px;${avUrl(u)?"":"display:none"}">Remove photo</button></div><input type="file" id="epF" accept="image/*" hidden></div><label>Full name<input class="inp" id="epN" maxlength="60" autocomplete="name" value="${esc(p.full_name||"")}"></label>
 <label>Bio<textarea class="inp" id="epB" rows="4" maxlength="300" placeholder="Level, interests, what you are studying for" style="height:auto;padding:10px 14px">${esc(p.bio||"")}</textarea></label>
 <label>Email<input class="inp" id="epE" type="email" autocomplete="email" value="${esc(u.email||"")}"></label><p class="note">If you change your email, we send a confirmation link to the new address. It only changes after you confirm.</p><button type="button" class="btn s" id="epPw" style="height:38px;align-self:flex-start;padding:0 14px;font-size:13px">Change password</button>
 <p class="note" id="epErr" style="color:var(--r)"></p><button class="btn p" id="epGo">Save changes</button></div>`);
 $("#epPw").onclick=()=>openChangePass();
 let pend=null,rem=false;const epIni=$("#epAv").innerHTML;
 $("#epPick").onclick=()=>$("#epF").click();
 $("#epF").onchange=async()=>{const f=$("#epF").files[0];$("#epErr").textContent="";if(!f)return;if(!/^image\//.test(f.type))return $("#epErr").textContent="Choose an image file.";if(f.size>10*1024*1024)return $("#epErr").textContent="That photo is over 10 MB. Choose a smaller one.";
  try{pend=await avBlob(f);rem=false;$("#epAv").innerHTML='<img alt="">';$("#epAv").firstChild.src=URL.createObjectURL(pend);$("#epRm").style.display="";$("#epPick").textContent="Change photo"}catch(e){$("#epErr").textContent=e.message}$("#epF").value=""};
 $("#epRm").onclick=()=>{pend=null;rem=true;$("#epAv").innerHTML=(avUrl(u)&&false)?"":(epIni.indexOf("<img")>-1?esc(((p.full_name||u.email||"N").trim().split(/\s+/).map(w=>w[0]).slice(0,2).join("")||"N").toUpperCase()):epIni);$("#epRm").style.display="none";$("#epPick").textContent="Upload photo"};
 $("#epGo").onclick=async()=>{const er=m=>$("#epErr").textContent=m,name=$("#epN").value.trim().replace(/\s+/g," "),bio=$("#epB").value.trim(),em=$("#epE").value.trim();er("");
  if(name.length<2)return er("Enter your name.");if(!/^\S+@\S+\.\S+$/.test(em))return er("Enter a valid email address.");
  const b=$("#epGo");b.disabled=true;b.textContent="Saving...";
  try{let meta=null;const oldP=(u.user_metadata||{}).avatar_path,apath="avatars/"+u.id+"/avatar.jpg";
   if(pend){const up=await sb.storage.from(BUCKET).upload(apath,pend,{contentType:"image/jpeg",upsert:true});if(up.error)throw new Error("Photo upload failed: "+up.error.message);meta={avatar_path:apath,avatar_v:Date.now()}}else if(rem&&oldP){meta={avatar_path:null,avatar_v:Date.now()};try{await sb.storage.from(BUCKET).remove([oldP])}catch(_){}}
   let r=await sb.from("profiles").update({full_name:name,bio:bio||null}).eq("id",u.id).select().maybeSingle();
   if(r.error)throw r.error;if(!r.data){r=await sb.from("profiles").insert({id:u.id,full_name:name,bio:bio||null}).select().maybeSingle();if(r.error)throw r.error}
   S.profile=Object.assign({},S.profile||{},r.data||{full_name:name,bio:bio||null});
   if(meta){const mu=await sb.auth.updateUser({data:meta});if(mu.error)throw mu.error;if(mu.data&&mu.data.user)S.user=mu.data.user}
   let msg="Profile updated.";
   if(em.toLowerCase()!==(u.email||"").toLowerCase()){const x=await sb.auth.updateUser({email:em},{emailRedirectTo:RD()});if(x.error)throw x.error;msg="Profile saved. Check "+em+" to confirm your new email."}
   closeModal();menuAcct();if(msg==="Profile updated.")pop("ok","Profile updated","Your details and photo were saved.");else pop("mail","Profile saved",msg.replace(/^Profile saved\.\s*/,""),{ms:0,btn:"Got it"})}catch(e){b.disabled=false;b.textContent="Save changes";er(e.message||"Could not save. Try again.")}}}
function menuOff(){const n=Object.keys(offMeta()).length,b=$("#dOffN");if(b){b.textContent=n||"";b.hidden=!n}}
function menuPend(){const n=(S.pending||[]).length,b=$("#dPend");if(b){b.textContent=n||"";b.hidden=!n}}
function menuSpy(){const map=[["top","#top"],["latest","#library"],["library","#library"],["nlm","#nlm"],["classes","#classes"],["opps","#opps"],["cbt","#cbt"],["how","#how"],["faq","#faq"]],y=innerHeight*.4;let best=null,bt=-1e9;
 map.forEach(([id,h])=>{const el=document.getElementById(id);if(!el||el.offsetParent===null)return;const t=el.getBoundingClientRect().top;if(t<=y&&t>bt){bt=t;best=h}});
 dr.querySelectorAll(".mi").forEach(a=>{const on=a.getAttribute("href")===best;a.classList.toggle("cur",on);if(on)a.setAttribute("aria-current","true");else a.removeAttribute("aria-current")})}
$("#mb").addEventListener("click",menuSpy);menuAcct();menuOff();menuPend();
