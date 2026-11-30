(function(){
var KEY="nuasa_cm_read",tab="feed";
/* To announce something new, add an item at the TOP of this list. type: "course" (new lesson or course) or "feature" (new feature). */
var NEWS=[
 {id:"n-tax-02",type:"course",code:"TF-8956",title:"New lesson: Who collects which tax",body:"Lesson 2 of Company tax filing with NRS is live. Learn which tax is collected by the federal government, the state and the local government, and who you pay each one to.",date:"2026-11-30",tag:"Company tax filing with NRS"},
 {id:"n-qb-23",type:"course",code:"QB-7305",title:"New lesson: Credit memos and refunds",body:"Lesson 2.3 of the QuickBooks masterclass is live. See how to give a customer a credit and how to record a refund.",date:"2026-11-30",tag:"QuickBooks masterclass"},
 {id:"n-qb-22",type:"course",code:"QB-7305",title:"New lesson: Receiving payments",body:"Lesson 2.2 of the QuickBooks masterclass is live. Record a customer payment and match it to the right invoice.",date:"2026-11-30",tag:"QuickBooks masterclass"},
 {id:"n-feat-all",type:"feature",title:"New: every masterclass in one place",body:"Open the Courses tab in your community to see all NUASA masterclasses, check what you have unlocked, and subscribe to more.",date:"2026-11-30",tag:"New feature"},
 {id:"n-feat-comm",type:"feature",title:"Welcome to the Student Community",body:"Your feed shows what is new on NUASA Library. You will get a notification here every time a course or a new feature is added.",date:"2026-11-30",tag:"New feature"}
];
var rd=function(){try{return JSON.parse(localStorage.getItem(KEY)||"[]")}catch(e){return[]}},wr=function(a){try{localStorage.setItem(KEY,JSON.stringify(a))}catch(e){}};
var E=function(x){return typeof esc2==="function"?esc2(x):String(x).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})};
var $c=function(i){return document.getElementById(i)};
var cIdx=function(code){return COURSES.findIndex(function(c){return c.code===code})};
var owned=function(c){try{return ul().some(function(k){return k.indexOf(c.pl+"@")===0})}catch(e){return false}};
var unread=function(){var r=rd();return NEWS.filter(function(n){return r.indexOf(n.id)<0})};
var fd=function(d){return new Date(d+"T00:00:00").toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"})};
function badge(){var n=unread().length,b=$c("cmBdg");if(b){b.hidden=!n;b.textContent=n}}
function acts(n){var i=n.code?cIdx(n.code):-1;if(i<0)return"";return'<div class="cmAct"><button type="button" class="btn p" data-cmopen="'+i+'">'+(owned(COURSES[i])?"Watch now":"View course")+'</button></div>'}
function card(n,showNew){var u=rd().indexOf(n.id)<0;return'<article class="card cmCard'+(showNew&&u?" unread":"")+'" data-nid="'+E(n.id)+'"><span class="cmK">'+(n.type==="course"?"New course content":"New feature")+'</span><h4>'+E(n.title)+'</h4><p>'+E(n.body)+'</p><div class="cmD">'+E(n.tag||"")+" · "+fd(n.date)+'</div>'+acts(n)+'</article>'}
function courses(){return'<div><div class="cmH">Buy more courses</div><div class="cmSub">All NUASA masterclasses. Subscribe for '+"\u20a6"+PRICE.toLocaleString("en-US")+' per month per course.</div></div><div class="cmCs">'+COURSES.map(function(c,i){
 var tl=c.mods.reduce(function(a,m){return a+m.t.length},0),lv=c.mods.reduce(function(a,m){return a+(typeof lvOf==="function"?lvOf(m):m.t.length)},0),o=owned(c);
 return'<article class="card cmCrs"><img src="'+c.img+'" alt="" loading="lazy"><div class="cmCb"><span class="cmTag'+(o?" g":"")+'">'+(o?"Subscribed":lv?lv+" of "+tl+" lessons live":"Lessons coming soon")+'</span><h4>'+E(c.t)+'</h4><div class="cmD">'+c.mods.length+" modules · "+tl+' lessons</div>'+(o?'':'<div class="cmPr">'+"\u20a6"+PRICE.toLocaleString("en-US")+' <small>/month <s>'+"\u20a6"+OLD_PRICE.toLocaleString("en-US")+'</s></small></div>')+'<div class="cmAct"><button type="button" class="btn s" data-cmopen="'+i+'">'+(o?"Watch":"View course")+'</button>'+(o?'':'<button type="button" class="btn p" data-cmpay="'+i+'">Subscribe</button>')+'</div></div></article>'}).join("")+'</div>'}
function render(){var u=unread().length;
 $c("cmTabs").innerHTML=[["feed","Feed"],["notif","Notifications"],["courses","Courses"]].map(function(t){return'<button type="button" data-cmtab="'+t[0]+'" class="'+(tab===t[0]?"on":"")+'">'+t[1]+(t[0]==="notif"&&u?"<em>"+u+"</em>":"")+'</button>'}).join("");
 var m=$c("cmMain");
 if(tab==="feed")m.innerHTML='<div><div class="cmH">Feed</div><div class="cmSub">What is new on NUASA Library.</div></div>'+NEWS.map(function(n){return card(n,false)}).join("");
 else if(tab==="notif")m.innerHTML='<div style="display:flex;justify-content:space-between;align-items:end;gap:10px;flex-wrap:wrap"><div><div class="cmH">Notifications</div><div class="cmSub">New courses and new features.</div></div>'+(u?'<button type="button" class="btn s" data-cmall style="height:38px">Mark all as read</button>':'')+'</div>'+(NEWS.length?NEWS.map(function(n){return card(n,true)}).join(""):'<div class="cmEmpty">No notifications yet.</div>');
 else m.innerHTML=courses();
 badge()}
function mark(id){var r=rd();if(r.indexOf(id)<0){r.push(id);wr(r)}}
window.cmOpen=function(t){tab=t||"feed";var p=$c("cm");p.classList.add("show");p.setAttribute("aria-hidden","false");document.body.style.overflow="hidden";render()};
function close(){var p=$c("cm");p.classList.remove("show");p.setAttribute("aria-hidden","true");document.body.style.overflow="";badge()}
document.addEventListener("click",function(e){var t=e.target;if(!t.closest)return;
 if(t.closest("#cmX"))return close();
 var tb=t.closest("[data-cmtab]");if(tb){tab=tb.dataset.cmtab;return render()}
 if(t.closest("[data-cmall]")){NEWS.forEach(function(n){mark(n.id)});return render()}
 var o=t.closest("[data-cmopen]");if(o){var card=o.closest("[data-nid]");if(card)mark(card.dataset.nid);close();return crPage(+o.dataset.cmopen)}
 var p=t.closest("[data-cmpay]");if(p)return crPay(+p.dataset.cmpay);
 var c=t.closest("#cmMain [data-nid]");if(c&&tab==="notif"){mark(c.dataset.nid);render()}});
document.addEventListener("keydown",function(e){if(e.key==="Escape"&&$c("cm").classList.contains("show")&&!document.querySelector("#bk.show"))close()});
document.addEventListener("nuasa-access",function(){if($c("cm").classList.contains("show"))render()});
badge();
})();
