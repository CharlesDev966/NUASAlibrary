/* ---------- Nuasa Listen: record a lecture, filter noise and side talk, transcribe, extract key points ----------
   How it works
   1. The microphone goes through the browser's own noise suppression, then through our gate (runs on the audio thread):
      4th order high-pass (hum, fans, rumble), low-pass, and an adaptive noise gate that learns the room's noise floor and the
      lecturer's level, so quieter voices far from the phone (side talk) are attenuated.
   2. The cleaned signal is cut into 22 to 38 second parts at natural pauses, sent as 16 kHz WAV to /api/listen (Whisper).
      Parts with no speech are never sent. The server drops fragments Whisper itself marks as noise or low confidence.
   3. The transcript goes back to /api/listen for key points, terms, exam focus and review questions.
   Everything is stored on this device (IndexedDB). Needs the signed-in student, like Project AI. */
(function(){
"use strict";

/* ===================== DSP: runs inside an AudioWorklet (and as a fallback on the main thread) ===================== */
function makeGate(sr,level){
  /* far = a lecturer several metres away: lower trigger level, a gentle gate that never chops quiet speech,
     a slow automatic gain of up to 60x (35 dB) that follows the lecturer's own level, a boost where consonants live
     (2 to 4 kHz, which distance and room echo wash out) and a soft limiter so a cough or a bang cannot clip. */
  var P={light:{open:2.2,att:.35,spk:0,min:.0015,agc:1,pres:0},standard:{open:3,att:.12,spk:.12,min:.0015,agc:1,pres:0},strong:{open:4.2,att:.035,spk:.22,min:.0015,agc:1,pres:0},far:{open:1.9,att:.5,spk:0,min:.0004,agc:60,pres:1}};
  var cfg=P[level]||P.standard;
  function bq(type,f0,Q,dB){var w=2*Math.PI*f0/sr,c=Math.cos(w),a=Math.sin(w)/(2*Q),a0,b0,b1,b2,a1,a2,A;
    if(type==="pk"){A=Math.pow(10,(dB||0)/40);b0=1+a*A;b1=-2*c;b2=1-a*A;a0=1+a/A;a1=-2*c;a2=1-a/A}
    else{a0=1+a;if(type==="hp"){b0=(1+c)/2;b1=-(1+c);b2=b0}else{b0=(1-c)/2;b1=1-c;b2=b0}a1=-2*c;a2=1-a}
    return {b0:b0/a0,b1:b1/a0,b2:b2/a0,a1:a1/a0,a2:a2/a0,x1:0,x2:0,y1:0,y2:0}}
  function st(f,x){var y=f.b0*x+f.b1*f.x1+f.b2*f.x2-f.a1*f.y1-f.a2*f.y2;f.x2=f.x1;f.x1=x;f.y2=f.y1;f.y1=y;return y}
  var h1=bq("hp",110,.5412),h2=bq("hp",110,1.3066),lp=bq("lp",Math.min(7500,sr*.45),.707),pr=bq("pk",2800,.9,6);
  var env=0,floor=.004,spk=0,open=false,hold=0,gain=1,ag=1,seen=0,holdMax=Math.round(sr*.35);
  return {
    setLevel:function(l){cfg=P[l]||P.standard},
    process:function(inp,out){
      var n=inp.length,i,s=0,x;
      for(i=0;i<n;i++){x=st(lp,st(h2,st(h1,inp[i])));if(cfg.pres)x=st(pr,x);out[i]=x;s+=x*x}
      var rms=Math.sqrt(s/n);env+=(rms-env)*(1-Math.exp(-n/(sr*.02)));seen+=n;
      /* noise floor: falls fast, rises slowly, and only creeps up while the gate is open (so speech never teaches it to cut speech) */
      if(env<floor)floor+=(env-floor)*.25;else floor+=(env-floor)*(1-Math.exp(-n/(sr*(open?60:3))));
      if(floor>.03)floor=.03;if(floor<2e-5)floor=2e-5;
      /* lecturer level: quick to follow peaks, slow to forget */
      if(open&&env>spk)spk+=(env-spk)*.1;else spk-=spk*(1-Math.exp(-n/(sr*30)));
      var thr=Math.max(floor*cfg.open,cfg.min,spk*cfg.spk);
      if(seen<sr*.6){open=true;hold=holdMax}  /* let the first moments through while the room is measured */
      else if(env>thr){open=true;hold=holdMax}
      else if(open){if(env>thr*.7)hold=holdMax;else{hold-=n;if(hold<=0)open=false}}
      var tg=open?1:cfg.att,g0=gain;
      gain+=(tg-gain)*(1-Math.exp(-n/(sr*(tg>gain?.004:.12))));
      /* automatic gain: bring the lecturer's level to about 0.1. Rises only while speech is present, falls quickly when it gets loud. */
      var a0=ag,want=1;if(cfg.agc>1&&spk>floor*2)want=Math.max(1,Math.min(cfg.agc,.1/spk));
      if(want<ag)ag+=(want-ag)*(1-Math.exp(-n/(sr*.08)));else if(open)ag+=(want-ag)*(1-Math.exp(-n/(sr*1.2)));
      if(cfg.agc>1)for(i=0;i<n;i++){var k=(i+1)/n;out[i]=Math.tanh(out[i]*(g0+(gain-g0)*k)*(a0+(ag-a0)*k))}
      else for(i=0;i<n;i++)out[i]*=g0+(gain-g0)*(i+1)/n;
      return {rms:cfg.agc>1?rms*ag:rms,floor:floor,open:open,gain:gain}
    }
  }
}
var WSRC=makeGate.toString()+"\n"+
"class NLG extends AudioWorkletProcessor{constructor(o){super();var p=o.processorOptions||{};this.g=makeGate(sampleRate,p.level);this.b=new Float32Array(4096);this.k=0;this.op=0;this.bl=0;this.r=0;this.f=0;this.gn=1;"+
"this.port.onmessage=e=>{if(e.data&&e.data.level)this.g.setLevel(e.data.level)}}"+
"flush(){if(!this.k)return;var a=this.b.slice(0,this.k);this.port.postMessage({pcm:a,open:this.bl?this.op/this.bl:0,rms:this.r,floor:this.f,gate:this.gn},[a.buffer]);this.k=0;this.op=0;this.bl=0;this.r=0}"+
"process(ins,outs){var i=ins[0]&&ins[0][0],o=outs[0]&&outs[0][0];if(!i||!o)return true;var m=this.g.process(i,o);"+
"if(this.k+i.length>4096)this.flush();this.b.set(o,this.k);this.k+=i.length;this.bl++;if(m.open)this.op++;if(m.rms>this.r)this.r=m.rms;this.f=m.floor;this.gn=m.gain;if(this.k>=4096)this.flush();return true}}"+
"registerProcessor('nl-gate',NLG);";

/* ===================== audio helpers ===================== */
function toWav(f32,sr,cap){
  var ratio=sr/16000,n=Math.floor(f32.length/ratio),tmp=new Float32Array(n),peak=0,i,j,a,b,s,v;
  for(i=0;i<n;i++){a=Math.floor(i*ratio);b=Math.min(f32.length,Math.floor((i+1)*ratio));s=0;for(j=a;j<b;j++)s+=f32[j];v=s/Math.max(1,b-a);tmp[i]=v;if(Math.abs(v)>peak)peak=Math.abs(v)}
  var g=peak>.002?Math.min(cap||8,.9/peak):1,buf=new ArrayBuffer(44+n*2),dv=new DataView(buf),w=function(o,t){for(var k=0;k<t.length;k++)dv.setUint8(o+k,t.charCodeAt(k))};
  w(0,"RIFF");dv.setUint32(4,36+n*2,true);w(8,"WAVEfmt ");dv.setUint32(16,16,true);dv.setUint16(20,1,true);dv.setUint16(22,1,true);dv.setUint32(24,16000,true);dv.setUint32(28,32000,true);dv.setUint16(32,2,true);dv.setUint16(34,16,true);w(36,"data");dv.setUint32(40,n*2,true);
  for(i=0;i<n;i++)dv.setInt16(44+i*2,Math.max(-32768,Math.min(32767,Math.round(tmp[i]*g*32767))),true);
  return new Blob([buf],{type:"audio/wav"})
}
/* cuts the clean stream into parts at natural pauses so no word is split */
function Chunker(sr,emit){this.sr=sr;this.emit=emit;this.buf=[];this.n=0;this.op=0;this.sil=0;this.t=0;this.i=0}
Chunker.prototype.push=function(pcm,open){this.buf.push(pcm);this.n+=pcm.length;this.op+=open*pcm.length;var d=pcm.length/this.sr;this.sil=open<.05?this.sil+d:0;var s=this.n/this.sr;if((s>=22&&this.sil>=.35)||s>=38)this.flush()};
Chunker.prototype.flush=function(){if(!this.n)return;var s=this.n/this.sr,all=new Float32Array(this.n),o=0,k;for(k=0;k<this.buf.length;k++){all.set(this.buf[k],o);o+=this.buf[k].length}
  var speech=this.op/this.n,c={i:this.i++,t0:this.t,dur:s,speech:speech};this.t+=s;this.buf=[];this.n=0;this.op=0;this.sil=0;
  if(s>=1&&speech>=.04){c.wav=toWav(all,this.sr,this.cap);this.emit(c)}};
var blobB64=function(b){return new Promise(function(res,rej){var r=new FileReader();r.onload=function(){res(String(r.result).split(",")[1])};r.onerror=rej;r.readAsDataURL(b)})};
var wait=function(ms){return new Promise(function(r){setTimeout(r,ms)})};

/* ===================== storage (IndexedDB) ===================== */
function DB(){return new Promise(function(res,rej){var r=indexedDB.open("nuasa-listen",1);r.onupgradeneeded=function(){var d=r.result;["sessions","audio","chunks"].forEach(function(n){d.createObjectStore(n)})};r.onsuccess=function(){res(r.result)};r.onerror=function(){rej(r.error)}})}
function idb(store,mode,fn){return DB().then(function(d){return new Promise(function(res,rej){var t=d.transaction(store,mode),q=fn(t.objectStore(store));t.oncomplete=function(){res(q&&q.result)};t.onerror=function(){rej(t.error)};t.onabort=function(){rej(t.error)}})})}
var dbPut=function(s,k,v){return idb(s,"readwrite",function(o){return o.put(v,k)})},dbGet=function(s,k){return idb(s,"readonly",function(o){return o.get(k)})},dbDel=function(s,k){return idb(s,"readwrite",function(o){return o.delete(k)})},dbAll=function(s){return idb(s,"readonly",function(o){return o.getAll()})};
var dbRange=function(s,pre){return idb(s,"readonly",function(o){return o.getAll(IDBKeyRange.bound(pre,pre+"\uffff"))})};

/* ===================== small utils ===================== */
var E=function(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})};
var p2=function(n){return String(n).padStart(2,"0")};
var fmt=function(s){s=Math.max(0,Math.floor(s));var h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;return h?h+":"+p2(m)+":"+p2(x):m+":"+p2(x)};
var parseT=function(t){var a=String(t||"").split(":").map(Number);if(!a.length||a.some(isNaN))return null;return a.length===3?a[0]*3600+a[1]*60+a[2]:a[0]*60+(a[1]||0)};
var dateStr=function(t){try{return new Date(t).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"})}catch(e){return""}};
var mins=function(s){return s<90?Math.max(1,Math.round(s))+" sec":Math.round(s/60)+" min"};
var toastx=function(m){if(typeof toast==="function")toast(m)};

/* ===================== state ===================== */
var P=document.getElementById("nlp");if(!P)return;
var PK="nuasaListenPrefs",
L={view:"home",cur:null,list:[],mem:{},rec:null,tab:"notes",busyUp:false,notesBusy:false,q:{items:[],busy:false},
   prefs:(function(){try{return Object.assign({level:"standard",lang:"en"},JSON.parse(localStorage.getItem(PK)||"{}"))}catch(e){return{level:"standard",lang:"en"}}})()};
var HINT={far:"For a lecturer at the front of a big hall or far from you. Picks up distant, quiet speech and boosts it. Best with the phone face up, pointing at the lecturer.",light:"For a quiet room. Keeps most of what the microphone hears.",standard:"For a normal class. Cuts steady noise and distant chatter.",strong:"For a noisy hall with the phone near the lecturer. Also cuts quieter voices."};
var I={
 back:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
 mic:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
 stop:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
 pause:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5v14M15 5v14"/></svg>',
 play:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z"/></svg>',
 up:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M5 20h14"/></svg>',
 copy:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
 dl:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7.5 11 12 15.5 16.5 11M5 20h14"/></svg>',
 del:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>'};

/* ===================== opening and closing ===================== */
window.listenOpen=function(){
  if(typeof sb==="undefined"||!sb)return toastx("Library service is not reachable.");
  if(!S.user){toastx("Sign in to use Nuasa Listen.");return openAuth("in")}
  P.classList.add("show");document.body.style.overflow="hidden";
  if(L.rec)L.view="rec";else if(!(L.view==="work"&&L.cur))L.view="home";
  paint();loadList()};
function close(){P.classList.remove("show");var o=["pjp","erp","adm"].some(function(i){var e=document.getElementById(i);return e&&e.classList.contains("show")});if(!o)document.body.style.overflow=""}
async function loadList(){try{L.list=(await dbAll("sessions")).sort(function(a,b){return b.created-a.created})}catch(e){L.list=[]}if(L.view==="home")paintList()}
window.addEventListener("beforeunload",function(e){if(L.rec||L.q.items.length){e.preventDefault();e.returnValue="";return""}});

/* ===================== views ===================== */
function shell(inner,right){return '<div class="nlTop"><button class="nlBack" data-nl="back" aria-label="Back">'+I.back+'</button><b class="nlName">Nuasa Listen</b><span class="nlTopR">'+(right||"")+'</span></div><div class="nlMain">'+inner+'</div>'}
function paint(){
  if(L.view==="home")P.innerHTML=shell(homeHTML());
  else if(L.view==="rec")P.innerHTML=shell(recHTML(),'<span class="nlRecDot" id="nlDot">Recording</span>');
  else P.innerHTML=shell(workHTML());
  if(L.view==="home")paintList();
  if(L.view==="rec"){paintRecLive();drawTrace()}
  if(L.view==="work"){mountPlayer();paintStage();paintBody()}}
function homeHTML(){
  var c=typeof C!=="undefined"&&Array.isArray(C)?C.map(function(x){return'<option value="'+E(x[0]+" "+x[1])+'">'}).join(""):"",lv=L.prefs.level,lg=L.prefs.lang;
  var seg=function(id,items,cur){return'<div class="nlSeg" id="'+id+'" role="radiogroup">'+items.map(function(x){return'<button type="button" role="radio" aria-checked="'+(cur===x[0])+'" class="'+(cur===x[0]?"on":"")+'" data-'+id+'="'+x[0]+'"><b>'+x[1]+'</b>'+(x[2]?'<small>'+x[2]+'</small>':'')+'</button>'}).join("")+'</div>'};
  return '<section class="nlHero"><h1>Record the lecture. Revise the teaching.</h1><p class="nlLead">Nuasa Listen filters out background noise and side conversations while you record, writes the transcript, and pulls out the key points, terms and anything the lecturer said to look out for in the exam.</p></section>'+
  '<section class="nlCard"><label class="nlF">Lecture title or course<input class="inp" id="nlTitle" maxlength="100" list="nlCourses" placeholder="e.g. ACC 301 Taxation, Lecture 4" autocomplete="off"><datalist id="nlCourses">'+c+'</datalist></label>'+
  '<div class="nlF"><span>Noise reduction</span>'+seg("nlLevel",[["light","Light","Quiet room"],["standard","Standard","Normal class"],["strong","Strong","Noisy hall"],["far","Far lecturer","Big hall"]],lv)+'<p class="nlHint" id="nlHint">'+HINT[lv]+'</p></div>'+
  '<div class="nlF"><span>Lecturer speaks</span>'+seg("nlLang",[["en","English",""],["","Any language",""]],lg)+'</div>'+
  '<div class="nlNotice" role="note"><b>Ask your lecturer first.</b> Take your lecturer\'s permission before you record a class. Some lecturers do not allow it. Use recordings only for your own study, and do not share or post a lecturer\'s voice without their consent.</div>'+
  '<div class="nlGo"><button class="nlRecBtn" data-nl="rec">'+I.mic+'<span>Start recording</span></button><button class="nlGhost" data-nl="upload">'+I.up+'<span>Upload a recording</span></button><input type="file" id="nlFile" accept="audio/*,video/mp4,video/webm,.m4a,.mp3,.wav,.aac,.ogg,.opus,.amr" hidden></div>'+
  '<ul class="nlTips"><li>Put the phone face up on the desk, as close to the lecturer as you can. If the lecturer is far from you, choose <b>Far lecturer</b>.</li><li>Keep the screen on and the page open while recording. A power bank helps in long lectures.</li><li>Your recording and notes stay on this device. Only short cleaned audio parts are sent for transcription.</li></ul></section>'+
  '<section class="nlList"><h2>Your lectures</h2><div id="nlItems"></div></section>'}
function paintList(){
  var el=document.getElementById("nlItems");if(!el)return;
  if(!L.list.length){el.innerHTML='<p class="nlEmpty">Nothing recorded yet. Your lectures will appear here.</p>';return}
  el.innerHTML=L.list.map(function(s){var n=s.notes&&s.notes.keyPoints?s.notes.keyPoints.length:0;
    return'<div class="nlItem" data-open="'+s.id+'" role="button" tabindex="0"><div><b>'+E(s.title||"Untitled lecture")+'</b><span>'+dateStr(s.created)+', '+mins(s.dur||0)+(n?', '+n+' key points':(s.pending&&s.pending.length?', '+s.pending.length+' parts waiting':', no notes yet'))+'</span></div><button class="nlIco" data-del="'+s.id+'" aria-label="Delete lecture">'+I.del+'</button></div>'}).join("")}

function recHTML(){var R=L.rec;return '<section class="nlRec"><p class="nlRecTitle">'+E(R.sess.title||"New lecture")+'</p><div class="nlClock" id="nlClock">0:00</div>'+
  '<div class="nlGate" id="nlGate"><i></i><span>Listening</span></div>'+
  '<canvas class="nlTrace" id="nlTrace" height="96" aria-label="Voice level. Green parts are kept, grey parts are filtered out."></canvas>'+
  '<p class="nlKey"><i class="k"></i>Kept <i class="f"></i>Filtered out</p>'+
  '<div class="nlCtl"><button class="nlGhost" data-nl="pause" id="nlPause">'+I.pause+'<span>Pause</span></button><button class="nlRecBtn stop" data-nl="stop">'+I.stop+'<span>Stop and make notes</span></button></div>'+
  '<div class="nlLiveHead"><b>Transcript so far</b><span id="nlCount"></span></div><div class="nlLive" id="nlLive"></div></section>'}
function paintRecLive(){var R=L.rec;if(!R)return;var l=document.getElementById("nlLive");if(!l)return;
  l.innerHTML=R.sess.segs.length?lineBuild(R.sess).slice(-12).map(function(x){return'<p><i>'+fmt(x.t)+'</i>'+E(x.x)+'</p>'}).join(""):'<p class="nlEmpty">Words appear here about half a minute after you speak.</p>';l.scrollTop=l.scrollHeight;paintCount()}
function paintCount(){var c=document.getElementById("nlCount"),s=L.rec&&L.rec.sess;if(!c||!s)return;c.textContent=(L.q.items.length?L.q.items.length+" part"+(L.q.items.length>1?"s":"")+" waiting, ":"")+(s.skipped?s.skipped+" noisy fragment"+(s.skipped>1?"s":"")+" skipped":"")}

function workHTML(){var s=L.cur;if(!s)return"";
  return '<section class="nlWork"><div class="nlHead"><h1>'+E(s.title||"Untitled lecture")+'</h1><p>'+dateStr(s.created)+', '+mins(s.dur||0)+'</p></div>'+
  '<div class="nlPlayer" id="nlPlayer"></div><div class="nlStage" id="nlStage" hidden></div>'+
  '<div class="nlTabs" role="tablist"><button role="tab" data-tab="notes" class="'+(L.tab==="notes"?"on":"")+'">Key points</button><button role="tab" data-tab="text" class="'+(L.tab==="text"?"on":"")+'">Transcript</button></div>'+
  '<div class="nlBody" id="nlBody"></div>'+
  '<div class="nlActs"><button class="nlGhost" data-nl="copy">'+I.copy+'<span>Copy notes</span></button><button class="nlGhost" data-nl="doc">'+I.dl+'<span>Word file</span></button><button class="nlGhost" data-nl="txt">'+I.dl+'<span>Transcript</span></button><button class="nlGhost" data-nl="aud">'+I.dl+'<span>Audio</span></button></div></section>'}
function mountPlayer(){var s=L.cur,el=document.getElementById("nlPlayer");if(!el||!s)return;
  dbGet("audio",s.id).then(function(b){if(!b){el.innerHTML='<p class="nlEmpty">The audio for this lecture is not on this device.</p>';return}
    var a=document.createElement("audio");a.controls=true;a.preload="metadata";a.src=URL.createObjectURL(b);a.id="nlAudio";
    a.addEventListener("loadedmetadata",function(){if(a.duration===Infinity){a.currentTime=1e101;a.addEventListener("timeupdate",function f(){a.removeEventListener("timeupdate",f);a.currentTime=0})}});
    el.innerHTML="";el.appendChild(a)}).catch(function(){})}
function paintStage(){var el=document.getElementById("nlStage"),s=L.cur;if(!el||!s||L.view!=="work")return;
  var m="",btn="";
  if(L.q.items.length||L.q.busy){m='<span class="nlSpin"></span>Transcribing, '+L.q.items.length+' part'+(L.q.items.length===1?"":"s")+' to go. You can leave this page open in the background.'}
  else if(L.notesBusy){m='<span class="nlSpin"></span>Writing the key points...'}
  else if(s.pending&&s.pending.length){m=s.pending.length+' part'+(s.pending.length>1?"s are":" is")+' waiting to be transcribed. '+(s.holdMsg?E(s.holdMsg):'The audio is safe on this device.');btn='<button class="nlGhost sm" data-nl="resume">Finish transcribing</button>'}
  else if(s.notesErr){m=E(s.notesErr);btn=(buildLines(s).length?'<button class="nlGhost sm" data-nl="notes">Try again</button>':'')}
  el.hidden=!m;el.innerHTML=m?'<p>'+m+'</p>'+btn:""}
function paintBody(){var el=document.getElementById("nlBody"),s=L.cur;if(!el||!s||L.view!=="work")return;
  var tabs=P.querySelectorAll(".nlTabs button");tabs.forEach(function(b){b.classList.toggle("on",b.dataset.tab===L.tab)});
  if(L.tab==="text"){var ln=buildLines(s);el.innerHTML=ln.length?'<div class="nlText">'+ln.map(function(x){return'<p><button class="nlT" data-seek="'+x.t+'">'+fmt(x.t)+'</button>'+E(x.x)+'</p>'}).join("")+'</div>':'<p class="nlEmpty">No speech was picked up yet.</p>';
    if(s.skipped)el.insertAdjacentHTML("beforeend",'<p class="nlNote">'+s.skipped+' fragment'+(s.skipped>1?"s":"")+' of background noise or side talk '+(s.skipped>1?"were":"was")+' left out.</p>');return}
  var n=s.notes;if(!n){el.innerHTML='<p class="nlEmpty">'+((L.q.items.length||L.notesBusy)?"Your key points will appear here when the transcript is ready.":"No notes yet.")+'</p>';return}
  var h='';
  if(n.summary)h+='<div class="nlBlk"><h3>Summary</h3><p>'+E(n.summary)+'</p></div>';
  if(n.keyPoints.length)h+='<div class="nlBlk"><h3>Key points</h3><ol class="nlKP">'+n.keyPoints.map(function(k){var t=parseT(k.at);return'<li>'+(t!=null?'<button class="nlT" data-seek="'+t+'">'+E(k.at)+'</button>':'')+'<span>'+E(k.point)+'</span></li>'}).join("")+'</ol></div>';
  if(n.examFocus.length)h+='<div class="nlBlk hot"><h3>The lecturer stressed</h3><ul>'+n.examFocus.map(function(x){return'<li>'+E(x)+'</li>'}).join("")+'</ul></div>';
  if(n.terms.length)h+='<div class="nlBlk"><h3>Terms</h3><dl>'+n.terms.map(function(t){return'<dt>'+E(t.term)+'</dt><dd>'+E(t.meaning)+'</dd>'}).join("")+'</dl></div>';
  if(n.assignments.length)h+='<div class="nlBlk"><h3>Announcements and tasks</h3><ul>'+n.assignments.map(function(x){return'<li>'+E(x)+'</li>'}).join("")+'</ul></div>';
  if(n.questions.length)h+='<div class="nlBlk"><h3>Test yourself</h3><ol>'+n.questions.map(function(x){return'<li>'+E(x)+'</li>'}).join("")+'</ol></div>';
  if(!h)h='<p class="nlEmpty">Not enough teaching was picked up to write notes. Try Light or Standard noise reduction, or put the phone closer to the lecturer.</p>';
  el.innerHTML=h}

/* transcript lines of about 25 seconds, so notes and reading are not one tiny segment at a time */
function buildLines(s){var segs=(s.segs||[]).slice().sort(function(a,b){return a.s-b.s}),out=[],cur=null;
  segs.forEach(function(g){if(!cur||g.s-cur.t>=25||cur.x.length>380){cur={t:g.s,x:g.t};out.push(cur)}else cur.x+=" "+g.t});return out}
var lineBuild=buildLines;

/* ===================== recording ===================== */
var askConsent=function(){return window.NuasaVoice?NuasaVoice.consent():dconfirm("Do you have your lecturer's permission to record this lecture?")};
async function startRec(){
  if(!(await askConsent()))return;
  var title=(document.getElementById("nlTitle")||{}).value||"";title=title.trim();
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia||!window.MediaRecorder||!(window.AudioContext||window.webkitAudioContext))return toastx("This browser cannot record. Try the latest Chrome, Edge or Safari.");
  var stream;try{var far=L.prefs.level==="far";stream=await navigator.mediaDevices.getUserMedia({audio:far?{echoCancellation:false,noiseSuppression:false,autoGainControl:false,channelCount:1}:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1}})}
  catch(e){return toastx(e&&e.name==="NotAllowedError"?"Allow microphone access to record.":"No microphone was found.")}
  var AC=window.AudioContext||window.webkitAudioContext,ctx=new AC();try{if(ctx.state==="suspended")await ctx.resume()}catch(e){}
  var sess=newSess(title,"mic"),R={ctx:ctx,stream:stream,sess:sess,paused:false,data:[],trace:[],t:0};
  R.ch=new Chunker(ctx.sampleRate,function(c){enqueue(sess,c)});R.ch.cap=L.prefs.level==="far"?24:8;
  var src=ctx.createMediaStreamSource(stream),comp=ctx.createDynamicsCompressor(),mk=ctx.createGain(),dest=ctx.createMediaStreamDestination(),node;
  comp.threshold.value=-30;comp.knee.value=20;comp.ratio.value=3;comp.attack.value=.005;comp.release.value=.2;mk.gain.value=L.prefs.level==="far"?1:1.5;
  try{
    var url=URL.createObjectURL(new Blob([WSRC],{type:"text/javascript"}));await ctx.audioWorklet.addModule(url);URL.revokeObjectURL(url);
    node=new AudioWorkletNode(ctx,"nl-gate",{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],channelCount:1,channelCountMode:"explicit",processorOptions:{level:L.prefs.level}});
    node.port.onmessage=function(e){onPcm(e.data)};R.setLevel=function(l){node.port.postMessage({level:l})};
    src.connect(node);node.connect(comp)
  }catch(err){
    var g=makeGate(ctx.sampleRate,L.prefs.level);node=ctx.createScriptProcessor(4096,1,1);
    node.onaudioprocess=function(e){var i=e.inputBuffer.getChannelData(0),o=e.outputBuffer.getChannelData(0),op=0,rm=0,m,k,nb=0;
      for(k=0;k+128<=i.length;k+=128){m=g.process(i.subarray(k,k+128),o.subarray(k,k+128));nb++;if(m.open)op++;if(m.rms>rm)rm=m.rms}
      onPcm({pcm:o.slice(),open:nb?op/nb:0,rms:rm,floor:m?m.floor:0,gate:m?m.gain:1})};
    R.setLevel=function(l){g.setLevel(l)};src.connect(node);node.connect(comp);var z=ctx.createGain();z.gain.value=0;comp.connect(z);z.connect(ctx.destination)}
  comp.connect(mk);mk.connect(dest);R.node=node;
  var mime=["audio/webm;codecs=opus","audio/mp4","audio/webm","audio/ogg;codecs=opus"].find(function(m){try{return MediaRecorder.isTypeSupported(m)}catch(e){return false}})||"";
  R.mime=mime||"audio/webm";R.rec=new MediaRecorder(dest.stream,mime?{mimeType:mime,audioBitsPerSecond:40000}:undefined);
  R.rec.ondataavailable=function(e){if(e.data&&e.data.size)R.data.push(e.data)};R.rec.start(5000);
  try{if(navigator.wakeLock)R.wl=await navigator.wakeLock.request("screen")}catch(e){}
  R.vis=function(){if(document.visibilityState==="visible"&&L.rec&&navigator.wakeLock)navigator.wakeLock.request("screen").then(function(w){R.wl=w}).catch(function(){})};document.addEventListener("visibilitychange",R.vis);
  R.tm=setInterval(function(){R.t=R.ch.t+R.ch.n/R.ch.sr;var c=document.getElementById("nlClock");if(c)c.textContent=fmt(R.t)},400);
  L.rec=R;L.cur=sess;L.mem[sess.id]=sess;L.view="rec";paint()}
function newSess(title,src){var s={id:"l"+Date.now(),title:title,created:Date.now(),dur:0,segs:[],notes:null,pending:[],skipped:0,level:L.prefs.level,lang:L.prefs.lang,src:src,stopped:false,notesErr:""};return s}
function onPcm(m){var R=L.rec;if(!R||R.paused)return;R.ch.push(m.pcm,m.open);
  var db=20*Math.log10((m.rms||0)+1e-5);R.trace.push({l:Math.max(0,Math.min(1,(db+70)/50)),o:m.open>=.3});if(R.trace.length>400)R.trace.shift();
  var g=document.getElementById("nlGate");if(g){var on=m.open>=.3;if(g.dataset.on!==String(on)){g.dataset.on=String(on);g.querySelector("span").textContent=on?"Voice":"Filtering noise"}}
  drawTrace()}
function drawTrace(){var c=document.getElementById("nlTrace"),R=L.rec;if(!c||!R)return;
  var w=c.clientWidth||320,h=96,dpr=Math.min(2,window.devicePixelRatio||1);if(c.width!==Math.round(w*dpr)){c.width=Math.round(w*dpr);c.height=Math.round(h*dpr)}
  var x=c.getContext("2d"),cs=getComputedStyle(P);x.setTransform(dpr,0,0,dpr,0,0);x.clearRect(0,0,w,h);
  var N=Math.floor(w/5),d=R.trace.slice(-N),k=cs.getPropertyValue("--g").trim()||"#22c55e",f=cs.getPropertyValue("--mut").trim()||"#8d959f";
  d.forEach(function(p,i){var bh=Math.max(2,p.l*h*.92),px=w-(d.length-i)*5;x.globalAlpha=p.o?1:.45;x.fillStyle=p.o?k:f;x.fillRect(px,(h-bh)/2,3,bh)});x.globalAlpha=1}
async function pauseRec(){var R=L.rec;if(!R)return;var b=document.getElementById("nlPause");
  if(!R.paused){R.ch.flush();R.paused=true;try{R.rec.pause()}catch(e){}if(b)b.innerHTML=I.play+"<span>Resume</span>";var d=document.getElementById("nlDot");if(d)d.textContent="Paused"}
  else{R.paused=false;try{R.rec.resume()}catch(e){}if(b)b.innerHTML=I.pause+"<span>Pause</span>";var d2=document.getElementById("nlDot");if(d2)d2.textContent="Recording"}}
async function stopRec(){var R=L.rec;if(!R)return;clearInterval(R.tm);R.paused=true;R.ch.flush();
  var done=new Promise(function(r){R.rec.onstop=r});try{if(R.rec.state!=="inactive")R.rec.stop();else done=Promise.resolve()}catch(e){done=Promise.resolve()}await done;
  try{R.node.disconnect()}catch(e){}try{R.stream.getTracks().forEach(function(t){t.stop()})}catch(e){}try{R.ctx.close()}catch(e){}try{R.wl&&R.wl.release()}catch(e){}document.removeEventListener("visibilitychange",R.vis);
  var s=R.sess;s.dur=R.ch.t;s.stopped=true;var blob=new Blob(R.data,{type:R.mime});L.rec=null;
  try{await dbPut("audio",s.id,blob)}catch(e){toastx("Could not save the audio on this device (storage may be full).")}
  await saveSess(s);L.cur=s;L.view="work";L.tab="notes";paint();pump()}

/* ===================== upload ===================== */
async function fromFile(file){
  if(L.busyUp)return;if(L.rec)return toastx("Stop the current recording first.");
  if(!(await askConsent()))return toastx("Ask your lecturer for permission first, then upload the recording.");
  if(file.size>90*1024*1024)return toastx("That file is over 90 MB. Choose a shorter recording.");
  var AC=window.OfflineAudioContext||window.webkitOfflineAudioContext;if(!AC)return toastx("This browser cannot read audio files.");
  var dur=await new Promise(function(res){var a=document.createElement("audio"),u=URL.createObjectURL(file);a.preload="metadata";a.onloadedmetadata=function(){res(a.duration);URL.revokeObjectURL(u)};a.onerror=function(){res(0);URL.revokeObjectURL(u)};a.src=u});
  if(dur>50*60)return toastx("That recording is over 50 minutes. Split it into shorter files.");
  L.busyUp=true;var title=((document.getElementById("nlTitle")||{}).value||"").trim()||file.name.replace(/\.[^.]+$/,"");
  var s=newSess(title,"file");s.stopped=false;L.cur=s;L.mem[s.id]=s;L.view="work";L.tab="text";paint();
  var el=document.getElementById("nlStage");if(el){el.hidden=false;el.innerHTML='<p><span class="nlSpin"></span>Reading and cleaning the audio...</p>'}
  try{
    var raw=await file.arrayBuffer(),oc=new AC(1,16000,16000),ab=await new Promise(function(res,rej){var p=oc.decodeAudioData(raw,res,rej);if(p&&p.catch)p.catch(rej)});
    s.dur=ab.duration;if(L.cur===s&&L.view==="work"){var hp=P.querySelector(".nlHead p");if(hp)hp.textContent=dateStr(s.created)+", "+mins(s.dur)}var n=ab.length,ch=ab.numberOfChannels,mono=new Float32Array(n),c,k,d;
    for(c=0;c<ch;c++){d=ab.getChannelData(c);for(k=0;k<n;k++)mono[k]+=d[k]/ch}
    var g=makeGate(16000,L.prefs.level),chk=new Chunker(16000,function(x){enqueue(s,x)}),out=new Float32Array(4096),B=4096;chk.cap=L.prefs.level==="far"?24:8;
    for(var pos=0;pos+128<=n;pos+=B){var end=Math.min(n,pos+B),len=Math.floor((end-pos)/128)*128,op=0,nb=0,m;
      for(k=0;k<len;k+=128){m=g.process(mono.subarray(pos+k,pos+k+128),out.subarray(k,k+128));nb++;if(m.open)op++}
      chk.push(out.slice(0,len),nb?op/nb:0);if((pos/B)%40===0)await wait(0)}
    chk.flush();await dbPut("audio",s.id,file);if(L.cur===s&&L.view==="work")mountPlayer()
  }catch(e){L.busyUp=false;toastx("Could not read that file. Try an MP3, M4A or WAV recording.");L.view="home";paint();loadList();return}
  L.busyUp=false;s.stopped=true;await saveSess(s);pump();paintStage()}

/* ===================== transcription queue ===================== */
function enqueue(sess,c){c.sess=sess;if(L.limited){park(c,L.limited).then(function(){refreshLive(sess)});return}
  L.q.items.push(c);pump();if(L.rec&&L.rec.sess===sess)paintCount();paintStage()}
async function token(){var r=await sb.auth.getSession();return r&&r.data&&r.data.session?r.data.session.access_token:null}
async function api(body){var t=await token();if(!t)throw new Error("Please sign in again.");var r;
  try{r=await fetch("/api/listen",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+t},body:JSON.stringify(body)})}catch(e){throw new Error("No connection. Check your internet and try again.")}
  var d={};try{d=await r.json()}catch(e){}if(!r.ok){var er=new Error(d.error||"Something went wrong ("+r.status+").");er.status=r.status;throw er}return d}
function promptFor(c){var s=c.sess,tail=buildLines(s).slice(-1)[0],t=tail?tail.x.slice(-150):"";
  return("Lecture at the University of Uyo, Nigeria"+(s.title?", "+s.title:"")+". Terms: IFRS, IAS, debit, credit, ledger, depreciation, VAT, FIRS. "+t).slice(0,470)}
async function sendChunk(c){
  var t;try{t=await token()}catch(e){return{wait:5000,msg:"No connection."}}if(!t)return{fatal:"Please sign in again to finish the transcript."};
  var b64;try{b64=await blobB64(c.wav)}catch(e){return{drop:1}}var r;
  try{r=await fetch("/api/listen",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+t},body:JSON.stringify({mode:"transcribe",audio:b64,lang:c.sess.lang||"",prompt:promptFor(c),far:c.sess.level==="far"})})}catch(e){return{wait:6000,msg:"No connection."}}
  var d={};try{d=await r.json()}catch(e){}if(r.ok)return{ok:1,segs:d.segs||[],skipped:d.skipped||0};
  var m=d.error||"Transcription failed.";
  if(r.status===401)return{fatal:m};
  if(r.status===429)return/today|tomorrow|full for/i.test(m)?{limit:m}:{wait:Math.max(15,Math.min(90,parseInt(r.headers.get("retry-after")||"20",10)||20))*1000,msg:m,busy:1};
  if(r.status===400)return{drop:1};
  if(r.status===500&&/not (fully )?set up|rejected/i.test(m))return{fatal:m};
  return{wait:6000,msg:m}}
async function park(c,msg){var s=c.sess;try{await dbPut("chunks",s.id+":"+String(c.i).padStart(5,"0"),{id:s.id,i:c.i,t0:c.t0,dur:c.dur,speech:c.speech,wav:c.wav})}catch(e){}
  if(s.pending.indexOf(c.i)<0)s.pending.push(c.i);s.holdMsg=msg||"";}
async function pump(){
  if(L.q.busy)return;L.q.busy=true;var q=L.q;
  while(q.items.length){
    var c=q.items[0],s=c.sess,r=await sendChunk(c);
    if(r.ok||r.drop){q.items.shift();if(r.ok){r.segs.forEach(function(g){s.segs.push({s:+(c.t0+g.s).toFixed(1),e:+(c.t0+g.e).toFixed(1),t:g.t})});s.skipped+=r.skipped||0;if(s.notes)s.stale=true}
      if(s.pending.indexOf(c.i)>-1){s.pending=s.pending.filter(function(x){return x!==c.i});dbDel("chunks",s.id+":"+String(c.i).padStart(5,"0")).catch(function(){})}
      refreshLive(s);await wait(1000);continue}
    if(r.limit||r.fatal){var m=r.limit||r.fatal;if(r.limit)L.limited=m;var rest=q.items.filter(function(x){return x.sess===s});q.items=q.items.filter(function(x){return x.sess!==s});
      for(var i=0;i<rest.length;i++)await park(rest[i],m);toastx(m);await saveSess(s);refreshLive(s);paintStage();continue}
    c.tries=(c.tries||0)+1;
    if(c.tries>=(r.busy?8:4)){q.items.shift();await park(c,r.msg);await saveSess(s);refreshLive(s);continue}
    await wait(r.wait||5000)}
  q.busy=false;paintStage();
  var seen={};await Promise.all(Object.keys(L.mem).map(function(k){var s=L.mem[k];if(s.stopped&&!s.done&&!seen[k]){seen[k]=1;return finish(s)}return null}))}
function refreshLive(s){saveSess(s);if(L.rec&&L.rec.sess===s)paintRecLive();if(L.view==="work"&&L.cur===s){paintStage();if(L.tab==="text")paintBody()}}
async function finish(s){s.done=true;await saveSess(s);if(L.view==="work"&&L.cur===s)paintStage();
  if(s.notes&&!s.stale)return;s.stale=false;await genNotes(s)}
async function resume(s){
  var rows=await dbRange("chunks",s.id+":");if(!rows.length){s.pending=[];await saveSess(s);return paintStage()}
  L.limited=null;s.holdMsg="";rows.sort(function(a,b){return a.i-b.i}).forEach(function(r){L.q.items.push({i:r.i,t0:r.t0,dur:r.dur,speech:r.speech,wav:r.wav,sess:s,tries:0})});s.done=false;paintStage();pump()}

/* ===================== notes ===================== */
async function genNotes(s){
  if(L.notesBusy)return;var ln=buildLines(s),txt=ln.map(function(l){return"["+fmt(l.t)+"] "+l.x}).join("\n");
  if(txt.length<200){s.notesErr=s.pending.length?"":"Not enough speech was picked up to write notes. Put the phone closer to the lecturer, or try a lighter noise setting.";await saveSess(s);if(L.cur===s){paintStage();paintBody()}return}
  L.notesBusy=true;s.notesErr="";if(L.cur===s){paintStage();paintBody()}
  var size=Math.min(15500,Math.max(11000,Math.ceil(txt.length/8)+500)),wins=[],cur="";
  ln.forEach(function(l){var t="["+fmt(l.t)+"] "+l.x+"\n";if(cur.length+t.length>size&&cur){wins.push(cur);cur=""}cur+=t});if(cur)wins.push(cur);
  try{var parts=[],course=s.title;
    for(var i=0;i<wins.length;i++){var d=await api({mode:"notes",text:wins[i],course:course,part:wins.length>1?(i+1)+" of "+wins.length:""});parts.push(d.notes);if(i<wins.length-1)await wait(3500)}
    var notes=parts[0];if(parts.length>1){await wait(3500);notes=(await api({mode:"merge",parts:parts,course:course})).notes}
    s.notes=notes;if(!s.title&&notes.title)s.title=notes.title}
  catch(e){s.notesErr=(e&&e.message)||"Could not write the notes."}
  L.notesBusy=false;await saveSess(s);if(L.cur===s&&L.view==="work"){var h=P.querySelector(".nlHead h1");if(h)h.textContent=s.title||"Untitled lecture";paintStage();paintBody()}}

/* ===================== save, export ===================== */
async function saveSess(s){var o=Object.assign({},s);delete o.holdMsg;try{await dbPut("sessions",s.id,o)}catch(e){}}
function notesText(s){var n=s.notes,t=(s.title||"Lecture notes")+"\n"+dateStr(s.created)+", "+mins(s.dur||0)+"\n\n";if(!n)return t+"No notes yet.";
  if(n.summary)t+="SUMMARY\n"+n.summary+"\n\n";
  if(n.keyPoints.length)t+="KEY POINTS\n"+n.keyPoints.map(function(k,i){return(i+1)+". "+(k.at?"["+k.at+"] ":"")+k.point}).join("\n")+"\n\n";
  if(n.examFocus.length)t+="THE LECTURER STRESSED\n"+n.examFocus.map(function(x){return"- "+x}).join("\n")+"\n\n";
  if(n.terms.length)t+="TERMS\n"+n.terms.map(function(x){return x.term+": "+x.meaning}).join("\n")+"\n\n";
  if(n.assignments.length)t+="ANNOUNCEMENTS AND TASKS\n"+n.assignments.map(function(x){return"- "+x}).join("\n")+"\n\n";
  if(n.questions.length)t+="TEST YOURSELF\n"+n.questions.map(function(x,i){return(i+1)+". "+x}).join("\n");return t.trim()}
function transcriptText(s){return(s.title||"Lecture")+"\n"+dateStr(s.created)+"\n\n"+buildLines(s).map(function(l){return"["+fmt(l.t)+"] "+l.x}).join("\n\n")}
function save(name,blob){var a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(a.href)},5000)}
var slug=function(s){return String(s.title||"lecture").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,50)||"lecture"};
function wordDoc(s){var n=s.notes,h="<h1>"+E(s.title||"Lecture notes")+"</h1><p>"+dateStr(s.created)+", "+mins(s.dur||0)+"</p>";
  if(n){if(n.summary)h+="<h2>Summary</h2><p>"+E(n.summary)+"</p>";
    if(n.keyPoints.length)h+="<h2>Key points</h2><ol>"+n.keyPoints.map(function(k){return"<li>"+(k.at?"<b>["+E(k.at)+"]</b> ":"")+E(k.point)+"</li>"}).join("")+"</ol>";
    if(n.examFocus.length)h+="<h2>The lecturer stressed</h2><ul>"+n.examFocus.map(function(x){return"<li>"+E(x)+"</li>"}).join("")+"</ul>";
    if(n.terms.length)h+="<h2>Terms</h2><ul>"+n.terms.map(function(x){return"<li><b>"+E(x.term)+":</b> "+E(x.meaning)+"</li>"}).join("")+"</ul>";
    if(n.assignments.length)h+="<h2>Announcements and tasks</h2><ul>"+n.assignments.map(function(x){return"<li>"+E(x)+"</li>"}).join("")+"</ul>";
    if(n.questions.length)h+="<h2>Test yourself</h2><ol>"+n.questions.map(function(x){return"<li>"+E(x)+"</li>"}).join("")+"</ol>"}
  h+="<h2>Transcript</h2>"+buildLines(s).map(function(l){return"<p><b>["+fmt(l.t)+"]</b> "+E(l.x)+"</p>"}).join("");
  return'<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>'+E(s.title)+'</title><style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.4}h1{font-size:20pt;margin-bottom:2pt}h2{font-size:14pt;margin-top:16pt;color:#14532d}li{margin-bottom:4pt}</style></head><body>'+h+"</body></html>"}

/* ===================== events ===================== */
P.addEventListener("click",async function(e){var t=e.target,c=function(s){return t.closest(s)},b;
  if(b=c("[data-nl]")){var a=b.dataset.nl;
    if(a==="back"){if(L.rec){if(await dconfirm("Stop the recording and make your notes now?"))stopRec();return}
      if(L.view==="work"){L.view="home";paint();loadList();return}return close()}
    if(a==="rec")return startRec();
    if(a==="upload"){var f=document.getElementById("nlFile");if(f)f.click();return}
    if(a==="pause")return pauseRec();
    if(a==="stop")return stopRec();
    if(a==="resume")return resume(L.cur);
    if(a==="notes")return genNotes(L.cur);
    if(a==="copy"){var x=notesText(L.cur);return void(navigator.clipboard?navigator.clipboard.writeText(x).then(function(){toastx("Notes copied.")},function(){toastx("Could not copy.")}):toastx("Could not copy."))}
    if(a==="doc")return save(slug(L.cur)+".doc",new Blob(["\ufeff"+wordDoc(L.cur)],{type:"application/msword"}));
    if(a==="txt")return save(slug(L.cur)+"-transcript.txt",new Blob(["\ufeff"+transcriptText(L.cur)],{type:"text/plain"}));
    if(a==="aud"){var bl=await dbGet("audio",L.cur.id);if(!bl)return toastx("The audio is not on this device.");var ext=/mp4|m4a|aac/.test(bl.type)?"m4a":/ogg/.test(bl.type)?"ogg":/mpeg/.test(bl.type)?"mp3":/wav/.test(bl.type)?"wav":"webm";return save(slug(L.cur)+"."+ext,bl)}
    return}
  if(b=c("[data-nlLevel]")){L.prefs.level=b.dataset.nllevel;try{localStorage.setItem(PK,JSON.stringify(L.prefs))}catch(_){}
    P.querySelectorAll("#nlLevel button").forEach(function(x){var on=x===b;x.classList.toggle("on",on);x.setAttribute("aria-checked",on)});var h=document.getElementById("nlHint");if(h)h.textContent=HINT[L.prefs.level];if(L.rec&&L.rec.setLevel)L.rec.setLevel(L.prefs.level);return}
  if(b=c("[data-nlLang]")){L.prefs.lang=b.dataset.nllang;try{localStorage.setItem(PK,JSON.stringify(L.prefs))}catch(_){}
    P.querySelectorAll("#nlLang button").forEach(function(x){var on=x===b;x.classList.toggle("on",on);x.setAttribute("aria-checked",on)});return}
  if(b=c("[data-tab]")){L.tab=b.dataset.tab;paintBody();return}
  if(b=c("[data-seek]")){var au=document.getElementById("nlAudio");if(au){au.currentTime=+b.dataset.seek;au.play().catch(function(){});au.scrollIntoView({block:"nearest",behavior:"smooth"})}else toastx("The audio is not on this device.");return}
  if(b=c("[data-del]")){e.stopPropagation();var id=b.dataset.del;if(await dconfirm("Delete this lecture, its audio and its notes from this device?")){
    delete L.mem[id];L.q.items=L.q.items.filter(function(x){return x.sess.id!==id});
    try{await dbDel("sessions",id);await dbDel("audio",id);var ch=await dbRange("chunks",id+":");for(var i=0;i<ch.length;i++)await dbDel("chunks",id+":"+String(ch[i].i).padStart(5,"0"))}catch(_){}
    loadList()}return}
  if(b=c("[data-open]")){var sid=b.dataset.open,s=L.mem[sid]||L.list.find(function(x){return x.id===sid});if(!s)return;
    s.pending=s.pending||[];s.segs=s.segs||[];if(s.notes){s.notes.keyPoints=s.notes.keyPoints||[];s.notes.terms=s.notes.terms||[];s.notes.examFocus=s.notes.examFocus||[];s.notes.assignments=s.notes.assignments||[];s.notes.questions=s.notes.questions||[]}
    L.mem[sid]=s;L.cur=s;L.view="work";L.tab=s.notes?"notes":"text";paint();
    if(s.stopped&&!s.notes&&!s.pending.length&&!L.q.items.length&&!L.notesBusy&&buildLines(s).length)genNotes(s);return}});
P.addEventListener("keydown",function(e){if((e.key==="Enter"||e.key===" ")&&e.target.matches&&e.target.matches(".nlItem")){e.preventDefault();e.target.click()}});
P.addEventListener("change",function(e){if(e.target.id==="nlFile"){var f=e.target.files&&e.target.files[0];e.target.value="";if(f)fromFile(f)}});
var mi=document.getElementById("dListen");if(mi)mi.onclick=function(e){e.preventDefault();if(typeof od==="function")od(false);listenOpen()};
})();
