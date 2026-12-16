'use strict';
/* 2.9.5: payment accounts on the hisaab link, "I have paid" from the link with one-tap approval,
   monthly entries (rent, salary, bills) and reading a shop bill from a photo. */

/* ---------------- My payment accounts ---------------- */
const PK_WALLETS=['JazzCash','Easypaisa','SadaPay','NayaPay','UPaisa','Zindigi','HBL Konnect','Alfa by Bank Alfalah','Meezan Digital','Finja','Keenu Wallet'];
const PK_BANKS=['Allied Bank (ABL)','Askari Bank','Bank Alfalah','Bank AL Habib','BankIslami','Bank Makramah (Summit)','Bank of Azad Jammu & Kashmir','Bank of Khyber','Bank of Punjab','Citibank Pakistan','Dubai Islamic Bank Pakistan','Faysal Bank','First Women Bank','Habib Bank Limited (HBL)','Habib Metropolitan Bank','Industrial and Commercial Bank of China','JS Bank','MCB Bank','MCB Islamic Bank','Meezan Bank','National Bank of Pakistan (NBP)','Punjab Provincial Cooperative Bank','Al Baraka Bank Pakistan','Samba Bank','Silkbank','Sindh Bank','Soneri Bank','Standard Chartered Pakistan','United Bank Limited (UBL)','Zarai Taraqiati Bank (ZTBL)'];
const PK_MFB=['Mobilink Microfinance Bank','Telenor Microfinance Bank','U Microfinance Bank','Khushhali Microfinance Bank','FINCA Microfinance Bank','HBL Microfinance Bank','NRSP Microfinance Bank','Apna Microfinance Bank','Pak Oman Microfinance Bank','LOLC Microfinance Bank'];
const OLD_T={jazzcash:['wallet','JazzCash'],easypaisa:['wallet','Easypaisa'],bank:['bank','Bank account'],raast:['raast','Raast ID'],other:['other','Other']};
/* older saved accounts used a short type; turn them into a type and a name */
const accKind=x=>x.b?x.t:(OLD_T[x.t]||['other',x.t])[0],accName=x=>x.b||(OLD_T[x.t]||[0,x.t])[1];
const payAccs=()=>(S.settings.payAcc||[]).filter(x=>x&&x.a);
function payForShare(l){return l.direction==='lent'&&S.settings.payShow!==false?payAccs().map(x=>({t:accKind(x),b:accName(x),n:x.n||'',a:x.a})):[];}
function payAccCard(){const A=payAccs();return `<section class="card">${cardH('My payment details')}<div class="set-row"><div><div class="t">Shown on hisaab links</div><div class="s">${A.length?`${A.length} account${A.length>1?'s':''}: ${A.map(x=>esc(accName(x))).join(', ')}. People who owe you can copy the number or scan a QR code.`:'Add your JazzCash, Easypaisa or bank account so people who owe you can pay you straight from the link.'}</div></div><button class="btn sm ${A.length?'secondary':'primary'}" data-act="pay-acc">${A.length?'Edit':'Add'}</button></div></section>`;}
const ACC_HELP={wallet:['Mobile account number','03001234567','An 11-digit mobile number, like 03001234567'],bank:['IBAN or account number','PK36 SCBL 0000 0011 2345 6702','A Pakistani IBAN has 24 characters and starts with PK'],raast:['Raast ID','03001234567','Your Raast ID is your 11-digit mobile number'],other:['Account number or ID','Account number, IBAN or ID','']};
const bankInitials=n=>String(n).replace(/\(.*?\)/g,'').split(/\s+/).filter(w=>/^[A-Za-z]/.test(w)&&!/^(of|and|the|by|&)$/i.test(w)).slice(0,2).map(w=>w[0].toUpperCase()).join('')||'B';
/* searchable list of every bank and wallet, with Other to type a name */
function pickBank(cur){return new Promise(res=>{let done=false;const fin=v=>{if(done)return;done=true;res(v);};
 const groups=[['Mobile wallets','wallet',PK_WALLETS],['Banks','bank',PK_BANKS],['Microfinance banks','bank',PK_MFB],['Raast','raast',['Raast ID']]];
 const el=Sheet.open('Choose bank or wallet',`<label class="search bk-search">${I('search')}<input type="search" id="bp-q" placeholder="Search, e.g. Meezan, JazzCash" autocomplete="off" aria-label="Search banks and wallets"></label><div class="bp-list" id="bp-l"></div>`,{onClose:()=>fin(null)});
 const list=el.querySelector('#bp-l'),q=el.querySelector('#bp-q');
 const draw=()=>{const v=q.value.trim().toLowerCase();let html='';
  groups.forEach(([g,k,arr])=>{const m=arr.filter(n=>!v||n.toLowerCase().includes(v));if(m.length)html+=`<div class="bp-h">${g}</div>`+m.map(n=>`<button type="button" class="bp-row${cur&&cur.b===n?' on':''}" data-k="${k}" data-n="${esc(n)}"><span class="bp-av ${k}">${esc(bankInitials(n))}</span><span class="bp-n">${esc(n)}</span>${cur&&cur.b===n?I('check','sm'):''}</button>`).join('');});
  html+=`<div class="bp-h">Not in the list</div><button type="button" class="bp-row other" data-k="other" data-n=""><span class="bp-av other">${I('edit','sm')}</span><span class="bp-n">Other${v?`: use “${esc(q.value.trim())}”`:', type the name'}</span>${I('chevR','sm')}</button>`;
  list.innerHTML=html;};
 draw();q.addEventListener('input',draw);setTimeout(()=>q.focus(),250);
 list.addEventListener('click',async e=>{const b=e.target.closest('.bp-row');if(!b)return;let k=b.dataset.k,n=b.dataset.n;
  if(k==='other'){n=q.value.trim();if(!n){const t=await askText('Bank or wallet name','Write the name as it should show on your hisaab links.','text');if(t==null)return;n=t.trim();}if(!n)return;
   const all=PK_WALLETS.map(x=>['wallet',x]).concat(PK_BANKS.concat(PK_MFB).map(x=>['bank',x])),hit=all.find(([,x])=>x.toLowerCase()===n.toLowerCase());if(hit){k=hit[0];n=hit[1];}else{k=/wallet|pay|cash|paisa/i.test(n)?'wallet':'other';}}
  fin({k,b:n.slice(0,50)});Sheet.close(el);});});}
function openPayAcc(){let sel=null;
 const draw=()=>{const A=payAccs(),h=ACC_HELP[sel?sel.k:'bank'];return `<p class="lead">These show on your hisaab links under “How to pay”, with a copy button and a QR code.</p>
 ${A.length?`<div class="bw-list">${A.map(x=>`<div class="bw-row"><span class="bp-av ${accKind(x)}">${esc(bankInitials(accName(x)))}</span><span class="bw-m"><b>${esc(accName(x))}${x.n?' · '+esc(x.n):''}</b><small dir="ltr">${esc(x.a)}</small></span><button class="icon-btn" data-pdel="${esc(x.id)}" aria-label="Remove ${esc(accName(x))}">${I('trash','sm')}</button></div>`).join('')}</div>`:''}
 <form id="paf" class="pa-form" novalidate><div class="field"><span>Bank or wallet</span><button type="button" class="bp-field${sel?' set':''}" id="pa-b">${sel?`<span class="bp-av ${sel.k}">${esc(bankInitials(sel.b))}</span><span class="bp-n">${esc(sel.b)}</span>`:`<span class="bp-av ph">${I('search','sm')}</span><span class="bp-n ph">Choose from all banks and wallets</span>`}${I('chevR','sm')}</button></div>
 <label class="field"><span>Account title</span><input name="n" maxlength="40" placeholder="Name on the account" value="${esc(S.settings.userName||'')}"></label>
 <label class="field"><span id="pa-al">${esc(h[0])}</span><input name="a" maxlength="40" placeholder="${esc(h[1])}" dir="ltr" autocomplete="off" inputmode="${sel&&(sel.k==='wallet'||sel.k==='raast')?'numeric':'text'}"><small class="pa-hint">${esc(h[2])}</small></label>
 <div id="pa-err"></div><button class="btn primary block">${I('plus','sm')}Add account</button></form>
 <label class="set-row pa-show"><div><div class="t">Show on hisaab links</div><div class="s">Only on loans where someone has to pay you.</div></div><input type="checkbox" id="pa-on" ${S.settings.payShow!==false?'checked':''}></label>`;};
 const el=Sheet.open('My payment details','<div id="pa"></div>'),box=el.querySelector('#pa');
 const wire=(keep)=>{const f0=box.querySelector('#paf'),old=keep&&f0?{n:f0.n.value,a:f0.a.value}:null;box.innerHTML=draw();const f=box.querySelector('#paf');if(old){f.n.value=old.n;f.a.value=old.a;}
  box.querySelector('#pa-b').addEventListener('click',async()=>{const r=await pickBank(sel);if(r){sel=r;wire(true);setTimeout(()=>{const a=box.querySelector('#paf [name=a]');if(a)a.focus();},250);}});
  f.addEventListener('submit',e=>{e.preventDefault();const a=f.a.value.trim(),n=f.n.value.trim(),err=box.querySelector('#pa-err'),bad=m=>{err.innerHTML=`<div class="errors">${m}</div>`;};
   if(!sel){bad('Choose a bank or wallet first');return;}const clean=a.replace(/[\s-]+/g,'').toUpperCase();
   if(!clean){bad('Enter the '+ACC_HELP[sel.k][0].toLowerCase());return;}
   if((sel.k==='wallet'||sel.k==='raast')&&!/^(\+?92|0)?3\d{9}$/.test(clean)&&!(sel.k==='wallet'&&/^\d{8,20}$/.test(clean))){bad('Enter an 11-digit mobile number, like 03001234567');return;}
   if(sel.k==='bank'){if(/^PK/.test(clean)){if(!/^PK\d{2}[A-Z]{4}[A-Z0-9]{16}$/.test(clean)){bad('This IBAN is not complete. It has 24 characters, like PK36SCBL0000001123456702');return;}}else if(!/^\d{6,20}$/.test(clean)){bad('Enter the IBAN (starts with PK) or the account number in digits');return;}}
   if(clean.length<5){bad('Enter the full number or ID');return;}
   if(payAccs().some(x=>x.a.replace(/[\s-]+/g,'').toUpperCase()===clean)){bad('This account is already added');return;}
   const shown=/^PK/.test(clean)?clean.replace(/(.{4})/g,'$1 ').trim():a;
   if(commit(s=>{s.settings.payAcc=(s.settings.payAcc||[]).concat([{id:U.uid('pa'),t:sel.k,b:sel.b,n:n.slice(0,40),a:shown.slice(0,40)}]);audit('update','settings','','Added payment account '+sel.b);})){toast(`${sel.b} added. Your links update in a moment.`,'success');sel=null;wire();}});
  box.querySelectorAll('[data-pdel]').forEach(b=>b.addEventListener('click',async()=>{const x=payAccs().find(y=>y.id===b.dataset.pdel);const r=await confirmBox({title:`Remove ${esc(x?accName(x):'this account')}?`,body:'It will no longer show on your hisaab links.',ok:'Remove',danger:true});if(!r)return;
   if(commit(s=>{s.settings.payAcc=(s.settings.payAcc||[]).filter(y=>y.id!==b.dataset.pdel);audit('update','settings','','Removed a payment account');}))wire(true);}));
  box.querySelector('#pa-on').addEventListener('change',e=>{commit(s=>{s.settings.payShow=e.target.checked;});toast(e.target.checked?'Shown on hisaab links':'Hidden from hisaab links','success');});};
 wire();}

/* ---------------- "I have paid" from the link ---------------- */
const fmtMethod=m=>m||'Other';
/* a picture held as text turned back into a file (fetch() of data: links is blocked by the page rules) */
const dataFile=(url,name)=>{const [h,b]=String(url).split(','),mime=(h.match(/data:([^;]+)/)||[0,'image/jpeg'])[1];return new File([b64Blob(b,mime)],name,{type:mime});};
function payDecision(l,mid){const M=(CHAT[l.id]&&CHAT[l.id].msgs)||[];const r=M.find(x=>x.from==='owner'&&x.ref===mid&&(x.kind==='payok'||x.kind==='payno'));return r?r.kind:'';}
function pendingPays(l){if(!l||!l.share)return [];const M=(CHAT[l.id]&&CHAT[l.id].msgs)||[];return M.filter(m=>m.from==='guest'&&m.kind==='pay'&&!payDecision(l,m.id));}
function payBubble(m){const l=(Sheet.stack.length&&getLoan(LD.id))||null;
 if(m.kind==='payok'||m.kind==='payno')return `<div class="mc mine ${m.kind}"><div class="mc-t" dir="auto">${m.kind==='payok'?'✓ ':''}${esc(m.text)}</div><div class="mc-at">${esc(U.fmtDT(m.at))}</div></div>`;
 if(m.kind!=='pay')return '';const lo=loans().find(x=>x.share&&CHAT[x.id]&&CHAT[x.id].msgs.some(y=>y.id===m.id))||l,st=lo?payDecision(lo,m.id):'';
 return `<div class="mc theirs paycard"><div class="pc-h">${I('cash','sm')}<span>Says they paid</span></div><div class="pc-a">${money(m.amt)}</div><div class="pc-s">${esc(fmtMethod(m.method))} · ${esc(U.fmtShort(m.pdate||m.at.slice(0,10)))}</div>${m.img?`<img class="mc-img" src="${esc(m.img)}" alt="Payment screenshot" data-mcimg>`:''}${m.text?`<div class="mc-t" dir="auto">${esc(m.text)}</div>`:''}
  ${st?`<div class="pc-st ${st}">${st==='payok'?'Confirmed and added':'Marked as not received'}</div>`:lo?`<button class="btn sm primary pc-go" data-act="pay-review" data-id="${esc(lo.id)}" data-m="${esc(m.id)}">Check payment</button>`:''}<div class="mc-at">${esc(U.fmtDT(m.at))}</div></div>`;}
async function openPayReview(lid,mid){const l=getLoan(lid);if(!l||!l.share)return;const tok=l.share.tok;let m=MC[tok]&&MC[tok][mid];
 if(!m)try{await busy('Loading the payment…',()=>msgSync(tok));m=MC[tok]&&MC[tok][mid];}catch(e){toast(e.message,'error');return;}
 if(!m){toast('This payment message was not found','error');return;}const done=payDecision(l,mid),who=counterparty(l);
 const el=Sheet.open('Check payment',`<div class="pyr-top"><span>${esc(who)} says they paid</span><b>${money(m.amt)}</b><small>${esc(fmtMethod(m.method))} · ${esc(U.fmtDate(m.pdate||m.at.slice(0,10)))} · sent ${esc(U.fmtDT(m.at))}</small></div>
 ${m.img?`<img class="pr-img" src="${esc(m.img)}" alt="Payment screenshot" data-prz>`:`<div class="note">${I('info')}<div>No screenshot was sent with this payment.</div></div>`}${m.text?`<div class="pr-note" dir="auto">“${esc(m.text)}”</div>`:''}
 ${done?`<div class="slip-ok">${I('check','sm')}${done==='payok'?'Already confirmed and added.':'Already marked as not received.'}</div><div class="sheet-actions"><button class="btn primary" data-act="sheet-close">Done</button></div>`:
 `<p class="hint">First check your ${esc(fmtMethod(m.method))} or bank app that the money has arrived.</p><div class="sheet-actions"><button class="btn secondary" id="pr-no">Not received</button><button class="btn primary" id="pr-ok">${I('check','sm')}Received, add it</button></div>`}`);
 const z=el.querySelector('[data-prz]');if(z)z.addEventListener('click',()=>openViewer(null,z.src));if(done)return;
 el.querySelector('#pr-ok').addEventListener('click',e=>btnBusy(e.currentTarget,'Preparing…',async()=>{let rid=null;
  if(m.img)try{rid=await Files.add(dataFile(m.img,'payment.jpg'));}catch(er){}
  Sheet.closeAll();const t=U.today(),meth=METHODS.includes(m.method)?m.method:m.method==='Raast'?'Bank transfer':'Other';
  openTx({type:'receive',loanId:l.id,amount:String(m.amt/100),date:m.pdate&&m.pdate<=t?m.pdate:t,method:meth,note:`Paid via hisaab link${m.text?': '+m.text.slice(0,120):''}`,receipts:rid?[rid]:[],payMsg:{lid:l.id,tok,id:m.id,amt:m.amt}});
  toast('Check the details and save. They will be told it is confirmed.','info');}));
 el.querySelector('#pr-no').addEventListener('click',async()=>{const why=await askText('Not received',`This note is sent to ${who} on the link.`,'text');if(why==null)return;
  const ok=await busy('Sending…',()=>payDecide({lid:l.id,tok,id:m.id,amt:m.amt},false,why.trim()));if(ok){Sheet.closeAll();render();}});}
async function payDecide(pm,ok,why){const m={id:newMsgId(),from:'owner',at:new Date().toISOString(),kind:ok?'payok':'payno',ref:pm.id,amt:pm.amt,
  text:ok?`Payment of ${fmtMoney(pm.amt)} received and added to the hisaab. Thank you.`:`Payment of ${fmtMoney(pm.amt)} has not been received yet${why?': '+why:''}.`};
 try{await msgPost(pm.tok,m);(MC[pm.tok]=MC[pm.tok]||{})[m.id]=m;const c=CHAT[pm.lid]||(CHAT[pm.lid]={msgs:[]});c.msgs.push({id:m.id,from:'owner',at:m.at,kind:m.kind,ref:m.ref,amt:m.amt});
  toast(ok?'Confirmed. They can see it on the link.':'Sent. They can see your note on the link.','success');return true;}catch(e){toast(e.message+'. The answer was not sent.','error');return false;}}
document.addEventListener('DOMContentLoaded',()=>{const _ts=txSave;txSave=function(){const pm=TX&&TX.payMsg,n=S.transactions.length,r=_ts.apply(this,arguments);if(pm&&S.transactions.length>n)payDecide(pm,true);return r;};});
/* show waiting payments everywhere a reply shows */
loanExtras=(function(orig){return function(l){const P=pendingPays(l);return P.map(m=>`<button class="rem-strip payq" data-act="pay-review" data-id="${esc(l.id)}" data-m="${esc(m.id)}">${I('cash','sm')}<span class="rs-m">${esc(counterparty(l))} says they paid ${money(m.amt)}<small class="rs-seen">${esc(fmtMethod(m.method))} · tap to check and add</small></span>${I('chevR','sm')}</button>`).join('')+orig(l);};})(loanExtras);
reminderItems=(function(orig){return function(){const a=orig(),t=U.today();
 loans().filter(l=>l.share).forEach(l=>pendingPays(l).forEach(m=>a.unshift({key:'pay:'+m.id,kind:'reply',payId:m.id,date:t,days:0,loan:l,title:`${counterparty(l)} says they paid ${fmtMoney(m.amt)}`,text:'Check it and add it to the hisaab',snoozed:false,dismissed:false})));
 recurDue().filter(r=>!r.auto).forEach(r=>a.push({key:`recur:${r.id}:${U.today().slice(0,7)}`,kind:'recur',rid:r.id,date:t,days:0,title:`${r.name}: ${fmtMoney(r.amt)}`,text:`Monthly ${r.type==='income'?'income':'expense'} due on the ${dayLabel(r.day)}`,snoozed:false,dismissed:false}));return a;};})(reminderItems);

/* ---------------- Monthly entries ---------------- */
const recurs=()=>(S.settings.recur||[]).filter(r=>r&&!r.deleted);
const dayLabel=d=>d>=31?'last day':d+(d%10===1&&d!==11?'st':d%10===2&&d!==12?'nd':d%10===3&&d!==13?'rd':'th');
function recurDate(r,mk){mk=mk||U.today().slice(0,7);const last=+U.addDays(U.addMonths(mk+'-01',1),-1).slice(8);return mk+'-'+U.pad(Math.min(r.day>=31?last:r.day,last));}
function recurDue(){const mk=U.today().slice(0,7),t=U.today();if(BOOK&&false)return [];return recurs().filter(r=>r.on!==false&&r.last!==mk&&recurDate(r,mk)<=t&&(!r.from||r.from<=mk));}
function recurTx(r){const mk=U.today().slice(0,7);return {id:U.uid('tx'),type:r.type,category:r.cat,amountPaisa:r.amt,date:recurDate(r,mk),method:ACCT_OF[r.acct]||'Cash',note:r.name,source:'recurring',recurId:r.id,createdAt:new Date().toISOString()};}
function recurAdd(id,quiet){const r=recurs().find(x=>x.id===id),mk=U.today().slice(0,7);if(!r||r.last===mk)return false;
 const ok=commit(s=>{const x=(s.settings.recur||[]).find(y=>y.id===id);if(!x||x.last===mk)return;s.transactions.push(recurTx(x));x.last=mk;audit('create','transaction','',`Monthly entry: ${x.name} ${fmtMoney(x.amt)}`);});
 if(ok&&!quiet){toast(`${r.name} added: ${fmtMoney(r.amt)}`,'success');render();}return ok;}
function recurSkip(id){const mk=U.today().slice(0,7);if(commit(s=>{const x=(s.settings.recur||[]).find(y=>y.id===id);if(x){x.last=mk;x.skipped=mk;}})){toast('Skipped for this month','info');render();}}
const RecurAuto={run(){if(!Session.uid||Sync.firstLoad||Lock.locked)return;const A=recurDue().filter(r=>r.auto);if(!A.length)return;let n=0;A.forEach(r=>{if(recurAdd(r.id,true))n++;});
 if(n){toast(n===1?`${A[0].name} added for this month (${fmtMoney(A[0].amt)})`:`${n} monthly entries added`,'success');render();}}};
document.addEventListener('DOMContentLoaded',()=>{setTimeout(()=>RecurAuto.run(),4000);setInterval(()=>RecurAuto.run(),60000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)setTimeout(()=>RecurAuto.run(),1500);});});
function recurCard(){const D=recurDue().filter(r=>!r.auto);if(!D.length)return '';
 return `<section class="card recur-card">${cardH('Monthly entries ready',`<a class="lnk" href="#/recur">All</a>`)}<div class="list">${D.map(r=>`<div class="li static"><div class="li-ic ${r.type==='income'?'in':'out'}">${I('calendar')}</div><div class="li-main"><div class="li-t">${esc(r.name)}</div><div class="li-s">${money(r.amt)} · ${esc((ACCTS.find(a=>a[0]===r.acct)||[0,'Cash'])[1])} · due ${esc(U.fmtShort(recurDate(r)))}</div></div><div class="li-r rc-btns"><button class="btn sm primary" data-act="recur-add" data-id="${esc(r.id)}">Add</button><button class="btn sm secondary" data-act="recur-skip" data-id="${esc(r.id)}">Skip</button></div></div>`).join('')}</div></section>`;}
replyStrip=(function(orig){return function(){return orig()+recurCard();};})(replyStrip);
function vRecur(){const R=recurs().sort((a,b)=>a.day-b.day),mk=U.today().slice(0,7);
 return moreBack()+head('Monthly entries','Rent, salary, school fees and bills that come every month',`<button class="btn primary" data-act="recur-new">${I('plus')}Add</button>`)+
 `<section class="card">${R.length?`<div class="list">${R.map(r=>{const st=r.last===mk?(r.skipped===mk?'Skipped this month':'Added this month'):recurDate(r,mk)<=U.today()?(r.auto?'Being added':'Waiting for you'):`Next on ${U.fmtShort(recurDate(r,mk))}`;
  return `<button class="li" data-act="recur-edit" data-id="${esc(r.id)}"><div class="li-ic ${r.type==='income'?'in':'out'}">${I(r.type==='income'?'down':'up')}</div><div class="li-main"><div class="li-t">${esc(r.name)}${r.on===false?' <span class="badge">Paused</span>':''}</div><div class="li-s">Every month on the ${dayLabel(r.day)} · ${r.auto?'added by itself':'asks first'} · ${esc(st)}</div></div><div class="li-r"><b class="${r.type==='income'?'pos':''}">${money(r.amt)}</b></div></button>`;}).join('')}</div>`:
  emptyState('calendar','No monthly entries yet','Add rent, salary, school fees or a committee. Each month they are added for you, or you are asked first.',`<button class="btn primary" data-act="recur-new">${I('plus')}Add a monthly entry</button>`)}</section>`;}
function openRecur(id,pre){const r=id?recurs().find(x=>x.id===id):Object.assign({type:'expense',name:'',amt:0,cat:'',acct:'cash',day:1,auto:false,on:true},pre||{});if(!r)return;
 const cats=t=>(t==='income'?S.categories.income:S.categories.expense).filter(c=>!c.deleted&&!c.archived);
 const el=Sheet.open(id?'Edit monthly entry':'New monthly entry',`<form id="rcf" novalidate><div class="seg" role="radiogroup">${[['expense','Money out'],['income','Money in']].map(([v,l])=>`<button type="button" class="${r.type===v?'on':''}" data-t="${v}">${l}</button>`).join('')}</div>
 <label class="field"><span>Name</span><input name="name" maxlength="40" value="${esc(r.name)}" placeholder="e.g. House rent, Salary, School fee"></label>
 <label class="field"><span>Amount (Rs)</span><input name="amt" inputmode="decimal" value="${r.amt?r.amt/100:''}" autocomplete="off"></label>
 <label class="field"><span>Kind</span><select name="cat" id="rc-cat">${opts(cats(r.type).map(c=>[c.id,c.name]),r.cat)}</select></label>
 <label class="field"><span>Account</span><select name="acct">${opts(ACCTS.map(a=>[a[0],a[1]]),r.acct)}</select></label>
 <label class="field"><span>Day of the month</span><select name="day">${opts(Array.from({length:28},(_,i)=>[i+1,dayLabel(i+1)]).concat([[31,'Last day of the month']]),r.day)}</select></label>
 <label class="set-row"><div><div class="t">Add by itself</div><div class="s">Off: you get a reminder and add it with one tap.</div></div><input type="checkbox" name="auto" ${r.auto?'checked':''}></label>
 ${id?`<label class="set-row"><div><div class="t">Active</div><div class="s">Turn off to pause it.</div></div><input type="checkbox" name="on" ${r.on!==false?'checked':''}></label>`:''}<div id="rc-err"></div>
 <div class="sheet-actions">${id?`<button type="button" class="btn danger-ghost" id="rc-del">${I('trash','sm')}Delete</button>`:`<button type="button" class="btn secondary" data-act="sheet-close">Cancel</button>`}<button class="btn primary">Save</button></div></form>`);
 let type=r.type;const f=el.querySelector('#rcf');
 f.querySelectorAll('[data-t]').forEach(b=>b.addEventListener('click',()=>{type=b.dataset.t;f.querySelectorAll('[data-t]').forEach(x=>x.classList.toggle('on',x===b));el.querySelector('#rc-cat').innerHTML=opts(cats(type).map(c=>[c.id,c.name]),'');}));
 f.addEventListener('submit',e=>{e.preventDefault();const name=f.name.value.trim(),a=U.parseAmount(f.amt.value),errs=[];if(!name)errs.push('Write a name');if(!a.ok||a.value<=0)errs.push('Enter the amount');
  if(errs.length){el.querySelector('#rc-err').innerHTML=`<div class="errors">${errs.join('<br>')}</div>`;return;}
  const mk=U.today().slice(0,7),d={type,name:name.slice(0,40),amt:a.value,cat:f.cat.value,acct:f.acct.value,day:+f.day.value,auto:f.auto.checked,on:f.on?f.on.checked:true};
  if(commit(s=>{s.settings.recur=s.settings.recur||[];if(id){const x=s.settings.recur.find(y=>y.id===id);Object.assign(x,d);}else{const x=Object.assign({id:U.uid('rc'),from:mk},d);
   if(pre&&pre.fromTx&&recurDate(x,mk)<=U.today())x.last=mk;s.settings.recur.push(x);}audit(id?'update':'create','settings','',`Monthly entry: ${d.name}`);})){Sheet.close(el);toast(id?'Saved':'Monthly entry added','success');render();setTimeout(()=>RecurAuto.run(),300);}});
 const del=el.querySelector('#rc-del');if(del)del.addEventListener('click',async()=>{const ok=await confirmBox({title:'Delete this monthly entry?',body:'Entries already added stay in History. It will not be added again.',ok:'Delete',danger:true});if(!ok)return;
  if(commit(s=>{const x=(s.settings.recur||[]).find(y=>y.id===id);if(x)x.deleted=true;audit('delete','settings','','Deleted monthly entry '+r.name);})){Sheet.closeAll();toast('Deleted','success');render();}});}
document.addEventListener('DOMContentLoaded',()=>{const _od=openTxDetail;openTxDetail=function(id){const r=_od.apply(this,arguments);const t=S.transactions.find(x=>x.id===id);
 if(t&&!t.voided&&!t.loanId&&(t.type==='expense'||t.type==='income')&&!t.recurId){const top=Sheet.stack[Sheet.stack.length-1],el=top&&top.el,act=el&&el.querySelector('.sheet-actions');
  if(act){act.insertAdjacentHTML('beforebegin',`<button class="btn secondary block rc-from" style="margin-bottom:10px">${I('calendar','sm')}Repeat every month</button>`);
   el.querySelector('.rc-from').addEventListener('click',()=>{const acct=Object.keys(ACCT_OF).find(k=>ACCT_OF[k]===t.method)||'cash';Sheet.close(el);openRecur(null,{type:t.type,name:t.note||catName(t),amt:t.amountPaisa,cat:t.category,acct,day:Math.min(28,+t.date.slice(8)),fromTx:true});});}}return r;};});

/* ---------------- Reading a shop bill from a photo ---------------- */
function parseShopBill(text){const raw=String(text||''),lines=raw.split(/\n/).map(x=>x.trim()).filter(Boolean);
 const nums=x=>(String(x).replace(/(?<=\d)[oO]|[oO](?=\d)/g,'0').match(/\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?/g)||[]).map(v=>Math.round(parseFloat(v.replace(/,/g,''))*100)).filter(v=>v>0&&v<1e10);
 const KEYS=[/grand\s*total/i,/net\s*(total|amount|payable|bill)/i,/(total\s*)?amount\s*(payable|due)|payable\s*amount|total\s*payable/i,/\btotal\b/i,/bill\s*amount|\bamount\b|\brs\b/i];
 const skip=/sub\s*-?\s*total|discount|saving|change|tender|cash\s*received|qty|quantity|items?\b|gst|tax|vat|fbr|pos\s*fee|service/i;let amount=0;
 for(const k of KEYS){for(let i=lines.length-1;i>=0;i--){const ln=lines[i];if(!k.test(ln)||(k!==KEYS[0]&&skip.test(ln)))continue;let n=nums(ln.replace(/\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}/g,''));if(!n.length&&lines[i+1])n=nums(lines[i+1]);const v=n.filter(x=>x<1e9).pop();if(v){amount=v;break;}}if(amount)break;}
 if(!amount){const dec=lines.filter(l=>/\d\.\d{2}\b/.test(l)&&!/\d{9,}/.test(l)).flatMap(nums);if(dec.length)amount=Math.max(...dec);}
 let date='',m;const t=U.today(),M={jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12},mkd=(y,mo,d)=>{y=+y<100?2000+ +y:+y;const s=`${y}-${U.pad(+mo)}-${U.pad(+d)}`;return U.validDate(s)&&s<=t&&U.daysBetween(s,t)<=400?s:'';};
 if((m=raw.match(/\b(20\d{2})[\/.-](\d{1,2})[\/.-](\d{1,2})\b/)))date=mkd(m[1],m[2],m[3]);
 if(!date&&(m=raw.match(/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})\b/)))date=mkd(m[3],m[2],m[1])||mkd(m[3],m[1],m[2]);
 if(!date&&(m=raw.toLowerCase().match(/\b(\d{1,2})[\s-]*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s,-]*(\d{2,4})\b/)))date=mkd(m[3],M[m[2]],m[1]);
 const shopL=lines.slice(0,5).find(l=>(l.match(/[a-z]/gi)||[]).length>=3&&!/invoice|receipt|bill\b|tax|ntn|strn|date|time|tel|ph[:#.\s]|phone|cashier|www|http|pos\b|order|customer|welcome/i.test(l));
 const shop=shopL?shopL.replace(/[^\w\s&'.-]/g,' ').replace(/\s+/g,' ').trim().slice(0,40).toLowerCase().replace(/\b\w/g,c=>c.toUpperCase()):'';
 let cat='';try{const words=raw.toLowerCase().replace(/[^a-z\s]/g,' ').split(/\s+/).filter(w=>w.length>2);cat=askCats(words,'out').ids[0]||'';}catch(e){}
 return {amount,date,shop,cat};}
function billImage(file){return new Promise((res,rej)=>{const fr=new FileReader();fr.onerror=()=>rej(new Error('Could not read the photo'));fr.onload=()=>{const im=new Image();im.onerror=()=>rej(new Error('This file is not a picture'));
 im.onload=()=>{const k=Math.min(1,1800/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement('canvas');c.width=Math.round(im.naturalWidth*k);c.height=Math.round(im.naturalHeight*k);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);res(c.toDataURL('image/jpeg',.85));};im.src=fr.result;};fr.readAsDataURL(file);});}
function ocrText(b64){return new Promise(res=>{if(!(window.AndroidBridge&&AndroidBridge.ocrImage)){res(undefined);return;}let done=false;const fin=v=>{if(done)return;done=true;window.MFOcr=null;res(v);};
 window.MFOcr=t=>fin(t||'');setTimeout(()=>fin(''),30000);try{AndroidBridge.ocrImage(b64);}catch(e){fin('');}});}
function scanBill(){const inp=document.createElement('input');inp.type='file';inp.accept='image/*';inp.style.display='none';document.body.appendChild(inp);Lock.hold=Date.now()+300000;
 inp.addEventListener('change',async()=>{const f=inp.files&&inp.files[0];inp.remove();if(!f)return;const bid=Busy.show('Reading the bill…');
  try{const url=await billImage(f),text=await ocrText(url.split(',')[1]),P=parseShopBill(text||'');let rid=null;
   try{rid=await Files.add(dataFile(url,'bill.jpg'));}catch(e){}
   Busy.hide(bid);const fill={amount:P.amount?String(P.amount/100):'',date:P.date||U.today(),note:P.shop||'',category:P.cat||''};
   if(TX&&TX.type==='expense'&&TX.step===2){Object.keys(fill).forEach(k=>{if(fill[k])TX[k]=fill[k];});TX.receipts=(TX.receipts||[]).concat(rid?[rid]:[]);txRender();}
   else{if(TX)Sheet.close(TX.el);setTimeout(()=>openTx(Object.assign({type:'expense',receipts:rid?[rid]:[]},Object.fromEntries(Object.entries(fill).filter(([,v])=>v)))),TX?260:0);}
   toast(text===undefined?'Reading bills works in the Android app. The photo is attached; type the amount.':P.amount?`Read ${fmtMoney(P.amount)}${P.shop?' at '+P.shop:''} from the bill. Check it and save.`:'Could not read the amount clearly. The photo is attached; please type it.',P.amount?'success':'info');}
  catch(e){Busy.hide(bid);toast(e.message||'Could not read the bill','error');}});inp.click();}
document.addEventListener('DOMContentLoaded',()=>{const _tr=txRender;txRender=function(){_tr.apply(this,arguments);if(!TX||!TX.el)return;const body=Sheet.body(TX.el),steps=body&&body.querySelector('.steps');if(!steps)return;
 if(TX.step===1&&S.settings.trackExpenses)steps.insertAdjacentHTML('afterend',`<button type="button" class="scan-tile" data-act="scan-bill">${I('camera')}<span><b>Scan a shop bill</b><small>Take a photo. The amount, date and shop are filled in for you.</small></span>${I('chevR','sm')}</button>`);
 if(TX.step===2&&TX.type==='expense')steps.insertAdjacentHTML('afterend',`<button type="button" class="scan-mini" data-act="scan-bill">${I('camera','sm')}Fill from a bill photo</button>`);};});
