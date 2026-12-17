'use strict';
/* 2.9.4: professional WhatsApp messages, "seen" on shared links, highlighted replies, promises from chat,
   payment receipts, a payment record for each person, loan sorting and reminders to many people at once. */

/* ---------------- Messages sent on WhatsApp ---------------- */
const WA_FOOT='_This is an automated message sent by Mehar Finance._';
function shareMsg(l,url){const name=counterparty(l),owed=Math.max(0,info(l).b.totalOwed);
 const body=l.direction==='lent'
  ?(owed>0?`Your outstanding balance of *${fmtMoney(owed)}* is still pending. Please visit the link below to verify your payment. If you find any issue, please reply on the same page.`
          :`Your account is fully settled. Thank you. You can see the complete statement on the link below.`)
  :(owed>0?`Here is the record of the amount I owe you. *${fmtMoney(owed)}* is still to be paid. Please check it on the link below and reply on the same page if anything is different.`
          :`The amount I owed you is fully paid. Thank you. You can see the complete statement on the link below.`);
 return `*Assalam-o-Alaikum ${name},*\n\n${body}\n\n${url}\n\n${WA_FOOT}`;}
function receiptMsg(t,l){const name=counterparty(l),amt=fmtMoney(t.amountPaisa),day=U.fmtDate(t.date),owed=Math.max(0,info(l).b.totalOwed),inn=cashFlow(t,l)>0,lent=l.direction==='lent';
 let body;
 if(lent&&inn)body=`We have received your payment of *${amt}* on ${day}. Thank you.\n\n`+(owed>0?`Remaining balance: *${fmtMoney(owed)}*`:`Your account is now fully settled.`);
 else if(lent)body=`I have given you *${amt}* on ${day}.\n\nTotal balance now: *${fmtMoney(owed)}*`;
 else if(!inn)body=`I have paid you *${amt}* on ${day}.\n\n`+(owed>0?`Remaining amount I owe: *${fmtMoney(owed)}*`:`This clears the full amount I owed you. Thank you.`);
 else body=`I have received *${amt}* from you on ${day}.\n\nTotal amount I owe now: *${fmtMoney(owed)}*`;
 const link=l.share&&!l.share.stopped?`\n\nFull statement: ${SHARE_URL(l.share.tok)}`:'';
 return `*Assalam-o-Alaikum ${name},*\n\n${body}${link}\n\n${WA_FOOT}`;}
const phoneFor=l=>{const p=l&&l.personId&&getPerson(l.personId);return p&&p.phone?Contacts.clean(p.phone):'';};
const waOpen=(l,msg)=>{const ph=phoneFor(l);openExt(ph?waLink(ph,msg):'https://wa.me/?text='+encodeURIComponent(msg));};
function markSent(id){commit(s=>{const X=s.loans.find(x=>x.id===id);if(X&&X.share)X.share=Object.assign({},X.share,{sentAt:new Date().toISOString()});});}

/* ---------------- Was the link opened? ---------------- */
function relTime(iso){const d=new Date(iso);if(!iso||isNaN(d))return '';const ld=d.toLocaleDateString('en-CA'),hm=d.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
 return ld===U.today()?'today '+hm:ld===U.addDays(U.today(),-1)?'yesterday '+hm:U.fmtShort(ld)+', '+hm;}
function seenText(l){if(!l||!l.share)return '';const a=ACK[l.id];
 if(a&&a.seenAt)return `Seen ${relTime(a.seenAt)}${a.views>1?` · opened ${a.views} times`:''}`;
 return l.share.sentAt?`Sent ${relTime(l.share.sentAt)} · not opened yet`:'Not opened yet';}
function seenChip(l){if(!l.share||l.share.stopped)return '';const a=ACK[l.id];return a&&a.seenAt?`<span class="badge seen">${I('eye','sm')}Seen</span>`:`<span class="badge unseen">Not opened</span>`;}
shareAck=async function(l,quiet){if(!l||!l.share)return;
 try{const j=await ownerFetch(SHARE_API+l.share.tok+'?'+['ack','ackAt','ackNote','seenAt','firstSeen','views','loanAck'].map(k=>'mask.fieldPaths='+k).join('&'));
  const f=(j&&j.fields)||{};try{const la=f.loanAck&&f.loanAck.mapValue&&f.loanAck.mapValue.fields;if(la&&typeof loanAckSync==='function'){const mp={};Object.entries(la).forEach(([k,v])=>{if(v&&v.stringValue)mp[k]=v.stringValue;});loanAckSync(l,mp);}}catch(e){}const g=k=>{const v=f[k];if(!v)return null;return v.stringValue!=null?v.stringValue:v.integerValue!=null?+v.integerValue:v.booleanValue!=null?v.booleanValue:null;};
  const prev=ACK[l.id],now={ack:g('ack'),at:g('ackAt')||'',note:g('ackNote')||'',seenAt:g('seenAt')||'',firstSeen:g('firstSeen')||'',views:g('views')||0};ACK[l.id]=now;
  if(prev&&now.seenAt&&now.seenAt!==prev.seenAt)toast(`${counterparty(l)} opened the hisaab link`,'info');
  if(!quiet)softRender();}catch(e){}};

/* ---------------- New messages stand out ---------------- */
const unreadAll=()=>Session.uid?loans().filter(l=>l.share).reduce((s,l)=>s+chatUnread(l),0):0;
function replyStrip(){const L=loans().filter(l=>l.share&&chatUnread(l)>0);if(!L.length)return '';
 return `<section class="reply-strip"><div class="rp-h">${I('msg','sm')}<span>New messages</span></div>${L.map(l=>{const n=chatUnread(l);return `<button class="rp-row" data-act="loan-chat" data-id="${esc(l.id)}">${av(counterparty(l))}<span class="rp-m"><b>${esc(counterparty(l))}</b><small>${n} new message${n>1?'s':''} about the hisaab</small></span><em class="mc-badge">${n}</em></button>`;}).join('')}</section>`;}
const _ri0=reminderItems;
reminderItems=function(){const a=_ri0(),t=U.today();
 loans().filter(l=>l.share).forEach(l=>{const n=chatUnread(l);if(!n)return;const last=(CHAT[l.id].msgs.filter(m=>m.from==='guest').pop()||{}).at||'';
  a.unshift({key:`reply:${l.id}:${last}`,kind:'reply',date:t,days:0,loan:l,title:`${counterparty(l)} sent ${n>1?n+' messages':'a message'}`,text:'About the shared hisaab',snoozed:false,dismissed:false});});return a;};
setInterval(()=>{const el=document.querySelector('.bn-item[data-nav=loans]');if(!el)return;const n=unreadAll();if(n)el.dataset.badge=n>9?'9+':String(n);else delete el.dataset.badge;},1500);

/* ---------------- Promises made in the chat ---------------- */
const PROM_VERB=/\b(dunga|dun ga|doonga|doon ga|dedunga|dy dunga|dydunga|de doon|de dun|dedon|dedun|bhej dunga|bhejdunga|bhej dun|bhej doon|kar dunga|kardunga|kar dun ga|karunga|kar doon|lota dunga|lauta dunga|wapis kar|wapas kar|de denge|dedenge|bhej denge|kar denge|will pay|will send|will give|will return|will transfer|ill pay|ill send|mil jayenge|mil jaenge|mil jaye ga|mil jayega|mil jaega|ho jayega|ho jaye ga|ho jaega|de deta|de du ga|dy du ga|dy dun ga)\b/;
const MON={jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12};
const WDAY={sunday:0,itwar:0,itwaar:0,monday:1,peer:1,pir:1,tuesday:2,mangal:2,wednesday:3,budh:3,thursday:4,jumerat:4,jumeraat:4,friday:5,juma:5,jumma:5,saturday:6,hafta:-1};
function parsePromise(text,atIso){const s=' '+String(text||'').toLowerCase().replace(/[’'`]/g,'').replace(/[^a-z0-9\s\/,.-]/g,' ').replace(/\s+/g,' ')+' ';if(!PROM_VERB.test(s))return null;
 const t0=new Date(atIso||Date.now()).toLocaleDateString('en-CA'),y0=+t0.slice(0,4),nm1=U.addMonths(t0.slice(0,7)+'-01',1);let d=null,m,used='';
 if((m=s.match(/\b(\d{1,2})\s*(?:st|nd|rd|th)?\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/))){used=m[0];const c=`${y0}-${U.pad(MON[m[2]])}-${U.pad(+m[1])}`;d=c<t0?`${y0+1}${c.slice(4)}`:c;}
 else if((m=s.match(/\b(\d{1,2})\s*(?:st|nd|rd|th)?\s*(tareekh|tarikh|tarekh|tarik|date|ko)\b/))&&+m[1]>=1&&+m[1]<=31){used=m[0];const c=t0.slice(0,8)+U.pad(+m[1]);d=c<=t0?nm1.slice(0,8)+U.pad(+m[1]):c;}
 else if((m=s.match(/\b(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{2,4}))?\b/))&&+m[2]>=1&&+m[2]<=12){used=m[0];const c=`${y0}-${U.pad(+m[2])}-${U.pad(+m[1])}`;d=c<t0?`${y0+1}${c.slice(4)}`:c;}
 else if(/\b(parson|parso|day after tomorrow)\b/.test(s))d=U.addDays(t0,2);
 else if(/\b(kal|tomorrow|kl)\b/.test(s))d=U.addDays(t0,1);
 else if(/\b(aaj|aj|today|abhi|shaam tak|sham tak|tonight)\b/.test(s))d=t0;
 else if(/\b(agle|agly|aglay|next) (hafte|haftay|hafty|week)\b/.test(s))d=U.addDays(t0,7);
 else if(/\b(mahine ke aakhir|mahine k akhir|mahiny k akhir|month end|end of (the )?month|aakhir tak|akhir tak)\b/.test(s))d=U.addDays(nm1,-1);
 else if(/\b(agle|agly|aglay|next) (mahine|mahiney|mahiny|month)\b|\b(salary|tankhwa|tankhwah|tankha)\b/.test(s))d=U.addDays(nm1,4);
 else{const w=Object.keys(WDAY).find(k=>WDAY[k]>=0&&new RegExp('\\b'+k+'\\b').test(s));if(w){const cur=new Date(t0+'T12:00:00').getDay();let add=(WDAY[w]-cur+7)%7;if(!add)add=7;d=U.addDays(t0,add);}}
 if(!d||!U.validDate(d)||d<t0||U.daysBetween(t0,d)>120)return null;
 let amount=0;const rest=used?s.replace(used,' '):s;(rest.match(/\b(?:rs\.?\s*|pkr\s*)?\d[\d,]*(?:\.\d+)?\s*(?:k|hazar|hazaar|hzar|thousand|lakh|lac)?\b/g)||[]).forEach(x=>{const cur=/rs|pkr/.test(x),n=parseFloat(x.replace(/[^\d.]/g,''));if(!n)return;
  const mul=/lakh|lac/.test(x)?100000:/k\b|hazar|hazaar|hzar|thousand/.test(x)?1000:1,v=Math.round(n*mul);if(!cur&&mul===1&&(v<100||(v>=2024&&v<=2035)))return;if(v>amount/100)amount=v*100;});
 return {date:d,amount};}
async function promiseScan(l){if(!l||!l.share||l.direction!=='lent'||!isOpen(l))return;const tok=l.share.tok,light=(CHAT[l.id]&&CHAT[l.id].msgs)||[],key='mf.prom.'+tok;
 let done;try{done=new Set(JSON.parse(localStorage.getItem(key)||'[]'));}catch(e){done=new Set();}
 const todo=light.filter(m=>m.from==='guest'&&!done.has(m.id));if(!todo.length)return;
 if(todo.some(m=>!(MC[tok]&&MC[tok][m.id])))try{await msgSync(tok);}catch(e){return;}
 const adds=[],old=U.addDays(U.today(),-7);
 todo.forEach(m=>{done.add(m.id);const full=MC[tok]&&MC[tok][m.id];if(!full||!full.text||S.reminders.some(r=>r.src==='promise:'+m.id))return;const p=parsePromise(full.text,full.at);if(p&&p.date>=old)adds.push({m:full,p});});
 try{localStorage.setItem(key,JSON.stringify([...done].slice(-500)));}catch(e){}
 if(!adds.length)return;const who=counterparty(l);
 if(commit(s=>{adds.forEach(({m,p})=>{const id=U.uid('rm');s.reminders.push({id,title:`${who} promised to pay${p.amount?' '+fmtMoney(p.amount):''}`,date:p.date,time:'10:00',loanId:l.id,note:`“${m.text.slice(0,200)}” (chat, ${U.fmtDT(m.at)})`,done:false,src:'promise:'+m.id,createdAt:new Date().toISOString()});audit('create','reminder',id,`Promise from ${who} for ${p.date}`);});})){
  const p=adds[adds.length-1].p;toast(`${who} promised to pay${p.amount?' '+fmtMoney(p.amount):''} on ${U.fmtShort(p.date)}. Reminder set.`,'success');}}
function promiseChip(m){if(m.from!=='guest')return '';const r=S.reminders.find(x=>x.src==='promise:'+m.id&&!x.deleted);if(!r)return '';
 return `<div class="mc-prom">${I('bell','sm')}<span>Reminder set for ${esc(U.fmtShort(r.date))}${r.done?' · done':''}</span></div>`;}
const loanPromise=l=>S.reminders.filter(r=>!r.deleted&&!r.done&&r.loanId===l.id&&r.src&&r.src.startsWith('promise:')).sort((a,b)=>a.date<b.date?-1:1).pop();

/* ---------------- Payment record of a person ---------------- */
function personScore(pid){const L=S.loans.filter(l=>!l.deleted&&!l.purged&&l.personId===pid&&l.direction==='lent');if(!L.length)return null;
 const today=U.today(),ids=new Set(L.map(l=>l.id)),lo=id=>L.find(l=>l.id===id),tx=S.transactions.filter(t=>!t.voided&&ids.has(t.loanId));
 const pays=tx.filter(t=>cashFlow(t,lo(t.loanId))>0).sort((a,b)=>a.date<b.date?-1:1),given=tx.filter(t=>cashFlow(t,lo(t.loanId))<0).reduce((s,t)=>s+t.amountPaisa,0),repaid=pays.reduce((s,t)=>s+t.amountPaisa,0);
 let owed=0,late=0,maxLate=0;L.forEach(l=>{if(!isOpen(l))return;const x=info(l);owed+=Math.max(0,x.b.totalOwed);x.rows.forEach(r=>{if(r.status==='overdue'){late++;maxLate=Math.max(maxLate,-r.days);}});});
 const settled=L.filter(l=>l.status==='settled').length,first=L.map(l=>l.startDate).filter(Boolean).sort()[0]||today,age=Math.max(0,U.daysBetween(first,today));
 const last=pays.length?pays[pays.length-1].date:null,since=last?U.daysBetween(last,today):age;
 const prom=S.reminders.filter(r=>!r.deleted&&r.src&&r.src.startsWith('promise:')&&ids.has(r.loanId)&&r.date<=U.addDays(today,-3));let kept=0,broken=0;
 prom.forEach(r=>{pays.some(t=>t.date>=String(r.createdAt||'').slice(0,10)&&t.date<=U.addDays(r.date,3))?kept++:broken++;});
 const why=[`Paid back ${fmtMoney(repaid)} of ${fmtMoney(given)}${given?` (${Math.round(repaid*100/given)}%)`:''}`];
 if(!pays.length&&age<30&&!late)return {score:null,label:'New, no record yet',tone:'new',reasons:why.concat([`First loan on ${U.fmtShort(first)}`]),owed};
 let sc=100;
 if(late){sc-=Math.min(40,12+Math.round(maxLate/2));why.push(`${late} installment${late>1?'s':''} late, up to ${maxLate} day${maxLate>1?'s':''}`);}
 if(owed>0&&since>30){sc-=Math.min(30,Math.round((since-30)/3));why.push(last?`Last payment ${since} days ago`:`No payment in the ${since} days since the first loan`);}
 else if(last)why.push(`Last payment ${since===0?'today':since===1?'yesterday':since+' days ago'}`);
 if(given&&age>90&&owed>0&&repaid/given<.25)sc-=10;
 if(prom.length){sc+=kept*4-broken*12;why.push(`Kept ${kept} of ${prom.length} promise${prom.length>1?'s':''} made in the chat`);}
 if(settled){sc+=Math.min(10,settled*5);why.push(`${settled} loan${settled>1?'s':''} fully paid back`);}
 sc=Math.max(0,Math.min(100,Math.round(sc)));const [label,tone]=sc>=80?['Pays on time','good']:sc>=60?['Mostly on time','ok']:sc>=40?['Often late','warn']:['Risky','bad'];
 return {score:sc,label,tone,reasons:why,owed};}
function scoreHTML(r){return `<div class="sc-top"><div class="sc-num ${r.tone}">${r.score==null?'–':r.score}<small>${r.score==null?'':'/100'}</small></div><div class="sc-m"><b class="${r.tone}">${esc(r.label)}</b><div class="sc-bar"><i class="${r.tone}" style="width:${r.score==null?0:r.score}%"></i></div></div></div><ul class="sc-why">${r.reasons.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`;}
function scoreCard(pid){const r=personScore(pid);if(!r)return '';return `<section class="card score-card">${cardH('Payment record',`<button class="lnk" data-act="score-why" data-id="${esc(pid)}">How it works</button>`)}${scoreHTML(r)}</section>`;}
function openScore(pid){const p=getPerson(pid),r=personScore(pid);if(!p||!r)return;
 Sheet.open('Payment record: '+p.name,`${scoreHTML(r)}<div class="sc-scale"><div><b class="good">80 to 100</b> Pays on time</div><div><b class="ok">60 to 79</b> Mostly on time</div><div><b class="warn">40 to 59</b> Often late</div><div><b class="bad">Below 40</b> Risky</div></div>
 <p class="hint">Worked out on this phone from the loans you gave ${esc(p.name)}: late installments, time since the last payment, promises kept in the chat and loans paid back. Only you can see it.</p><div class="sheet-actions"><button class="btn primary" data-act="sheet-close">Done</button></div>`);}
function loanExtras(l){let h='';if(l.direction==='lent'&&l.personId){const r=personScore(l.personId);if(r)h+=`<button class="rem-strip score ${r.tone}" data-act="score-why" data-id="${esc(l.personId)}">${I('shield','sm')}<span>Payment record: <b>${esc(r.label)}</b>${r.score==null?'':` · ${r.score}/100`}</span>${I('chevR','sm')}</button>`;}
 const p=isOpen(l)&&loanPromise(l);if(p){const d=U.daysBetween(U.today(),p.date);h+=`<div class="rem-strip prom ${d<0?'late':''}">${I('calendar','sm')}<span>${esc(p.title.replace(counterparty(l)+' ',''))} on ${esc(U.fmtShort(p.date))}${d<0?` · ${-d} day${d===-1?'':'s'} ago`:d===0?' · today':''}</span></div>`;}
 return h;}

/* ---------------- Sorting the loan list ---------------- */
function loanSortKey(){if(!LL.sort)try{LL.sort=localStorage.getItem('mf.llsort')||'smart';}catch(e){LL.sort='smart';}return LL.sort;}
function sortSelect(){return `<select class="sel" data-bind="ll-sort" aria-label="Sort loans">${opts([['smart','Recommended'],['replies','New messages first'],['unseen','Link not opened first'],['late','Longest without payment'],['biggest','Biggest amount'],['oldest','Oldest first'],['newest','Newest first']],loanSortKey())}</select>`;}
function lastPayDate(l){const pay=x=>!x.voided&&x.loanId===l.id&&(l.direction==='lent'?cashFlow(x,l)>0:x.type==='repayment');return S.transactions.filter(pay).map(x=>x.date).sort().pop()||l.startDate||'';}
function loanSort(arr){const k=loanSortKey(),owed=l=>Math.max(0,info(l).b.totalOwed),nw=l=>chatUnread(l),seen=l=>l.share&&!l.share.stopped?(ACK[l.id]&&ACK[l.id].seenAt?1:0):2;
 const smart=(a,b)=>{const xa=info(a),xb=info(b);if(nw(b)!==nw(a))return nw(b)-nw(a);if((xb.overdue>0)!==(xa.overdue>0))return xb.overdue>0?1:-1;return owed(b)-owed(a);};
 const F={smart,replies:(a,b)=>nw(b)-nw(a)||smart(a,b),unseen:(a,b)=>seen(a)-seen(b)||smart(a,b),late:(a,b)=>{const x=lastPayDate(a),y=lastPayDate(b);return x<y?-1:x>y?1:smart(a,b);},biggest:(a,b)=>owed(b)-owed(a),
  oldest:(a,b)=>(a.startDate||'')<(b.startDate||'')?-1:(a.startDate||'')>(b.startDate||'')?1:0,newest:(a,b)=>(a.startDate||'')<(b.startDate||'')?1:(a.startDate||'')>(b.startDate||'')?-1:0};
 arr.sort(F[k]||smart);return arr;}

/* ---------------- Reminders to many people at once ---------------- */
async function ensureShare(id){const l=getLoan(id);if(!l)throw new Error('Loan not found');if(l.share&&!l.share.stopped)return;
 if(l.share&&l.share.stopped){await shareActive(l.share.tok,true);commit(s=>{const X=s.loans.find(x=>x.id===id);X.share=Object.assign({},X.share,{h:''});delete X.share.stopped;delete X.share.stoppedAt;});await sharePush(getLoan(id));return;}
 const b=crypto.getRandomValues(new Uint8Array(18)),tok=btoa(String.fromCharCode(...b)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 commit(s=>{s.loans.find(x=>x.id===id).share={tok,at:new Date().toISOString(),h:''};audit('create','share',id,'Shared hisaab link for '+l.title);});delete ACK[id];delete CHAT[id];
 try{await sharePush(getLoan(id));}catch(e){commit(s=>{delete s.loans.find(x=>x.id===id).share;});throw e;}}
function openBulk(){const L=loans().filter(l=>l.direction==='lent'&&isOpen(l)&&!l.archived&&info(l).b.totalOwed>0).sort((a,b)=>info(b).b.totalOwed-info(a).b.totalOwed);
 if(!L.length){toast('No one has to pay you right now','info');return;}
 const sel=new Set(L.map(l=>l.id)),Q=[];let stage='pick';
 const el=Sheet.open('Send payment reminders','<div id="bw"></div>'),box=el.querySelector('#bw');
 const sub=l=>`${money(info(l).b.totalOwed)} · ${l.share&&!l.share.stopped?esc(seenText(l)):'A link will be made'}${phoneFor(l)?'':' · no phone number saved'}`;
 const draw=()=>{if(stage==='pick'){box.innerHTML=`<p class="lead">Each person gets the payment message with their own hisaab link. You send each one yourself in WhatsApp.</p>
   <label class="bw-all"><input type="checkbox" id="bw-all" ${sel.size===L.length?'checked':''}><span>Select all (${L.length})</span></label>
   <div class="bw-list">${L.map(l=>`<label class="bw-row"><input type="checkbox" data-id="${esc(l.id)}" ${sel.has(l.id)?'checked':''}>${av(counterparty(l))}<span class="bw-m"><b>${esc(counterparty(l))}</b><small>${sub(l)}</small></span></label>`).join('')}</div>
   <div class="sheet-actions"><button class="btn secondary" data-act="sheet-close">Cancel</button><button class="btn primary" id="bw-go" ${sel.size?'':'disabled'}>Prepare ${sel.size} message${sel.size===1?'':'s'}</button></div>`;
   box.querySelector('#bw-all').addEventListener('change',e=>{sel.clear();if(e.target.checked)L.forEach(l=>sel.add(l.id));draw();});
   box.querySelectorAll('[data-id]').forEach(c=>c.addEventListener('change',()=>{c.checked?sel.add(c.dataset.id):sel.delete(c.dataset.id);draw();}));
   box.querySelector('#bw-go').addEventListener('click',e=>btnBusy(e.currentTarget,'Preparing…',prepare));return;}
  const sent=Q.filter(q=>q.sent).length,next=Q.find(q=>!q.sent&&!q.err);
  box.innerHTML=`<div class="bw-prog"><b>${sent} of ${Q.length} sent</b><div class="meter"><i style="width:${Q.length?Math.round(sent*100/Q.length):0}%"></i></div></div>
   ${next?`<button class="btn wa block bw-next" data-send="${esc(next.id)}">${I('phone','sm')}Send to ${esc(counterparty(getLoan(next.id)))}</button><p class="hint">WhatsApp opens with the message ready. Press send there, then come back for the next one.</p>`:`<div class="slip-ok">${I('check','sm')}${sent?'All messages are ready and sent from WhatsApp.':'Nothing left to send.'}</div>`}
   <div class="bw-list">${Q.map(q=>{const l=getLoan(q.id);return `<div class="bw-row q ${q.sent?'done':''}">${av(counterparty(l))}<span class="bw-m"><b>${esc(counterparty(l))}</b><small>${q.err?esc(q.err):q.sent?'Sent '+esc(relTime(q.sent)):money(info(l).b.totalOwed)+(phoneFor(l)?'':' · choose the chat in WhatsApp')}</small></span>${q.err?'':`<button class="btn sm ${q.sent?'secondary':'primary'}" data-send="${esc(q.id)}">${q.sent?'Again':'Send'}</button>`}</div>`;}).join('')}</div>
   <div class="sheet-actions"><button class="btn primary" data-act="sheet-close">Done</button></div>`;
  box.querySelectorAll('[data-send]').forEach(b=>b.addEventListener('click',()=>{const q=Q.find(x=>x.id===b.dataset.send),l=getLoan(q.id);if(!l||!l.share)return;markSent(l.id);q.sent=new Date().toISOString();waOpen(l,shareMsg(getLoan(l.id),SHARE_URL(l.share.tok)));setTimeout(draw,400);}));};
 async function prepare(){const ids=L.filter(l=>sel.has(l.id)).map(l=>l.id),need=ids.filter(id=>{const l=getLoan(id);return !l.share||l.share.stopped;});let i=0;const bid=Busy.show(need.length?`Making links… 0 of ${need.length}`:'Preparing…');
  try{for(const id of ids){const q={id};if(need.includes(id)){i++;Busy.list.find(x=>x.id===bid).msg=`Making links… ${i} of ${need.length}`;Busy.draw();try{await ensureShare(id);}catch(e){q.err='Link could not be made. Check the internet';}}Q.push(q);}}finally{Busy.hide(bid);}
  stage='send';draw();}
 draw();}

/* ---------------- Receipt message after a payment ---------------- */
openSlip=(function(orig){return function(id,fresh){orig(id,fresh);const t=S.transactions.find(x=>x.id===id),l=t&&t.loanId&&getLoan(t.loanId);if(!l)return;
 const top=Sheet.stack[Sheet.stack.length-1],el=top&&top.el,acts=el&&el.querySelector('.slip-acts');if(!acts)return;const msg=receiptMsg(t,l),ph=phoneFor(l);
 const wa=acts.querySelector('[data-s=wa]');if(wa)wa.innerHTML=`${I('phone','sm')}Slip on WhatsApp`;
 acts.insertAdjacentHTML('beforebegin',`<div class="rc-msg"><div class="rc-h">${I('msg','sm')}<span>Message for ${esc(counterparty(l))}</span></div><pre dir="auto">${esc(msg)}</pre><div class="rc-a"><button class="btn wa" data-rc="wa">${I('phone','sm')}${ph?'Send message':'Message on WhatsApp'}</button><button class="btn secondary" data-rc="copy">${I('file','sm')}Copy</button></div></div>`);
 el.querySelector('[data-rc=wa]').addEventListener('click',()=>waOpen(l,msg));
 el.querySelector('[data-rc=copy]').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(msg);toast('Message copied','success');}catch(e){toast('Could not copy','error');}});};})(openSlip);
