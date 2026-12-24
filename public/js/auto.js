'use strict';
/* Things that happen by themselves: loan markup, phone notifications and friendly SMS reminders */
const EVERY={day:['Every day','daily',1],three:['Every 3 days','every 3 days',3],week:['Every week','weekly',7],half:['Every 15 days','every 15 days',15],month:['Every month','monthly',0]};
const stepDate=(from,key,i,n)=>key==='month'?U.addMonths(from,i):U.addDays(from,i*(key==='custom'?n:EVERY[key][2]));

/* ---------- Markup ----------
   Each period that passes while money is still unpaid adds one interest entry. The entry's id comes
   from the loan and date, so two phones always create the same one, never two. A deleted or corrected
   markup entry is left as the user made it. */
const Markup={
 ok:l=>!!(l&&l.markup&&l.markup.pct>0&&EVERY[l.markup.every]&&U.validDate(l.markup.from)),
 pct:m=>(m.pct/100).toString()+'%',
 label:l=>`${Markup.pct(l.markup)} ${EVERY[l.markup.every][1]}`,
 id:(l,d)=>'tx_mk_'+l.id+'_'+d.replace(/-/g,''),
 amount(l,list,date){let orig=0,left=0;for(const t of list){if(t.voided||t.date>date)continue;if(t.type==='principal'||t.type==='advance'){orig+=t.amountPaisa;left+=t.amountPaisa;}else if(t.type==='repayment')left-=t.amountPaisa;else if((t.type==='adjustment'||t.type==='settlement')&&t.bucket!=='charges')left+=t.delta;}
  return left<=0?0:Math.round((l.markup.base==='orig'?orig:left)*l.markup.pct/10000);},
 /* dates from `after` (exclusive) to `upto` */
 dates(l,upto,after){const o=[];for(let i=1;i<=1500;i++){const d=stepDate(l.markup.from,l.markup.every,i);if(d>upto)break;if(!after||d>after)o.push(d);}return o;},
 run(){
  if(!Session.uid||Sync.firstLoad)return false;const today=U.today();const ls=S.loans.filter(l=>!l.deleted&&isOpen(l)&&this.ok(l));if(!ls.length)return false;
  const by={};S.transactions.forEach(t=>{if(t.loanId)(by[t.loanId]=by[t.loanId]||[]).push(t);});const add=[];let ch=false;
  for(const l of ls){const list=by[l.id]||[];const have=new Map(list.filter(t=>t.auto==='markup').map(t=>[t.id,t]));const want=new Set();
   for(const d of this.dates(l,today)){const a=this.amount(l,list,d);if(a<=0)continue;const id=this.id(l,d),t=have.get(id);want.add(id);const note='Markup '+this.label(l);
    if(!t){add.push({id,type:'interest',loanId:l.id,personId:l.personId||null,amountPaisa:a,date:d,note,method:'',reference:'',createdAt:d+'T00:00:00.000Z',auto:'markup'});continue;}
    if(t.edits&&t.edits.length)continue;
    if(t.voided){if(t.voidReason==='auto'){delete t.voided;delete t.voidedAt;delete t.voidReason;t.amountPaisa=a;t.note=note;ch=true;}}
    else if(t.amountPaisa!==a||t.note!==note){t.amountPaisa=a;t.note=note;ch=true;}}
   have.forEach((t,id)=>{if(!want.has(id)&&!t.voided&&!(t.edits&&t.edits.length)){t.voided=true;t.voidedAt=t.createdAt;t.voidReason='auto';ch=true;}});}
  if(!ch&&!add.length)return false;S.transactions.push(...add);VER++;try{Store.save(S);}catch(e){console.error(e);}Sync.touch();return true;
 },
 next(l){const d=this.dates(l,U.addMonths(U.today(),2),U.today())[0];if(!d)return null;const a=this.amount(l,S.transactions.filter(t=>t.loanId===l.id),d);return a>0?{d,a}:null;},
 form(l,isNew){const m=l&&l.markup||{};return `<div class="form-section"><h4>Markup</h4><p class="hint" style="margin:-8px 0 12px">If it is not paid, the amount grows by itself.</p><div class="row2"><label class="field"><span>Markup %</span><input name="mkPct" inputmode="decimal" maxlength="6" value="${m.pct?esc(String(m.pct/100)):''}" placeholder="e.g. 5"></label><label class="field"><span>Added</span><select name="mkEvery">${opts(Object.entries(EVERY).map(([k,v])=>[k,v[0]]),m.every||'week')}</select></label></div><div data-mk class="${m.pct?'':'hide'}"><div class="row2"><label class="field"><span>Counted on</span><select name="mkBase">${opts([['left','What is still unpaid'],['orig','Full loan amount']],m.base||'left')}</select></label><label class="field"><span>Count from</span><input type="date" name="mkFrom" value="${esc(m.from||(isNew?'':U.today()))}"><small>${isNew?'Empty means the loan’s start date':''}</small></label></div><div class="preview"><span>Added ${'<b id="mk-when"></b>'}</span><span class="num" id="mk-prev"></span></div></div></div>`;},
 wire(el){const f=el.querySelector('#lf');const up=()=>{const p=Markup.parse(f.mkPct.value);f.querySelector('[data-mk]').classList.toggle('hide',!p);const a=U.parseAmount(f.principal.value);f.querySelector('#mk-when').textContent=EVERY[f.mkEvery.value][0].toLowerCase();f.querySelector('#mk-prev').textContent=p&&a.ok?fmtMoney(Math.round(a.value*p/10000)):'—';};f.addEventListener('input',()=>setTimeout(up));f.addEventListener('change',up);up();},
 parse(v){v=String(v||'').replace('%','').trim();if(!/^\d{1,3}(\.\d{1,2})?$/.test(v))return 0;const[w,d='']=v.split('.');return Number(w)*100+Number((d+'00').slice(0,2));},
 read(d,errs){const v=String(d.mkPct||'').trim();if(!v||/^0+(\.0*)?%?$/.test(v))return null;const p=this.parse(v);if(!p||p>10000){errs.push('Markup must be between 0.01% and 100%');return null;}const from=U.validDate(d.mkFrom)?d.mkFrom:d.startDate;if(U.validDate(d.startDate)&&from<d.startDate)errs.push('Markup cannot start before the loan');return{pct:p,every:EVERY[d.mkEvery]?d.mkEvery:'week',base:d.mkBase==='orig'?'orig':'left',from};}
};

/* ---------- Friendly messages ---------- */
const MSG={
 ur:['Roman Urdu','Assalam o Alaikum {name}! Umeed hai aap khairiyat se honge. Bas yaad dilana tha ke aap ki taraf mere {amount} baqi hain. Jab aasani ho to wapis kar dein. Agar de chuke hain to mujhe bata dein. Shukriya, {me}'],
 en:['English','Hello {name}, hope you are well. Just a friendly reminder that {amount} is still to be returned to me. Please send it when it is easy for you. If you have already paid, let me know. Thank you, {me}']
};
const REM_FOOT='\n\nThis is an automatic reminder sent by Mehar Finance.';
/* the message a person actually gets from a reminder */
const remMsg=(l,tpl)=>msgFill(l,tpl).trim()+REM_FOOT;
function msgFill(l,tpl){const p=l.personId&&getPerson(l.personId);const first=p?p.name.replace(/\(.*?\)/g,'').trim():'';return String(tpl||MSG.ur[1]).replace(/\{name\}/g,first).replace(/\{amount\}/g,fmtMoney(Math.max(0,info(l).b.totalOwed))).replace(/\{me\}/g,S.settings.userName||'');}
const remLabel=r=>r.every==='custom'?`Every ${r.n} days`:EVERY[r.every][0];
function remDates(l,max){const r=l.rem,o=[];if(!r||!r.on||!U.validDate(r.from))return o;const t=U.today();for(let i=0;i<3000&&o.length<max;i++){const d=stepDate(r.from,r.every,i,r.n||1);if(r.to&&d>r.to)break;if(d<t)continue;o.push(d);}return o;}
const at=(d,tm)=>{const[y,m,dd]=d.split('-').map(Number),[h,mi]=String(tm||'09:00').split(':').map(Number);return new Date(y,m-1,dd,h,mi).getTime();};
const fmtTime=t=>{const[h,m]=String(t).split(':').map(Number);return `${h%12||12}:${U.pad(m)} ${h<12?'AM':'PM'}`;};

const remVia=r=>r.via||(r.sms?'sms':'none');
const REM_WORD={sms:'SMS alert',wa:'WhatsApp alert',none:'Reminder'};
/* exact moment of the next reminder, or 0 */
function remNext(l){for(const d of remDates(l,2)){const t=at(d,l.rem.time);if(t>Date.now())return t;}return 0;}
const cdText=ms=>{let s=Math.max(0,Math.ceil((ms-Date.now())/1000));if(!s)return 'now';const d=Math.floor(s/86400);s%=86400;const h=Math.floor(s/3600),m=Math.floor(s%3600/60);return (d?d+(d===1?' day ':' days '):'')+`${U.pad(h)}:${U.pad(m)}:${U.pad(s%60)}`;};
const fmtWhen=ms=>{const x=new Date(ms),d=U.fromDate(x);return `${d===U.today()?'Today':d===U.addDays(U.today(),1)?'Tomorrow':U.fmtDate(d)}, ${fmtTime(U.pad(x.getHours())+':'+U.pad(x.getMinutes()))}`;};
const waLink=(ph,text)=>{let n=String(ph||'').replace(/\D/g,'');if(n.startsWith('00'))n=n.slice(2);if(n.startsWith('0'))n='92'+n.slice(1);else if(n.length===10&&n.startsWith('3'))n='92'+n;return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;};
/* live countdowns */
setInterval(()=>{if(document.hidden)return;$$('[data-cd]').forEach(e=>{const t=+e.dataset.cd;e.textContent=cdText(t);if(Date.now()-t>3000&&!e.dataset.end){e.dataset.end='1';if(e.closest('#view'))setTimeout(softRender,2000);}});},1000);
/* send the reminder right away, without waiting for the set time */
function remSendNow(id,via,tpl){const l=getLoan(id);if(!l)return;const p=l.personId&&getPerson(l.personId);via=via||(l.rem?remVia(l.rem):'sms');tpl=tpl||(l.rem&&l.rem.msg)||MSG.ur[1];
 if(!p||!p.phone){toast('Add a phone number for this person first','error');return;}if(via==='none')via='sms';const msg=remMsg(l,tpl),ph=Contacts.clean(p.phone);
 const done=()=>{commit(s=>{audit('create','loan',id,`Reminder sent now by ${via==='wa'?'WhatsApp':'SMS'} to ${p.name}`);});};
 if(via==='wa'){Lock.hold=Date.now()+300000;if(window.AndroidBridge)location.href=waLink(ph,msg);else window.open(waLink(ph,msg),'_blank','noopener');done();return;}
 colSms(ph,msg,p.name,done);}
function openRemSet(id){const l=getLoan(id);if(!l||!l.rem)return;const n=remNext(l),v=l.direction==='lent'?remVia(l.rem):'none',p=l.personId&&getPerson(l.personId);if(!n)return;
 Sheet.open('Reminder is set',`<div class="cd-hero"><span class="li-ic ${v==='none'?'br':'in'}">${I(v==='sms'?'msg':v==='wa'?'phone':'bell')}</span><p>${REM_WORD[v]}${v!=='none'&&p?' to '+esc(p.name):''} in</p><b data-cd="${n}">${cdText(n)}</b><small>${fmtWhen(n)}</small></div>${v==='wa'?`<div class="note info">${I('info')}<div>When the alert comes, tap it and press send in WhatsApp.</div></div>`:v==='sms'?'<p class="hint" style="text-align:center">You can close the app. It will still be sent.</p>':''}<div class="sheet-actions"><button class="btn primary" data-act="sheet-close">Done</button></div>`);}

/* ---------- Phone alerts, even when the app is closed ---------- */
const Alerts={_t:null,_last:'',
 phone:()=>!!(window.AndroidBridge&&AndroidBridge.setSchedule),
 state(){try{return AndroidBridge.notifyState();}catch(e){return 'none';}},
 sms(){try{return AndroidBridge.smsState();}catch(e){return 'none';}},
 /* Everything due in the next two months, newest facts, soonest first */
 build(){
  const out=[],now=Date.now()-60000,end=Date.now()+62*864e5,tm=S.settings.notifyTime||'09:00',hide=S.settings.hideBalances;const amt=p=>hide?'the amount':fmtMoney(p);
  const put=(id,when,title,text,href,x)=>{if(when>now&&when<end)out.push(Object.assign({id:id+'@'+when,at:when,title,text,href},x||{}));};
  if(!S.settings.notify)return out;const today=U.today(),lead=+S.settings.reminderDays||7;
  for(const l of loans()){if(!isOpen(l))continue;const x=info(l),o=x.b.totalOwed;if(o<=0)continue;const lent=l.direction==='lent',who=counterparty(l),href='#/loan/'+l.id;
   if(l.rem&&l.rem.on){const p=l.personId&&getPerson(l.personId);const v=remVia(l.rem),send=v!=='none'&&lent&&p&&p.phone&&l.rem.dev===Sync.dev;
    remDates(l,30).forEach(d=>put('r:'+l.id,at(d,l.rem.time),send?(v==='wa'?`Send WhatsApp to ${who}`:`Send SMS to ${who}`):lent?`Ask ${who} for money`:`Pay ${who}`,send?(v==='wa'?`Tap to open WhatsApp. The message for ${amt(o)} is ready, just press send.`:`Tap to open messages. The SMS for ${amt(o)} is ready, just press send.`):lent?`You will get ${amt(o)} from ${who}.`:`You have to pay ${amt(o)}.`,href,!send?null:v==='wa'?{wa:waLink(p.phone,remMsg(l,l.rem.msg)),who}:{phone:Contacts.clean(p.phone),sms:remMsg(l,l.rem.msg),who,auto:!!l.rem.auto}));}
   else if(!l.archived)x.rows.forEach(r=>{if(!['overdue','due-soon','upcoming'].includes(r.status))return;const k=`inst:${l.id}:${r.date}`,st=S.reminderState[k]||{};if(st.dismissed)return;
     const days=r.days<0?[0,1,2,3,4].map(n=>U.addDays(today,n*3)):[U.addDays(r.date,-lead),U.addDays(r.date,-1),r.date,U.addDays(r.date,3)];
     [...new Set(days)].forEach(d=>{if(st.snoozeUntil&&d<st.snoozeUntil)return;const n=U.daysBetween(d,r.date);put('i:'+l.id+r.n,at(d,tm),lent?`${who}: money ${n<0?'is late':n===0?'is due today':'is due soon'}`:`${who}: payment ${n<0?'is late':n===0?'is due today':'is due soon'}`,`${amt(r.remaining)} ${n<0?'was due':'is due'} on ${U.fmtShort(r.date)}.`,href);});});
   if(Markup.ok(l)){const list=S.transactions.filter(t=>t.loanId===l.id);let tot=o;Markup.dates(l,U.addDays(today,60),today).slice(0,12).forEach(d=>{const a=Markup.amount(l,list,d);if(a<=0)return;const y=U.addDays(d,-1);
     if(l.markup.every!=='day')put('b:'+l.id,at(y,tm),lent?`${who}: markup tomorrow`:`Pay ${who} before tomorrow`,lent?`${amt(a)} will be added tomorrow if not paid.`:`${amt(a)} markup will be added tomorrow if it is not paid.`,href);
     tot+=a;put('m:'+l.id,at(d,tm),`${who}: ${amt(a)} markup added`,lent?`You will now get ${amt(tot)}.`:`You now have to pay ${amt(tot)}.`,href);});}
  }
  S.reminders.forEach(r=>{if(r.done||r.deleted)return;const st=S.reminderState['custom:'+r.id]||{};const d=st.snoozeUntil&&st.snoozeUntil>r.date?st.snoozeUntil:r.date;put('c:'+r.id,at(d,r.time||tm),r.title,r.note||'Reminder from Mehar Finance','#/reminders');});
  const dn=S.settings.dailyNudge==null?'21:30':S.settings.dailyNudge;if(dn&&S.settings.trackExpenses!==false)[0,1,2,3].forEach(k=>{const d=U.addDays(today,k);if(k===0&&S.transactions.some(t=>!t.voided&&(t.createdAt||'').slice(0,10)===today&&U.fromDate(new Date(t.createdAt))===today))return;put('dn:'+d,at(d,dn),"Today's money",'Did you add what you spent or received today? Tap to add it.','#/add');});
  {const me=U.addDays(U.addMonths(today.slice(0,7)+'-01',1),-1);if(S.transactions.length)put('mb:'+me,at(me,'20:00'),'Match your balance with the bank','End of the month: check that the app shows the same as your bank. Tap to check.','#/balcheck');}
  if(typeof bills==='function')bills().filter(b=>!b.paid).forEach(b=>{put('bill2:'+b.id,at(U.addDays(b.due,-2),'10:00'),`${b.co} bill due in 2 days`,`${fmtMoney(b.amt)} due on ${U.fmtShort(b.due)}. Tap to pay.`,'#/bills');put('bill0:'+b.id,at(b.due,'10:00'),`${b.co} bill due today`,`${fmtMoney(b.amt)}. Tap to pay.`,'#/bills');});
  if(S.transactions.length)[1,2].forEach(k=>{const first=U.addMonths(today.slice(0,7)+'-01',k),pm=U.addMonths(first,-1).slice(0,7);put('ms:'+pm,at(first,tm),`${U.fmtMonth(pm+'-01')} summary is ready`,'Money in, money out and where it went. Tap to see it.','#/month/'+pm);});
  out.sort((a,b)=>a.at-b.at);return out.slice(0,200);
 },
 push(){clearTimeout(this._t);this._t=setTimeout(()=>this.flush(),150);},
 flush(){clearTimeout(this._t);if(!this.phone()||!Session.uid||Sync.firstLoad||BOOK)return;let j='[]';try{j=JSON.stringify(this.build());}catch(e){console.error(e);return;}const k=Session.uid+U.today()+j;if(k===this._last)return;this._last=k;try{AndroidBridge.setSchedule(j);}catch(e){}},
 clear(){clearTimeout(this._t);this._last='';if(this.phone())try{AndroidBridge.setSchedule('[]');}catch(e){}},
 /* On opening: note what the phone sent while the app was closed */
 collect(){if(!this.phone())return;let a=[];try{a=JSON.parse(AndroidBridge.takeSent()||'[]');}catch(e){}if(a.length)commit(s=>{a.forEach(x=>audit('sms','app','',x.ok?`SMS reminder sent to ${x.who}`:`SMS reminder to ${x.who} was not sent`,{ts:new Date(x.at).toISOString()}));});
  if(S.settings.notify&&this.state()==='ask'&&!localStorage.getItem('mf.askedNotify')){localStorage.setItem('mf.askedNotify','1');setTimeout(()=>AndroidBridge.askNotify(),1800);}
  try{const r=AndroidBridge.takeRoute();if(r==='#/add')setTimeout(()=>openTx({}),250);else if(r==='#/search')setTimeout(()=>openSmartSearch(),250);else if(/^#\/tx\//.test(r)){const id=decodeURIComponent(r.slice(5));const openIt=n=>{const t=S.transactions&&S.transactions.find(x=>x.id===id);if(t)openTxDetail(id);else if(n>0)setTimeout(()=>openIt(n-1),600);else location.hash='#/transactions';};setTimeout(()=>openIt(6),400);}else if(/^#\/[\w/%-]+$/.test(r))location.hash=r;}catch(e){}try{const t=AndroidBridge.takeShared&&AndroidBridge.takeShared();if(t)setTimeout(()=>openSmsEntry(t),300);}catch(e){}setTimeout(()=>AutoBk.run(),4000);setTimeout(()=>BankSms.pull(),900);}
};
window.MFRoute=()=>{if(Session.uid&&!Lock.locked)Alerts.collect();};
window.MFPerm=(what,ok)=>{const f=Alerts['_'+what];Alerts['_'+what]=null;if(f)f(ok);if(what==='notify'){Alerts.push();softRender();}if(what==='sms')softRender();};
/* runs after every change, sync and day change */
let AUTO_T=null;function autoKick(){clearTimeout(AUTO_T);AUTO_T=setTimeout(()=>{if(Markup.run())softRender();Alerts.push();},120);}

/* ---------- Reminder set-up for one loan ---------- */
function openLoanReminder(id){
 const l=getLoan(id);if(!l)return;const lent=l.direction==='lent',p=l.personId&&getPerson(l.personId),r=Object.assign({on:true,every:'week',n:2,from:U.today(),to:'',time:'10:00',sms:false,msg:MSG.ur[1]},l.rem||{});
 const can=Alerts.phone()&&Alerts.sms()!=='none',hasNo=!!(p&&p.phone);let via=remVia(r);if((via==='sms'&&!can)||(via==='wa'&&!Alerts.phone())||!hasNo)via='none';
 const el=Sheet.open(lent?'Remind '+counterparty(l):'Remind me to pay',`<div id="lr-err"></div><form id="lrf" novalidate>
 <div class="field"><span>How often</span><div class="chips wrap">${Object.entries(EVERY).map(([k,v])=>[k,v[0]]).concat([['custom','Custom']]).map(([k,t])=>`<label class="chip"><input type="radio" name="every" value="${k}" ${r.every===k?'checked':''}>${t}</label>`).join('')}</div></div>
 <label class="field ${r.every==='custom'?'':'hide'}" id="lr-n"><span>Every how many days?</span><input name="n" inputmode="numeric" maxlength="3" value="${esc(r.n||2)}"></label>
 <div class="row2"><label class="field"><span>Start date</span><input type="date" name="from" value="${esc(r.from<U.today()&&!l.rem?U.today():r.from)}"></label><label class="field"><span>End date (optional)</span><input type="date" name="to" value="${esc(r.to||'')}"></label></div>
 <label class="field"><span>Time</span><input type="time" name="time" value="${esc(r.time)}"></label><div class="cd-box" id="lr-cd"></div>
 ${lent?`<div class="field"><span>Send the message by</span><div class="via">${[['sms','SMS','msg','You tap send',can],['wa','WhatsApp','phone','You tap send',Alerts.phone()],['none','Only me','bell','No message',true]].map(([k,t,ic,d,ok])=>`<label class="${ok&&(k==='none'||hasNo)?'':'off'}"><input type="radio" name="via" value="${k}" ${via===k?'checked':''} ${ok&&(k==='none'||hasNo)?'':'disabled'}>${I(ic)}<b>${t}</b><small>${d}</small></label>`).join('')}</div><small>${!Alerts.phone()?'Messages are sent from the Android app':!hasNo?'Add a phone number for this person first':'To '+esc(p.phone)+', until the money is back'}</small></div>
 <div id="lr-sms" class="${via==='none'?'hide':''}"><div class="note info hide" id="lr-wa">${I('info')}<div>WhatsApp does not let apps send by themselves. At the set time you get an alert. Tap it, the message is already written, then press send.</div></div><div class="chips wrap">${Object.entries(MSG).map(([k,v])=>`<button type="button" class="chip" data-lang="${k}">${v[0]}</button>`).join('')}</div><label class="field"><span>Message</span><textarea name="msg" rows="6" maxlength="400">${esc(r.msg)}</textarea><small>{name}, {amount} and {me} are filled in for you</small></label><div class="bubble" id="lr-pv"></div><p class="hint" id="lr-cost">At the set time you get an alert. Tap it, your messages app opens with the SMS written, then press send.</p><label class="check" id="lr-auto"><input type="checkbox" name="auto" ${r.auto?'checked':''}><span><b>Send by itself</b>, without opening messages. Normal SMS charges apply.</span></label></div>`:''}
 ${lent?'<button type="button" class="btn secondary block hide" id="lr-now"></button>':''}</form><div class="sheet-actions">${l.rem&&l.rem.on?'<button class="btn danger-ghost" id="lr-off">Turn off</button>':'<button class="btn secondary" data-act="sheet-close">Cancel</button>'}<button class="btn primary" id="lr-go">Save reminder</button></div>`);
 const f=el.querySelector('#lrf'),q=s=>el.querySelector(s);const up=()=>{q('#lr-n').classList.toggle('hide',f.every.value!=='custom');const v=f.via?f.via.value:'none';if(f.via){q('#lr-sms').classList.toggle('hide',v==='none');q('#lr-wa').classList.toggle('hide',v!=='wa');q('#lr-cost').classList.toggle('hide',v!=='sms'||!!(f.auto&&f.auto.checked));q('#lr-auto').classList.toggle('hide',v!=='sms'||(typeof sendSmsState==='function'&&sendSmsState()==='none'));q('#lr-pv').textContent=remMsg(l,f.msg.value);q('#lr-now').classList.toggle('hide',v==='none');q('#lr-now').innerHTML=I(v==='wa'?'phone':'msg','sm')+(v==='wa'?'Send on WhatsApp now':'Send SMS now');}
  const nx=U.validDate(f.from.value)&&/^\d\d:\d\d$/.test(f.time.value)?remNext({rem:{on:true,every:f.every.value,n:Math.max(1,Number(f.n.value)||1),from:f.from.value,to:U.validDate(f.to.value)?f.to.value:'',time:f.time.value}}):0;q('#lr-cd').className='cd-box'+(nx?'':' none');q('#lr-cd').innerHTML=nx?`<span>${REM_WORD[v]} in</span><b data-cd="${nx}">${cdText(nx)}</b><small>${fmtWhen(nx)}</small>`:'<span>This time has already passed. Choose a later time or end date.</span>';};f.addEventListener('change',up);f.addEventListener('input',up);up();
 $$('[data-lang]',el).forEach(b=>b.addEventListener('click',()=>{f.msg.value=MSG[b.dataset.lang][1];up();}));
 const now=q('#lr-now');if(now)now.addEventListener('click',()=>remSendNow(id,f.via.value,f.msg.value.trim()));
 const off=q('#lr-off');if(off)off.addEventListener('click',()=>{if(commit(s=>{const L=s.loans.find(x=>x.id===id);L.rem=Object.assign({},L.rem,{on:false});audit('update','loan',id,'Reminders turned off for '+L.title);})){Sheet.close(el);toast('Reminder turned off','success');render();}});
 q('#lr-go').addEventListener('click',async()=>{const e=[];const d={on:true,every:f.every.value,n:Number(f.n.value)||1,from:f.from.value,to:f.to.value,time:f.time.value,via:f.via?f.via.value:'none',sms:!!(f.via&&f.via.value==='sms'),msg:f.msg?f.msg.value.trim():''};d.auto=!!(d.sms&&f.auto&&f.auto.checked);
  if(!U.validDate(d.from))e.push('Choose a start date');if(d.to&&(!U.validDate(d.to)||d.to<d.from))e.push('End date must be after the start date');if(!/^\d\d:\d\d$/.test(d.time))e.push('Choose a time');if(d.every==='custom'&&!(Number.isInteger(d.n)&&d.n>=1&&d.n<=365))e.push('Days must be between 1 and 365');
  if(d.sms&&(d.time<'08:00'||d.time>'21:00'))e.push('SMS can be sent between 8 AM and 9 PM only');if(d.via!=='none'&&!d.msg)e.push('Write a message');if(!e.length&&!remNext({rem:d}))e.push('This time has already passed. Choose a later time or end date.');
  if(e.length){q('#lr-err').innerHTML=`<div class="errors">${e.map(esc).join('<br>')}</div>`;Sheet.body(el).scrollTop=0;return;}

  if(Alerts.phone()&&Alerts.state()==='ask')AndroidBridge.askNotify();
  d.dev=Sync.dev;
  if(d.auto&&typeof askSendSms==='function')await new Promise(r=>askSendSms(()=>r()));
  if(commit(s=>{const L=s.loans.find(x=>x.id===id);L.rem=d;s.settings.notify=true;audit('update','loan',id,`Reminder set for ${L.title}: ${remLabel(d).toLowerCase()} at ${fmtTime(d.time)}${d.via==='sms'?', by SMS':d.via==='wa'?', by WhatsApp':''}`);})){Sheet.close(el);render();Alerts.flush();openRemSet(id);}});
}
function autoRemCard(){
 const ls=loans().filter(l=>isOpen(l)&&info(l).b.totalOwed>0);const on=ls.filter(l=>l.rem&&l.rem.on);
 return `<section class="card">${cardH('Automatic reminders')}${on.length?`<div class="list">${on.map(l=>{const n=remNext(l),vv=l.direction==='lent'?remVia(l.rem):'none';return `<button class="li" data-act="loan-rem" data-id="${esc(l.id)}"><div class="li-ic ${vv==='none'?'br':'in'}">${I(vv==='sms'?'msg':vv==='wa'?'phone':'bell')}</div><div class="li-main"><div class="li-t">${esc(counterparty(l))}</div><div class="li-s">${remLabel(l.rem)}, ${fmtTime(l.rem.time)}${vv==='sms'?', SMS':vv==='wa'?', WhatsApp':''}</div></div><div class="li-r">${n?`<b class="cd" data-cd="${n}">${cdText(n)}</b><small>left</small>`:'<small>finished</small>'}</div></button>`;}).join('')}</div>`:'<p class="quiet">Pick a loan and choose how often to be reminded. For money you gave, a friendly SMS can go out by itself.</p>'}${ls.length?`<button class="btn secondary block" style="margin-top:12px" data-act="rem-pick">${I('plus','sm')}Set a reminder for a loan</button>`:''}</section>`;
}
function alertCard(){
 const ph=Alerts.phone(),st=ph?Alerts.state():'none';
 return `<section class="card">${cardH('Alerts')}<div class="set-row"><div><div class="t">Phone notifications</div><div class="s">${ph?(st==='on'?'Come even when the app is closed':'Blocked by the phone. Tap Allow.'):'Alerts while closed need the Android app'}</div></div>${ph&&st!=='on'?'<button class="btn sm primary" data-act="ask-notify">Allow</button>':`<label class="switch"><input type="checkbox" data-bind="set-notify" ${S.settings.notify?'checked':''} aria-label="Notifications"><span></span></label>`}</div><div class="set-row"><div><div class="t">Alert time</div></div><input type="time" class="sel" data-bind="set-ntime" value="${esc(S.settings.notifyTime||'09:00')}" aria-label="Alert time"></div>${ph&&st==='on'?`<button class="btn secondary block" style="margin-top:10px" data-act="test-notify">Send a test alert</button>`:''}</section>`;
}
