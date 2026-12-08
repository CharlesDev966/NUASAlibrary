(function(){const sp=document.createElement("div");sp.id="sp";document.body.appendChild(sp);
const sel=".card,.cc,#crg article,.lv>*,.demo,.rr";
document.addEventListener("pointermove",e=>{const t=e.target.closest&&e.target.closest(sel);if(!t)return;const r=t.getBoundingClientRect();t.style.setProperty("--mx",(e.clientX-r.left)+"px");t.style.setProperty("--my",(e.clientY-r.top)+"px")},{passive:true});
const up=()=>{const h=document.documentElement,m=h.scrollHeight-h.clientHeight;sp.style.width=(m>0?h.scrollTop/m*100:0)+"%"};addEventListener("scroll",up,{passive:true});up()})();
