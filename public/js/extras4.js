'use strict';
/* 2.9.1: bank app alerts, a smarter Ask, a cleaner Books page with safe delete, bill delete confirmation. */

/* ---------------- Bank SMS and bank app alerts, whenever they arrive ---------------- */
window.MFBankNow=()=>{try{BankSms.pull();}catch(e){console.error(e);}};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Session.uid)setTimeout(()=>{try{BankSms.pull();}catch(e){}},700);});
const BankApps={
 ok:()=>!!(window.AndroidBridge&&AndroidBridge.notifyReadState),
 on(){try{return AndroidBridge.notifyReadState()==='on';}catch(e){return false;}},
 open(){Lock.hold=Date.now()+300000;try{AndroidBridge.openNotifyAccess();}catch(e){}},
 row(){if(!this.ok())return '';const on=this.on();
  return `<div class="set-row"><div><div class="t">Bank app alerts</div><div class="s">${on?'On. Alerts from UBL Digital, HBL, JazzCash, Easypaisa and other money apps are added too.':'Some banks, like UBL Digital, send alerts in their app instead of SMS. Allow notification access so these are added too.'}</div></div>${on?`<span class="pill ok">${I('check','sm')}On</span>`:`<button class="btn sm primary" data-act="notif-access">Allow</button>`}</div>`;},
 /* asked once, after Read bank SMS is on */
 nudge(){if(!this.ok()||S.settings.smsRead!==true||this.on()||BOOK)return;let k='mf.askedBankApps.'+Session.uid;try{if(localStorage.getItem(k))return;localStorage.setItem(k,'1');}catch(e){return;}
  const el=Sheet.open('Read bank app alerts too',`<div class="na-hero">${I('bell')}</div><p class="lead">Some banks, like <b>UBL Digital</b>, send money alerts inside their app instead of SMS. Allow Mehar Finance to read notifications so these payments are added by themselves.</p>
  <div class="na-steps"><div><b>1</b><span>Tap <b>Allow</b> and turn on <b>Mehar Finance</b>.</span></div><div><b>2</b><span>If the switch is grey: phone Settings, Apps, Mehar Finance, ⋮, <b>Allow restricted settings</b>, then try again.</span></div></div>
  <p class="hint">Only money alerts from bank and wallet apps are used. Chats, email and codes are ignored.</p><div class="sheet-actions"><button class="btn secondary" data-act="sheet-close">Not now</button><button class="btn primary" id="na-go">Allow</button></div>`);
  el.querySelector('#na-go').addEventListener('click',()=>{Sheet.close(el);this.open();});}
};
document.addEventListener('DOMContentLoaded',()=>{const _c=Alerts.collect.bind(Alerts);Alerts.collect=function(){_c();setTimeout(()=>{if(Session.uid&&!Lock.locked&&!Sheet.stack.length)BankApps.nudge();},2500);};});

/* ---------------- More page: one-line Ask bar and book tile ---------------- */
function moreTop(){const n=bookList().length;
 return `<button class="ask-bar" data-act="ask"><span class="ab-ic">${I('search')}</span><span class="ab-t">Ask about your money</span><span class="ab-mic">${I('mic','sm')}</span></button>`+
  (BOOK?'':`<button class="book-tile" data-act="books"><span class="bt-ic">${I('book')}</span><span class="bt-m"><b>Personal</b><small>${n?`You have ${n+1} books`:'Main book. Tap Books to add another.'}</small></span><span class="bt-s">Books${I('chevR','sm')}</span></button>`);}
function bookBar(){return BOOK?`<button class="book-bar" data-act="books"><span class="bb-ic">${I('book','sm')}</span><span class="bb-t"><small>Book</small><b>${esc(bookName())}</b></span><span class="bb-s">Switch</span></button>`:'';}

/* ---------------- Confirm it is the owner (fingerprint, PIN, or the name typed) ---------------- */
async function verifyMe(why,name){
 if(Bio.avail()){const ok=await Bio.ask(why);if(ok)return true;if(!(S.settings.lockEnabled&&S.settings.pinHash)){toast('Not confirmed. Nothing was deleted.','error');return false;}}
 if(S.settings.lockEnabled&&S.settings.pinHash){const ok=await pinAsk(why);if(!ok)toast('Not confirmed. Nothing was deleted.','error');return ok;}
 const v=await askText('Confirm it is you',`No PIN or fingerprint is set on this phone. Type “${name}” to confirm.`,'text');
 if(v!=null&&v.trim().toLowerCase()===String(name).trim().toLowerCase())return true;if(v!=null)toast('The name did not match. Nothing was deleted.','error');return false;}

/* ---------------- Books ---------------- */
const BOOK_DAYS=30;
function bookStats(id){try{const raw=localStorage.getItem(LEGACY_KEY+'.u.'+Session.uid+(id?'.b.'+id:''));if(!raw)return null;const o=JSON.parse(raw);return {n:(o.transactions||[]).filter(t=>!t.voided).length,l:(o.loans||[]).filter(l=>!l.deleted).length};}catch(e){return null;}}
const allBooks=()=>{const m=!BOOK?(S.settings.books||[]):(()=>{try{return JSON.parse(localStorage.getItem('mf.books.'+Session.uid)||'[]');}catch(e){return [];}})();return m;};
function openBooks(){const L=bookList(),gone=allBooks().filter(b=>b.deleted&&!b.purged&&b.deletedAt&&Date.now()-Date.parse(b.deletedAt)<BOOK_DAYS*864e5);
 const sub=(id,b)=>{const st=bookStats(id),parts=[];if(st){parts.push(`${st.n} entr${st.n===1?'y':'ies'}`);if(st.l)parts.push(`${st.l} loan${st.l>1?'s':''}`);}
  if(!id)parts.push('Bank SMS go here');else if(b&&b.at)parts.push('Made '+U.fmtShort(b.at.slice(0,10)));return parts.join(' · ');};
 const row=(id,name,i,b)=>{const on=id===BOOK;return `<div class="bk-row${on?' on':''}"><button class="bk-open" data-book="${esc(id)}" aria-label="Open ${esc(name)}"><span class="bk-av c${i%5}">${id?esc(name.trim().charAt(0).toUpperCase()||'B'):I('home','sm')}</span><span class="bk-m"><b>${esc(name)}</b><small>${esc(sub(id,b))}</small></span>${on?`<span class="bk-now">Open</span>`:I('chevR','sm')}</button>${id&&!BOOK?`<button class="bk-del" data-bdel="${esc(id)}" aria-label="Delete ${esc(name)}">${I('trash','sm')}</button>`:''}</div>`;};
 const el=Sheet.open('Books',`<p class="lead">Each book keeps its own balance, loans and reports. Use one for a house, a shop or family money.</p>
 <div class="bk-list">${row('','Personal',0)}${L.map((b,i)=>row(b.id,b.name,i+1,b)).join('')}</div>
 ${BOOK?`<p class="hint">${I('info','sm')} Open Personal to add or delete books.</p>`:`<form id="bkf" class="bk-new" novalidate><input name="n" maxlength="40" placeholder="New book, e.g. House construction" aria-label="New book name" autocomplete="off"><button class="btn primary" id="bk-go">${I('plus','sm')}Add</button></form><div id="bk-err"></div>`}
 ${!BOOK&&gone.length?`<a class="bk-binlink" href="#/bin" data-act="sheet-close">${I('trash','sm')}<span>${gone.length} deleted book${gone.length>1?'s':''} in the Recycle bin</span>${I('chevR','sm')}</a>`:''}`);
 el.querySelectorAll('[data-book]').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.book===BOOK){Sheet.close(el);return;}switchBook(b.dataset.book);}));
 el.querySelectorAll('[data-bdel]').forEach(b=>b.addEventListener('click',()=>deleteBook(b.dataset.bdel)));
 el.querySelectorAll('[data-brest]').forEach(b=>b.addEventListener('click',()=>restoreBook(b.dataset.brest)));
 const go=el.querySelector('#bk-go');if(go)go.addEventListener('click',e=>{e.preventDefault();const n=el.querySelector('#bkf').n.value.trim(),err=el.querySelector('#bk-err');
  if(!n){err.innerHTML='<div class="errors">Write a name for the book</div>';return;}if(n.toLowerCase()==='personal'||bookList().some(b=>b.name.toLowerCase()===n.toLowerCase())){err.innerHTML='<div class="errors">You already have a book with this name</div>';return;}
  if(commit(s=>{s.settings.books=(s.settings.books||[]).concat([{id:'b'+U.uid('').slice(-10).replace(/[^a-z0-9]/gi,''),name:n.slice(0,40),at:new Date().toISOString()}]);audit('create','book','','New book '+n);})){bookList();Sheet.close(el);toast(`Book “${n}” added`,'success');openBooks();}});}
async function deleteBook(id){if(BOOK)return;const b=bookList().find(x=>x.id===id);if(!b)return;const st=bookStats(id);
 const r=await confirmBox({title:`Delete “${esc(b.name)}”?`,body:`The book${st&&st.n?` and its ${st.n} entr${st.n===1?'y':'ies'}`:''} will be removed from all your devices. It goes to the Recycle bin, where you can restore it for ${BOOK_DAYS} days.`,ok:'Delete book',danger:true});if(!r)return;
 if(!await verifyMe(`Delete the book “${b.name}”`,b.name))return;
 if(commit(s=>{s.settings.books=(s.settings.books||[]).map(x=>x.id===id?Object.assign({},x,{deleted:true,deletedAt:new Date().toISOString()}):x);audit('delete','book',id,'Deleted book '+b.name);})){bookList();Sheet.closeAll();toast(`“${b.name}” moved to the Recycle bin`,'success');openBooks();}}
function restoreBook(id){if(BOOK)return;const b=(S.settings.books||[]).find(x=>x.id===id);if(!b)return;
 if(commit(s=>{s.settings.books=(s.settings.books||[]).map(x=>{if(x.id!==id)return x;const y=Object.assign({},x);delete y.deleted;delete y.deletedAt;return y;});audit('restore','book',id,'Restored book '+b.name);})){bookList();toast(`“${b.name}” is back in Books`,'success');render();}}
/* a book deleted on another phone: go back to Personal */
document.addEventListener('DOMContentLoaded',()=>{setInterval(()=>{if(BOOK&&Session.uid&&!Sync.firstLoad&&!bookList().some(b=>b.id===BOOK)&&allBooks().some(b=>b.id===BOOK&&b.deleted)){toast('This book was deleted. Opening Personal.','info');switchBook('');}},5000);});

/* ---------------- Bills: ask before deleting ---------------- */
async function billDelete(id){const b=bills().find(x=>x.id===id);if(!b)return;
 const r=await confirmBox({title:'Delete this bill?',body:`${esc(b.co)} bill of ${money(b.amt)}, ${b.paid?'paid on '+esc(U.fmtShort(b.paid))+'. The expense saved for it stays in History.':'due '+esc(U.fmtShort(b.due))+'. You will not get reminders for it.'}`,ok:'Delete bill',danger:true});if(!r)return;
 if(commit(s=>{s.settings.bills=(s.settings.bills||[]).map(x=>x.id===id?Object.assign({},x,{deleted:true}):x);audit('delete','bill',id,`Deleted ${b.co} bill ${fmtMoney(b.amt)}`);})){toast('Bill deleted','success');render();}}

/* ---------------- Ask Mehar Finance ---------------- */
const ASK_EX=['Is mahine kitna kharch hua?','Mera balance kitna hai?','Kitna lena hai?','Kitna dena hai?','Pichle mahine se zyada kharch hua?','Sab se zyada kharcha kis par?','Is mahine kitni bachat hui?','Aakhri 5 entries','Petrol mein kitna gaya?','Bank mein kitne paise hain?','Collection mein kis ne nahi diya?','Paise kab tak chalenge?'];
const CAT_SYN={transport:['petrol','fuel','diesel','cng','rickshaw','careem','uber','indrive','bykea','bus','travel','safar','gaari','gari','car','bike','transport','kiraya gari'],
 groceries:['grocery','groceries','sauda','sabzi','ration','atta','doodh','milk','kiryana','karyana','khana','food','khaana'],household:['ghar','household','rent','kiraya','kiraaya','furniture'],
 utilities:['bijli','bijlee','electricity','gas','pani','water','lesco','sngpl','iesco','kelectric','utility','utilities'],medical:['dawai','dawa','doctor','hospital','medicine','medical','ilaj','clinic','lab'],
 family:['baby','family','school','fees','fee','bachon','bachay','tuition'],shopping:['shopping','kapray','kapde','kapre','clothes','jootay','shoes','daraz'],bills:['bill','bills','mobile','internet','ptcl','package','recharge'],
 salary:['salary','tankhwa','tankhwah','pay'],business:['business','karobar','dukan','shop']};
const ASK_STOP=new Set(('kitna kitne kitni kya kab kaha kahan kis kisne kisko kaise how much many what when where which why is iss us mahine mahina month this last pichle pichla pichli hafte week saal year aaj kal today yesterday '+
 'mein me main mai par pe pr per se ka ki ke ko ne hai hain tha thi thay thy hua hui hue huay hoa ho hogya hogaya hoga gaya gaye gayi gya laga lage lagi lagaya lagaye kharch kharcha kharche kharchay kharchy spent spend spending expense expenses '+
 'total kul sab sabse zyada ziada jyada kam mera meri mere mujhe mujhy my i apna apni apne ab tak abhi ye yeh wo woh aur and or on in for of the a an to batao bataen bataein bata btao show tell please plz rs pkr rupay rupees rupe paise paisay paisa '+
 'entries entry hisaab hisab daily roz rozana did do does have has kar kiya kiye ki hy he hn tell me about cheez cheezon chiz chizon raha rahe rahi wala wali wale').split(' '));
const ASK_FIX={aj:'aaj',ajj:'aaj',aje:'aaj',mujy:'mujhe',mujhy:'mujhe',muje:'mujhe',mjhe:'mujhe',mujhay:'mujhe',btao:'batao',btaen:'batao',btayen:'batao',batain:'batao',bataen:'batao',bataye:'batao',btain:'batao',
 kitny:'kitne',kitnay:'kitne',kitni:'kitni',kia:'kya',kiya:'kya',ha:'hai',hy:'hai',hn:'hain',ziada:'zyada',zyda:'zyada',jyada:'zyada',zada:'zyada',ziyada:'zyada',kharchy:'kharche',kharchay:'kharche',kharchey:'kharche',
 pichly:'pichle',pichlay:'pichle',pichli:'pichle',pichla:'pichle',mahiny:'mahine',mahinay:'mahine',mhine:'mahine',mahena:'mahine',mahiney:'mahine',hafty:'hafte',haftay:'hafte',hafta:'hafte',paisy:'paise',pesy:'paise',pese:'paise',pase:'paise',paisay:'paise',
 lyna:'lena',lene:'lena',dyna:'dena',dene:'dena',bakaya:'baqaya',baqi:'baqaya',baki:'baqaya',baaqi:'baqaya',rpt:'report',reprt:'report',riport:'report',hisab:'hisaab',hesab:'hisaab',hsab:'hisaab',kal:'kal',kist:'kist',qist:'kist',kisht:'kist',kistain:'kist',installments:'kist',installment:'kist'};
function askNorm(q){return ' '+String(q||'').toLowerCase().replace(/[’'`]/g,'').replace(/[?!.,;:"“”()\[\]{}]/g,' ').replace(/\s+/g,' ').trim().split(' ').map(w=>ASK_FIX[w]||w).join(' ')+' ';}
function askPeriod(q,low){const has=re=>re.test(low),t=U.today();
 if(has(/\b(pichle|last|guzre) (hafte|haftay|week)\b/))return {f:U.addDays(t,-13),t:U.addDays(t,-7),l:'last week'};
 if(has(/\b(is|this) (hafte|week)\b/))return {P:smartParse(low.trim()),f:U.addDays(t,-6),t,l:'this week'};
 if(has(/\b(pichle|last) (7|saat) (din|days)\b/))return {f:U.addDays(t,-6),t,l:'the last 7 days'};
 if(has(/\b(pichle|last) (30|tees) (din|days)\b/))return {f:U.addDays(t,-29),t,l:'the last 30 days'};
 if(has(/\b(ab tak|aaj tak|all time|shuru se|kul milakar|overall)\b/))return {f:'0000-01-01',t,l:'so far'};
 const P=smartParse(low.trim());if(P.from)return {P,f:P.from,t:P.to,l:P.from===P.to?(P.from===t?'today':U.fmtDate(P.from)):(P.from===t.slice(0,7)+'-01'&&P.to===t?'this month':`${U.fmtShort(P.from)} to ${U.fmtShort(P.to)}`)};
 return {P,f:t.slice(0,7)+'-01',t,l:'this month',dflt:true};}
function askWords(low){return low.trim().split(' ').filter(w=>w.length>2&&!ASK_STOP.has(w)&&!/^\d+$/.test(w)&&!/^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*$/.test(w));}
function askCats(words,kind){const list=kind==='in'?S.categories.income:S.categories.expense,found=new Set(),used=new Set();
 words.forEach(w=>{list.forEach(c=>{const syn=CAT_SYN[c.id]||[],nm=c.name.toLowerCase();if(syn.includes(w)||nm.split(/[\s\/]+/).some(x=>x.length>2&&(x===w||x.startsWith(w)&&w.length>3))){found.add(c.id);used.add(w);}});});return {ids:[...found],used};}
function askAnswer(q){q=String(q||'').trim();if(!q)return '';const low=askNorm(q),has=re=>re.test(low),R=askPeriod(q,low),inR=t=>t.date>=R.f&&t.date<=R.t;
 const card=(big,sub,body,act,tone)=>`<div class="ask-card"><div class="ak-q">${esc(q)}</div><div class="ak-big${tone?' '+tone:''}">${big}</div>${sub?`<div class="ak-sub">${sub}</div>`:''}${body||''}${act?`<div class="ak-act">${act}</div>`:''}</div>`;
 const kv=rows=>`<div class="ak-kv">${rows.map(([a,b,c])=>`<div><span>${a}</span><b class="${c||''}">${b}</b></div>`).join('')}</div>`;
 const link=(href,txt)=>`<a class="btn sm secondary" href="${href}" data-act="sheet-close">${txt}</a>`;
 const E=liveT().filter(t=>t.type==='expense'),IN=liveT().filter(t=>t.type==='income'),sum=a=>a.reduce((s,t)=>s+t.amountPaisa,0);
 const spendW=/\b(kharch|kharcha|kharche|kharchay|kharchy|spent|spend|spending|expense|expenses|gaya|gaye|gayi|gya|laga|lage|lagi|lagaya|lagaye|outgoing|paid|lutaya)\b/,inW=/\b(aaya|aaye|aayi|aamdani|amdani|income|earned|kamaya|kamai|kamaai|received|mila|mile|mili|salary|tankhwa|tankhwah)\b/;
 const ACW=[['cash',/\b(cash|naqd|naqad|haath|hath|jaib|jeb)\b/],['bank',/\b(bank|account|ubl|hbl|mcb|meezan|alfalah|allied)\b/],['jazzcash',/\b(jazzcash|jazz cash|jazz)\b/],['easypaisa',/\b(easypaisa|easy paisa)\b/]];
 const acHit=ACW.find(([,re])=>has(re));
 // help
 if(has(/^ (help|madad|kya pooch|what can|kya kya)/))return card('You can ask about…','',`<ul class="ak-ul"><li>Spending: “petrol mein kitna gaya is mahine”</li><li>Balance: “bank mein kitne paise hain”</li><li>Loans: “kitna lena hai”, “Ali ka hisaab”</li><li>Savings: “is mahine bachat kitni hui”</li><li>Comparisons: “pichle mahine se zyada kharch hua?”</li><li>Plans: “paise kab tak chalenge”</li></ul>`);
 // money running out
 if(has(/\b(kab tak|run out|khatam|chalenge|chalega|agle mahine|next month|forecast|aage kya)\b/)&&typeof forecast==='function'){const F=forecast(90);
  return card(F.low.v<0?'May run short':money(F.end),F.low.v<0?`Around ${esc(U.fmtDate(F.low.d))} you could be ${money(-F.low.v)} short.`:`Expected in 90 days. Lowest point ${money(F.low.v)} on ${esc(U.fmtShort(F.low.d))}.`,kv([['Now',money(F.pts[0].v)],['Average daily spending',money(F.daily)]]),link('#/forecast','See cash flow ahead'),F.low.v<0?'neg':'');}
 // this month against last month
 if(has(/\b(pichle mahine se|last month se|compare|muqabla|muqabila|than last|vs)\b/)||(has(/\b(zyada|kam)\b/)&&has(/\b(pichle|last)\b/)&&has(spendW))){const t=U.today(),mk=t.slice(0,7),pm=U.addMonths(mk+'-01',-1).slice(0,7),d=+t.slice(8),pEnd=U.addDays(U.addMonths(mk+'-01',0),-1),pTo=pm+'-'+U.pad(Math.min(d,+pEnd.slice(8)));
  const a=sum(E.filter(x=>x.date>=mk+'-01'&&x.date<=t)),b=sum(E.filter(x=>x.date>=pm+'-01'&&x.date<=pTo)),diff=a-b,pct=b?Math.round(Math.abs(diff)*100/b):0;
  return card(diff>0?`${money(diff)} more`:diff<0?`${money(-diff)} less`:'The same',`Spending 1–${d} ${U.fmtMonth(mk+'-01')} compared with the same days of ${U.fmtMonth(pm+'-01')}${b&&diff?` (${pct}% ${diff>0?'up':'down'})`:''}.`,kv([['This month',money(a)],['Last month, same days',money(b)]]),link('#/budget','See budget'),diff>0?'neg':'pos');}
 // savings
 if(has(/\b(bachat|bacha|bache|bachay|bachaya|bachai|saving|savings|saved|net)\b/)){const a=sum(IN.filter(inR)),b=sum(E.filter(inR)),n=a-b;
  return card(n<0?'−'+money(-n):money(n),n>=0?`Saved ${R.l}: money in minus spending.`:`You spent more than came in, ${R.l}.`,kv([['Money in',money(a),'pos'],['Spending',money(b),'neg']]),'',n<0?'neg':'pos');}
 // one account
 if(acHit&&!has(spendW)&&!has(inW)){const c=cashNow(),k=acHit[0],nm=(ACCTS.find(a=>a[0]===k)||[,k])[1];return card(money(c.acc[k]||0),`In ${esc(nm)} now`,kv(ACCTS.filter(a=>a[0]!==k).map(([kk,l])=>[l,money(c.acc[kk]||0)])),link('#/balance','Open My balance'));}
 // balance
 if(has(/\b(balance|kitne paise|kitna paisa|paise kitne|paisay kitne|paas kitna|pas kitna|kitni raqam|money do i have|how much money|total paise|mere paas|mere pas)\b/)){const c=cashNow();return card(money(c.total),'Money you have now, in all accounts',kv(ACCTS.map(([k,l])=>[l,money(c.acc[k]||0)])),link('#/balance','Open My balance'));}
 const T=totals(),owedRows=dir=>loans().filter(l=>l.direction===dir&&isOpen(l)).map(l=>({l,o:Math.max(0,info(l).b.totalOwed)})).filter(x=>x.o>0).sort((a,b)=>b.o-a.o);
 if(has(/\b(lena|lene|leny|lainay|will get|owed to me|log dene|kis kis se|kis se lena|wasooli|wasool)\b/)){const r=owedRows('lent');return card(money(T.receivable),`People have to give you, in ${r.length} open loan${r.length===1?'':'s'}`,r.length?kv(r.slice(0,6).map(x=>[esc(counterparty(x.l)),money(x.o)])):'',link('#/loans','Open loans'),'pos');}
 if(has(/\b(dena|dene|deny|i owe|have to pay|qarz|qarza|udhaar|udhar|kis kis ko)\b/)){const r=owedRows('borrowed');return card(money(T.payable),`You have to pay, in ${r.length} open loan${r.length===1?'':'s'}`,r.length?kv(r.slice(0,6).map(x=>[esc(counterparty(x.l)),money(x.o)])):'',r.length?link('#/payoff','See pay-off plan'):'',r.length?'neg':'');}
 // one person
 const ppl=people().filter(p=>{const n=p.name.toLowerCase();return n.length>2&&(low.includes(' '+n+' ')||n.split(' ').some(w=>w.length>2&&low.includes(' '+w+' ')));});
 if(ppl.length){const p=ppl[0],ls=loans().filter(l=>l.personId===p.id),get=ls.filter(l=>l.direction==='lent').reduce((s,l)=>s+Math.max(0,info(l).b.totalOwed),0),pay=ls.filter(l=>l.direction==='borrowed').reduce((s,l)=>s+Math.max(0,info(l).b.totalOwed),0);
  const back=S.transactions.filter(t=>!t.voided&&(t.personId===p.id||ls.some(l=>l.id===t.loanId))&&t.type==='repayment').sort((a,b)=>a.date<b.date?1:-1)[0];
  return card(get?money(get):pay?money(pay):'Nothing open',get&&pay?`${esc(p.name)} has to give you ${money(get)}. You have to give ${money(pay)}.`:get?`${esc(p.name)} has to give you`:pay?`You have to give ${esc(p.name)}`:`No open loan with ${esc(p.name)}`,
   back?kv([['Last payment',`${money(back.amountPaisa)}, ${esc(U.fmtShort(back.date))}`],['Days since',String(U.daysBetween(back.date,U.today()))]]):ls.length?kv([['Payments back','None yet']]):'',link('#/person/'+esc(p.id),'Open '+esc(p.name.split(' ')[0])),get?'pos':pay?'neg':'');}
 if(has(/\b(collection|kis ne nahi diya|nahi diya|nahi diye|baqi log|baaqi log|committee wale)\b/)&&typeof colPeople==='function'){const mk=U.today().slice(0,7),pd=colPaid(mk),due=colPeople().filter(p=>!pd[p.id]);
  return card(due.length?`${due.length} not paid`:'Everyone has paid',due.length?`For ${U.fmtMonth(mk+'-01')}`:'',due.length?kv(due.slice(0,8).map(p=>[esc(p.name),money(p.amount)])):'',link('#/collect','Open collection'),due.length?'neg':'pos');}
 if(has(/\b(bill|bills|bijli ka bill|due)\b/)&&!has(spendW)){const b=bills().filter(x=>!x.paid).sort((a,c)=>a.due<c.due?-1:1);return card(b.length?`${b.length} bill${b.length>1?'s':''} to pay`:'No bills waiting',b.length?`Total ${money(sum(b.map(x=>({amountPaisa:x.amt}))))}`:'',b.length?kv(b.map(x=>[`${esc(x.co)}, due ${esc(U.fmtShort(x.due))}`,money(x.amt)])):'',link('#/bills','Open bills'));}
 if(has(/\b(budget|hadd|limit)\b/)&&typeof budgets==='function'){const B=budgets(),mk=mkOf(U.today()),rows=S.categories.expense.filter(c=>B[c.id]).map(c=>({c,lim:B[c.id],sp:spentIn(c.id,mk)}));
  if(!rows.length)return card('No budget set','Set a monthly limit for each kind of spending.','',link('#/budget','Set a budget'));const over=rows.filter(r=>r.sp>r.lim);
  return card(over.length?`${over.length} over budget`:'Within budget',`This month, ${rows.length} limit${rows.length>1?'s':''} set`,kv(rows.map(r=>[esc(r.c.name),`${money(r.sp)} of ${money(r.lim)}`,r.sp>r.lim?'neg':''])),link('#/budget','Open budget'),over.length?'neg':'pos');}
 // installments due
 if(has(/\b(kist)\b/)){const lim=U.addDays(U.today(),30),rows=[];loans().filter(l=>isOpen(l)).forEach(l=>(info(l).rows||[]).forEach(r=>{if(r.remaining>0&&r.date<=lim)rows.push({l,r});}));rows.sort((a,b)=>a.r.date<b.r.date?-1:1);
  if(!rows.length)return card('No installments due','Nothing in the next 30 days','',link('#/loans','Open loans'));
  return card(`${rows.length} installment${rows.length>1?'s':''} due`,'Next 30 days, late ones included',kv(rows.slice(0,8).map(({l,r})=>[`${esc(counterparty(l))}, ${l.direction==='lent'?'to get':'to pay'}, ${esc(U.fmtShort(r.date))}${r.date<U.today()?' (late)':''}`,money(r.remaining),l.direction==='lent'?'pos':'neg'])),link('#/loans','Open loans'));}
 // a report for a day, week or month
 if(has(/\b(report|summary|khulasa|overview|hisaab|tafseel|detail|details|kya hua|kya kya|statement)\b/))return askReport(R,card,kv,link,'');
 // latest entries
 if(has(/\b(aakhri|akhri|aakhari|latest|recent|nayi|new) (\d+ )?(entries|entry|transactions|kharche|kharchay)?\b/)||has(/\blast (\d+ )?(entries|entry|transactions)\b/)){const m=low.match(/\b(\d{1,2})\b/),n=Math.min(20,Math.max(1,m?+m[1]:5)),l=liveT().filter(t=>t.type==='expense'||t.type==='income'||t.type==='transfer').sort((a,b)=>(b.date+(b.createdAt||''))>(a.date+(a.createdAt||''))?1:-1).slice(0,n);
  return card(`Last ${l.length} entr${l.length===1?'y':'ies'}`,'',l.length?`<div class="list">${l.map(txRow).join('')}</div>`:'<p class="quiet">No entries yet.</p>',link('#/history','Open History'));}
 const words=askWords(low),isIn=has(inW)&&!has(spendW),C=askCats(words,isIn?'in':'out'),ever=liveT().map(t=>[t.note,catName(t),t.reference,t.smsBank].join(' ').toLowerCase()).join(' | '),free=words.filter(w=>!C.used.has(w)&&!/^(zyada|biggest|top|bara|bari|bare|mehnga|largest|average|ausat|count|kitni|entries|report|batao|mujhe|aaj|kal)$/.test(w)&&ever.includes(w)),amt=t=>(!R.P||!R.P.min||t.amountPaisa>=R.P.min)&&(!R.P||!R.P.max||t.amountPaisa<=R.P.max);
 const pool=(isIn?IN:E).filter(t=>inR(t)&&amt(t)),hit=t=>{if(C.ids.length&&C.ids.includes(t.category))return true;if(!free.length)return !C.ids.length;const txt=[t.note,catName(t),t.reference,t.smsBank].join(' ').toLowerCase();return free.some(w=>txt.includes(w));};
 // biggest
 if(has(/\b(sab se zyada|sabse zyada|sab se ziada|biggest|top|sab se bara|sab se bari|largest|kis par|kis cheez|kahan zyada|mehnga)\b/)){const l=pool.filter(hit),by={};l.forEach(t=>{const n=catName(t);by[n]=(by[n]||0)+t.amountPaisa;});const top=Object.entries(by).sort((a,b)=>b[1]-a[1]).slice(0,5),big=l.slice().sort((a,b)=>b.amountPaisa-a.amountPaisa)[0];
  if(!top.length)return card(`Nothing ${isIn?'came in':'spent'} ${R.l}`,'');return card(esc(top[0][0]),`${isIn?'Most money came from':'Most spending went on'} this ${R.l==='this month'?'month':'period'}: ${money(top[0][1])}`,kv(top.map(([n,v])=>[esc(n),money(v)]))+(big?`<div class="ak-note2">Biggest single ${isIn?'entry':'expense'}: ${money(big.amountPaisa)}, ${esc(catName(big))}, ${esc(U.fmtShort(big.date))}${big.note?' · '+esc(big.note):''}</div>`:''),link(isIn?'#/income':'#/expenses','See all'));}
 // daily average
 if(has(/\b(roz|rozana|daily|average|ausat|per day|har din)\b/)){const l=pool.filter(hit),days=Math.max(1,U.daysBetween(R.f<'1900'?(l.map(t=>t.date).sort()[0]||U.today()):R.f,R.t)+1);
  return card(money(Math.round(sum(l)/days)),`${isIn?'Money in':'Spending'} per day on average, ${R.l} (${days} day${days>1?'s':''})`,kv([['Total',money(sum(l))],['Entries',String(l.length)]]));}
 if(has(/\b(kitni entries|how many|kitne transactions|kitni baar|kitni dafa|count)\b/)){const l=pool.filter(hit);return card(String(l.length),`${isIn?'Money-in':'Spending'} entries ${R.l}`,kv([['Total',money(sum(l))]]));}
 // spending or money in
 if(has(spendW)||has(inW)||C.ids.length||free.length){const l=pool.filter(hit),s=sum(l),what=C.ids.length?C.ids.map(id=>esc(((isIn?S.categories.income:S.categories.expense).find(c=>c.id===id)||{}).name||id)).join(', '):free.length?'“'+esc(free.join(' '))+'”':'';
  if(!l.length&&(C.ids.length||free.length)){const all=sum((isIn?IN:E).filter(inR));return card('Rs 0',`No ${isIn?'money in':'spending'} found for ${what} ${R.l}.`,kv([[isIn?`All money in ${R.l}`:`All spending ${R.l}`,money(all)]]),'<span class="hint">Tip: check the word, or ask “sab se zyada kharcha kis par”.</span>');}
  const top=!what?(()=>{const by={};l.forEach(t=>{const n=catName(t);by[n]=(by[n]||0)+t.amountPaisa;});return Object.entries(by).sort((a,b)=>b[1]-a[1]).slice(0,4);})():[];
  return card(money(s),`${isIn?'Money in':'Spent'} ${R.l}${what?' on '+what:''} · ${l.length} entr${l.length===1?'y':'ies'}`,(top.length?kv(top.map(([n,v])=>[esc(n),money(v)])):'')+(what&&l.length?`<div class="list">${l.sort((a,b)=>a.date<b.date?1:-1).slice(0,5).map(txRow).join('')}</div>`:''),link(isIn?'#/income':'#/expenses','See all'),isIn?'pos':'');}
 // not understood: a report for the period instead of a dead end
 return askReport(R,card,kv,link,'I did not fully understand that, so here is the report. You can also tap a question below.');}
function askReport(R,card,kv,link,lead){const inR=t=>t.date>=R.f&&t.date<=R.t,L=liveT().filter(inR),sum=a=>a.reduce((s,t)=>s+t.amountPaisa,0),E=L.filter(t=>t.type==='expense'),N=L.filter(t=>t.type==='income');
 const lt=L.filter(t=>t.loanId),cf=t=>cashFlow(t,getLoan(t.loanId)),got=lt.filter(t=>cf(t)>0),gave=lt.filter(t=>cf(t)<0),mv=L.filter(t=>t.type==='transfer'),a=sum(N),b=sum(E),by={};
 E.forEach(t=>{const n=catName(t);by[n]=(by[n]||0)+t.amountPaisa;});const top=Object.entries(by).sort((x,y)=>y[1]-x[1]).slice(0,4);
 const rows=[['Money in',money(a),'pos'],['Spending',money(b),'neg']];if(got.length)rows.push(['Loan money received',money(sum(got)),'pos']);if(gave.length)rows.push(['Loan money given or paid',money(sum(gave)),'neg']);if(mv.length)rows.push(['Moved between accounts',money(sum(mv))]);rows.push(['Saved (in minus spending)',(a-b<0?'−':'')+money(Math.abs(a-b)),a-b<0?'neg':'pos']);
 const list=L.slice().sort((x,y)=>(y.date+(y.createdAt||''))>(x.date+(x.createdAt||''))?1:-1).slice(0,8);
 return card('Report: '+esc(R.l),(lead?esc(lead)+' ':'')+`${L.length} entr${L.length===1?'y':'ies'}`,kv(rows)+(top.length?`<div class="ak-note2">Top spending: ${top.map(([n,v])=>esc(n)+' '+money(v)).join(' · ')}</div>`:'')+(list.length?`<div class="list">${list.map(txRow).join('')}</div>`:''),link('#/history','Open History'));}
function openAsk(){const SR=(window.AndroidBridge&&AndroidBridge.startVoice)||(!window.AndroidBridge&&(window.SpeechRecognition||window.webkitSpeechRecognition));
 const chips=l=>`<div class="ak-chips">${l.map(x=>`<button type="button" class="ak-chip" data-ex="${esc(x)}">${esc(x)}</button>`).join('')}</div>`;
 const el=Sheet.open('Ask Mehar Finance',`<form id="akf" class="ak-bar" novalidate><span class="ak-i">${I('search')}</span><input id="ak-q" maxlength="160" placeholder="Ask in your own words" aria-label="Your question" autocomplete="off" enterkeyhint="search">${SR?`<button type="button" class="ak-mic" id="ak-mic" aria-label="Ask by voice">${I('mic')}</button>`:''}<button class="ak-go" aria-label="Ask">${I('search','sm')}</button></form>
 <div id="ak-res"></div><div class="ak-h">Try asking</div>${chips(ASK_EX)}<p class="ak-priv">${I('lock','sm')}<span>Answers come from your own entries on this phone. Nothing is sent anywhere.</span></p>`,{cls:'ask-sheet'});
 const q=el.querySelector('#ak-q'),res=el.querySelector('#ak-res'),run=()=>{const v=q.value.trim();if(!v){q.focus();return;}res.innerHTML=askAnswer(v);res.scrollIntoView({block:'nearest',behavior:'smooth'});q.blur();};
 el.querySelector('#akf').addEventListener('submit',e=>{e.preventDefault();run();});el.addEventListener('click',e=>{const b=e.target.closest('[data-ex]');if(b){q.value=b.dataset.ex;run();}});
 const mic=el.querySelector('#ak-mic');if(mic)mic.addEventListener('click',()=>{mic.classList.add('on');const done=()=>mic.classList.remove('on');if(window.AndroidBridge&&AndroidBridge.startVoice){window.MFVoice=t=>{done();if(t){q.value=t;run();}};Lock.hold=Date.now()+120000;AndroidBridge.startVoice(S.settings.voiceLang||'en-PK');}else{const r=new(window.SpeechRecognition||window.webkitSpeechRecognition)();r.lang=S.settings.voiceLang||'en-PK';r.onresult=e=>{q.value=e.results[0][0].transcript;run();};r.onend=done;r.start();}});
 setTimeout(()=>q.focus(),250);}
