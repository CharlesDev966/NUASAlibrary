/* Masterclasses. Change each "code" to the access code you send students after they pay.
   PAY_WHATSAPP: your WhatsApp number with country code, digits only (e.g. 2348012345678). Leave empty to hide that button. */
const PRICE=5000,OLD_PRICE=8000,PAY_WHATSAPP="",PAY={bank:"OPay",no:"8062084388",name:"ETIM UBONG CHARLES"};
/* Each new semester: change SEM and the codes below. Students then need a new code. */
const SEM="2026/2027 first semester",CBT_PRICE=1000,CBT_TRIAL=10,CBT_CODE="CBT-5290";
const cbtOk=()=>{if(S.fullAccess)return true;try{return JSON.parse(localStorage.getItem("nuasa_cbt")||"{}").sem===SEM}catch(e){return false}};
const cbtBanner=()=>cbtOk()?'<p class="note" style="color:var(--g);margin-bottom:10px">Full CBT unlocked for '+SEM+'.</p>':'<div class="note" style="margin-bottom:12px;padding:14px;border:1px solid var(--line);border-radius:12px">Free trial: '+CBT_TRIAL+' questions per practice.<br><button type="button" class="btn p" data-cbtpay style="height:40px;margin-top:10px">Unlock full CBT · ₦'+CBT_PRICE.toLocaleString("en-US")+' per semester</button></div>';
const PJ_PRICE=30000,PJ_FREE=["c1"],PJ_CODE="PJ-8146";
const pjOk=()=>{if(S.fullAccess)return true;try{return JSON.parse(localStorage.getItem("nuasa_pj")||"{}").sem===SEM}catch(e){return false}};
const pjLocked=id=>!pjOk()&&!pjLocalPart(id)&&PJ_FREE.indexOf(id)<0;
const pjBanner=()=>pjOk()?'<p class="note" style="color:var(--g)">Full Project AI unlocked for '+SEM+'.</p>':'<div class="note" style="padding:14px;border:1px solid var(--line);border-radius:12px">Free trial: the study plan, title page, appendix and Chapter 1. The full draft, with every chapter, the abstract, references and the Word download, is ₦'+PJ_PRICE.toLocaleString("en-US")+' per semester.<br><button type="button" class="btn p" data-pjpay style="height:40px;margin-top:10px">Unlock the full draft</button></div>';
