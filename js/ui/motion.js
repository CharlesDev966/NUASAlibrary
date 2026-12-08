(function(){
var h=document.documentElement;h.classList.add("js");               /* content stays visible if JS fails */
var io=null;
function show(el){el.classList.add("in");
  /* once revealed, hand the element back to its own styles so card/button hovers keep their quick timing */
  setTimeout(function(){el.classList.remove("rv","in");el.style.transitionDelay=""},900+(parseInt(el.style.transitionDelay,10)||0))}
if("IntersectionObserver" in window)io=new IntersectionObserver(function(es){
  es.forEach(function(e){if(e.isIntersecting){show(e.target);io.unobserve(e.target)}})},{threshold:.12});
function arm(list){list.forEach(function(el,i){
  el.classList.add("rv");el.style.transitionDelay=(i%3*90)+"ms";   /* stagger in groups of 3 */
  if(io)io.observe(el);else el.classList.add("in")})}              /* fallback: show everything */
arm([].slice.call(document.querySelectorAll(".rv")));               /* sections/cards marked in the HTML */
/* cards your app builds with JS: animate the first time each list fills (not on every search/filter) */
var G=["#cg","#crg","#nbg","#clg","#opg","#lv","#rec"];
function dyn(){G.forEach(function(s){var c=document.querySelector(s);
  if(c&&!c.dataset.rvd&&c.children.length){c.dataset.rvd="1";arm([].slice.call(c.children))}})}
var m=document.querySelector("main");
if(m&&"MutationObserver" in window)new MutationObserver(dyn).observe(m,{childList:true,subtree:true});
dyn();
})();
