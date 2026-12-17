/* Mehar Finance 2.9.13 — work the app does by itself
   1. Money in or out matched to the person's loan or collection (with Undo)
   2. Bank SMS "available balance" compared with the app
   3. Own-account transfers, ATM cash and entries already written by hand
   4. Reminder SMS that send by themselves (loans and collection)
   5. Who is calling: what is open with that person
   6. Payment screenshots read into entries
   7. Loan confirmation by the other person on the hisaab link
   8. Split a bill that someone else paid
   9. A photo of a written register turned into entries */

const A9=()=>Object.assign({match:true,bal:true,self:true,dup:true,call:false,scr:false},S.settings.auto9||{});
function a9Set(o,msg){if(commit(s=>{s.settings.auto9=Object.assign({},s.settings.auto9||{},o);if(msg)audit('update','settings','',msg);}))softRender();}
const AUTO9_LOG=[];

/* ---------- names ---------- */
const NSKIP=new Set('MR MRS MS MISS SYED SYEDA SAYED MUHAMMAD MOHAMMAD MOHAMMED MUHAMMED MOHAMED MOHD MD HAFIZ HAJI ENGR DR SH SHEIKH'.split(' '));
function nToks(n,keep){return String(n||'').toUpperCase().replace(/[^A-Z\s]/g,' ').split(/\s+/).filter(w=>w.length>1&&(keep||!NSKIP.has(w)));}
function near1(a,b){if(a===b)return true;if(Math.min(a.length,b.length)<5||Math.abs(a.length-b.length)>1)return false;let i=0,j=0,e=0;
 while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue;}if(++e>1)return false;if(a.length>b.length)i++;else if(b.length>a.length)j++;else{i++;j++;}}return e+(a.length-i)+(b.length-j)<=1;}
/* how well the name in a message fits a saved name; 0 = not the same person */
function nameFit(party,name,keep){const A=nToks(party,keep),B=nToks(name,keep);if(!A.length||!B.length)return 0;const has=(L,w)=>L.some(x=>near1(x,w));
 const bInA=B.every(w=>has(A,w)),aInB=A.every(w=>has(B,w));
 if(bInA&&(B.length>=2||B[0].length>=4))return B.length*2+(aInB?1:0);if(aInB&&A.length>=2)return A.length*2;return 0;}
function ownNames(){const L=[S.settings.userName||''].concat((S.settings.payAcc||[]).map(a=>a.n||'')).concat(S.settings.ownNames||[]);
 const seen=new Set();return L.map(x=>String(x).trim()).filter(x=>{const k=x.toUpperCase();if(!x||seen.has(k))return false;seen.add(k);return true;});}
function isOwn(party){return ownNames().some(n=>nToks(n,true).length>=2&&nameFit(party,n,true)>=4);}
/* which of a list has the best fitting name; nothing when two fit equally */
function bestName(party,list,nameOf){let best=null,bs=0,tie=false;for(const x of list){const f=nameFit(party,nameOf(x));if(!f)continue;
 if(f>bs){best=x;bs=f;tie=false;}else if(f===bs&&nameOf(x).toUpperCase()!==nameOf(best).toUpperCase())tie=true;}return bs&&!tie?best:null;}
function txMoves(t,acct){if(t.type==='transfer')return t.from===acct?-1:t.to===acct?1:0;const l=t.loanId?getLoan(t.loanId):null;if(acctOf(t.method)!==acct)return 0;const f=cashFlow(t,l);return f>0?1:f<0?-1:0;}
function selfCat(s,type){const L=s.categories[type];let c=L.find(x=>x.id==='own_move');if(!c){c={id:'own_move',name:'My own transfer',custom:true};L.push(c);}return c.id;}

/* ---------- 1 + 3: sorting each new bank SMS ---------- */
function smsAuto9(s,p,m,base,made){
 if(p.kind==='atm')return false;const o=A9(),party=String(p.party||'').trim(),acct=p.acct,dir=p.dir,mark=x=>Object.assign({dir,party,acct},x);
 if(dir==='out'&&(/\bATM\b/i.test(party)||/\batm\b.{0,40}(withdraw|cash)|cash withdrawal/i.test(m.body||''))){
  s.transactions.push(Object.assign(base,{type:'transfer',from:acct,to:'cash',method:'',loanId:null,personId:null,note:'ATM cash',auto9:mark({k:'atm'})}));
  audit('create','transaction',base.id,`Bank SMS: ATM cash ${fmtMoney(p.amount)} moved to cash`);made.push(base);AUTO9_LOG.push({k:'atm',id:base.id});return true;}
 if(o.dup){const ex=s.transactions.find(t=>!t.voided&&!t.smsKey&&t.source!=='sms-auto'&&t.amountPaisa===p.amount&&Math.abs(U.daysBetween(t.date,base.date))<=2&&txMoves(t,acct)===(dir==='in'?1:-1));
  if(ex){ex.smsKey=base.smsKey;ex.sms=base.sms;ex.smsAt=base.smsAt;ex.smsBank=base.smsBank;ex.auto9=mark({k:'dup',date:base.date,ref:base.reference||'',at:base.smsAt});
   audit('update','transaction',ex.id,`Bank SMS matched an entry you wrote: ${fmtMoney(p.amount)}`);AUTO9_LOG.push({k:'dup',id:ex.id});return true;}}
 if(o.self&&party&&isOwn(party)){const type=dir==='in'?'income':'expense';
  s.transactions.push(Object.assign(base,{type,category:selfCat(s,type),method:ACCT_OF[acct],note:(dir==='in'?'From my own account: ':'To my own account: ')+party,auto9:mark({k:'self'})}));
  audit('create','transaction',base.id,`Bank SMS: own transfer ${fmtMoney(p.amount)} (${party})`);made.push(base);AUTO9_LOG.push({k:'self',id:base.id});return true;}
 if(o.match&&party){
  if(dir==='in'){const mk=base.date.slice(0,7);
   const unpaid=Object.entries(s.collect||{}).filter(([k,c])=>k[0]!=='$'&&c&&!c.deleted&&!s.transactions.some(t=>t.collect===k&&!t.voided&&t.month===mk)).map(([id,c])=>Object.assign({id},c));
   const c=bestName(party,unpaid,x=>x.name);
   if(c){s.transactions.push(Object.assign(base,{type:'income',category:'collection',label:'Collection',method:ACCT_OF[acct],note:'From '+c.name+', '+U.fmtMonth(mk+'-01'),collect:c.id,month:mk,personName:c.name,via:'',auto9:mark({k:'col'})}));
    audit('create','collect',c.id,`Bank SMS: ${fmtMoney(p.amount)} from ${c.name} put in Collection for ${U.fmtMonth(mk+'-01')}`);made.push(base);AUTO9_LOG.push({k:'col',id:base.id});return true;}}
  const want=dir==='in'?'lent':'borrowed',ls=loans().filter(l=>isOpen(l)&&l.direction===want&&l.personId&&getPerson(l.personId));
  const pp=bestName(party,[...new Map(ls.map(l=>[l.personId,getPerson(l.personId)])).values()],x=>x.name);
  if(pp){const l=ls.filter(l=>l.personId===pp.id).sort((a,b)=>a.startDate<b.startDate?-1:1).find(l=>info(l).b.remainingPrincipal>=p.amount);
   if(l){s.transactions.push(Object.assign(base,{type:'repayment',loanId:l.id,personId:pp.id,method:ACCT_OF[acct],note:(dir==='in'?'From ':'To ')+party+' (bank SMS)',auto9:mark({k:'loan'})}));
    audit('create','transaction',base.id,`Bank SMS: ${fmtMoney(p.amount)} ${dir==='in'?'paid back by':'paid back to'} ${pp.name}`);made.push(base);AUTO9_LOG.push({k:'loan',id:base.id});return true;}}}
 return false;}

/* Undo puts it back as a plain money in / money out entry */
function undoAuto9(id){const t=S.transactions.find(x=>x.id===id);if(!t||!t.auto9)return;const a=t.auto9;
 if(commit(s=>{const T=s.transactions.find(x=>x.id===id);const plain=o=>Object.assign(o,{type:a.dir==='in'?'income':'expense',category:learnedCat(a.dir,a.party)||'other',method:ACCT_OF[a.acct],note:a.party?(a.dir==='in'?'From ':'To ')+a.party:'Bank SMS'});
  if(a.k==='dup'){const n={id:U.uid('tx'),amountPaisa:T.amountPaisa,date:a.date||T.date,reference:a.ref||'',source:'sms-auto',smsKey:T.smsKey,smsBank:T.smsBank,smsAt:T.smsAt,sms:T.sms,createdAt:new Date().toISOString(),auto9:{k:'undone'}};
   s.transactions.push(plain(n));['smsKey','sms','smsAt','smsBank'].forEach(k=>delete T[k]);T.auto9={k:'undone'};audit('create','transaction',n.id,'Bank SMS kept as its own entry');return;}
  ['loanId','personId','collect','month','label','personName','via','from','to'].forEach(k=>delete T[k]);plain(T);T.auto9={k:'undone'};audit('update','transaction',id,'Automatic sorting undone');})){toast('Undone','success');render();}}

function auto9Text(x){const t=S.transactions.find(y=>y.id===x.id);if(!t)return '';const a=fmtMoney(t.amountPaisa),au=t.auto9||{};
 return x.k==='col'?`${a} from ${t.personName} put in Collection`:x.k==='loan'?`${a} ${au.dir==='in'?'paid back by':'paid back to'} ${(getPerson(t.personId)||{}).name||au.party}`:x.k==='self'?`${a} ${au.dir==='in'?'from':'to'} your own account (${au.party})`:x.k==='atm'?`${a} ATM cash moved from bank to cash`:x.k==='dup'?`${a} bank SMS matched “${t.note||txLabel(t,t.loanId?getLoan(t.loanId):null)}” that you wrote`:'';}
function auto9Sheet(){const L=AUTO9_LOG.splice(0);if(!L.length)return;const rows=L.filter(x=>x.k!=='bal').map(x=>({x,t:auto9Text(x)})).filter(r=>r.t),bal=L.filter(x=>x.k==='bal');
 if(document.querySelector('.sheet')){toast(`${L.length} bank ${L.length===1?'entry was':'entries were'} sorted for you. See More → Automation.`,'info');return;}
 Sheet.open('Done for you',`<p class="lead">From your bank messages. Undo anything that is wrong.</p>${bal.map(balCard).join('')}${rows.length?`<div class="list a9-list">${rows.map(r=>`<div class="li"><div class="li-main"><div class="li-t">${esc(r.t)}</div></div><button class="btn sm secondary" data-a9-undo="${esc(r.x.id)}">Undo</button></div>`).join('')}</div>`:''}<div class="sheet-actions"><button class="btn primary block" data-act="sheet-close">OK</button></div>`);}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-a9-undo]');if(!b)return;undoAuto9(b.dataset.a9Undo);const li=b.closest('.li');if(li)li.remove();});

/* ---------- 2: balance written in the bank SMS ---------- */
function smsBalance(body){const s=String(body||'').replace(/\s+/g,' ');
 const m=s.match(/(?:avl\.?|avail(?:able)?\.?|available|current|new|remaining|closing|a\/c|acct?\.?)\s*(?:bal(?:ance)?\.?)\s*(?:is|:|=|-)?\s*(?:pkr|rs\.?)?\s*(-?[\d,]+(?:\.\d{1,2})?)/i)||s.match(/\bbal(?:ance)?\s*(?:is|:)\s*(?:pkr|rs\.?)\s*(-?[\d,]+(?:\.\d{1,2})?)/i);
 if(!m)return null;const a=U.parseAmount(m[1].replace(/,/g,'').replace(/^-/,''));if(!a.ok)return null;return m[1].trim().startsWith('-')?-a.value:a.value;}
function auto9After(fresh){if(!A9().bal||!S.cash||!S.cash.at)return;const since=Date.parse(S.cash.at),last={};
 (fresh||[]).forEach(m=>{const p=parseBankSms(m.body);if(!p||!p.acct)return;const v=smsBalance(m.body);if(v==null)return;const at=m.at||Date.now();if(at<since)return;if(!last[p.acct]||last[p.acct].at<=at)last[p.acct]={v,at,from:String(m.from||p.bank||'')};});
 const keys=Object.keys(last);if(!keys.length)return;
 const banks=new Set(S.transactions.filter(t=>t.source==='sms-auto'&&acctOf(t.method)==='bank'&&t.smsBank&&t.date>=U.addDays(U.today(),-60)).map(t=>t.smsBank));
 const acc=cashNow().acc,out={};keys.forEach(k=>{const x=last[k];out[k]={v:x.v,app:acc[k],at:new Date(x.at).toISOString(),from:x.from.slice(0,30),multi:k==='bank'&&banks.size>1};
  if(!out[k].multi&&Math.abs(x.v-acc[k])>=100)AUTO9_LOG.push({k:'bal',acct:k});});
 commit(s=>{s.settings.smsBal=Object.assign({},s.settings.smsBal||{},out);});}
function balCard(x){const b=(S.settings.smsBal||{})[x.acct];if(!b)return '';const d=b.v-b.app,lbl=(ACCTS.find(a=>a[0]===x.acct)||[,x.acct])[1];
 return `<div class="note warn a9-bal">${I('scale')}<div><b>${esc(lbl)}: the bank SMS says ${esc(fmtMoney(b.v))}, the app says ${esc(fmtMoney(b.app))}</b><br>${d>0?'The bank has':'The app shows'} ${esc(fmtMoney(Math.abs(d)))} more. Check the latest entries, or use the bank’s figure.<div class="btn-row"><a class="btn sm secondary" href="#/balance" data-act="sheet-close">Check entries</a><button class="btn sm primary" data-a9-usebal="${esc(x.acct)}">Use ${esc(fmtMoney(b.v))}</button></div></div></div>`;}
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-a9-usebal]');if(!b)return;const k=b.dataset.a9Usebal,sb=(S.settings.smsBal||{})[k];if(!sb)return;
 const ok=await confirmBox({title:'Use the bank’s balance?',body:`${(ACCTS.find(a=>a[0]===k)||[,k])[1]} will be set to ${fmtMoney(sb.v)}. Your other balances stay the same.`,ok:'Use it'});if(!ok)return;
 const c=cashNow();if(commit(s=>{const o={at:new Date().toISOString(),day:U.today()};ACCTS.forEach(([a])=>{o[a]=a===k?sb.v:c.acc[a];});s.cash=o;s.settings.smsBal[k].app=sb.v;audit('balance','app','',`Balance from bank SMS: ${fmtMoney(sb.v)}`);})){Sheet.closeAll();toast('Balance updated','success');render();}});

/* ---------- 4: reminder SMS that send by themselves ---------- */
const sendSmsState=()=>{try{return AndroidBridge.sendSmsState();}catch(e){return 'none';}};
function askSendSms(cb){if(sendSmsState()==='on'){cb&&cb(true);return;}if(sendSmsState()==='none'){cb&&cb(false);return;}Alerts._sendsms=ok=>{cb&&cb(ok);if(!ok)toast('Without SMS permission the reminder opens your messages app instead','info');};try{AndroidBridge.askSendSms();}catch(e){cb&&cb(false);}}
const COLA=()=>Object.assign({on:false,day:5,time:'10:00'},(S.collect||{}).$auto||{});
function openColAuto(){const a=COLA(),list=colPeople(),ph=list.filter(p=>p.phone);
 const el=Sheet.open('Collection SMS by itself',`<p class="lead">Every month on the day you choose, everyone who has not paid gets their message by SMS, without you pressing send.</p><div id="ca-err"></div><form id="caf" novalidate>
 <label class="set-row"><div><div class="t">Send automatically</div><div class="s">${sendSmsState()==='none'?'Needs the Android app':'Normal SMS charges apply'}</div></div><span class="switch"><input type="checkbox" name="on" ${a.on?'checked':''}><span></span></span></label>
 <div class="row2"><label class="field"><span>Day of the month</span><select name="day">${Array.from({length:28},(_,i)=>`<option value="${i+1}" ${a.day===i+1?'selected':''}>${i+1}</option>`).join('')}</select></label><label class="field"><span>Time</span><input type="time" name="time" value="${esc(a.time)}"></label></div>
 <div class="field"><span>Who gets it</span>${ph.length?ph.map(p=>`<label class="check"><input type="checkbox" name="who" value="${esc(p.id)}" ${p.noAuto?'':'checked'}><span>${esc(p.name)} · ${esc(p.phone)}</span></label>`).join(''):'<p class="hint">Add phone numbers to people in Collection first.</p>'}${list.length>ph.length?`<small>${list.length-ph.length} without a phone number are skipped.</small>`:''}</div></form>
 <div class="sheet-actions"><button class="btn secondary" data-act="sheet-close">Cancel</button><button class="btn primary" id="ca-go">Save</button></div>`);
 el.querySelector('#ca-go').addEventListener('click',()=>{const f=el.querySelector('#caf'),d={on:f.on.checked,day:+f.day.value,time:f.time.value};
  if(!/^\d\d:\d\d$/.test(d.time)||d.time<'08:00'||d.time>'21:00'){el.querySelector('#ca-err').innerHTML='<div class="errors">Choose a time between 8 AM and 9 PM</div>';return;}
  const on=new Set([...f.querySelectorAll('[name=who]:checked')].map(x=>x.value));
  const save=()=>{if(commit(s=>{s.collect.$auto=d;ph.forEach(p=>{const P=s.collect[p.id];if(P)P.noAuto=!on.has(p.id);});s.settings.notify=true;audit('update','collect','',d.on?`Collection SMS by itself on day ${d.day} at ${fmtTime(d.time)}`:'Collection SMS by itself turned off');})){Sheet.close(el);toast(d.on?'Saved. Messages will go out by themselves.':'Turned off','success');Alerts.flush();render();}};
  if(d.on)askSendSms(()=>save());else save();});}
function colAutoItems(){const a=COLA(),out=[];if(!a.on)return out;const now=Date.now(),cur=U.today().slice(0,7);
 [cur,U.addMonths(cur+'-01',1).slice(0,7)].forEach(mk=>{const d=mk+'-'+U.pad(a.day),paid=colPaid(mk);const [h,mi]=a.time.split(':').map(Number),dt=new Date(d+'T00:00:00');dt.setHours(h,mi,0,0);const at=dt.getTime();if(at<now-60000)return;
  colPeople().forEach(p=>{if(!p.phone||p.noAuto||paid[p.id])return;out.push({id:'ca:'+p.id+':'+mk+'@'+at,at,title:'SMS to '+p.name,text:`Collection for ${U.fmtMonth(mk+'-01')}`,href:'#/collect',phone:Contacts.clean(p.phone),sms:colFill(colMsgFor(p),p,p.amount),who:p.name,auto:true});});});return out;}

/* ---------- 5: who is calling ---------- */
const callState=()=>{try{return AndroidBridge.callState();}catch(e){return 'none';}};
function callMap(){const m={},hide=S.settings.hideBalances,amt=v=>hide?'(hidden)':fmtMoney(v);
 const add=(ph,name,line,href)=>{const k=String(Contacts.clean(ph)||'').replace(/\D/g,'').slice(-10);if(k.length<10)return;const o=m[k]||(m[k]={title:name,lines:[],href});o.lines.push(line);};
 for(const p of people()){if(!p.phone)continue;let get=0,give=0;for(const l of loans()){if(l.personId!==p.id||!isOpen(l))continue;const o=info(l).b.totalOwed;if(o<=0)continue;if(l.direction==='lent')get+=o;else give+=o;}
  if(!get&&!give)continue;const back=S.transactions.filter(t=>!t.voided&&t.personId===p.id&&t.type==='repayment').sort((a,b)=>a.date<b.date?1:-1)[0];
  if(get)add(p.phone,p.name,`Aap ko ${amt(get)} lene hain`,'#/person/'+p.id);if(give)add(p.phone,p.name,`Aap ne ${amt(give)} dene hain`,'#/person/'+p.id);if(back)add(p.phone,p.name,`Aakhri payment ${U.fmtShort(back.date)}`,'#/person/'+p.id);}
 const mk=U.today().slice(0,7),paid=colPaid(mk);for(const c of colPeople()){if(!c.phone||paid[c.id])continue;add(c.phone,c.name,`Collection ${U.fmtMonth(mk+'-01')}: ${amt(c.amount)} baaqi`,'#/collect');}
 const out={};for(const [k,o] of Object.entries(m))out[k]={title:o.title,text:o.lines.join(' · '),href:o.href};return out;}
let CALL_T=null,CALL_LAST='';function callPush(){clearTimeout(CALL_T);CALL_T=setTimeout(()=>{if(!(window.AndroidBridge&&AndroidBridge.setCallInfo))return;let j='{}';try{j=JSON.stringify(A9().call&&Session.uid&&!BOOK?callMap():{});}catch(e){return;}if(j===CALL_LAST)return;CALL_LAST=j;try{AndroidBridge.setCallInfo(j);}catch(e){}},600);}
const _autoKick9=autoKick;autoKick=function(){_autoKick9();callPush();};
function a9Toggle(k,on){const need={call:['call',()=>callState(),()=>AndroidBridge.askCall()],scr:['media',()=>{try{return AndroidBridge.mediaState();}catch(e){return 'none';}},()=>AndroidBridge.askMedia()]}[k];
 if(on&&need&&window.AndroidBridge){const st=need[1]();if(st!=='on'){Alerts['_'+need[0]]=ok=>{if(ok){a9Set({[k]:true});if(k==='scr')a9Set({scrSince:Date.now()});callPush();}else{toast('Permission was not given','error');softRender();}};try{need[2]();}catch(e){toast('Needs the Android app','error');}return;}}
 if(on&&need&&!window.AndroidBridge){toast('This works in the Android app','info');softRender();return;}
 const o={[k]:on};if(k==='scr'&&on)o.scrSince=Date.now();a9Set(o);callPush();}

/* ---------- 6: payment screenshots ---------- */
function parseReceipt(text){const s=String(text||'');if(!/(success|transaction|transfer|sent|received|paid|tid|txn|trx|raast|reference)/i.test(s))return null;
 const am=s.match(/(?:rs\.?|pkr)\s*([\d,]+(?:\.\d{1,2})?)/i)||s.match(/amount\s*[:\-]?\s*(?:rs\.?|pkr)?\s*([\d,]+(?:\.\d{1,2})?)/i);if(!am)return null;const a=U.parseAmount(am[1].replace(/,/g,''));if(!a.ok||!a.value)return null;
 const out=/(sent|transferred|paid to|you paid|money sent|transfer to|debited|payment successful|to\s*:)/i.test(s),inn=/(received|credited|money received|from\s*:)/i.test(s);const dir=out&&!inn?'out':inn&&!out?'in':out?'out':'';if(!dir)return null;
 let name='';const nm=s.match(/(?:sent to|transferred to|paid to|recipient(?: name)?|beneficiary(?: name)?|receiver(?: name)?|account title|sender(?: name)?|to|from)\s*[:\-]?\s*\n?\s*([A-Za-z][A-Za-z .]{2,38})/i);if(nm)name=nm[1].replace(/\s+/g,' ').trim();
 if(/^(jazzcash|easypaisa|account|bank|my |rs|pkr|mobile|wallet|the |your)/i.test(name))name='';
 const method=/jazz ?cash/i.test(s)?'JazzCash':/easy ?paisa/i.test(s)?'Easypaisa':/(bank|ubl|hbl|meezan|mcb|alfalah|raast|ibft|iban)/i.test(s)?'Bank transfer':'';
 const ref=(s.match(/(?:tid|trx(?:\s*id)?|txn(?:\s*id)?|transaction id|reference(?: no\.?| number)?|ref(?: no\.?)?)\s*[:#\-]?\s*([A-Z0-9]{6,})/i)||[])[1]||'';
 return {amount:a.value,dir,name:name.slice(0,60),method,ref};}
function scrScan(){const o=A9();if(!o.scr||!(window.AndroidBridge&&AndroidBridge.scanScreens))return;try{if(AndroidBridge.mediaState()!=='on')return;AndroidBridge.scanScreens(o.scrSince||Date.now());}catch(e){}}
window.MFScreens=json=>{let L=[];try{L=JSON.parse(json||'[]');}catch(e){}const o=A9(),seen=new Set(S.settings.scrSeen||[]);let max=o.scrSince||0;
 const offers=[];L.forEach(x=>{max=Math.max(max,(x.at||0)+1000);if(seen.has(x.id))return;const r=parseReceipt(x.text);if(r)offers.push(Object.assign({sid:x.id,img:x.img,at:x.at},r));});
 commit(s=>{s.settings.auto9=Object.assign({},s.settings.auto9||{},{scrSince:max});s.settings.scrSeen=[...(s.settings.scrSeen||[]),...L.map(x=>x.id)].slice(-80);});
 if(offers.length)scrSheet(offers);};
function scrMatch(r){const d=U.fromDate(new Date(r.at||Date.now()));return S.transactions.find(t=>!t.voided&&t.amountPaisa===r.amount&&Math.abs(U.daysBetween(t.date,d))<=1&&(cashFlow(t,t.loanId?getLoan(t.loanId):null)>0)===(r.dir==='in'));}
const SCR={};
function scrSheet(offers){offers.forEach(o=>{SCR[o.sid]=o;});
 Sheet.open('Payment screenshots',`<p class="lead">Found in your new screenshots. Add them in one tap; the screenshot is kept with the entry as proof.</p><div class="scr-list">${offers.map(o=>{const ex=scrMatch(o);return `<div class="scr-it" data-sid="${esc(o.sid)}"><img alt="" src="data:image/jpeg;base64,${esc(o.img||'')}"><div class="scr-b"><b>${o.dir==='in'?'Received':'Sent'} ${esc(fmtMoney(o.amount))}</b><span>${o.name?(o.dir==='in'?'From ':'To ')+esc(o.name):''}${o.method?' · '+esc(o.method):''}</span>${ex?`<small>Already in your records: ${esc(txLabel(ex,ex.loanId?getLoan(ex.loanId):null))}, ${esc(U.fmtShort(ex.date))}</small>`:''}
  <div class="btn-row">${ex?`<button class="btn sm primary" data-scr-att="${esc(ex.id)}">Attach to it</button>`:`<button class="btn sm primary" data-scr-add>Add entry</button>`}<button class="btn sm secondary" data-scr-skip>Skip</button></div></div></div>`;}).join('')}</div><div class="sheet-actions"><button class="btn secondary block" data-act="sheet-close">Close</button></div>`);}
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-scr-add],[data-scr-att],[data-scr-skip]');if(!b)return;const it=b.closest('.scr-it'),o=SCR[it.dataset.sid];if(!o)return;
 if(b.hasAttribute('data-scr-skip')){it.remove();return;}
 let rid=null;try{rid=await Files.add(dataFile('data:image/jpeg;base64,'+o.img,'payment.jpg'));}catch(err){}
 if(b.dataset.scrAtt){const id=b.dataset.scrAtt;if(rid&&commit(s=>{const T=s.transactions.find(x=>x.id===id);if(T){T.receipts=[...(T.receipts||[]),rid];audit('update','transaction',id,'Payment screenshot attached');}}))toast('Screenshot attached','success');it.remove();return;}
 const date=U.fromDate(new Date(o.at||Date.now())),pre={amount:String(o.amount/100),date:date<=U.today()?date:U.today(),note:o.name?(o.dir==='in'?'From ':'To ')+o.name:'',ref:o.ref,receipts:rid?[rid]:[]};if(o.method)pre.method=o.method;
 const want=o.dir==='in'?'lent':'borrowed',pp=o.name?bestName(o.name,people().filter(p=>loans().some(l=>l.personId===p.id&&l.direction===want&&isOpen(l))),p=>p.name):null;
 if(pp){const l=loans().find(l=>l.personId===pp.id&&l.direction===want&&isOpen(l));Object.assign(pre,{type:o.dir==='in'?'receive':'repay',loanId:l.id,step:2});}
 Sheet.closeAll();setTimeout(()=>openTx(pre),200);});

/* ---------- 7: the other person confirms a loan on the link ---------- */
function loanAckSync(l,map){if(!map)return;const now=S.transactions.filter(t=>t.loanId===l.id&&map[t.id]&&!t.peerAck);if(!now.length)return;
 if(commit(s=>{now.forEach(x=>{const T=s.transactions.find(y=>y.id===x.id);if(T){T.peerAck=String(map[x.id]).slice(0,40);audit('update','transaction',T.id,`${counterparty(l)} confirmed ${fmtMoney(T.amountPaisa)} on the hisaab link`);}});}))
  toast(`${counterparty(l)} confirmed ${now.length===1?'an entry':now.length+' entries'} on the link`,'success');}
const ackChip=t=>t&&t.peerAck?`<span class="ack-chip">${I('check','sm')}Confirmed by the other person, ${esc(U.fmtShort(String(t.peerAck).slice(0,10)))}</span>`:'';

/* ---------- 9: photo of a written register ---------- */
function parseRegister(text){const out=[];String(text||'').split(/\n+/).forEach(line=>{const s=line.trim();if(s.length<3)return;
 let m=s.match(/^(.*?[A-Za-z\u0600-\u06FF].*?)[\s:=\-–.]+(?:rs\.?\s*)?([\d,]{2,9})\s*(?:\/-)?\s*$/i)||null,name='',amt='';
 if(m){name=m[1];amt=m[2];}else{m=s.match(/^(?:rs\.?\s*)?([\d,]{2,9})\s*(?:\/-)?[\s:=\-–.]+(.*[A-Za-z\u0600-\u06FF].*)$/i);if(m){name=m[2];amt=m[1];}}
 if(!name)return;name=name.replace(/[^A-Za-z\u0600-\u06FF .]/g,' ').replace(/\s+/g,' ').trim();if(name.length<2||/^(total|kul|sum|date|tareekh)$/i.test(name))return;
 const a=U.parseAmount(amt.replace(/,/g,''));if(!a.ok||!a.value)return;out.push({name:name.slice(0,60),amount:a.value});});return out;}
function scanRegister(){const inp=document.createElement('input');inp.type='file';inp.accept='image/*';inp.style.display='none';document.body.appendChild(inp);Lock.hold=Date.now()+300000;
 inp.addEventListener('change',async()=>{const f=inp.files&&inp.files[0];inp.remove();if(!f)return;const bid=Busy.show('Reading the page…');let rows=[],url='';
  try{url=await billImage(f);const text=await ocrText(url.split(',')[1]);if(text===undefined){Busy.hide(bid);toast('Reading photos works in the Android app','info');return;}rows=parseRegister(text);}catch(e){}Busy.hide(bid);registerSheet(rows,url);});inp.click();}
function registerSheet(rows,url){const c=S.cash||{},old=c.day?U.addDays(c.day,-1):U.today();
 const row=(r={name:'',amount:0})=>`<div class="rg-row"><input class="rg-n" maxlength="60" value="${esc(r.name)}" placeholder="Name" aria-label="Name"><div class="amount-input"><b>Rs</b><input class="rg-a" inputmode="decimal" value="${r.amount?esc(U.amtStr(r.amount)):''}" placeholder="0" aria-label="Amount"></div><button type="button" class="icon-btn rg-x" aria-label="Remove">${I('x')}</button></div>`;
 const el=Sheet.open('Entries from the register',`<p class="lead">${rows.length?`Found ${rows.length} ${rows.length===1?'line':'lines'}. Check each name and amount, then save.`:'Nothing could be read. Write the lines yourself, or try a clearer photo.'}</p><div id="rg-err"></div><form id="rgf" novalidate>
 <div class="field"><span>These people</span><div class="chips wrap"><label class="chip"><input type="radio" name="dir" value="lent" checked>Owe me</label><label class="chip"><input type="radio" name="dir" value="borrowed">I owe them</label></div></div>
 <label class="field"><span>Date of these records</span><input type="date" name="date" value="${esc(old)}" max="${U.today()}"><small>Old records do not change your balance when this date is before ${c.day?esc(U.fmtShort(c.day)):'the day you set your balance'}.</small></label>
 <div id="rg-list">${(rows.length?rows:[{name:'',amount:0}]).map(row).join('')}</div><button type="button" class="btn sm secondary" id="rg-add">${I('plus','sm')}Add a line</button></form>
 <div class="sheet-actions"><button class="btn secondary" data-act="sheet-close">Cancel</button><button class="btn primary" id="rg-go">Save all</button></div>`);
 const list=el.querySelector('#rg-list');el.querySelector('#rg-add').addEventListener('click',()=>list.insertAdjacentHTML('beforeend',row()));list.addEventListener('click',e=>{const x=e.target.closest('.rg-x');if(x)x.closest('.rg-row').remove();});
 el.querySelector('#rg-go').addEventListener('click',async()=>{const f=el.querySelector('#rgf'),dir=f.dir.value,date=f.date.value,e=[];
  const rs=[...list.querySelectorAll('.rg-row')].map(r=>({n:r.querySelector('.rg-n').value.trim(),a:U.parseAmount(r.querySelector('.rg-a').value||'')})).filter(r=>r.n||r.a.value);
  if(!rs.length)e.push('Add at least one line');rs.forEach((r,i)=>{if(!r.n)e.push(`Line ${i+1}: write the name`);if(!r.a.ok||!r.a.value)e.push(`Line ${i+1}: write the amount`);});if(!U.validDate(date)||date>U.today())e.push('Choose a valid date');
  if(e.length){el.querySelector('#rg-err').innerHTML=`<div class="errors">${e.map(esc).join('<br>')}</div>`;Sheet.body(el).scrollTop=0;return;}
  let rid=null;if(url)try{rid=await Files.add(dataFile(url,'register.jpg'));}catch(err){}
  const now=new Date().toISOString(),gid=U.uid('g'),tot=rs.reduce((s,r)=>s+r.a.value,0);
  if(commit(s=>{rs.forEach(r=>{let p=s.people.find(x=>x.name.toLowerCase()===r.n.toLowerCase());if(!p){p={id:U.uid('p'),name:r.n.slice(0,60),phone:'',notes:'',createdAt:now};s.people.push(p);audit('create','person',p.id,'Added person '+p.name);}
    const L=Object.assign(baseLoan(),{id:U.uid('ln'),title:(dir==='lent'?'Given to ':'Taken from ')+p.name,direction:dir,personId:p.id,sourceType:'person',receivedPaisa:r.a.value,startDate:date,paymentMethod:'Cash',notes:'From written register',attachments:rid?[rid]:[],createdAt:now});s.loans.push(L);
    s.transactions.push({id:U.uid('tx'),type:'principal',loanId:L.id,personId:p.id,amountPaisa:r.a.value,date,method:'Cash',reference:'',note:'From written register',groupId:gid,createdAt:now});});
   audit('create','import',gid,`Register page: ${rs.length} entries, ${fmtMoney(tot)}`);})){Sheet.closeAll();toast(`Saved ${rs.length} ${rs.length===1?'entry':'entries'}`,'success');render();}});}

/* ---------- Automation page ---------- */
function a9Row(k,t,s,on,extra){return `<label class="set-row"><div><div class="t">${t}</div><div class="s">${s}</div>${extra||''}</div><span class="switch"><input type="checkbox" data-a9="${k}" ${on?'checked':''}><span></span></span></label>`;}
function vAuto9(){const o=A9(),and=!!window.AndroidBridge,sb=S.settings.smsBal||{},ca=COLA(),since=U.addDays(U.today(),-14);
 const recent=S.transactions.filter(t=>!t.voided&&t.auto9&&t.auto9.k!=='undone'&&(t.createdAt||'').slice(0,10)>=since).sort((a,b)=>a.createdAt<b.createdAt?1:-1).slice(0,30);
 const bals=Object.entries(sb).map(([k,b])=>{const lbl=(ACCTS.find(a=>a[0]===k)||[,k])[1],d=b.v-b.app;return `<div class="li"><div class="li-main"><div class="li-t">${esc(lbl)}: ${esc(pm(b.v))} in the bank SMS</div><div class="li-s">${b.multi?'More than one bank sends SMS, so this is not compared':Math.abs(d)<100?'Same as the app':'App '+esc(pm(b.app))+', difference '+esc(pm(Math.abs(d)))}, ${esc(colWhen(b.at))}</div></div>${!b.multi&&Math.abs(d)>=100?`<button class="btn sm secondary" data-a9-usebal="${esc(k)}">Use it</button>`:''}</div>`;}).join('');
 return moreBack()+head('Automation','What the app does by itself')+`
 <section class="card"><h2>Bank messages</h2>
 ${a9Row('match','Match money to people','Money from someone who owes you, or for Collection, is put against their record. Money you send to someone you owe is counted as paying them back.',o.match)}
 ${a9Row('self','My own transfers','Money between your own accounts is not counted as income or spending.',o.self,`<div class="a9-names">${ownNames().map(n=>`<span class="chip on">${esc(n)}${(S.settings.ownNames||[]).includes(n)?` <button type="button" data-a9-rmname="${esc(n)}" aria-label="Remove ${esc(n)}">${I('x','sm')}</button>`:''}</span>`).join('')}<button type="button" class="chip" data-a9-addname>${I('plus','sm')}Add a name</button></div>`)}
 ${a9Row('dup','Join with what I wrote','If you already wrote the same payment, the bank SMS is joined to it instead of adding it twice. ATM cash always moves from bank to cash.',o.dup)}
 ${a9Row('bal','Check the bank balance','Bank SMS that show the available balance are compared with the app.',o.bal)}
 ${bals?`<div class="list">${bals}</div>`:''}</section>
 <section class="card"><h2>Messages and calls</h2>
 <div class="set-row"><div><div class="t">Collection SMS by itself</div><div class="s">${ca.on?`On, day ${ca.day} at ${esc(fmtTime(ca.time))}`:'Off'}${sendSmsState()==='ask'&&ca.on?'. Needs SMS permission.':''}</div></div><button class="btn sm secondary" data-a9-colauto>Set up</button></div>
 <p class="hint">For a loan: open it, tap Reminder, choose SMS and tick “Send by itself”.</p>
 ${a9Row('call','Show who is calling','When someone with an open hisaab calls, a note shows what is open with them.',o.call&&callState()==='on',and?'':'<small>Android app only</small>')}</section>
 <section class="card"><h2>Pictures</h2>
 ${a9Row('scr','Read payment screenshots','New screenshots of JazzCash, Easypaisa and bank receipts are offered as entries when you open the app.',o.scr,and?'':'<small>Android app only</small>')}
 <div class="set-row"><div><div class="t">Photo of a written register</div><div class="s">Turn a page of your khata into entries.</div></div><button class="btn sm secondary" data-a9-reg>Scan page</button></div>
 <div class="set-row"><div><div class="t">Split a bill</div><div class="s">You or someone else paid; shares become what people owe.</div></div><button class="btn sm secondary" data-act="split">Split</button></div></section>
 <section class="card"><h2>Done for you, last 14 days</h2>${recent.length?`<div class="list a9-list">${recent.map(t=>`<div class="li"><div class="li-main"><div class="li-t">${esc(auto9Text({k:t.auto9.k,id:t.id}))}</div><div class="li-s">${esc(U.fmtShort(t.date))}</div></div><button class="btn sm secondary" data-a9-undo="${esc(t.id)}">Undo</button></div>`).join('')}</div>`:'<p class="hint">Nothing yet. Bank messages that are sorted by themselves will show here.</p>'}</section>`;}
document.addEventListener('change',e=>{const c=e.target;if(c&&c.dataset&&c.dataset.a9)a9Toggle(c.dataset.a9,c.checked);});
document.addEventListener('click',async e=>{const t=e.target.closest&&e.target.closest('[data-a9-colauto],[data-a9-reg],[data-a9-addname],[data-a9-rmname]');if(!t)return;
 if(t.hasAttribute('data-a9-colauto'))openColAuto();else if(t.hasAttribute('data-a9-reg'))scanRegister();
 else if(t.hasAttribute('data-a9-addname')){const n=await askText('Your name as the bank writes it','Name, e.g. MUHAMMAD ARSLAN','text');if(n&&n.trim())commit(s=>{s.settings.ownNames=[...new Set([...(s.settings.ownNames||[]),n.trim().toUpperCase()])];});render();}
 else{const n=t.dataset.a9Rmname;commit(s=>{s.settings.ownNames=(s.settings.ownNames||[]).filter(x=>x!==n);});render();}});

/* ---------- wiring ---------- */
document.addEventListener('DOMContentLoaded',()=>{
 if(typeof ROUTES==='object'){ROUTES.auto9=vAuto9;}
 if(Array.isArray(NAV)&&!NAV.some(n=>n[0]==='auto9'))NAV.splice(NAV.findIndex(n=>n[0]==='balcheck')+1,0,['auto9','Automation','refresh','Money']);
 if(typeof MORE_DESC==='object')MORE_DESC.auto9='Bank messages, SMS, calls and screenshots by themselves';
 /* scheduled items: loans that send by themselves, and collection */
 const b=Alerts.build.bind(Alerts);Alerts.build=function(){const out=b();try{if(S.settings.notify)out.push(...colAutoItems());}catch(e){}out.sort((a,c)=>a.at-c.at);return out.slice(0,200);};
 const c=Alerts.collect.bind(Alerts);Alerts.collect=function(){c();setTimeout(scrScan,2500);callPush();};
 /* the other person's confirmation shows on the entry */
 const od=window.openTxDetail;if(typeof od==='function')window.openTxDetail=openTxDetail=function(id){const r=od.apply(this,arguments);const t=S.transactions.find(x=>x.id===id);
  if(t&&t.peerAck){const b=Sheet.body();if(b&&!b.querySelector('.ack-chip'))b.insertAdjacentHTML('afterbegin',ackChip(t));}return r;};
 callPush();});
