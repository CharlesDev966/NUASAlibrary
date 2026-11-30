/* ---- PWA: service worker + "Install app" ---- */
(()=>{
const standalone=()=>matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
if("serviceWorker" in navigator&&location.protocol!=="file:"){addEventListener("load",()=>navigator.serviceWorker.register("/sw.js").catch(()=>{}))}
const link=document.getElementById("dInst");if(!link||standalone())return;
const ios=/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
let ev=null;
const close=()=>{const m=document.getElementById("instSheet");if(m)m.remove()};
const sheet=(title,steps)=>{close();const d=document.createElement("div");d.id="instSheet";
d.style.cssText="position:fixed;inset:0;z-index:200;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;justify-content:center";
d.innerHTML='<div role="dialog" aria-label="'+title+'" style="width:100%;max-width:460px;background:var(--card);color:var(--fg);border:1px solid var(--line);border-radius:20px 20px 0 0;padding:22px 22px calc(22px + env(safe-area-inset-bottom,0px))"><h3 style="font-size:22px;margin-bottom:12px">'+title+'</h3><ol style="padding-left:20px;display:grid;gap:8px;color:var(--mut)">'+steps.map(x=>"<li>"+x+"</li>").join("")+'</ol><button class="btn" id="instOk" style="margin-top:18px;width:100%">Got it</button></div>';
d.onclick=e=>{if(e.target===d)close()};document.body.appendChild(d);document.getElementById("instOk").onclick=close};
const show=()=>{link.style.display=""};
addEventListener("beforeinstallprompt",e=>{e.preventDefault();ev=e;show()});
addEventListener("appinstalled",()=>{ev=null;link.style.display="none";close()});
if(ios)show();
link.onclick=async e=>{e.preventDefault();if(typeof od==="function")od(false);
 if(ev){ev.prompt();try{await ev.userChoice}catch(_){}ev=null;link.style.display="none";return}
 if(ios)sheet("Add to Home Screen",["Tap the <b>Share</b> button in Safari (the square with an arrow).","Scroll down and tap <b>Add to Home Screen</b>.","Tap <b>Add</b>. NUASA Library now opens like an app."]);
 else sheet("Install NUASA Library",["Open your browser menu (the three dots).","Tap <b>Install app</b> or <b>Add to Home screen</b>.","Confirm, and the app appears on your home screen."])};
})();
