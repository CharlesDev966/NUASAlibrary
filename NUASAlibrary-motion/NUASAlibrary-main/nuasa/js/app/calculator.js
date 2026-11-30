/* calculator */
let cs={d:"0",a:null,o:null,n:true};
$("#calc").innerHTML=`<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-family:var(--d)">Calculator</b><button class="ib" id="cx" style="width:32px;height:32px" aria-label="Close">✕</button></div><div id="cd">0</div><div class="ck">${["C","⌫","%","÷","7","8","9","×","4","5","6","−","1","2","3","+","±","0",".","="].map(k=>`<button data-ck="${k}">${k}</button>`).join("")}</div>`;
$("#cx").onclick=()=>$("#calc").classList.remove("on");
$$("#calc [data-ck]").forEach(b=>b.onclick=()=>{const k=b.dataset.ck,ap=(a,o,v)=>o==="+"?a+v:o==="−"?a-v:o==="×"?a*v:o==="÷"?(v===0?NaN:a/v):v;
 if(/\d/.test(k)){cs.d=cs.n||cs.d==="0"?k:cs.d+k;cs.n=false}else if(k==="."){if(cs.n){cs.d="0.";cs.n=false}else if(!cs.d.includes("."))cs.d+="."}
 else if(k==="C")cs={d:"0",a:null,o:null,n:true};else if(k==="⌫")cs.d=cs.d.length>1&&!cs.n?cs.d.slice(0,-1):"0";else if(k==="±")cs.d=String(-parseFloat(cs.d)||0);else if(k==="%"){cs.d=String(parseFloat(cs.d)/100);cs.n=true}
 else{const v=parseFloat(cs.d);if(cs.o&&!cs.n){cs.a=ap(cs.a,cs.o,v);cs.d=isNaN(cs.a)?"Error":String(+cs.a.toFixed(10))}else cs.a=v;cs.o=k==="="?null:k;cs.n=true;if(cs.d==="Error"){cs={d:"0",a:null,o:null,n:true};$("#cd").textContent="Error";return}}
 $("#cd").textContent=cs.d});
