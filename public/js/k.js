'use strict';
/* Public page for one shared loan statement, in English or Urdu. Reads one document by its long
   secret id; the only thing a visitor can change is "this is correct" or "something is wrong". */
(function(){
 const API='https://firestore.googleapis.com/v1/projects/mehar-finance-app/databases/(default)/documents/shares/';
 const tok=(location.hash||'').slice(1).replace(/[^A-Za-z0-9_-]/g,''),m=document.getElementById('m');
 const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const nm=s=>`<bdi class="name">${esc(s)}</bdi>`;
 const T={
  en:{title:'Loan statement',sub:'Shared from Mehar Finance',loading:'Opening the statement…',between:(a,b)=>`Statement between ${a} and ${b}`,due:'Balance due',settled:'Settled',
   owes:(x,y)=>`${x} has to pay ${y}`,clear:'Settled',clearLbl:'Nothing is left to pay',given:'Total given',back:'Total paid back',charges:'Charges added',updated:'Last updated',
   txH:'Transactions',txSub:n=>`${n} entr${n===1?'y':'ies'}, oldest first`,bal:a=>`Balance ${a}`,ackH:'Please check this statement',ackP:o=>`If everything is right, confirm it. ${o} will see your reply.`,
   yes:'Yes, this is correct',no:'Something is wrong',whatP:'What is wrong? Write it briefly.',ph:'Example: I paid Rs 5,000 on 10 December',send:'Send reply',
   okDone:'You confirmed this statement',badDone:'You reported a problem',fixed:'If it has been fixed:',fixedBtn:'It is correct now',
   foot:o=>`Only people with this link can see this page. Only ${o} can make changes.`,
   eLink:'This link is incomplete. Ask the sender for the link again.',eStop:'This statement is no longer shared. Please contact the sender.',eNet:'The statement could not open. Check the internet and reload the page.',eSend:'Your reply could not be sent. Check the internet and try again.',
   chatH:'Messages',chatSub:o=>`Write to ${o} about this statement. You can also send a picture or a voice message.`,empty:'No messages yet.',ph2:'Write a message',rec:'Recording…',cancel:'Cancel',sendV:'Send',
   eImg:'This picture could not be sent. Try a smaller one.',
   payH:'How to pay',paySub:o=>`Pay ${o} in any one of these accounts. Tap an account to see the number.`,copy:'Copy',copied:'Copied',qr:'Show QR to scan in your bank app',hideQr:'Hide QR code',qrHint:'Open your bank or wallet app, tap Scan QR and point it here. Or take a screenshot and scan it from the gallery.',
   paidBtn:'I have paid',paidH:'Tell us about your payment',amt:'Amount (Rs)',pdate:'Date of payment',how:'Paid by',shot:'Screenshot of the payment',shotAdd:'Add screenshot',shotHint:'A screenshot helps the payment get confirmed quickly.',
   noteL:'Note (optional)',sendPay:'Send for confirmation',cancelP:'Cancel',eAmt:'Enter the amount you paid',paySent:'Payment details sent. You will see here when it is confirmed.',
   payMsg:(a,m,d)=>`Payment sent: ${a} by ${m} on ${d}`,pending:'Waiting for confirmation',confirmed:'Confirmed and added to the hisaab',rejected:'Not confirmed',
   M:{JazzCash:'JazzCash',Easypaisa:'Easypaisa','Bank transfer':'Bank transfer',Raast:'Raast',Cash:'Cash',Other:'Other'},T:{jazzcash:'JazzCash',easypaisa:'Easypaisa',bank:'Bank account',raast:'Raast ID',other:'Other'},
   aTitle:'Account title',sending:'Sending…',failed:'Not sent. Tap to try again',loadingM:'Loading messages…',prep:'Preparing the picture…',eMic:'Allow the microphone to record a voice message.',eLong:'Keep the voice message under a minute.',
   row:{principal:(g)=>`Given by ${g}`,advance:(g)=>`More given by ${g}`,repayment:(g,t)=>`Paid back by ${t}`,interest:()=>'Interest added',fee:()=>'Fee added',charge_payment:(g,t)=>`Charges paid by ${t}`,adjustment:()=>'Correction',settlement:()=>'Settlement'}},
  ur:{title:'قرض کا حساب',sub:'مہر فنانس سے بھیجا گیا',loading:'حساب کھل رہا ہے…',between:(a,b)=>`${a} اور ${b} کے درمیان حساب`,due:'باقی رقم',settled:'حساب مکمل',
   owes:(x,y)=>`${x} نے ${y} کو ادا کرنے ہیں`,clear:'حساب صاف',clearLbl:'کوئی رقم باقی نہیں',given:'کل دی گئی رقم',back:'کل واپس کی گئی رقم',charges:'شامل چارجز',updated:'آخری تبدیلی',
   txH:'لین دین کی تفصیل',txSub:n=>`${n} اندراجات، پرانے پہلے`,bal:a=>`باقی: ${a}`,ackH:'براہ کرم یہ حساب چیک کریں',ackP:o=>`اگر سب درست ہے تو تصدیق کریں۔ آپ کا جواب ${o} کو نظر آئے گا۔`,
   yes:'جی ہاں، یہ درست ہے',no:'اس میں غلطی ہے',whatP:'کیا غلط ہے؟ مختصر لکھیں۔',ph:'مثال: میں نے 10 دسمبر کو 5,000 روپے واپس کیے تھے',send:'جواب بھیجیں',
   okDone:'آپ نے اس حساب کی تصدیق کر دی',badDone:'آپ نے غلطی کی نشاندہی کی',fixed:'اگر اب درست ہو گیا ہے:',fixedBtn:'اب درست ہے',
   foot:o=>`یہ صفحہ صرف وہی دیکھ سکتے ہیں جن کے پاس یہ لنک ہے۔ تبدیلی صرف ${o} کر سکتے ہیں۔`,
   eLink:'یہ لنک مکمل نہیں۔ بھیجنے والے سے دوبارہ لنک مانگیں۔',eStop:'یہ حساب اب شیئر نہیں ہو رہا۔ بھیجنے والے سے رابطہ کریں۔',eNet:'حساب نہیں کھل سکا۔ انٹرنیٹ چیک کر کے صفحہ دوبارہ کھولیں۔',eSend:'جواب نہیں بھیجا جا سکا۔ انٹرنیٹ چیک کر کے دوبارہ کوشش کریں۔',
   chatH:'پیغامات',chatSub:o=>`اس حساب کے بارے میں ${o} کو لکھیں۔ تصویر یا آواز کا پیغام بھی بھیج سکتے ہیں۔`,empty:'ابھی کوئی پیغام نہیں۔',ph2:'پیغام لکھیں',rec:'ریکارڈنگ…',cancel:'منسوخ',sendV:'بھیجیں',
   eImg:'یہ تصویر نہیں بھیجی جا سکی۔ چھوٹی تصویر بھیجیں۔',
   payH:'ادائیگی کا طریقہ',paySub:o=>`رقم ${o} کے کسی ایک اکاؤنٹ میں بھیجیں۔ نمبر دیکھنے کے لیے اکاؤنٹ پر دبائیں۔`,copy:'کاپی',copied:'کاپی ہو گیا',qr:'بینک ایپ سے اسکین کے لیے کیو آر دکھائیں',hideQr:'کیو آر کوڈ چھپائیں',qrHint:'اپنی بینک یا والیٹ ایپ کھولیں، اسکین کیو آر دبائیں اور یہاں رکھیں۔ یا اسکرین شاٹ لے کر گیلری سے اسکین کریں۔',
   paidBtn:'میں نے ادائیگی کر دی',paidH:'اپنی ادائیگی کی تفصیل بتائیں',amt:'رقم (روپے)',pdate:'ادائیگی کی تاریخ',how:'کس ذریعے سے',shot:'ادائیگی کا اسکرین شاٹ',shotAdd:'اسکرین شاٹ لگائیں',shotHint:'اسکرین شاٹ سے ادائیگی جلدی تصدیق ہو جاتی ہے۔',
   noteL:'نوٹ (اختیاری)',sendPay:'تصدیق کے لیے بھیجیں',cancelP:'منسوخ',eAmt:'ادا کی گئی رقم لکھیں',paySent:'ادائیگی کی تفصیل بھیج دی گئی۔ تصدیق ہونے پر یہاں نظر آئے گا۔',
   payMsg:(a,m,d)=>`ادائیگی بھیجی: ${a}، ${m} سے، ${d}`,pending:'تصدیق کا انتظار',confirmed:'تصدیق ہو گئی اور حساب میں شامل',rejected:'تصدیق نہیں ہوئی',
   M:{JazzCash:'جاز کیش',Easypaisa:'ایزی پیسہ','Bank transfer':'بینک ٹرانسفر',Raast:'راست',Cash:'نقد',Other:'دیگر'},T:{jazzcash:'جاز کیش',easypaisa:'ایزی پیسہ',bank:'بینک اکاؤنٹ',raast:'راست آئی ڈی',other:'دیگر'},
   aTitle:'اکاؤنٹ ٹائٹل',sending:'بھیجا جا رہا ہے…',failed:'نہیں گیا۔ دوبارہ بھیجنے کے لیے دبائیں',loadingM:'پیغامات کھل رہے ہیں…',prep:'تصویر تیار ہو رہی ہے…',eMic:'آواز کا پیغام ریکارڈ کرنے کے لیے مائیکروفون کی اجازت دیں۔',eLong:'آواز کا پیغام ایک منٹ سے کم رکھیں۔',
   row:{principal:(g)=>`${g} نے دیے`,advance:(g)=>`${g} نے مزید دیے`,repayment:(g,t)=>`${t} نے واپس کیے`,interest:()=>'منافع / سود شامل',fee:()=>'فیس / چارج شامل',charge_payment:(g,t)=>`${t} نے چارجز ادا کیے`,adjustment:()=>'درستگی',settlement:()=>'تصفیہ'}}};
 let L='en';try{L=localStorage.getItem('mf.k.lang')||((navigator.language||'').toLowerCase().startsWith('ur')?'ur':'en');}catch(e){}
 const t=()=>T[L];
 const rs=(p,sg)=>`<span class="num" dir="ltr">${sg||''}Rs ${(Math.abs(p)/100).toLocaleString('en-PK',{maximumFractionDigits:2})}</span>`;
 const loc=()=>L==='ur'?'ur-PK':'en-GB';
 const day=d=>{const x=new Date(d+'T00:00:00');return isNaN(x)?esc(d):esc(x.toLocaleDateString(loc(),{day:'numeric',month:'short',year:'numeric'}));};
 const when=s=>{const x=new Date(s);return isNaN(x)?'':esc(x.toLocaleString(loc(),{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'}));};
 let doc=null,err='';
 function setLang(l){L=l;try{localStorage.setItem('mf.k.lang',l);}catch(e){}document.documentElement.lang=l;document.documentElement.dir=l==='ur'?'rtl':'ltr';
  document.querySelectorAll('[data-l]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.l===l)));document.getElementById('hb').textContent=t().title;document.getElementById('hs').textContent=t().sub;draw();}
 document.querySelectorAll('[data-l]').forEach(b=>b.addEventListener('click',()=>setLang(b.dataset.l)));
 const fail=k=>{err=k;doc=null;draw();};
 if(tok.length<20){setLang(L);fail('eLink');return;}
 async function load(){try{const r=await fetch(API+tok,{cache:'no-store'});if(r.status===404||r.status===403){fail('eStop');return;}if(!r.ok)throw 0;
  const j=await r.json(),f=j.fields||{};doc={d:JSON.parse(f.data.stringValue),ack:f.ack?f.ack.booleanValue:null,ackAt:f.ackAt?f.ackAt.stringValue:'',ackNote:f.ackNote?f.ackNote.stringValue:''};err='';draw();seen(f);}catch(e){fail('eNet');}}
 /* tells the owner the statement was opened (once per half hour on this phone) */
 async function seen(f){try{const k='mf.k.seen.'+tok,last=+localStorage.getItem(k)||0;if(Date.now()-last<30*60e3)return;localStorage.setItem(k,String(Date.now()));
  const at=new Date().toISOString(),views=(f.views?+f.views.integerValue:0)+1,fields={seenAt:{stringValue:at},views:{integerValue:String(views)}},mask=['seenAt','views'];if(!f.firstSeen){fields.firstSeen={stringValue:at};mask.push('firstSeen');}
  await fetch(API+tok+'?'+mask.map(x=>'updateMask.fieldPaths='+x).join('&'),{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({fields})});}catch(e){}}
 function rowLabel(r,g,tk){const f=r.k&&t().row[r.k];if(f)return f(nm(g),nm(tk));return esc(r.t);}
 function draw(){if(err){m.innerHTML=`<div class="card err">${esc(t()[err])}</div>`;return;}if(!doc){m.innerHTML=`<div class="card err"><span class="spin"></span> ${esc(t().loading)}</div>`;return;}
  const d=doc.d,lent=d.dir==='lent',done=d.owed<=0,G=lent?d.owner:d.who,TK=lent?d.who:d.owner;document.title=t().title+' · '+d.owner+' / '+d.who;
  let run=0;const rows=d.rows.map(r=>{run+=r.s*r.a;return Object.assign({},r,{run});});
  const sum=[[t().given,rs(d.given)],[t().back,rs(d.back)]].concat(d.charges?[[t().charges,rs(d.charges)]]:[]).concat([[t().updated,day(String(d.updated).slice(0,10))]]);
  m.innerHTML=`<section class="card"><div class="who">${t().between(nm(d.owner),nm(d.who))}</div>
  <div class="status ${done?'done':''}">${done?'✓ ':''}${esc(done?t().settled:t().due)}</div>
  <div class="big ${done?'done word':''}">${done?esc(t().clear):rs(d.owed)}</div><div class="lbl">${done?esc(t().clearLbl):t().owes(nm(TK),nm(G))}</div>
  <div class="sum">${sum.map(([k,v])=>`<div><span>${esc(k)}</span><b>${v}</b></div>`).join('')}</div></section>
  <section class="card"><h2>${esc(t().txH)}</h2><div class="sub">${esc(t().txSub(rows.length))}</div>${rows.map(r=>`<div class="tx"><div class="t">${rowLabel(r,G,TK)}</div><div class="amt ${r.s<0?'back':''}">${rs(r.a,r.s<0?'−':'+')}</div>
   <div class="meta">${day(r.d)}${r.n?' · '+esc(r.n):''}</div><div class="run">${t().bal(rs(Math.max(0,r.run)))}</div></div>`).join('')}</section>
  ${payHTML()}<section class="card ack" id="ack">${ackHTML()}</section>${chatHTML()}<p class="foot">${t().foot(nm(d.owner))}</p>`;
  wire();wireChat();wirePay();drawMsgs();}
 function ackHTML(){const o=nm(doc.d.owner);
  if(doc.ack===true)return `<div class="state g"><i>✓</i><div><b>${esc(t().okDone)}</b><br>${when(doc.ackAt)}</div></div>`;
  if(doc.ack===false)return `<div class="state r"><i>!</i><div><b>${esc(t().badDone)}</b><br>${esc(doc.ackNote)}<br><small>${when(doc.ackAt)}</small></div></div><p style="margin:14px 0 10px">${esc(t().fixed)}</p><div class="btns"><button class="ok" data-a="1">${esc(t().fixedBtn)}</button></div>`;
  return `<h2>${esc(t().ackH)}</h2><p>${t().ackP(o)}</p><div class="btns"><button class="ok" data-a="1">${esc(t().yes)}</button><button class="no" data-a="0">${esc(t().no)}</button></div>`;}
 function wire(){document.querySelectorAll('[data-a]').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.a==='1'){document.querySelectorAll('[data-a]').forEach(x=>x.disabled=true);b.innerHTML=`<span class="spin"></span> ${esc(t().sending)}`;send(true,'').then(ok=>{if(!ok)draw();});}else{const box=document.getElementById('ack');
  box.innerHTML=`<h2>${esc(t().no)}</h2><p>${esc(t().whatP)}</p><textarea id="nt" maxlength="300" placeholder="${esc(t().ph)}"></textarea><div class="btns"><button class="no" id="sn">${esc(t().send)}</button></div>`;
  const nt=document.getElementById('nt');nt.focus();document.getElementById('sn').addEventListener('click',()=>{const v=nt.value.trim().slice(0,300);if(!v){nt.focus();return;}const sb=document.getElementById('sn');sb.disabled=true;sb.innerHTML=`<span class="spin"></span> ${esc(t().sending)}`;send(false,v).then(ok=>{if(ok)post({text:v});});});}}));}
 async function send(ok,note){const at=new Date().toISOString(),q='?updateMask.fieldPaths=ack&updateMask.fieldPaths=ackAt&updateMask.fieldPaths=ackNote';
  try{const r=await fetch(API+tok+q,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({fields:{ack:{booleanValue:ok},ackAt:{stringValue:at},ackNote:{stringValue:note}}})});if(!r.ok)throw 0;doc.ack=ok;doc.ackAt=at;doc.ackNote=note;document.getElementById('ack').innerHTML=ackHTML();wire();return true;}
  catch(e){alert(t().eSend);return false;}}

 /* ---- how to pay, and "I have paid" ---- */
 const BANK_DOM={'JazzCash':'jazzcash.com.pk','Easypaisa':'easypaisa.com.pk','SadaPay':'sadapay.pk','NayaPay':'nayapay.com','UPaisa':'upaisa.com.pk','Zindigi':'zindigi.pk','HBL Konnect':'hbl.com','Alfa by Bank Alfalah':'bankalfalah.com','Meezan Digital':'meezanbank.com','Finja':'finja.pk','Keenu Wallet':'keenu.pk',
 'Allied Bank (ABL)':'abl.com','Askari Bank':'askaribank.com','Bank Alfalah':'bankalfalah.com','Bank AL Habib':'bankalhabib.com','BankIslami':'bankislami.com.pk','Bank Makramah (Summit)':'bankmakramah.com','Bank of Azad Jammu & Kashmir':'bankajk.com','Bank of Khyber':'bok.com.pk','Bank of Punjab':'bop.com.pk','Citibank Pakistan':'citi.com','Dubai Islamic Bank Pakistan':'dibpak.com','Faysal Bank':'faysalbank.com','First Women Bank':'fwbl.com.pk','Habib Bank Limited (HBL)':'hbl.com','Habib Metropolitan Bank':'habibmetro.com','Industrial and Commercial Bank of China':'icbc.com.cn','JS Bank':'jsbl.com','MCB Bank':'mcb.com.pk','MCB Islamic Bank':'mcbislamicbank.com','Meezan Bank':'meezanbank.com','National Bank of Pakistan (NBP)':'nbp.com.pk','Punjab Provincial Cooperative Bank':'ppcbl.com.pk','Al Baraka Bank Pakistan':'albaraka.com.pk','Samba Bank':'samba.com.pk','Silkbank':'silkbank.com.pk','Sindh Bank':'sindhbankltd.com','Soneri Bank':'soneribank.com','Standard Chartered Pakistan':'sc.com','United Bank Limited (UBL)':'ubldigital.com','Zarai Taraqiati Bank (ZTBL)':'ztbl.com.pk',
 'Mobilink Microfinance Bank':'mobilinkbank.com','Telenor Microfinance Bank':'easypaisa.com.pk','U Microfinance Bank':'ubank.com.pk','Khushhali Microfinance Bank':'khushhalibank.com.pk','FINCA Microfinance Bank':'finca.pk','HBL Microfinance Bank':'hblmfb.com','NRSP Microfinance Bank':'nrspbank.com','Apna Microfinance Bank':'apnabank.com.pk','Pak Oman Microfinance Bank':'pakomanbank.com','LOLC Microfinance Bank':'lolcmfb.com','Mashreq Pakistan':'mashreq.com'};
 const BANK_ICO=new Set(["abl.com", "albaraka.com.pk", "apnabank.com.pk", "askaribank.com", "bankajk.com", "bankalfalah.com", "bankalhabib.com", "bankislami.com.pk", "bankmakramah.com", "bok.com.pk", "bop.com.pk", "citi.com", "dibpak.com", "easypaisa.com.pk", "faysalbank.com", "finca.pk", "finja.pk", "fwbl.com.pk", "habibmetro.com", "hbl.com", "hblmfb.com", "icbc.com.cn", "jazzcash.com.pk", "jsbl.com", "khushhalibank.com.pk", "mashreq.com", "mcb.com.pk", "mcbislamicbank.com", "meezanbank.com", "mobilinkbank.com", "nayapay.com", "nbp.com.pk", "nrspbank.com", "ppcbl.com.pk", "sadapay.pk", "samba.com.pk", "sc.com", "silkbank.com.pk", "sindhbankltd.com", "soneribank.com", "ubank.com.pk", "ubldigital.com", "upaisa.com.pk", "zindigi.pk", "ztbl.com.pk"]);
 document.addEventListener('error',e=>{const im=e.target;if(im&&im.classList&&im.classList.contains('bk-ico')){const p=im.parentNode;im.remove();p&&p.classList.remove('has-ico');}},true);
 const BADGE_C=['#1F7A5C','#B3264C','#2C4BB4','#8A5A00','#6B3FA0','#0E7490','#9A3412','#3F6212','#BE185D','#334155'];
 const initials=n=>String(n).replace(/\(.*?\)/g,'').split(/\s+/).filter(w=>/^[A-Za-z]/.test(w)&&!/^(of|and|the|by|&)$/i.test(w)).slice(0,2).map(w=>w[0].toUpperCase()).join('')||'B';
 const badge=(n,k)=>{let h=0;for(const ch of String(n))h=(h*31+ch.charCodeAt(0))>>>0;const d=BANK_DOM[n],ico=d&&BANK_ICO.has(d);return `<span class="bdg${ico?' has-ico':''}" style="background:${k==='raast'?'#8A5A00':BADGE_C[h%BADGE_C.length]}"><span>${esc(initials(n))}</span>${ico?`<img class="bk-ico" alt="" decoding="async" src="img/bank/${d}.png">`:''}</span>`;};
 const last4=a=>{const c=String(a).replace(/\s+/g,'');return '•• '+c.slice(-4);};
 let openAcc=0;
 function payHTML(){const d=doc.d,P=(d.pay||[]).filter(x=>x&&x.a);if(d.dir!=='lent'||d.owed<=0)return '';
  return `<section class="card pay-card"><h2>${esc(t().payH)}</h2>${P.length?`<p class="sub">${t().paySub(nm(d.owner))}</p><div class="accs">${P.map((x,i)=>{const on=i===openAcc,nmB=x.b||t().T[x.t]||x.t;return `<div class="acc${on?' on':''}"><button type="button" class="acc-h" data-acc="${i}" aria-expanded="${on}">${badge(nmB,x.t)}<span class="acc-m"><b><bdi>${esc(nmB)}</bdi></b><small dir="ltr">${esc(last4(x.a))}</small></span><span class="chev" aria-hidden="true">${on?'−':'+'}</span></button>
   ${on?`<div class="acc-b">${x.n?`<div class="acc-row"><span>${esc(t().aTitle)}</span><b><bdi>${esc(x.n)}</bdi></b></div>`:''}<button type="button" class="acc-n" data-cp="${esc(x.a.replace(/\s+/g,''))}" dir="ltr"><span>${esc(x.a)}</span><span class="cp">${esc(t().copy)}</span></button>
   ${x.qr?`<button type="button" class="qr-b" data-qr="${i}">${esc(t().qr)}</button><div class="qr" id="qr${i}" hidden></div>`:''}</div>`:''}</div>`;}).join('')}</div>`:''}
  <button class="ok paid-b" id="paid-b" type="button">${esc(t().paidBtn)}</button><div id="paid-f" hidden></div></section>`;}
 let shot='';
 function wirePay(){const box=document.querySelector('.pay-card');if(!box)return;
  box.querySelectorAll('[data-cp]').forEach(b=>b.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(b.dataset.cp);const c=b.querySelector('.cp');c.textContent=t().copied;setTimeout(()=>{c.textContent=t().copy;},1500);}catch(e){}}));
  box.querySelectorAll('[data-acc]').forEach(b=>b.addEventListener('click',()=>{const i=+b.dataset.acc;openAcc=openAcc===i?-1:i;const old=document.querySelector('.pay-card');const keepF=document.getElementById('paid-f');const fh=keepF&&!keepF.hidden?keepF.innerHTML:null;
   old.outerHTML=payHTML();wirePay();if(fh!==null){/* keep an open form */}}));
  box.querySelectorAll('[data-qr]').forEach(b=>b.addEventListener('click',()=>{const i=+b.dataset.qr,el=document.getElementById('qr'+i),x=(doc.d.pay||[]).filter(y=>y&&y.a)[i];if(el.hidden){if(!el.innerHTML&&window.qrcode){const q=qrcode(0,'M');q.addData(x.qr);q.make();el.innerHTML=q.createSvgTag({cellSize:5,margin:2,scalable:true})+`<small>${esc(t().qrHint)}</small>`;}el.hidden=false;b.textContent=t().hideQr;}else{el.hidden=true;b.textContent=t().qr;}}));
  const f=document.getElementById('paid-f');document.getElementById('paid-b').addEventListener('click',()=>{shot='';const today=new Date().toLocaleDateString('en-CA');
   f.innerHTML=`<h2 style="margin-top:16px">${esc(t().paidH)}</h2><label class="fl"><span>${esc(t().amt)}</span><input id="pf-a" inputmode="decimal" dir="ltr" autocomplete="off"></label>
   <label class="fl"><span>${esc(t().pdate)}</span><input id="pf-d" type="date" max="${today}" value="${today}" dir="ltr"></label>
   <label class="fl"><span>${esc(t().how)}</span><select id="pf-m">${['JazzCash','Easypaisa','Bank transfer','Raast','Cash','Other'].map(x=>`<option value="${x}">${esc(t().M[x])}</option>`).join('')}</select></label>
   <div class="fl"><span>${esc(t().shot)}</span><label class="shot-b"><input type="file" accept="image/*" id="pf-s" hidden><span id="pf-sl">${esc(t().shotAdd)}</span></label><img id="pf-p" class="shot-p" alt="" hidden><small>${esc(t().shotHint)}</small></div>
   <label class="fl"><span>${esc(t().noteL)}</span><textarea id="pf-n" maxlength="300"></textarea></label><p class="perr" id="pf-e" hidden></p>
   <div class="btns two"><button class="no" type="button" id="pf-x">${esc(t().cancelP)}</button><button class="ok" type="button" id="pf-go">${esc(t().sendPay)}</button></div>`;f.hidden=false;document.getElementById('paid-b').hidden=true;document.getElementById('pf-a').focus();
   document.getElementById('pf-x').addEventListener('click',()=>{f.hidden=true;f.innerHTML='';document.getElementById('paid-b').hidden=false;});
   document.getElementById('pf-s').addEventListener('change',async e=>{const fl=e.target.files&&e.target.files[0];e.target.value='';if(!fl)return;const l=document.getElementById('pf-sl');l.innerHTML=`<span class="spin"></span> ${esc(t().prep)}`;
    try{shot=await shrink(fl);const p=document.getElementById('pf-p');p.src=shot;p.hidden=false;l.textContent=t().shotAdd;}catch(er){l.textContent=t().shotAdd;alert(t().eImg);}});
   document.getElementById('pf-go').addEventListener('click',async()=>{const v=parseFloat(String(document.getElementById('pf-a').value).replace(/[^\d.]/g,'')),er=document.getElementById('pf-e');
    if(!(v>0)){er.textContent=t().eAmt;er.hidden=false;return;}const b=document.getElementById('pf-go');b.disabled=true;b.innerHTML=`<span class="spin"></span> ${esc(t().sending)}`;
    const ok=await post({kind:'pay',amt:Math.round(v*100),pdate:document.getElementById('pf-d').value||today,method:document.getElementById('pf-m').value,text:document.getElementById('pf-n').value.trim(),img:shot});
    if(ok){f.innerHTML=`<p class="state g" style="margin-top:14px"><i>✓</i><span>${esc(t().paySent)}</span></p>`;document.getElementById('paid-b').hidden=false;setTimeout(()=>{document.getElementById('chl').scrollIntoView({behavior:'smooth',block:'center'});},300);}else{b.disabled=false;b.textContent=t().sendPay;}});});}
 /* ---- chat with the owner: text, pictures, voice ---- */
 const MSG=API+tok+'/msgs',C={};let sending=false;
 const fsMsg=d=>{const f=d.fields||{},g=x=>f[x]?(f[x].stringValue!=null?f[x].stringValue:f[x].integerValue!=null?+f[x].integerValue:''):'';return {id:d.name.split('/').pop(),from:g('from'),text:g('text')||'',at:g('at')||'',img:g('img')||'',voice:g('voice')||'',dur:+g('dur')||0,kind:g('kind')||'',amt:+g('amt')||0,pdate:g('pdate')||'',method:g('method')||'',ref:g('ref')||''};};
 const byAt=(a,b)=>a.at<b.at?-1:a.at>b.at?1:0;
 let first=true,busyL=false;
 async function loadMsgs(){if(busyL)return;busyL=true;try{const r=await fetch(MSG+'?pageSize=300&mask.fieldPaths=from&mask.fieldPaths=at&mask.fieldPaths=kind&mask.fieldPaths=ref',{cache:'no-store'});if(!r.ok)throw 0;const j=await r.json(),light=(j.documents||[]).map(fsMsg),ids=new Set(light.map(m=>m.id));
  const need=light.filter(m=>!C[m.id]);await Promise.all(need.map(async m=>{const x=await fetch(MSG+'/'+m.id,{cache:'no-store'});if(x.ok)C[m.id]=fsMsg(await x.json());}));
  let gone=false;Object.keys(C).forEach(x=>{if(!ids.has(x)&&!C[x].state){delete C[x];gone=true;}});if(need.length||gone||first)drawMsgs();first=false;}catch(e){if(first){const el=document.getElementById('chl');if(el)el.innerHTML=`<p class="empty">${esc(t().eNet)}</p>`;}}finally{busyL=false;}}
 const mmss=x=>Math.floor(x/60)+':'+String(x%60).padStart(2,'0');
 function payStatus(m){const r=Object.values(C).find(x=>x.from==='owner'&&x.ref===m.id&&(x.kind==='payok'||x.kind==='payno'));return r?r.kind:'';}
 function bub(m){if(m.kind==='payok'||m.kind==='payno')return `<div class="cb them ${m.kind}"><div class="cb-n">${nm(doc.d.owner)}</div><div class="cb-t" dir="auto">${m.kind==='payok'?'✓ ':''}${esc(m.text)}</div><div class="cb-at">${when(m.at)}</div></div>`;
  if(m.kind==='pay'){const st=payStatus(m),cls=st==='payok'?'ok':st==='payno'?'no':'wait';return `<div class="cb me pay ${m.state||''}"><div class="pay-h">${t().payMsg(rs(m.amt),esc(t().M[m.method]||m.method),day(m.pdate))}</div>${m.img?`<img class="cb-img" src="${esc(m.img)}" alt="" data-zoom>`:''}${m.text?`<div class="cb-t" dir="auto">${esc(m.text)}</div>`:''}<div class="pay-st ${cls}">${esc(st==='payok'?t().confirmed:st==='payno'?t().rejected:t().pending)}</div><div class="cb-at">${when(m.at)}${m.state==='sending'?' · '+esc(t().sending):m.state==='failed'?` · <button class="retry" data-retry="${esc(m.id)}">${esc(t().failed)}</button>`:''}</div></div>`;}
const me=m.from==='guest',st=m.state==='sending'?` · ${esc(t().sending)}`:m.state==='failed'?` · <button class="retry" data-retry="${esc(m.id)}">${esc(t().failed)}</button>`:me?' ✓':'';return `<div class="cb ${me?'me':'them'}${m.state?' '+m.state:''}">${me?'':`<div class="cb-n">${nm(doc.d.owner)}</div>`}${m.img?`<img class="cb-img" src="${esc(m.img)}" alt="" data-zoom>`:''}${m.voice?`<div class="cb-voice"><audio controls preload="none" src="${esc(m.voice)}"></audio>${m.dur?`<small>${mmss(m.dur)}</small>`:''}</div>`:''}${m.text?`<div class="cb-t" dir="auto">${esc(m.text).replace(/\n/g,'<br>')}</div>`:''}<div class="cb-at">${when(m.at)}${st}</div></div>`;}
 function chatHTML(){return `<section class="card chat"><h2>${esc(t().chatH)}</h2><p class="sub">${t().chatSub(nm(doc.d.owner))}</p><div class="ch-list" id="chl"><p class="empty"><span class="spin"></span> ${esc(t().loadingM)}</p></div><p class="wait" id="chw" hidden><span class="spin"></span> ${esc(t().prep)}</p>
  <div class="ch-rec" id="chr" hidden><span class="dot"></span><b id="chs">0:00</b><span>${esc(t().rec)}</span><button type="button" class="sm" id="chx">${esc(t().cancel)}</button><button type="button" class="sm go" id="chv">${esc(t().sendV)}</button></div>
  <form class="ch-bar" id="chf"><label class="ch-ic" aria-label="Picture"><svg viewBox="0 0 24 24"><path d="M4 7h3l2-3h6l2 3h3v13H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"/></svg><input type="file" accept="image/*" id="chi" hidden></label><textarea id="cht" rows="1" maxlength="1000" placeholder="${esc(t().ph2)}"></textarea><button type="button" class="ch-ic" id="chm" aria-label="Voice"><svg viewBox="0 0 24 24"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button><button class="ch-send" aria-label="${esc(t().sendV)}"><svg viewBox="0 0 24 24"><path d="M12 19V5M5 12l7-7 7 7"/></svg></button></form></section>`;}
 function drawMsgs(){const el=document.getElementById('chl');if(!el||!doc)return;const items=Object.values(C);
  if(doc.ack===false&&doc.ackNote&&!items.some(m=>m.from==='guest'&&m.text===doc.ackNote))items.push({from:'guest',text:doc.ackNote,at:doc.ackAt});
  items.sort(byAt);const end=el.scrollHeight-el.scrollTop-el.clientHeight<80;el.innerHTML=items.length?items.map(bub).join(''):`<p class="empty">${esc(t().empty)}</p>`;if(end||first)el.scrollTop=el.scrollHeight;}
 /* the message shows at once; the tick appears when it has reached the cloud */
 async function post(m){m=Object.assign({id:Date.now().toString(36)+Math.random().toString(36).slice(2,8),from:'guest',at:new Date().toISOString(),text:''},m,{state:'sending'});C[m.id]=m;drawMsgs();const el=document.getElementById('chl');if(el)el.scrollTop=el.scrollHeight;
  const fields={from:{stringValue:'guest'},text:{stringValue:(m.text||'').slice(0,1000)},at:{stringValue:m.at}};if(m.img)fields.img={stringValue:m.img};if(m.voice){fields.voice={stringValue:m.voice};fields.dur={integerValue:String(Math.min(120,m.dur|0))};}
  if(m.kind==='pay'){fields.kind={stringValue:'pay'};fields.amt={integerValue:String(m.amt)};fields.pdate={stringValue:m.pdate};fields.method={stringValue:m.method};}
  try{const r=await fetch(MSG+'?documentId='+m.id,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({fields})});if(!r.ok&&r.status!==409)throw 0;delete m.state;drawMsgs();return true;}catch(e){m.state='failed';drawMsgs();return false;}}
 function shrink(file){return new Promise((res,rej)=>{const fr=new FileReader();fr.onerror=rej;fr.onload=()=>{const im=new Image();im.onerror=rej;im.onload=()=>{const w=im.naturalWidth,h=im.naturalHeight,draw=(sd,q)=>{const k=Math.min(1,sd/Math.max(w,h)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*k));c.height=Math.max(1,Math.round(h*k));const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);return c.toDataURL('image/jpeg',q);};
  let sd=1280,q=.74,d=draw(sd,q);while(d.length>430000&&sd>360){sd=Math.round(sd*.8);q=Math.max(.5,q-.05);d=draw(sd,q);}d.length>430000?rej(0):res(d);};im.src=fr.result;};fr.readAsDataURL(file);});}
 let rec=null;
 function wireChat(){const f=document.getElementById('chf');if(!f)return;const ta=document.getElementById('cht'),grow=()=>{ta.style.height='auto';ta.style.height=Math.min(120,ta.scrollHeight)+'px';};ta.addEventListener('input',grow);
  f.addEventListener('submit',e=>{e.preventDefault();const v=ta.value.trim();if(!v)return;ta.value='';grow();post({text:v});ta.focus();});
  document.getElementById('chi').addEventListener('change',async e=>{const fl=e.target.files&&e.target.files[0];e.target.value='';if(!fl)return;const w=document.getElementById('chw');w.hidden=false;try{const img=await shrink(fl),v=ta.value.trim();ta.value='';grow();w.hidden=true;post({img,text:v});}catch(er){w.hidden=true;alert(t().eImg);}});
  document.getElementById('chl').addEventListener('click',e=>{const rt=e.target.closest('[data-retry]');if(rt&&C[rt.dataset.retry]){const m=C[rt.dataset.retry];delete C[m.id];post({text:m.text,img:m.img,voice:m.voice,dur:m.dur,kind:m.kind,amt:m.amt,pdate:m.pdate,method:m.method});return;}const im=e.target.closest('[data-zoom]');if(im){const o=document.createElement('div');o.className='zoom';o.innerHTML=`<img src="${esc(im.src)}" alt="">`;o.addEventListener('click',()=>o.remove());document.body.appendChild(o);}});
  const box=document.getElementById('chr');
  document.getElementById('chm').addEventListener('click',async()=>{if(!(navigator.mediaDevices&&window.MediaRecorder)){alert(t().eMic);return;}
   try{const st=await navigator.mediaDevices.getUserMedia({audio:true}),mt=['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4','audio/webm'].find(x=>MediaRecorder.isTypeSupported(x))||'',r=new MediaRecorder(st,mt?{mimeType:mt,audioBitsPerSecond:24000}:{audioBitsPerSecond:24000}),ch=[],t0=Date.now();
    rec={r,cancel:false};r.ondataavailable=e=>{if(e.data&&e.data.size)ch.push(e.data);};
    const iv=setInterval(()=>{const x=Math.round((Date.now()-t0)/1000);document.getElementById('chs').textContent=mmss(x);if(x>=60&&r.state!=='inactive')r.stop();},500);
    r.onstop=()=>{clearInterval(iv);st.getTracks().forEach(x=>x.stop());box.hidden=true;f.hidden=false;const c=rec&&rec.cancel;rec=null;if(c)return;const dur=Math.max(1,Math.round((Date.now()-t0)/1000)),b=new Blob(ch,{type:r.mimeType||mt||'audio/webm'}),fr=new FileReader();fr.onload=()=>{if(fr.result.length>440000){alert(t().eLong);return;}post({voice:fr.result,dur});};fr.readAsDataURL(b);};
    r.start(1000);box.hidden=false;f.hidden=true;}catch(e){alert(t().eMic);}});
  document.getElementById('chx').addEventListener('click',()=>{if(rec){rec.cancel=true;rec.r.stop();}});document.getElementById('chv').addEventListener('click',()=>{if(rec)rec.r.stop();});}
 window.addEventListener('hashchange',()=>location.reload());
 setLang(L);load().then(()=>{if(doc){loadMsgs();setInterval(()=>{if(!document.hidden)loadMsgs();},4000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)loadMsgs();});}});
})();
