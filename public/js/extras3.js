'use strict';
/* 2.9: shared khata link, ask the app, cash flow ahead, pay-off plan, unusual spending,
   bills from SMS, categories that learn, separate books, password-locked backups,
   and bank SMS that understand ATM cash and moves between your own accounts. */

/* ---------------- Bank SMS: read more kinds of message ---------------- */
function smsKind(s){const low=s.toLowerCase();
 if(/\b(atm|cash withdrawal|withdrawn from atm|cash wd)\b/.test(low)&&/(withdr|debit|deduct|cash)/.test(low))return 'atm';
 if(/(bill|due date|last date|payable|amount due)/.test(low)&&!/(paid|successful|debited|deducted|thank you for (your )?payment|has been received)/.test(low))return 'bill';
 if(/\b(own account|self transfer|to self|between your accounts|your own)\b/.test(low))return 'own';return '';}
const _parseBank=parseBankSms;
parseBankSms=function(raw){const p=_parseBank(raw);if(!p)return p;const s=p.text;
 if(!p.amount){const m=s.match(/(?:rs|pkr|amt|amount)\.?\s*[:=]?\s*([\d,]+(?:\.\d{1,2})?)/i)||s.match(/([\d,]{3,}(?:\.\d{1,2})?)\s*(?:rs|pkr)\b/i);if(m)p.amount=Math.round(parseFloat(m[1].replace(/,/g,''))*100);}
 if(/\b(debited|deducted|transferred|sent|paid|withdrawn)\b[^.]{0,25}\bfrom your\b|\bfrom your (a\/c|account|acc)\b[^.]{0,40}\b(to|via)\b/i.test(s)&&!/\bcredited (to|in|into) your\b/i.test(s))p.dir='out';else if(/\b(credited|deposited|received)\b[^.]{0,30}\b(to|in|into) your\b|\byour (a\/c|account)[^.]{0,30}\b(has been )?credited\b/i.test(s))p.dir='in';
 if(!p.dir){if(/\b(ibft|raast|funds? transfer|transfer(?:red)?)\b[^.]{0,40}\bto\b/i.test(s)||/\b(atm|pos|purchase|payment|charged)\b/i.test(s))p.dir='out';else if(/\bfrom\b/i.test(s)||/\b(refund|reversed|reversal)\b/i.test(s))p.dir='in';else if(/\bto\b/i.test(s))p.dir='out';}
 p.kind=smsKind(s);if(p.kind==='atm')p.dir='out';return p;};
/* a bill SMS: who, how much, when */
const BILL_CO=['LESCO','IESCO','FESCO','GEPCO','MEPCO','PESCO','HESCO','SEPCO','QESCO','TESCO','K-Electric','SNGPL','SSGC','PTCL','Nayatel','StormFiber','Wateen','Jazz','Zong','Telenor','Ufone','WASA','Fiberlink','Transworld','Cybernet'];
function parseBill(raw){const s=String(raw||'').replace(/\s+/g,' ');if(smsKind(s)!=='bill')return null;const co=BILL_CO.find(c=>new RegExp('\\b'+c.replace('-','-?')+'\\b','i').test(s))||'Bill';
 const am=s.match(/(?:rs|pkr|amount(?: due| payable)?)\.?\s*[:=]?\s*([\d,]+(?:\.\d{1,2})?)/i);if(!am)return null;const amt=Math.round(parseFloat(am[1].replace(/,/g,''))*100);if(!amt)return null;
 let due='';const dm=s.match(/(?:due(?: date)?|last date|pay by|before)\s*(?:is|on|:)?\s*(\d{1,2})[-\/ ](\d{1,2}|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[-\/ ,]*(\d{2,4})?/i);
 if(dm){const M=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'],mo=isNaN(dm[2])?M.indexOf(dm[2].slice(0,3).toLowerCase())+1:+dm[2];let y=dm[3]?+dm[3]:+U.today().slice(0,4);if(y<100)y+=2000;const d=`${y}-${U.pad(mo)}-${U.pad(+dm[1])}`;if(U.validDate(d))due=d;}
 return {co,amt,due:due||U.addDays(U.today(),10),text:s};}
const bills=()=>(S.settings.bills||[]).filter(b=>!b.deleted);
function addBill(b){const mk=b.due.slice(0,7);if(bills().some(x=>x.co===b.co&&x.due.slice(0,7)===mk&&x.amt===b.amt))return false;S.settings.bills=(S.settings.bills||[]).concat([{id:U.uid('bl'),co:b.co,amt:b.amt,due:b.due,paid:'',at:new Date().toISOString()}]).slice(-60);return true;}
/* turn a money-out and a money-in of the same amount, close in time, into one move between accounts */
function pairMoves(s){const auto=s.transactions.filter(t=>!t.voided&&t.source==='sms-auto'&&(t.type==='income'||t.type==='expense')&&!t.paired);let n=0;
 auto.filter(t=>t.type==='expense').forEach(o=>{const at=Date.parse(o.smsAt||o.createdAt);const i=auto.find(x=>x.type==='income'&&!x.paired&&!x.voided&&x.amountPaisa===o.amountPaisa&&x.id!==o.id&&Math.abs(Date.parse(x.smsAt||x.createdAt)-at)<3*3600e3&&(x.smsBank!==o.smsBank||acctOf(x.method)!==acctOf(o.method)));
  if(!i)return;const now=new Date().toISOString(),id=U.uid('tx');[o,i].forEach(x=>{x.voided=true;x.voidedAt=now;x.voidReason='Joined into a move between your accounts';x.paired=id;x.purged=true;});
  s.transactions.push({id,type:'transfer',from:acctOf(o.method),to:acctOf(i.method),amountPaisa:o.amountPaisa,date:o.date,method:'',loanId:null,personId:null,reference:o.reference||i.reference||'',sms:(o.sms||[]).concat(i.sms||[]),note:`${(o.smsBank||'').toUpperCase()||acctName(acctOf(o.method))} to ${(i.smsBank||'').toUpperCase()||acctName(acctOf(i.method))} (from SMS)`,source:'sms-auto',createdAt:now});audit('create','transaction',id,`Bank SMS: ${fmtMoney(o.amountPaisa)} moved between your accounts`);n++;});return n;}
/* the same payment can arrive twice: as an SMS and as a bank-app alert. Keep one. */
function sameAlert(s,p,m){const at=m.at||Date.now(),via=m.via==='app'?'app':'sms',dir=p.kind==='atm'?'out':p.dir;
 return s.transactions.some(t=>!t.voided||t.paired?t.source==='sms-auto'&&t.amountPaisa===p.amount&&(t.smsVia||'sms')!==via&&(t.smsDir||(t.type==='income'?'in':'out'))===dir&&Math.abs(Date.parse(t.smsAt||t.createdAt)-at)<10*60e3:false);}
BankSms.pull=function(){if(!(window.AndroidBridge&&AndroidBridge.takeBankSms)||!Session.uid||Sync.firstLoad||BOOK||Lock.locked)return;const on=S.settings.smsRead===true;if(!on)return;
 const key='mf.smsscan.'+Session.uid;let since=0;try{since=+localStorage.getItem(key)||0;}catch(e){}if(!since)since=Date.now()-3*864e5;
 let list=[];try{list=JSON.parse(AndroidBridge.takeBankSms(since)||'[]');}catch(e){}try{localStorage.setItem(key,String(Date.now()));}catch(e){}
 if(!list.length)return;const fresh=[],billsFound=[];list.forEach(m=>{const b=parseBill(m.body);if(b)billsFound.push(b);else fresh.push(m);});
 if(billsFound.length&&commit(s=>{let n=0;billsFound.forEach(b=>{if(addBill(b))n++;});if(n)audit('create','bill','',`${n} bill${n>1?'s':''} read from SMS`);}))toast(`${billsFound.length} bill${billsFound.length>1?'s':''} found in SMS. See Bills.`,'info');
 if(!fresh.length)return;
 if(S.settings.smsAuto===false){openSmsEntry(fresh[fresh.length-1].body);if(fresh.length>1)toast(`${fresh.length-1} more bank SMS are waiting.`,'info');return;}
 const made=[],now=new Date().toISOString();let moved=0;
 commit(s=>{fresh.forEach(m=>{const p=parseBankSms(m.body);if(!p||!p.amount||!p.dir)return;const k=this.key(m.body);
   if(s.transactions.some(t=>t.smsKey===k||(!t.voided&&p.ref&&t.reference===p.ref&&t.amountPaisa===p.amount)))return;
   if(sameAlert(s,p,m))return;
   const d=new Date(m.at||Date.now()),date=U.fromDate(d)<=U.today()?U.fromDate(d):U.today(),id=U.uid('tx'),acct=p.acct,base={id,amountPaisa:p.amount,date,reference:p.ref,source:'sms-auto',smsKey:k,smsBank:String(m.from||p.bank||'').toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,20),smsAt:d.toISOString(),smsVia:m.via==='app'?'app':'sms',smsDir:p.kind==='atm'?'out':p.dir,sms:[{f:String(m.from||'').slice(0,40),v:m.via==='app'?'app':'sms',t:String(m.body||'').slice(0,1500),a:d.toISOString()}],createdAt:now};
   if(typeof smsAuto9==='function'&&smsAuto9(s,p,m,base,made))return;
   if(p.kind==='atm'){s.transactions.push(Object.assign(base,{type:'transfer',from:acct,to:'cash',method:'',loanId:null,personId:null,note:'ATM cash'+(p.bank?' ('+p.bank.toUpperCase()+')':'')}));audit('create','transaction',id,`Bank SMS: ATM cash ${fmtMoney(p.amount)}`);made.push(base);return;}
   const cat=this.catFor(p.dir,m.body),t=Object.assign(base,{type:p.dir==='in'?'income':'expense',category:cat,method:ACCT_OF[acct],note:p.party?(p.dir==='in'?'From ':'To ')+p.party:(p.bank?p.bank.toUpperCase()+' SMS':'Bank SMS')});
   s.transactions.push(t);audit('create','transaction',id,`Bank SMS: ${p.dir==='in'?'money in':'money out'} ${fmtMoney(p.amount)}`);made.push(t);});moved=pairMoves(s);});
 try{if(typeof auto9After==='function')auto9After(fresh);if(typeof auto9Sheet==='function')setTimeout(auto9Sheet,700);}catch(e){console.error(e);}
 if(made.length){render();toast(`${made.length} bank SMS added${moved?`, ${moved} matched as a move between your accounts`:''}. Check them in History.`,'success');budgetAfter(made.filter(t=>t.type==='expense'));made.forEach(t=>{if(t.type==='expense')checkOdd(t);});}};
/* categories learned from your corrections come first */
const _catFor=BankSms.catFor.bind(BankSms);
BankSms.catFor=function(dir,text){const r=learnedCat(dir,text);return r||_catFor(dir,text);};

/* ---------------- 7. Categories that learn ---------------- */
const STOPW=new Set('FROM TO THE AT FOR IN ON OF YOUR YOU HAS HAVE BEEN AND PKR RS AMT AMOUNT A/C AC ACCOUNT DEBITED CREDITED PURCHASE POS PAYMENT PAID SENT RECEIVED VIA REF NO TID TRX TXN ID DEAR CUSTOMER BANK CARD ENDING WITH IS ON BY YOUR SMS'.split(' '));
function merchantKey(text){const w=String(text||'').toUpperCase().replace(/[^A-Z\s&-]/g,' ').split(/\s+/).filter(x=>x.length>2&&!STOPW.has(x));return w.slice(0,2).join(' ');}
function learnedCat(dir,text){const R=S.settings.catRules||{},up=String(text||'').toUpperCase(),list=dir==='in'?S.categories.income:S.categories.expense;
 for(const k of Object.keys(R).sort((a,b)=>b.length-a.length))if(k&&up.includes(k)&&list.some(c=>c.id===R[k]))return R[k];return '';}
function learnFrom(t,newCat){const k=merchantKey(t.note||'');if(!k||k.length<3)return '';S.settings.catRules=Object.assign({},S.settings.catRules||{},{[k]:newCat});return k;}

/* ---------------- 5. Unusual spending and doubles ---------------- */
const ODD_KEY=()=>'mf.odd.'+Session.uid+(BOOK?'.'+BOOK:'');
function oddList(){try{return JSON.parse(localStorage.getItem(ODD_KEY())||'[]').filter(o=>Date.now()-o.at<7*864e5&&S.transactions.some(t=>t.id===o.tx&&!t.voided));}catch(e){return [];}}
function oddAdd(o){const l=oddList().filter(x=>x.key!==o.key);l.push(o);try{localStorage.setItem(ODD_KEY(),JSON.stringify(l.slice(-20)));}catch(e){}}
function checkOdd(t){if(!t||t.type!=='expense'||!t.amountPaisa)return;const cut=U.addDays(U.today(),-90),same=liveT().filter(x=>x.type==='expense'&&x.category===t.category&&x.id!==t.id&&x.date>=cut).map(x=>x.amountPaisa).sort((a,b)=>a-b);
 const dup=liveT().find(x=>x.id!==t.id&&x.type==='expense'&&x.amountPaisa===t.amountPaisa&&x.date===t.date&&Math.abs(Date.parse(x.createdAt||0)-Date.parse(t.createdAt||0))<20*60e3);
 if(dup){oddAdd({key:'dup:'+t.id,tx:t.id,at:Date.now(),title:`${fmtMoney(t.amountPaisa)} added twice?`,text:`Two expenses of the same amount on ${U.fmtShort(t.date)}. Delete one if it is a double.`});toast(`${fmtMoney(t.amountPaisa)} looks like it was added twice. Check the bell.`,'info');return;}
 if(same.length>=3){const med=same[Math.floor(same.length/2)];if(t.amountPaisa>=Math.max(200000,med*3)){const n=catName(t);oddAdd({key:'big:'+t.id,tx:t.id,at:Date.now(),title:`Big ${n} expense: ${fmtMoney(t.amountPaisa)}`,text:`Usually about ${fmtMoney(med)}. Check it is right.`});toast(`${fmtMoney(t.amountPaisa)} on ${n} is much more than usual (${fmtMoney(med)}).`,'info');}}}

/* ---------------- 6. Bills ---------------- */
function vBills(){const B=bills().sort((a,b)=>(!!a.paid-!!b.paid)||(a.due<b.due?-1:1)),t=U.today();
 const row=b=>{const d=U.daysBetween(t,b.due),st=b.paid?'paid':d<0?'late':d<=3?'soon':'';return `<div class="li static bill ${st}"><div class="li-ic ${b.paid?'in':d<0?'out':'br'}">${I(b.paid?'check':'receipt')}</div><div class="li-main"><div class="li-t">${esc(b.co)} · ${money(b.amt)}</div><div class="li-s">${b.paid?'Paid '+esc(U.fmtShort(b.paid)):d<0?`Late by ${-d} day${d<-1?'s':''}`:d===0?'Due today':`Due ${esc(U.fmtShort(b.due))}, in ${d} day${d>1?'s':''}`}</div></div><div class="bin-a">${b.paid?'':`<button class="btn sm primary" data-act="bill-pay" data-id="${esc(b.id)}">Pay</button>`}<button class="icon-btn" data-act="bill-del" data-id="${esc(b.id)}" aria-label="Remove bill">${I('x')}</button></div></div>`;};
 return moreBack()+head('Bills','Read from SMS, or add them yourself',`<button class="btn primary" data-act="bill-add">${I('plus','sm')}Add bill</button>`)+`<section class="card">${B.length?`<div class="list">${B.map(row).join('')}</div>`:emptyState('receipt','No bills yet','Turn on Read bank SMS in Settings and bills from LESCO, SNGPL, PTCL and others are picked up with their due date. You can also add one yourself.','')}</section>`;}
function openBill(){const el=Sheet.open('Add bill',`<div id="ba-err"></div><form id="baf" novalidate><label class="field"><span>Company</span><input name="co" list="ba-co" maxlength="40" placeholder="e.g. LESCO"><datalist id="ba-co">${BILL_CO.map(c=>`<option value="${c}">`).join('')}</datalist></label>${amountField('amt','Amount','',true)}<label class="field"><span>Due date</span><input type="date" name="due" value="${U.addDays(U.today(),7)}"></label></form><div class="sheet-actions"><button class="btn secondary" data-act="sheet-close">Cancel</button><button class="btn primary" id="ba-go">Add bill</button></div>`);
 el.querySelector('#ba-go').addEventListener('click',()=>{const f=el.querySelector('#baf'),a=U.parseAmount(f.amt.value),co=f.co.value.trim();if(!co||!a.ok||!a.value||!U.validDate(f.due.value)){el.querySelector('#ba-err').innerHTML='<div class="errors">Write the company, amount and due date</div>';return;}
  if(commit(s=>{addBill({co,amt:a.value,due:f.due.value});audit('create','bill','',`Bill ${co} ${fmtMoney(a.value)} due ${f.due.value}`);})){Sheet.close(el);render();}});}
function payBill(id){const b=bills().find(x=>x.id===id);if(!b)return;let acct=S.settings.bcAcct||'bank';const cat=(S.categories.expense.find(c=>c.id==='utilities')||S.categories.expense[0]).id;
 const el=Sheet.open('Pay '+b.co,`<form id="bpf" novalidate>${amountField('amt','Amount',U.amtStr(b.amt),true)}<div class="field"><span>Paid from</span><div class="chips wrap">${ACCTS.map(([k,l])=>`<button type="button" class="chip ${k===acct?'on':''}" data-ac="${k}">${l}</button>`).join('')}</div></div></form><p class="hint">Saved as an expense under ${esc((S.categories.expense.find(c=>c.id===cat)||{}).name||'Bills')}.</p><div class="sheet-actions"><button class="btn secondary" data-act="sheet-close">Cancel</button><button class="btn primary" id="bp-go">Mark paid</button></div>`);
 el.querySelectorAll('[data-ac]').forEach(x=>x.addEventListener('click',()=>{acct=x.dataset.ac;el.querySelectorAll('[data-ac]').forEach(y=>y.classList.toggle('on',y===x));}));
 el.querySelector('#bp-go').addEventListener('click',()=>{const a=U.parseAmount(el.querySelector('#bpf').amt.value);if(!a.ok||!a.value)return;const tid=U.uid('tx'),now=new Date().toISOString();
  if(commit(s=>{s.transactions.push({id:tid,type:'expense',category:cat,amountPaisa:a.value,date:U.today(),method:ACCT_OF[acct],reference:'',note:b.co+' bill',createdAt:now});s.settings.bills=s.settings.bills.map(x=>x.id===id?Object.assign({},x,{paid:U.today(),tx:tid}):x);audit('create','bill',id,`Paid ${b.co} bill ${fmtMoney(a.value)}`);})){Sheet.close(el);render();}});}
function billAlerts(){const t=U.today();return bills().filter(b=>!b.paid&&U.daysBetween(t,b.due)<=3);}

/* ---------------- 8. Separate books ---------------- */
const bookList=()=>{let L=[];try{L=JSON.parse(localStorage.getItem('mf.books.'+Session.uid)||'[]');}catch(e){}const m=(!BOOK&&S.settings.books)||null;if(m){L=m;try{localStorage.setItem('mf.books.'+Session.uid,JSON.stringify(m));}catch(e){}}return L.filter(b=>!b.deleted);};
const bookName=()=>BOOK?((bookList().find(b=>b.id===BOOK)||{}).name||'Book'):'Personal';
async function switchBook(id){if(id===BOOK||!Session.uid)return;const uid=Session.uid,base=LEGACY_KEY+'.u.'+uid,main=(()=>{try{return JSON.parse(localStorage.getItem(base)||'null');}catch(e){return null;}})();
 await Sync.now().catch(()=>{});Sync.stop();BOOK=id||'';try{localStorage.setItem('mf.book.'+uid,BOOK);}catch(e){}STORAGE_KEY=base+(BOOK?'.b.'+BOOK:'');S=Store.load();
 if(BOOK&&main&&main.settings){const keepLocal=Object.keys(main.settings).filter(k=>!SYNCED_SETTINGS.includes(k));keepLocal.forEach(k=>{S.settings[k]=main.settings[k];});S.settings.smsRead=false;if(!S.settings.userName)S.settings.userName=main.settings.userName||'';Store.save(S);}
 VER++;Sync.start(uid);Sheet.closeAll();location.hash='#/overview';render();toast('Opened '+bookName(),'success');}
/* ---------------- 11. Password-locked backups ---------------- */
const BKPW=()=>{try{return localStorage.getItem('mf.bkpw.'+Session.uid)||'';}catch(e){return '';}};
const b64=u=>{let s='';const b=new Uint8Array(u);for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode.apply(null,b.subarray(i,i+8192));return btoa(s);},unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function bkKey(pw,salt){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:250000,hash:'SHA-256'},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);}
async function bkLock(json,pw){const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),k=await bkKey(pw,salt),ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},k,new TextEncoder().encode(json));
 return JSON.stringify({app:'mehar-finance',locked:1,enc:'AES-GCM',kdf:'PBKDF2-SHA256',iter:250000,salt:b64(salt),iv:b64(iv),data:b64(ct),exportedAt:new Date().toISOString()});}
async function bkUnlock(obj,pw){const k=await bkKey(pw,unb64(obj.salt));const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(obj.iv)},k,unb64(obj.data));return new TextDecoder().decode(pt);}
async function backupText(){const o=backupObject();o.files=await Files.bundle();const j=JSON.stringify(o);const pw=BKPW();return pw?await bkLock(j,pw):j;}
document.addEventListener('DOMContentLoaded',()=>{
exportBackup=async function(){const t=await backupText();download(`mehar-finance-backup-${U.today()}${BKPW()?'-locked':''}.json`,t,'application/json');markBackup();toast(BKPW()?'Locked backup saved. You need the password to open it.':'Backup downloaded — keep it somewhere safe','success');};
AutoBk.run=async function(){if(this.busy||!(window.AndroidBridge&&AndroidBridge.saveBase64File)||!Session.uid||Sync.firstLoad||S.settings.autoBackup===false||!S.transactions.length)return;let last=0;try{last=+localStorage.getItem(this.key())||0;}catch(e){}if(Date.now()-last<7*864e5)return;this.busy=true;
 try{const t=await backupText(),b=btoa(unescape(encodeURIComponent(t)));AndroidBridge.saveBase64File(`mehar-finance-auto-backup-${U.today()}${BKPW()?'-locked':''}.json`,'application/json',b);try{localStorage.setItem(this.key(),String(Date.now()));}catch(e){}commit(s=>{s.settings.lastBackup=new Date().toISOString();audit('backup','app','','Weekly automatic backup saved to the phone');});}catch(e){console.error(e);}this.busy=false;};
});
function askText(title,label,type){return new Promise(res=>{let done=false;const fin=v=>{if(!done){done=true;res(v);}};const el=Sheet.open(title,`<label class="field"><span>${esc(label)}</span><input type="${type||'password'}" id="at-v" autocomplete="off"></label><div class="sheet-actions"><button class="btn secondary" data-act="sheet-close">Cancel</button><button class="btn primary" id="at-go">OK</button></div>`,{onClose:()=>fin(null)});
 const go=()=>{fin(el.querySelector('#at-v').value);Sheet.close(el);};el.querySelector('#at-go').addEventListener('click',go);el.querySelector('#at-v').addEventListener('keydown',e=>{if(e.key==='Enter')go();});setTimeout(()=>{const i=el.querySelector('#at-v');if(i)i.focus();},200);});}
document.addEventListener('DOMContentLoaded',()=>{const _restore=handleRestoreFile;
handleRestoreFile=function(file){if(!file)return;const fr=new FileReader();fr.onload=async()=>{let o=null;try{o=JSON.parse(fr.result);}catch(e){}if(!o||!o.locked){_restore(file);return;}
 const pw=await askText('Locked backup','Password for this backup');if(pw==null)return;let txt;try{txt=await bkUnlock(o,pw);}catch(e){toast('Wrong password, or the file is damaged','error');return;}_restore(new File([txt],file.name,{type:'application/json'}));};fr.readAsText(file);};});
function openBkPw(){const has=!!BKPW();const el=Sheet.open('Backup password',`<p class="lead">Backup files saved from this phone are locked with this password. Without it, nobody can open them, including you. Write it down somewhere safe.</p><div id="bw-err"></div><label class="field"><span>New password</span><input type="password" id="bw-1" minlength="6" autocomplete="new-password"></label><label class="field"><span>Type it again</span><input type="password" id="bw-2" autocomplete="new-password"></label>${has?`<button class="btn danger-ghost block" id="bw-off">Stop locking backups</button>`:''}<div class="sheet-actions"><button class="btn secondary" data-act="sheet-close">Cancel</button><button class="btn primary" id="bw-go">Save password</button></div>`);
 el.querySelector('#bw-go').addEventListener('click',()=>{const a=el.querySelector('#bw-1').value,b=el.querySelector('#bw-2').value;if(a.length<6){el.querySelector('#bw-err').innerHTML='<div class="errors">Use at least 6 characters</div>';return;}if(a!==b){el.querySelector('#bw-err').innerHTML='<div class="errors">The two passwords are different</div>';return;}try{localStorage.setItem('mf.bkpw.'+Session.uid,a);}catch(e){}commit(s=>audit('update','backup','','Backup password set on this phone'));Sheet.close(el);toast('Backups will be locked','success');render();});
 const off=el.querySelector('#bw-off');if(off)off.addEventListener('click',()=>{try{localStorage.removeItem('mf.bkpw.'+Session.uid);}catch(e){}commit(s=>audit('update','backup','','Backup password removed on this phone'));Sheet.close(el);render();});}

/* ---------------- 1. Shared khata link ---------------- */
const SHARE_API='https://firestore.googleapis.com/v1/projects/mehar-finance-app/databases/(default)/documents/shares/';
const SHARE_URL=t=>'https://mehar-finance-app.web.app/k.html#'+t;
function shareData(l){const b=info(l).b,rows=S.transactions.filter(t=>t.loanId===l.id&&!t.voided).sort((a,c)=>a.date<c.date?-1:1).map(t=>({d:t.date,t:txLabel(t,l),k:t.type,n:t.note||'',a:t.amountPaisa,s:owedEffect(t)>0?1:-1,i:(t.type==='principal'||t.type==='advance')?t.id:undefined,c:t.peerAck||undefined}));
 return {v:1,owner:S.settings.userName||'Mehar Finance user',who:counterparty(l),dir:l.direction,given:b.original+b.advances,back:b.repaid+b.chargesPaid,charges:b.interest+b.fees,owed:Math.max(0,b.totalOwed),rows,pay:typeof payForShare==='function'?payForShare(l):[],updated:new Date().toISOString()};}
async function shareCall(tok,method,body){const u=MFCloud.user();if(!u)throw new Error('Sign in first');const id=await u.getIdToken(),q=method==='PATCH'?'?updateMask.fieldPaths=owner&updateMask.fieldPaths=data&updateMask.fieldPaths=at':'';
 const r=await fetch(SHARE_API+tok+q,{method,headers:{'Authorization':'Bearer '+id,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});if(!r.ok&&!(method==='DELETE'&&r.status===404))throw new Error('Could not reach the cloud ('+r.status+')');return method==='GET'?r.json():null;}
async function sharePush(l){const d=shareData(l),h=Sync.hash(JSON.stringify(Object.assign({},d,{updated:''})));if(l.share.h===h)return;await shareCall(l.share.tok,'PATCH',{fields:{owner:{stringValue:Session.uid},data:{stringValue:JSON.stringify(d)},at:{timestampValue:new Date().toISOString()}}});commit(s=>{const L=s.loans.find(x=>x.id===l.id);if(L&&L.share)L.share=Object.assign({},L.share,{h});});}
const ShareSync={_t:null,run(){clearTimeout(this._t);this._t=setTimeout(()=>{if(!Session.uid||!navigator.onLine)return;loans().filter(l=>l.share&&l.share.tok).forEach(l=>sharePush(l).catch(e=>console.warn('share',e.message)));},3000);}};
const ACK={};
async function shareAck(l){try{const j=await shareCall(l.share.tok,'GET');const f=j.fields||{};ACK[l.id]={ack:f.ack?f.ack.booleanValue:null,at:f.ackAt?f.ackAt.stringValue:'',note:f.ackNote?f.ackNote.stringValue:''};softRender();}catch(e){}}
function shareStrip(l){if(!l.share)return '';const a=ACK[l.id];if(!a)shareAck(l);const s=!a||a.ack==null?'Shared. Waiting for them to confirm.':a.ack?`${esc(counterparty(l))} confirmed this hisaab, ${esc(U.fmtDT(a.at))}`:`${esc(counterparty(l))} says something is wrong: “${esc(a.note)}”`;
 return `<button class="rem-strip share ${a&&a.ack===true?'ok':a&&a.ack===false?'late':''}" data-act="loan-share" data-id="${esc(l.id)}">${I(a&&a.ack===true?'check':'share','sm')}<span>${s}</span>${I('chevR','sm')}</button>`;}
async function openShare(id){const l=getLoan(id);if(!l)return;const p=l.personId&&getPerson(l.personId);
 if(!l.share){const r=await confirmBox({title:'Share this hisaab?',body:`${esc(counterparty(l))} gets a private link to see this loan’s entries and confirm them. They cannot change anything. You can stop sharing any time.`,ok:'Make link'});if(!r)return;
  const b=crypto.getRandomValues(new Uint8Array(18)),tok=btoa(String.fromCharCode(...b)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  try{commit(s=>{s.loans.find(x=>x.id===id).share={tok,at:new Date().toISOString(),h:''};audit('create','share',id,'Shared hisaab link for '+l.title);});await sharePush(getLoan(id));}catch(e){commit(s=>{delete s.loans.find(x=>x.id===id).share;});toast(e.message+'. Check the internet and try again.','error');return;}}
 const L=getLoan(id),url=SHARE_URL(L.share.tok),msg=`Assalam o Alaikum ${counterparty(L)},\nHamare len-den ka hisaab is link par hai (English aur Urdu dono mein): ${url}\nDekh kar tasdeeq kar dein ke sab theek hai. Shukriya.`;
 const el=Sheet.open('Hisaab link',`<p class="lead">Anyone with this link can see this loan’s hisaab, so send it only to ${esc(counterparty(L))}. It updates by itself when you add entries.</p><div class="link-box"><code>${esc(url)}</code></div><div class="slip-acts"><button class="btn wa" data-s="wa">${I('phone','sm')}WhatsApp</button><button class="btn secondary" data-s="copy">${I('file','sm')}Copy link</button></div><button class="btn danger-ghost block" data-s="stop">${I('x','sm')}Stop sharing</button><div class="sheet-actions"><button class="btn primary" data-act="sheet-close">Done</button></div>`);
 el.querySelectorAll('[data-s]').forEach(b=>b.addEventListener('click',async()=>{const s=b.dataset.s;if(s==='wa')openExt(p&&p.phone?waLink(Contacts.clean(p.phone),msg):'https://wa.me/?text='+encodeURIComponent(msg));else if(s==='copy'){try{await navigator.clipboard.writeText(url);toast('Link copied','success');}catch(e){toast('Could not copy','error');}}
  else{const r=await confirmBox({title:'Stop sharing?',body:'The link stops working straight away.',ok:'Stop sharing',danger:true});if(!r)return;try{await shareCall(L.share.tok,'DELETE');}catch(e){toast(e.message,'error');return;}commit(s=>{delete s.loans.find(x=>x.id===id).share;audit('delete','share',id,'Stopped sharing '+L.title);});delete ACK[id];Sheet.closeAll();render();}}));}

/* ---------------- 3. Cash flow ahead ---------------- */
function forecast(days){days=days||90;const t=U.today(),c=cashNow(),ev=[];const add=(d,a,label,kind)=>{if(d>t&&U.daysBetween(t,d)<=days&&a)ev.push({d,a,label,kind});};
 const sal=liveT().filter(x=>x.type==='income'&&x.category==='salary'&&x.date>=U.addDays(t,-70)).sort((a,b)=>a.date<b.date?1:-1)[0];
 if(sal)for(let k=1;k<=Math.ceil(days/30)+1;k++){const d=U.addMonths(sal.date,k);add(d,sal.amountPaisa,'Salary','in');}
 if(typeof colPeople==='function'){const pm=U.addMonths(t.slice(0,7)+'-01',-1).slice(0,7),got=liveT().filter(x=>x.collect&&x.month===pm);if(got.length){const day=got.map(x=>+x.date.slice(8)).sort((a,b)=>a-b)[Math.floor(got.length/2)],paidNow=colPaid(t.slice(0,7));
  for(let k=0;k<=Math.ceil(days/30);k++){const mk=U.addMonths(t.slice(0,7)+'-01',k).slice(0,7),due=colPeople().filter(p=>k>0||!paidNow[p.id]).reduce((s,p)=>s+p.amount,0);let d=mk+'-'+U.pad(Math.min(day,28));if(k===0&&d<=t)d=U.addDays(t,2);add(d,due,'Collection','in');}}}
 loans().filter(l=>isOpen(l)).forEach(l=>{(info(l).rows||[]).forEach(r=>{if(r.remaining>0)add(r.date<=t?U.addDays(t,1):r.date,l.direction==='lent'?r.remaining:-r.remaining,(l.direction==='lent'?'Kist from ':'Kist to ')+counterparty(l),l.direction==='lent'?'in':'out');});});
 bcList().forEach(cm=>{const s=bcState(cm);s.ms.forEach(m=>{if(!s.paid.includes(m)&&m>=t.slice(0,7))add(m===t.slice(0,7)?U.addDays(t,1):m+'-05',-cm.amount,'Committee '+cm.name,'out');});if(!s.got&&s.turn>=t.slice(0,7))add(s.turn+'-10',s.total,'Committee payout '+cm.name,'in');});
 bills().filter(b=>!b.paid).forEach(b=>add(b.due<=t?U.addDays(t,1):b.due,-b.amt,b.co+' bill','out'));
 const from=U.addDays(t,-60),skip=new Set(['committee']),spend=liveT().filter(x=>x.type==='expense'&&x.date>from&&x.date<=t&&!skip.has(x.category)).reduce((s,x)=>s+x.amountPaisa,0),daily=Math.round(spend/60);
 const pts=[{d:t,v:c.total}];let v=c.total,low={d:t,v};for(let i=1;i<=days;i++){const d=U.addDays(t,i);v-=daily;ev.filter(e=>e.d===d).forEach(e=>{v+=e.a;});pts.push({d,v});if(v<low.v)low={d,v};}
 return {pts,ev:ev.sort((a,b)=>a.d<b.d?-1:1),daily,low,end:v};}
function vForecast(){const F=forecast(90),W=344,H=150,l=4,r=50,vs=F.pts.map(p=>p.v),lo=Math.min(0,...vs),hi=Math.max(...vs,1),X=i=>l+(W-l-r)*i/(F.pts.length-1),Y=v=>8+(H-16)*(hi-v)/((hi-lo)||1);
 const path=F.pts.map((p,i)=>(i?'L':'M')+X(i).toFixed(1)+' '+Y(p.v).toFixed(1)).join(''),zero=lo<0?`<line x1="${l}" x2="${W-r}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" class="z0"/>`:'',li=F.pts.findIndex(p=>p.d===F.low.d);
 const warn=F.low.v<0?`<div class="note warn">${I('alert')}<div><b>Money may run out around ${esc(U.fmtDate(F.low.d))}</b><br>At that point you could be ${money(-F.low.v)} short. Plan a payment or delay a big expense.</div></div>`:F.low.v<F.pts[0].v*.25?`<div class="note warn">${I('alert')}<div>Lowest point ${money(F.low.v)} on ${esc(U.fmtDate(F.low.d))}. Keep some room.</div></div>`:'';
 return moreBack()+head('Cash flow ahead','The next 90 days, from what the app knows')+warn+`<section class="card"><div class="ms-k"><div><span>Now</span><b>${money(F.pts[0].v)}</b></div><div><span>Lowest</span><b class="${F.low.v<0?'neg':''}">${money(F.low.v)}</b></div><div><span>In 90 days</span><b>${money(F.end)}</b></div></div>
 <svg viewBox="0 0 ${W} ${H+22}" class="chart fc-svg" role="img" aria-label="Expected balance for the next 90 days">${zero}<path d="${path}" class="fc-ln"/><circle cx="${X(li).toFixed(1)}" cy="${Y(F.low.v).toFixed(1)}" r="4" class="fc-lo"/><text x="${W-r+6}" y="${(Y(hi)+4).toFixed(1)}" class="ax">${compact(hi).replace('Rs ','')}</text><text x="${W-r+6}" y="${(Y(lo)+4).toFixed(1)}" class="ax">${compact(lo).replace('Rs ','')}</text><text x="${l}" y="${H+18}" class="ax">Today</text><text x="${X(45)}" y="${H+18}" text-anchor="middle" class="ax">${U.fmtShort(F.pts[45].d)}</text><text x="${W-r}" y="${H+18}" text-anchor="end" class="ax">${U.fmtShort(F.pts[90].d)}</text></svg>
 <p class="hint">Daily spending is taken as ${money(F.daily)} a day (your average for the last 60 days). Salary, collection, installments, committee and bills are added on their dates.</p></section>
 <section class="card">${cardH('Coming up')}${F.ev.length?`<div class="list">${F.ev.slice(0,25).map(e=>`<div class="li static"><div class="li-ic ${e.a>0?'in':'out'}">${I(e.a>0?'down':'up')}</div><div class="li-main"><div class="li-t">${esc(e.label)}</div><div class="li-s">${esc(U.fmtDate(e.d))}</div></div><div class="li-r ${e.a>0?'pos':''}">${e.a>0?'+':'−'}${money(Math.abs(e.a))}</div></div>`).join('')}</div>`:'<p class="quiet">Nothing scheduled. Add salary, installment plans or bills to see more.</p>'}</section>`;}

/* ---------------- 4. Plan to pay off loans ---------------- */
const PAY={amt:0,how:'small'};
function vPayoff(){const L=loans().filter(l=>l.direction==='borrowed'&&isOpen(l)&&info(l).b.totalOwed>0).map(l=>({l,o:info(l).b.totalOwed,start:l.startDate||''}));
 if(!L.length)return moreBack()+head('Pay-off plan','')+`<div class="card">${emptyState('check','No loans to pay','You do not owe anyone right now.','')}</div>`;
 const tot=L.reduce((s,x)=>s+x.o,0),inst=L.reduce((s,x)=>s+(x.l.installmentPaisa||0),0);if(!PAY.amt)PAY.amt=Math.max(inst,Math.ceil(tot/12/100000)*100000,500000);
 const ord=L.slice().sort(PAY.how==='small'?(a,b)=>a.o-b.o:PAY.how==='old'?(a,b)=>a.start<b.start?-1:1:(a,b)=>b.o-a.o);
 const left=ord.map(x=>x.o),fin=ord.map(()=>0);let m=0;while(left.some(v=>v>0)&&m<240){m++;let b=PAY.amt;for(let i=0;i<left.length&&b>0;i++){if(left[i]<=0)continue;const p=Math.min(b,left[i]);left[i]-=p;b-=p;if(left[i]<=0)fin[i]=m;}}
 const mon=k=>U.fmtMonth(U.addMonths(U.today().slice(0,7)+'-01',k-1));
 return moreBack()+head('Pay-off plan',`You owe ${money(tot)} in ${L.length} loan${L.length>1?'s':''}`)+`<section class="card"><label class="field"><span>I can pay each month</span><div class="amount-input big"><b>Rs</b><input inputmode="decimal" id="po-amt" value="${esc(groupAmount(U.amtStr(PAY.amt)))}" aria-label="Amount you can pay each month"></div></label>
 <div class="seg">${[['small','Smallest first'],['old','Oldest first'],['big','Biggest first']].map(([k,t])=>`<button class="${PAY.how===k?'on':''}" data-act="po-how" data-v="${k}">${t}</button>`).join('')}</div>
 <div class="po-done"><span>All paid by</span><b>${m>=240?'More than 20 years':esc(mon(m))}</b><small>${m} month${m>1?'s':''}</small></div><p class="hint">${PAY.how==='small'?'Clearing small loans first frees you from people quickly and keeps you going.':PAY.how==='old'?'Older debts first: people who waited longest get paid first.':'Biggest first clears the largest burden early.'}</p></section>
 <section class="card">${cardH('Order to pay')}<div class="list">${ord.map((x,i)=>`<div class="li static"><div class="li-ic br"><b>${i+1}</b></div><div class="li-main"><div class="li-t">${esc(counterparty(x.l))}</div><div class="li-s">${money(x.o)} · done by ${esc(mon(fin[i]||m))}</div></div><a class="btn sm secondary" href="#/loan/${esc(x.l.id)}">Open</a></div>`).join('')}</div></section>`;}
document.addEventListener('change',e=>{if(e.target.id!=='po-amt')return;const a=U.parseAmount(e.target.value);if(a.ok&&a.value){PAY.amt=a.value;softRender();}});

/* hooks run on every redraw */
const _w=Widget.push.bind(Widget);Widget.push=function(){_w();ShareSync.run();};
