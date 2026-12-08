/* ---- designed dialogs: confirm, prompt, download banner, payment pending ---- */
(function(){
const E=t=>String(t==null?"":t).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
function dlg(o){return new Promise(res=>{
 const old=document.getElementById("dcf");if(old)old.remove();
 const m=String(o.msg||""),danger=o.danger!=null?o.danger:/delete|reject|remove|cannot be undone|replace/i.test(m);
 const lab=o.ok||(/delete/i.test(m)?"Delete":/reject/i.test(m)?"Reject":/remove/i.test(m)?"Remove":/regenerate/i.test(m)?"Regenerate":/move /i.test(m)?"Move":/new project/i.test(m)?"Start new":o.prompt?"OK":"Continue");
 const ttl=o.title||(o.prompt?"Enter a value":danger?"Are you sure?":"Please confirm");
 const ic=danger?'<path d="M12 7.5v6M12 17h.01"/>':o.prompt?'<path d="M4 20h4l10-10-4-4L4 16z"/>':'<path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5M12 17h.01"/>';
 const el=document.createElement("div");el.id="dcf";el.className="dcf";
 el.innerHTML='<div class="dcfC'+(danger?" danger":"")+'" role="alertdialog" aria-modal="true"><div class="dcfI"><svg viewBox="0 0 24 24" aria-hidden="true">'+ic+'</svg></div><h3>'+E(ttl)+'</h3><p>'+E(m).replace(/\n/g,"<br>")+'</p>'+(o.prompt?'<input class="inp" id="dcfIn" autocomplete="off" value="'+E(o.def||"")+'">':"")+'<div class="dcfB"><button type="button" class="btn s" data-n>Cancel</button><button type="button" class="btn p" data-y>'+E(lab)+'</button></div></div>';
 const done=v=>{document.removeEventListener("keydown",kd,true);el.remove();res(v)},val=()=>o.prompt?(el.querySelector("#dcfIn").value):true;
 const kd=e=>{if(e.key==="Escape"){e.stopPropagation();done(o.prompt?null:false)}else if(e.key==="Enter"&&o.prompt){e.preventDefault();done(val())}};
 el.addEventListener("click",e=>{if(e.target===el)done(o.prompt?null:false);else if(e.target.closest("[data-n]"))done(o.prompt?null:false);else if(e.target.closest("[data-y]"))done(val())});
 document.addEventListener("keydown",kd,true);document.body.appendChild(el);const f=el.querySelector("#dcfIn")||el.querySelector("[data-y]");if(f)f.focus()})}
window.dconfirm=(msg,o)=>dlg(Object.assign({msg},o||{}));
window.dprompt=(msg,def,o)=>dlg(Object.assign({msg,def,prompt:1},o||{}));
/* header banner for downloads */
window.dlCheer=function(title){
 const d=new Date(),key=d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate();let st=null;try{st=JSON.parse(localStorage.getItem("nuasa_dl_day")||"null")}catch(e){}
 if(!st||st.d!==key)st={d:key,n:0};st.n++;try{localStorage.setItem("nuasa_dl_day",JSON.stringify(st))}catch(e){}
 const n=st.n,M=n===1?["Hurray! 🎉 Your first download today","Great start. Keep learning!"]:n===2?["📚 Second download today","You are on a roll."]:n===3?["🔥 3 downloads today","Study mode: on."]:n===5?["🏆 5 downloads today","You are crushing it!"]:n===10?["🚀 10 downloads today","Library champion!"]:["✅ Download #"+n+" today","Keep going."];
 const old=document.getElementById("dlb");if(old)old.remove();clearTimeout(window._dlT);
 const el=document.createElement("div");el.id="dlb";el.className="dlb";el.setAttribute("role","status");
 el.innerHTML='<span class="dlE">📥</span><div style="min-width:0"><b></b><span class="dlS"></span></div><i></i>';
 el.querySelector("b").textContent=M[0];el.querySelector(".dlS").textContent=title?String(title).slice(0,70)+" · "+M[1]:M[1];
 const kill=()=>{clearTimeout(window._dlT);el.classList.add("out");setTimeout(()=>el.remove(),300)};el.onclick=kill;document.body.appendChild(el);window._dlT=setTimeout(kill,4200)};
/* welcome banner after sign-in */
window.nuasaWelcome=function(name){
 const nm=String(name||"").trim().split(/\s+/)[0]||"there";
 const old=document.getElementById("wlc");if(old)old.remove();clearTimeout(window._wlT);
 const el=document.createElement("div");el.id="wlc";el.className="wlc";el.setAttribute("role","status");
 el.innerHTML='<span class="wlE">👋</span><div class="wlT"><b></b><span class="wlS">Let\u2019s learn today!!</span></div>';
 el.querySelector("b").textContent="Welcome, "+nm+"!";
 const kill=()=>{clearTimeout(window._wlT);el.classList.add("fade");setTimeout(()=>el.remove(),950)};el.onclick=kill;
 document.body.appendChild(el);window._wlT=setTimeout(kill,3800)};
/* payment pending popup */
window.payPending=function(mc){
 if(typeof pop!=="function")return;
 pop("pending","Payment pending",mc?"Thanks! We are confirming your transfer. This usually takes about 5 minutes. Your masterclass unlocks on your account as soon as it is confirmed.":"Thanks! We are confirming your transfer. This usually takes about 5 minutes. Your access code comes as soon as it is confirmed.",{btn:"Okay, got it",ms:8000})};
/* receipt sent on WhatsApp counts as "payment sent" too */
document.addEventListener("click",e=>{const a=e.target.closest&&e.target.closest('#md a[href^="https://wa.me/"]');if(a&&/receipt/i.test(a.textContent))setTimeout(()=>window.payPending(false),500)},true);
})();
