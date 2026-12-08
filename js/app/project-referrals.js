/* ---- Project AI referrals: bank-transfer flow, no Paystack. Tables: referral_codes, referrals (see referrals.sql) ---- */
(function(){
const REF_REWARD=10000,RK="nuasa_ref",fmt=n=>"₦"+Number(n).toLocaleString("en-US");
const myCode=()=>S.user?String(S.user.id).replace(/-/g,"").slice(0,8).toUpperCase():"";
const stored=()=>{try{return localStorage.getItem(RK)||""}catch(e){return ""}};
/* 1. someone opens a referral link: remember the code */
try{const r=new URLSearchParams(location.search).get("ref");if(r&&/^[A-Za-z0-9]{4,12}$/.test(r)){localStorage.setItem(RK,r.toUpperCase());
 try{if(!sessionStorage.getItem("nuasa_ref_click")){sessionStorage.setItem("nuasa_ref_click","1");setTimeout(()=>{try{if(window.sb||typeof sb!=="undefined")sb.from("referral_clicks").insert({code:r.toUpperCase()}).then(()=>{},()=>{})}catch(e){}},1200)}}catch(e){}}}catch(e){}
/* 2. the friend opens the Project AI paywall: record who referred them (first referrer wins) */
async function track(c){if(!sb||!S.user)return;try{await sb.from("referrals").insert({referrer_code:c,referee_id:S.user.id,reward:REF_REWARD})}catch(e){}}
document.addEventListener("nuasa-access",()=>{const c=stored();if(c&&S.user&&c!==myCode())track(c)});
const pw=window.pjPaywall;
if(typeof pw==="function")window.pjPaywall=function(){const r=pw.apply(this,arguments),c=stored();
 if(c&&S.user&&c!==myCode()){track(c);const b=document.querySelector("#md .pyi");if(b)b.insertAdjacentHTML("afterbegin",'<p class="note" style="margin-bottom:10px">Referral code <b>'+esc2(c)+'</b> applied to your account.</p>')}
 return r};
/* 3. the referrer panel: link, share, stats, payout details */
async function panel(){
 if(!S.user){toast("Sign in to get your referral link.");if(typeof openAuth==="function")openAuth("in");return}
 const code=myCode(),link=location.origin+"/?ref="+code;let ok=!!sb,payout="",rows=[];
 if(sb){try{
  const a=await sb.from("referral_codes").upsert({code:code,user_id:S.user.id,name:(S.profile&&S.profile.full_name)||"",email:S.user.email||""},{onConflict:"user_id",ignoreDuplicates:true});if(a.error)ok=false;
  const b=await sb.from("referral_codes").select("payout").eq("user_id",S.user.id).maybeSingle();payout=(b.data&&b.data.payout)||"";
  const c=await sb.from("referrals").select("status").eq("referrer_code",code);if(c.error)ok=false;else rows=c.data||[];
 }catch(e){ok=false}}
 const n=s=>rows.filter(r=>r.status===s).length;
 const stats=ok?'<div class="payR"><span class="note">Friends referred</span><b>'+rows.length+'</b></div><div class="payR"><span class="note">Confirmed, waiting to be paid to you</span><b>'+fmt(n("confirmed")*REF_REWARD)+'</b></div><div class="payR"><span class="note">Already paid to you</span><b>'+fmt(n("paid")*REF_REWARD)+'</b></div>'
  :'<p class="note">Referral tracking is not available right now. Please try again later.</p>';
 openModal(mh("Refer and earn "+fmt(REF_REWARD),"When a friend pays "+fmt(PJ_PRICE)+" for Project AI using your link, you get "+fmt(REF_REWARD)+" of it.")
  +'<div style="display:grid;gap:12px;padding-top:12px"><div class="payR"><span class="note">Your code</span><b>'+code+'</b></div>'
  +'<input class="inp" id="rfL" readonly value="'+esc2(link)+'">'
  +'<button type="button" class="btn p" id="rfC">Copy link</button>'
  +'<a class="btn s" target="_blank" rel="noopener" href="https://wa.me/?text='+encodeURIComponent("Write your final year project with Project AI: "+link)+'">Share on WhatsApp</a>'
  +stats
  +'<label><span class="note">Where should we send your reward?</span><input class="inp" id="rfP" placeholder="Bank, account number, account name" value="'+esc2(payout)+'" style="margin-top:6px"></label>'
  +'<button type="button" class="btn s" id="rfS">Save payout details</button>'
  +'<p class="note">Your friend must sign in and pay from the Project AI page after opening your link. Once their payment is confirmed, your reward is sent by bank transfer. You cannot refer yourself.</p></div>');
 g("rfC").onclick=()=>{try{navigator.clipboard.writeText(link).then(()=>toast("Link copied."),()=>{g("rfL").select();toast("Select the link and copy it.")})}catch(e){g("rfL").select();toast("Select the link and copy it.")}};
 g("rfS").onclick=async()=>{const v=g("rfP").value.trim();if(!sb)return toast("Could not save right now.");try{const r=await sb.from("referral_codes").update({payout:v}).eq("user_id",S.user.id);toast(r.error?"Could not save. Try again.":"Payout details saved.")}catch(e){toast("Could not save. Try again.")}};
}
document.addEventListener("click",e=>{if(e.target.closest("[data-pjref]")){e.preventDefault();e.stopPropagation();panel()}},true);
})();
