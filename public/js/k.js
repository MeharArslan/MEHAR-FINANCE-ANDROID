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
   row:{principal:(g)=>`Given by ${g}`,advance:(g)=>`More given by ${g}`,repayment:(g,t)=>`Paid back by ${t}`,interest:()=>'Interest added',fee:()=>'Fee added',charge_payment:(g,t)=>`Charges paid by ${t}`,adjustment:()=>'Correction',settlement:()=>'Settlement'}},
  ur:{title:'قرض کا حساب',sub:'مہر فنانس سے بھیجا گیا',loading:'حساب کھل رہا ہے…',between:(a,b)=>`${a} اور ${b} کے درمیان حساب`,due:'باقی رقم',settled:'حساب مکمل',
   owes:(x,y)=>`${x} نے ${y} کو ادا کرنے ہیں`,clear:'حساب صاف',clearLbl:'کوئی رقم باقی نہیں',given:'کل دی گئی رقم',back:'کل واپس کی گئی رقم',charges:'شامل چارجز',updated:'آخری تبدیلی',
   txH:'لین دین کی تفصیل',txSub:n=>`${n} اندراجات، پرانے پہلے`,bal:a=>`باقی: ${a}`,ackH:'براہ کرم یہ حساب چیک کریں',ackP:o=>`اگر سب درست ہے تو تصدیق کریں۔ آپ کا جواب ${o} کو نظر آئے گا۔`,
   yes:'جی ہاں، یہ درست ہے',no:'اس میں غلطی ہے',whatP:'کیا غلط ہے؟ مختصر لکھیں۔',ph:'مثال: میں نے 10 دسمبر کو 5,000 روپے واپس کیے تھے',send:'جواب بھیجیں',
   okDone:'آپ نے اس حساب کی تصدیق کر دی',badDone:'آپ نے غلطی کی نشاندہی کی',fixed:'اگر اب درست ہو گیا ہے:',fixedBtn:'اب درست ہے',
   foot:o=>`یہ صفحہ صرف وہی دیکھ سکتے ہیں جن کے پاس یہ لنک ہے۔ تبدیلی صرف ${o} کر سکتے ہیں۔`,
   eLink:'یہ لنک مکمل نہیں۔ بھیجنے والے سے دوبارہ لنک مانگیں۔',eStop:'یہ حساب اب شیئر نہیں ہو رہا۔ بھیجنے والے سے رابطہ کریں۔',eNet:'حساب نہیں کھل سکا۔ انٹرنیٹ چیک کر کے صفحہ دوبارہ کھولیں۔',eSend:'جواب نہیں بھیجا جا سکا۔ انٹرنیٹ چیک کر کے دوبارہ کوشش کریں۔',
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
  const j=await r.json(),f=j.fields||{};doc={d:JSON.parse(f.data.stringValue),ack:f.ack?f.ack.booleanValue:null,ackAt:f.ackAt?f.ackAt.stringValue:'',ackNote:f.ackNote?f.ackNote.stringValue:''};err='';draw();}catch(e){fail('eNet');}}
 function rowLabel(r,g,tk){const f=r.k&&t().row[r.k];if(f)return f(nm(g),nm(tk));return esc(r.t);}
 function draw(){if(err){m.innerHTML=`<div class="card err">${esc(t()[err])}</div>`;return;}if(!doc){m.innerHTML=`<div class="card err">${esc(t().loading)}</div>`;return;}
  const d=doc.d,lent=d.dir==='lent',done=d.owed<=0,G=lent?d.owner:d.who,TK=lent?d.who:d.owner;document.title=t().title+' · '+d.owner+' / '+d.who;
  let run=0;const rows=d.rows.map(r=>{run+=r.s*r.a;return Object.assign({},r,{run});});
  const sum=[[t().given,rs(d.given)],[t().back,rs(d.back)]].concat(d.charges?[[t().charges,rs(d.charges)]]:[]).concat([[t().updated,day(String(d.updated).slice(0,10))]]);
  m.innerHTML=`<section class="card"><div class="who">${t().between(nm(d.owner),nm(d.who))}</div>
  <div class="status ${done?'done':''}">${done?'✓ ':''}${esc(done?t().settled:t().due)}</div>
  <div class="big ${done?'done word':''}">${done?esc(t().clear):rs(d.owed)}</div><div class="lbl">${done?esc(t().clearLbl):t().owes(nm(TK),nm(G))}</div>
  <div class="sum">${sum.map(([k,v])=>`<div><span>${esc(k)}</span><b>${v}</b></div>`).join('')}</div></section>
  <section class="card"><h2>${esc(t().txH)}</h2><div class="sub">${esc(t().txSub(rows.length))}</div>${rows.map(r=>`<div class="tx"><div class="t">${rowLabel(r,G,TK)}</div><div class="amt ${r.s<0?'back':''}">${rs(r.a,r.s<0?'−':'+')}</div>
   <div class="meta">${day(r.d)}${r.n?' · '+esc(r.n):''}</div><div class="run">${t().bal(rs(Math.max(0,r.run)))}</div></div>`).join('')}</section>
  <section class="card ack" id="ack">${ackHTML()}</section><p class="foot">${t().foot(nm(d.owner))}</p>`;
  wire();}
 function ackHTML(){const o=nm(doc.d.owner);
  if(doc.ack===true)return `<div class="state g"><i>✓</i><div><b>${esc(t().okDone)}</b><br>${when(doc.ackAt)}</div></div>`;
  if(doc.ack===false)return `<div class="state r"><i>!</i><div><b>${esc(t().badDone)}</b><br>${esc(doc.ackNote)}<br><small>${when(doc.ackAt)}</small></div></div><p style="margin:14px 0 10px">${esc(t().fixed)}</p><div class="btns"><button class="ok" data-a="1">${esc(t().fixedBtn)}</button></div>`;
  return `<h2>${esc(t().ackH)}</h2><p>${t().ackP(o)}</p><div class="btns"><button class="ok" data-a="1">${esc(t().yes)}</button><button class="no" data-a="0">${esc(t().no)}</button></div>`;}
 function wire(){document.querySelectorAll('[data-a]').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.a==='1')send(true,'');else{const box=document.getElementById('ack');
  box.innerHTML=`<h2>${esc(t().no)}</h2><p>${esc(t().whatP)}</p><textarea id="nt" maxlength="300" placeholder="${esc(t().ph)}"></textarea><div class="btns"><button class="no" id="sn">${esc(t().send)}</button></div>`;
  const nt=document.getElementById('nt');nt.focus();document.getElementById('sn').addEventListener('click',()=>{const v=nt.value.trim().slice(0,300);if(!v){nt.focus();return;}send(false,v);});}}));}
 async function send(ok,note){const at=new Date().toISOString(),q='?updateMask.fieldPaths=ack&updateMask.fieldPaths=ackAt&updateMask.fieldPaths=ackNote';
  try{const r=await fetch(API+tok+q,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({fields:{ack:{booleanValue:ok},ackAt:{stringValue:at},ackNote:{stringValue:note}}})});if(!r.ok)throw 0;doc.ack=ok;doc.ackAt=at;doc.ackNote=note;document.getElementById('ack').innerHTML=ackHTML();wire();}
  catch(e){alert(t().eSend);}}
 setLang(L);load();
})();
