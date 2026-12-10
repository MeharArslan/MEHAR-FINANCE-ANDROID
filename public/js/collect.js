'use strict';
/* Monthly collection: a fixed list of people who pay every month.
   People, amounts, phones and the message are one synced record (s_collect), merged person by person.
   Every payment is a normal income entry (tx.collect = person id, tx.month = YYYY-MM), so it adds to
   My balance, shows in History and Statement, and can be undone. */
const COL_SEED=[['AHMAD RAZA',50254],['ALI HAMZA',46527],['ATIF ALI',46781],['MAJID ZIA',48475],['MIRZA JAHAN ZAIB',50184],['MUHAMMAD ARSALAN',49575],['MUHAMMAD ASIM',47258],['MUHAMMAD IMRAN',49857],['MUHAMMAD KASHIF',49926],['SAJID ALI',50279],['TAYAB RASOOL',49836],['TAYYAB SHARIF',48434],['ZAFAR IQBAL',49778]];
const COL_MSG='AOA\nBhai apk account ma Rs: {amount} send kiya han wo to free ho k mary HBL ma kr dana';
const COL_ACCT={cash:'Cash',bank:'Bank transfer',jazzcash:'JazzCash',easypaisa:'Easypaisa'};
const COL={mk:'',tab:'month',f:'all',q:''};
const colHit=p=>{const w=(COL.q||'').trim().toLowerCase().split(/\s+/).filter(Boolean);const h=(p.name+' '+(p.phone||'')).toLowerCase();return w.every(x=>h.includes(x));};
document.addEventListener('input',e=>{if(e.target.id!=='col-q')return;COL.q=e.target.value;let n=0;$$('.col-t .col-r[data-q]').forEach(r=>{const w=COL.q.trim().toLowerCase().split(/\s+/).filter(Boolean),v=w.every(x=>r.dataset.q.includes(x));r.hidden=!v;if(v)n++;});const m=$('#col-none');if(m)m.hidden=!!n;});
const colMonth=()=>COL.mk||(COL.mk=U.today().slice(0,7));
const colPeople=()=>Object.entries(S.collect||{}).filter(([k,p])=>k[0]!=='$'&&p&&!p.deleted).map(([id,p])=>Object.assign({id},p)).sort((a,b)=>(a.order||0)-(b.order||0)||a.name.localeCompare(b.name));
const colPlain=p=>{const w=Math.floor(Math.abs(p)/100),f=Math.abs(p)%100;return String(w)+(f?'.'+U.pad(f):'');};
const colMsg=()=>(S.collect&&S.collect.$msg)||COL_MSG;
/* each person can have a message of their own; otherwise the common one */
const colMsgFor=p=>(p&&p.msg)||colMsg();
/* where a person stands this month: paid, message sent, or nothing yet */
function colState(p,mk,paid){if(paid[p.id])return 'ok';return p.sent&&p.sent.m===mk?'sent':'none';}
const colWhen=at=>{const d=new Date(at),k=U.fromDate(d);return (k===U.today()?'today':U.fmtShort(k))+', '+fmtTime(U.pad(d.getHours())+':'+U.pad(d.getMinutes()));};
const colStamp=t=>{const d=new Date(t.createdAt||t.date);return U.fromDate(d)===t.date?colWhen(t.createdAt):U.fmtShort(t.date);};
const colW=v=>`width:calc(${Math.max(4,String(v).length)+.6}ch + 44px)`;
const colFill=(t,p,amt)=>String(t).replace(/\{amount\}/g,colPlain(amt)).replace(/\{name\}/g,p.name);
const colName=t=>(S.collect[t.collect]||{}).name||t.personName||'Removed';
/* payments of one month, by person */
function colPaid(mk){const m={};for(const t of S.transactions)if(t.collect&&!t.voided&&t.month===mk)(m[t.collect]||(m[t.collect]=[])).push(t);return m;}
const colSum=l=>(l||[]).reduce((s,t)=>s+t.amountPaisa,0);
function colSeed(){if(S.collect&&S.collect.$init||Sync.firstLoad)return;commit(s=>{s.collect=s.collect||{};const at=new Date().toISOString();COL_SEED.forEach(([n,a],i)=>{const id='c'+String(i+1).padStart(2,'0');if(!s.collect[id])s.collect[id]={name:n,amount:a*100,phone:'',order:i+1,at};});s.collect.$init=1;});}
function colSet(id,o,what){return commit(s=>{const p=s.collect[id];Object.assign(p,o,{at:new Date().toISOString()});if(what)audit('update','collect',id,what);});}

function vCollect(){
 colSeed();const mk=colMonth(),list=colPeople(),paid=colPaid(mk),cur=U.today().slice(0,7);
 const due=list.reduce((s,p)=>s+(paid[p.id]?colSum(paid[p.id]):p.amount),0),got=list.reduce((s,p)=>s+colSum(paid[p.id]),0),n=list.filter(p=>paid[p.id]).length;
 const top=moreBack()+head('Collection','Monthly payments from people',`<button class="btn secondary" data-act="col-msg">${I('msg','sm')}Message</button><button class="btn primary" data-act="col-add">${I('plus','sm')}Add person</button>`)+
 `<div class="seg"><button class="${COL.tab==='month'?'on':''}" data-act="col-tab" data-v="month">Payments</button><button class="${COL.tab==='rec'?'on':''}" data-act="col-tab" data-v="rec">Records</button></div>`;
 if(COL.tab==='rec')return top+colRecords();
 return top+`<section class="card col-sum"><div class="col-mo"><button class="icon-btn" data-act="col-mo" data-v="-1" aria-label="Previous month">${I('chevL')}</button><b>${U.fmtMonth(mk+'-01')}</b><button class="icon-btn" data-act="col-mo" data-v="1" aria-label="Next month" ${mk>=cur?'disabled':''}>${I('chevR')}</button></div>
 <div class="col-k"><div><span>Received</span><b class="pos">${money(got)}</b></div><div><span>Still to come</span><b>${money(Math.max(0,due-got))}</b></div></div><div class="meter"><i style="width:${due?Math.min(100,got/due*100).toFixed(1):0}%"></i></div><p class="hint">${n} of ${list.length} paid. Tick a name when the money comes.</p></section>
 ${list.length?(()=>{const st={},cnt={none:0,sent:0,ok:0};list.forEach(p=>{st[p.id]=colState(p,mk,paid);cnt[st[p.id]]++;});const show=list.filter(p=>COL.f==='all'||st[p.id]===COL.f);
 return `<label class="search col-q">${I('search')}<input type="search" id="col-q" placeholder="Search name or phone number" value="${esc(COL.q||'')}" autocomplete="off" aria-label="Search people"></label><div class="col-f" role="group" aria-label="Show">${[['all','All',list.length],['none','Not sent',cnt.none],['sent','Message sent',cnt.sent],['ok','Received',cnt.ok]].map(([k,t,n])=>`<button class="${COL.f===k?'on':''} f-${k}" data-act="col-f" data-v="${k}" aria-pressed="${COL.f===k}">${k==='all'?'':'<i></i>'}${t}<b>${n}</b></button>`).join('')}</div>
 <section class="card col-t"><div class="col-r col-hd"><span>Name</span><span>Amount</span><span>Status</span></div>${show.map(p=>{const pl=paid[p.id],a=pl?colSum(pl):p.amount,s=st[p.id],v=U.amtStr(a),sub=s==='ok'?`Received ${colStamp(pl[0])}, ${esc(acctName(acctOf(pl[0].method)))}`:s==='sent'?`${p.sent.via==='wa'?'WhatsApp':'SMS'} sent ${colWhen(p.sent.at)}`:p.phone?'Message not sent':'No phone number';
  return `<div class="col-r s-${s}" data-q="${esc((p.name+' '+(p.phone||'')).toLowerCase())}"${colHit(p)?'':' hidden'}><button class="col-n" data-act="col-edit" data-id="${esc(p.id)}"><b>${esc(p.name)}</b><small>${s==='ok'?I('check','sm'):s==='sent'?I(p.sent.via==='wa'?'phone':'msg','sm'):''}${sub}</small></button><div class="amount-input col-a"><b>Rs</b><input inputmode="decimal" data-col-amt="${esc(p.id)}" value="${esc(v)}" style="${colW(v)}" aria-label="Amount for ${esc(p.name)}" ${pl?'disabled':''}></div><label class="col-ck"><input type="checkbox" data-col-ck="${esc(p.id)}" ${pl?'checked':''} aria-label="${esc(p.name)}: ${s==='ok'?'received':'mark as received'}"><span>${I('check')}</span></label></div>`;}).join('')}<p class="quiet" id="col-none" style="padding:16px 18px" ${show.some(colHit)?'hidden':''}>No one matches.</p><div class="col-r col-ft"><span>Total</span><b>${money(due)}</b><span></span></div></section>`;})():`<div class="card">${emptyState('users','No one in the list','Add the people who pay you every month.',`<button class="btn primary" data-act="col-add">${I('plus')}Add person</button>`)}</div>`}`;
}
function colRecords(){
 const list=colPeople(),all=S.transactions.filter(t=>t.collect&&!t.voided),by={},pm={};all.forEach(t=>{(by[t.month]||(by[t.month]={s:0,n:0})).s+=t.amountPaisa;by[t.month].n++;(pm[t.collect]||(pm[t.collect]={s:0,m:new Set()})).s+=t.amountPaisa;pm[t.collect].m.add(t.month);});
 const tot=all.reduce((s,t)=>s+t.amountPaisa,0),months=Object.keys(by).sort().reverse();
 if(!all.length)return `<div class="card">${emptyState('receipt','No payments yet','Tick a name on the Payments tab when the money comes. Every payment is kept here.','')}</div>`;
 return `<section class="card"><p class="quiet">Received in total</p><div class="big" style="text-align:left">${money(tot)}</div><p class="quiet">${all.length} payment${all.length===1?'':'s'} in ${months.length} month${months.length===1?'':'s'}</p></section>
 <section class="card">${cardH('By person')}<div class="list">${list.concat(Object.keys(pm).filter(id=>!list.find(p=>p.id===id)).map(id=>({id,name:(S.collect[id]||{}).name||all.find(t=>t.collect===id).personName||'Removed'}))).map(p=>{const x=pm[p.id];return `<button class="li" data-act="col-person" data-id="${esc(p.id)}">${av(p.name)}<div class="li-main"><div class="li-t">${esc(p.name)}</div><div class="li-s">${x?x.m.size+' month'+(x.m.size===1?'':'s'):'Nothing received yet'}</div></div><div class="li-r ${x?'pos':''}">${money(x?x.s:0)}</div></button>`;}).join('')}</div></section>
 <section class="card">${cardH('By month')}<div class="list">${months.map(m=>`<button class="li" data-act="col-month" data-v="${m}"><div class="li-ic br">${I('calendar')}</div><div class="li-main"><div class="li-t">${U.fmtMonth(m+'-01')}</div><div class="li-s">${by[m].n} paid</div></div><div class="li-r">${money(by[m].s)}</div></button>`).join('')}</div></section>`;
}
function openColPerson(id){
 const all=S.transactions.filter(t=>t.collect===id&&!t.voided).sort((a,b)=>a.month<b.month?1:-1),p=S.collect[id]||{name:(all[0]||{}).personName||''};
 Sheet.open(p.name,`<div class="preview"><span>Received in total</span><span class="num">${money(colSum(all))}</span></div>${all.length?`<div class="list">${all.map(t=>`<button class="li" data-act="tx-detail" data-id="${esc(t.id)}"><div class="li-ic in">${I('down')}</div><div class="li-main"><div class="li-t">${U.fmtMonth(t.month+'-01')}</div><div class="li-s">Received ${U.fmtDate(t.date)}, ${esc(acctName(acctOf(t.method)))}</div></div><div class="li-r pos">${money(t.amountPaisa)}</div></button>`).join('')}</div>`:'<p class="quiet">Nothing received yet.</p>'}<div class="sheet-actions"><button class="btn primary" data-act="sheet-close">Done</button></div>`);
}
function openColEdit(id){
 const p=id?S.collect[id]:{name:'',amount:0,phone:''};
 const el=Sheet.open(id?'Edit person':'Add person',`<div id="ce-err"></div><form id="cef" novalidate><label class="field"><span>Name</span><input name="name" maxlength="60" value="${esc(p.name)}" autocomplete="off" ${id?'':'autofocus'}></label>${amountField('amount','Amount every month',U.amtStr(p.amount))}<label class="field"><span>Phone number</span><div class="row-in"><input name="phone" type="tel" inputmode="tel" maxlength="14" value="${esc(p.phone||'')}" placeholder="03xx xxxxxxx">${Contacts.ok()?`<button type="button" class="btn secondary" data-act="contact" data-name="[name=name]" data-phone="[name=phone]" aria-label="Choose from contacts">${I("users","sm")}</button>`:''}</div><small>Messages go to this number</small></label>${id?`<label class="field"><span>Message for ${esc(p.name)}</span><textarea name="msg" rows="4" maxlength="500">${esc(colMsgFor(p))}</textarea><small>{amount} becomes the month's amount. ${p.msg?'This person has their own message.':'Same as the common message now. Change it to make it theirs only.'}</small></label>`:''}</form>${id?`<button class="btn danger-ghost block" data-act="col-del" data-id="${esc(id)}">${I('trash','sm')}Remove from the list</button>`:''}<div class="sheet-actions"><button class="btn secondary" data-act="sheet-close">Cancel</button><button class="btn primary" id="ce-go">${id?'Save':'Add person'}</button></div>`);
 el.querySelector('#ce-go').addEventListener('click',()=>{const f=el.querySelector('#cef'),name=f.name.value.trim().replace(/\s+/g,' '),a=U.parseAmount(f.amount.value),ph=Contacts.clean(f.phone.value),e=[];
  if(!name)e.push('Write a name');if(!a.ok||!a.value)e.push('Amount: '+(a.error||'write the amount'));if(ph&&ph.replace(/\D/g,'').length<10)e.push('The phone number looks too short');let msg;if(id&&f.msg){const m=f.msg.value.trim();if(!m)msg='';else if(!m.includes('{amount}'))e.push('Keep {amount} in the message, so the amount is filled in each month');else msg=m===colMsg()?'':m;}
  if(e.length){el.querySelector('#ce-err').innerHTML=`<div class="errors">${e.map(esc).join('<br>')}</div>`;return;}
  const ok=id?colSet(id,Object.assign({name,amount:a.value,phone:ph},msg!==undefined?{msg}:{}),`Collection: ${p.name!==name?p.name+' renamed to '+name:name+' updated'}${p.amount!==a.value?', amount '+fmtMoney(p.amount)+' to '+fmtMoney(a.value):''}`)
   :commit(s=>{const nid=U.uid('c');s.collect[nid]={name,amount:a.value,phone:ph,order:Math.max(0,...colPeople().map(x=>x.order||0))+1,at:new Date().toISOString()};audit('create','collect',nid,'Collection: added '+name+', '+fmtMoney(a.value));});
  if(ok){Sheet.close(el);toast(id?'Saved':'Added','success');render();}});
}
async function colDel(id){const p=S.collect[id];const r=await confirmBox({title:'Remove '+p.name+'?',body:'They leave the monthly list. Payments already received stay in your records and balance.',ok:'Remove',danger:true});
 if(r&&colSet(id,{deleted:true},'Collection: removed '+p.name)){Sheet.closeAll();toast('Removed','success');render();}}
/* the message, written once and kept */
function openColMsg(){
 const p=colPeople()[0]||{name:'Ahmad',amount:5000000};
 const el=Sheet.open('Your message',`<p class="lead">Write it once. The app puts each person's amount where <b>{amount}</b> is, every month.</p><label class="field"><span>Message</span><textarea id="cm-t" rows="6" maxlength="500">${esc(colMsg())}</textarea></label><div class="chips"><button type="button" class="chip" data-ins="{amount}">Add amount</button><button type="button" class="chip" data-ins="{name}">Add name</button><button type="button" class="chip" data-ins="reset">Start again</button></div><p class="quiet" style="margin:6px 0">Example for ${esc(p.name)}</p><div class="bubble" id="cm-pv"></div><div class="sheet-actions"><button class="btn secondary" data-act="sheet-close">Cancel</button><button class="btn primary" id="cm-go">Save message</button></div>`);
 const t=el.querySelector('#cm-t'),pv=()=>{el.querySelector('#cm-pv').textContent=colFill(t.value,p,p.amount);};pv();t.addEventListener('input',pv);
 el.querySelectorAll('[data-ins]').forEach(b=>b.addEventListener('click',()=>{const v=b.dataset.ins;if(v==='reset')t.value=COL_MSG;else{const i=t.selectionStart??t.value.length;t.value=t.value.slice(0,i)+v+t.value.slice(t.selectionEnd??i);}pv();t.focus();}));
 el.querySelector('#cm-go').addEventListener('click',()=>{const v=t.value.trim();if(!v){toast('Write a message','error');return;}if(!v.includes('{amount}')){toast('Add the amount to the message','error');return;}
  if(commit(s=>{s.collect.$msg=v;audit('update','collect','','Collection message changed');})){Sheet.close(el);toast('Message saved','success');}});
}
/* turn a written message back into the saved form: the amount and name become placeholders */
function colTemplate(text,p,amt){let t=String(text);const forms=[colPlain(amt),U.amtStr(amt)].filter((v,i,a)=>v&&a.indexOf(v)===i).sort((a,b)=>b.length-a.length);let hit=false;forms.forEach(f=>{if(t.includes(f)){t=t.split(f).join('{amount}');hit=true;}});if(p.name&&t.includes(p.name))t=t.split(p.name).join('{name}');return hit?t:null;}
function openExt(url){Lock.hold=Date.now()+300000;if(window.AndroidBridge)location.href=url;else window.open(url,'_blank','noopener');}
/* tick: write and send the message, then confirm the money */
function openColPay(id){
 const p=Object.assign({id},S.collect[id]),mk=colMonth();if(colPaid(mk)[id])return;
 const inline=$(`[data-col-amt="${id}"]`),a0=inline?U.parseAmount(inline.value):null;let amt=a0&&a0.ok&&a0.value?a0.value:p.amount;
 const el=Sheet.open(p.name,`${p.sent&&p.sent.m===mk?`<div class="cp-sent"><div>${I(p.sent.via==='wa'?'phone':'msg')}<p><b>${p.sent.via==='wa'?'WhatsApp':'SMS'} sent ${colWhen(p.sent.at)}</b><span>Has the money come?</span></p></div><button class="btn primary block lg" id="cp-got">${I('check','sm')}Payment received</button></div><p class="cp-or">or send the message again</p>`:''}<div id="cp-err"></div><form id="cpf" novalidate>${amountField('amount','Amount',U.amtStr(amt),true)}<label class="field"><span>Phone number</span><div class="row-in"><input name="phone" type="tel" inputmode="tel" maxlength="14" value="${esc(p.phone||'')}" placeholder="03xx xxxxxxx">${Contacts.ok()?`<button type="button" class="btn secondary" data-act="contact" data-phone="[name=phone]" aria-label="Choose from contacts">${I('users','sm')}</button>`:''}</div></label><label class="field"><span>Message</span><textarea name="msg" rows="5" maxlength="500">${esc(colFill(colMsgFor(p),p,amt))}</textarea><small>${U.fmtMonth(mk+'-01')}. Changing the amount above changes it here too.</small></label><div class="cp-keep"><button type="button" class="chip" data-keep="one">${I('check','sm')}Save for ${esc(p.name.split(' ')[0])}</button><button type="button" class="chip" data-keep="all">Use for everyone</button></div><small class="hint">The message is also kept for ${esc(p.name.split(' ')[0])} when you send it.</small></form>
 <div class="col-send"><button class="btn wa" data-v="wa">${I('phone','sm')}WhatsApp</button><button class="btn primary" data-v="sms">${I('msg','sm')}SMS</button></div><button class="btn ghost block" data-v="none">Money came, no message needed</button>`,{onMount:e=>e.querySelector('.sheet').classList.add('col-pay')});
 const f=el.querySelector('#cpf');f.addEventListener('submit',e=>e.preventDefault());const err=m=>{el.querySelector('#cp-err').innerHTML=m?`<div class="errors">${esc(m)}</div>`:'';};
 f.amount.addEventListener('input',()=>setTimeout(()=>{const a=U.parseAmount(f.amount.value);if(!a.ok||!a.value)return;const o=[colPlain(amt),U.amtStr(amt)].sort((x,y)=>y.length-x.length);let t=f.msg.value;for(const s of o)if(t.includes(s)){t=t.split(s).join(colPlain(a.value));break;}f.msg.value=t;amt=a.value;}));
 el.querySelectorAll('[data-keep]').forEach(b=>b.addEventListener('click',()=>{const t=colTemplate(f.msg.value.trim(),p,amt);if(!t){err('Keep the amount ('+colPlain(amt)+') in the message, so the app knows where to put it each month.');return;}err('');
  if(b.dataset.keep==='one'){if(colSet(id,{msg:t===colMsg()?'':t},'Collection: message for '+p.name+' changed'))toast('Saved for '+p.name,'success');}
  else if(commit(s=>{s.collect.$msg=t;Object.keys(s.collect).forEach(k=>{if(k[0]!=='$'&&s.collect[k]&&s.collect[k].msg){s.collect[k].msg='';s.collect[k].at=new Date().toISOString();}});audit('update','collect','','Collection message changed for everyone');}))toast('Message saved for everyone','success');}));
 const phone=()=>Contacts.clean(f.phone.value);const got=el.querySelector('#cp-got');if(got)got.addEventListener('click',()=>{const a=U.parseAmount(f.amount.value);if(!a.ok||!a.value){err('Amount: '+(a.error||'write the amount'));return;}amt=a.value;if(amt!==p.amount)colSet(id,{amount:amt},`Collection: ${p.name} amount ${fmtMoney(p.amount)} to ${fmtMoney(amt)}`);colConfirm(el,p,amt,'got');});
 el.querySelectorAll('[data-v]').forEach(b=>b.addEventListener('click',()=>{const via=b.dataset.v,a=U.parseAmount(f.amount.value),ph=phone(),msg=f.msg.value.trim();
  if(!a.ok||!a.value){err('Amount: '+(a.error||'write the amount'));return;}
  if(via!=='none'){if(ph.replace(/\D/g,'').length<10){err('Write the phone number first');f.phone.focus();return;}if(!msg){err('Write a message');return;}}
  err('');amt=a.value;const ch={};if(ph!==(p.phone||''))ch.phone=ph;if(amt!==p.amount)ch.amount=amt;if(via!=='none'){ch.sent={m:mk,via,at:new Date().toISOString()};const t=colTemplate(msg,p,amt);if(t&&t!==colMsgFor(p))ch.msg=t===colMsg()?'':t;}if(Object.keys(ch).length)colSet(id,ch,ch.amount?`Collection: ${p.name} amount ${fmtMoney(p.amount)} to ${fmtMoney(amt)}`:'');render();
  const next=()=>colConfirm(el,p,amt,via);if(via!=='none')audit('create','collect',id,`Collection: ${via==='wa'?'WhatsApp':'SMS'} to ${p.name} for ${fmtMoney(amt)}`);
  if(via==='wa'){openExt(waLink(ph,msg));next();}
  else if(via==='sms')colSms(ph,msg,p.name,next);
  else next();}));
}
function colSms(ph,msg,who,next){
 const b=window.AndroidBridge;if(b&&b.sendSmsNow){const st=Alerts.sms();
  if(st==='on'){b.sendSmsNow(ph,msg,who);toast('Sending SMS to '+who,'success');next();return;}
  if(st==='ask'){Alerts._sms=ok=>{if(ok){b.sendSmsNow(ph,msg,who);toast('Sending SMS to '+who,'success');}else openExt('sms:'+ph+'?body='+encodeURIComponent(msg));next();};b.askSms();return;}}
 openExt('sms:'+ph+'?body='+encodeURIComponent(msg));next();
}
function colConfirm(el,p,amt,via){
 let acct=(S.collect.$acct)||'bank';const mk=colMonth();
 const body=el.querySelector('.sheet-body');el.querySelector('h3').textContent='Did the money come?';
 body.innerHTML=`<div class="cd-hero"><span class="li-ic in">${I('down')}</span><p>${via==='wa'?'WhatsApp is open. Press send there.':via==='sms'?'Your SMS is on its way.':'Receiving from '+esc(p.name)}</p><b>${esc(fmtMoney(amt))}</b><small>${esc(p.name)}, ${U.fmtMonth(mk+'-01')}</small></div><div class="field"><span>It came into</span><div class="chips wrap">${ACCTS.map(([k,l])=>`<button type="button" class="chip ${k===acct?'on':''}" data-ac="${k}">${l}</button>`).join('')}</div></div>${(EDIT_PROOF={list:[]})&&''}${proofField(EDIT_PROOF.list,'edit')}<p class="hint">It is added to My balance only when you tap Yes.</p><div class="sheet-actions"><button class="btn secondary" data-act="sheet-close">Not yet</button><button class="btn primary" id="cc-go">${I('check','sm')}Yes, received</button></div>`;
 body.querySelectorAll('[data-ac]').forEach(b=>b.addEventListener('click',()=>{acct=b.dataset.ac;body.querySelectorAll('[data-ac]').forEach(x=>x.classList.toggle('on',x===b));}));
 body.querySelector('#cc-go').addEventListener('click',()=>{if(colPaid(mk)[p.id]){Sheet.close(el);render();return;}const now=new Date().toISOString(),tid=U.uid('tx'),rc=EDIT_PROOF.list.slice();
  if(commit(s=>{s.transactions.push(Object.assign(rc.length?{receipts:rc}:{},{id:tid,type:'income',category:'collection',label:'Collection',amountPaisa:amt,date:U.today(),method:COL_ACCT[acct],reference:'',note:'From '+p.name+', '+U.fmtMonth(mk+'-01'),collect:p.id,month:mk,personName:p.name,via:via==='got'?(p.sent&&p.sent.via||''):via==='none'?'':via,createdAt:now}));s.collect.$acct=acct;audit('create','collect',p.id,`Collection: ${fmtMoney(amt)} received from ${p.name} for ${U.fmtMonth(mk+'-01')}`);})){Sheet.close(el);render();openSlip(tid,true);}});
}
async function colUndo(id){const mk=colMonth(),l=colPaid(mk)[id];if(!l)return;const p=S.collect[id]||{name:l[0].personName};
 const r=await confirmBox({title:'Undo this payment?',body:`${esc(fmtMoney(colSum(l)))} from ${esc(p.name)} for ${U.fmtMonth(mk+'-01')} will be taken out of your balance.`,ok:'Undo payment',danger:true});
 if(r&&commit(s=>{const now=new Date().toISOString();s.transactions.forEach(t=>{if(l.some(x=>x.id===t.id)){t.voided=true;t.voidedAt=now;t.voidReason='Collection undone';}});audit('delete','collect',id,`Collection: payment from ${p.name} for ${U.fmtMonth(mk+'-01')} undone`);})){toast('Payment undone','success');render();}}
/* list events */
document.addEventListener('click',e=>{const c=e.target.closest&&e.target.closest('[data-col-ck]');if(!c)return;e.preventDefault();const id=c.dataset.colCk;if(colPaid(colMonth())[id])openColDone(id);else openColPay(id);});
/* a received payment: see it, change it, send the slip, or undo it */
function openColDone(id){const mk=colMonth(),l=colPaid(mk)[id];if(!l)return;const t=l[0],p=S.collect[id]||{name:t.personName},kv=(k,v)=>v?`<div class="kv"><span>${k}</span><span>${v}</span></div>`:'';
 const el=Sheet.open(p.name,`<div class="cd-hero"><span class="li-ic in">${I('check')}</span><p>Received for ${U.fmtMonth(mk+'-01')}</p><b>${esc(fmtMoney(colSum(l)))}</b><small>${esc(colStamp(t))}</small></div><div class="review">${kv('Received on',esc(U.fmtDate(t.date)))}${kv('Marked at',esc(U.fmtDT(t.createdAt)))}${kv('Came into',esc(acctName(acctOf(t.method))))}${kv('Message',t.via==='wa'?'WhatsApp':t.via==='sms'?'SMS':'')}${kv('Reference',esc(t.reference||''))}${t.updatedAt?kv('Last changed',esc(U.fmtDT(t.updatedAt))):''}</div>
 ${(t.receipts||[]).length?`<div class="field"><span>Payment proof</span><div class="thumbs big">${proofThumbs(t.receipts)}</div></div>`:''}
 <div class="slip-acts"><button class="btn primary" data-d="slip">${I('receipt','sm')}Receipt slip</button><button class="btn secondary" data-d="edit">${I('edit','sm')}${(t.receipts||[]).length?'Edit':'Edit or add proof'}</button></div><div class="sheet-actions"><button class="btn danger-ghost" data-d="undo">${I('refresh','sm')}Undo payment</button><button class="btn secondary" data-act="sheet-close">Close</button></div>`);
 fillThumbs(el);el.querySelectorAll('[data-d]').forEach(b=>b.addEventListener('click',()=>{const d=b.dataset.d;if(d==='slip')openSlip(t.id);else if(d==='edit')openTxEdit(t.id);else{Sheet.close(el);colUndo(id);}}));}
document.addEventListener('input',e=>{const t=e.target;if(t.dataset&&t.dataset.colAmt)t.style.width=colW(t.value).slice(6);});
document.addEventListener('change',e=>{const t=e.target;if(!t.dataset||!t.dataset.colAmt)return;const id=t.dataset.colAmt,p=S.collect[id],a=U.parseAmount(t.value);
 if(!a.ok||!a.value){toast('Amount: '+(a.error||'write the amount'),'error');t.value=U.amtStr(p.amount);return;}if(a.value!==p.amount&&colSet(id,{amount:a.value},`Collection: ${p.name} amount ${fmtMoney(p.amount)} to ${fmtMoney(a.value)}`)){toast('Amount saved','success');softRender();}});
