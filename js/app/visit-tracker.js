/* ---- Visit tracking: which sections people view. Table: page_views (see admin-analytics.sql) ---- */
(function(){
try{
 if(/^(localhost|127\.0\.0\.1)$/.test(location.hostname))return;
 var g=function(st,k){try{var v=st.getItem(k);if(!v){v=(Math.random().toString(36).slice(2)+Date.now().toString(36));st.setItem(k,v)}return v}catch(e){return "x"}};
 var vid=g(localStorage,"nuasa_vid"),sid=g(sessionStorage,"nuasa_sid"),seen={};
 var NAMES={top:"Home",library:"Library",latest:"Library",nlm:"Clio AI",classes:"Professional Certifications",opps:"Opportunities",cbt:"CBT Practice",courses:"Masterclasses",how:"How it works",faq:"FAQ"};
 var dev=/Mobi|Android|iPhone/i.test(navigator.userAgent)?"mobile":"desktop";
 var ref="";try{if(document.referrer){var u=new URL(document.referrer);if(u.hostname!==location.hostname)ref=u.hostname}}catch(e){}
 function log(sec){
  if(!sec||seen[sec])return;seen[sec]=1;
  setTimeout(function(){
   try{var c=window.NUASA_SB;if(!c)return;if(typeof isAdmin==="function"&&isAdmin())return;
    c.from("page_views").insert({visitor_id:vid,session_id:sid,section:sec,referrer:ref||null,device:dev}).then(function(){},function(){})}catch(e){}
  },2500)}
 function watch(){
  if(!("IntersectionObserver" in window)){log("Home");return}
  var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){log(NAMES[e.target.id]);io.unobserve(e.target)}})},{threshold:.35});
  Object.keys(NAMES).forEach(function(id){var el=document.getElementById(id);if(el)io.observe(el)})}
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",watch);else watch();
 /* tools opened from buttons (not scroll sections) */
 document.addEventListener("click",function(e){var t=e.target.closest&&e.target.closest("[data-cbt],[data-vl],#dPj,#dListen,[data-up],[data-pjref]");if(!t)return;
  log(t.hasAttribute("data-cbt")?"CBT Practice (button)":t.hasAttribute("data-vl")?"Virtual Library":t.id==="dPj"?"Project AI":t.id==="dListen"?"Nuasa Listen":t.hasAttribute("data-up")?"Upload a resource":"Refer and earn")},true);
}catch(e){}
})();
