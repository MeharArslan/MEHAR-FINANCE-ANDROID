'use strict';
/* 2.7: entries from bank SMS, budgets, loan statement slip, installment plans, loan age,
   collection carry-over and bulk messages, home widget, voice, monthly summary, weekly backup. */
const mkOf=d=>String(d).slice(0,7),mkLabel=mk=>U.fmtMonth(mk+'-01'),liveT=()=>S.transactions.filter(t=>!t.voided);
const ACCT_OF={cash:'Cash',bank:'Bank transfer',jazzcash:'JazzCash',easypaisa:'Easypaisa'};

/* ---------------- 1. Bank SMS → entry ---------------- */
function parseBankSms(raw){
 const s=String(raw||'').replace(/\s+/g,' ').trim(),low=s.toLowerCase();if(!s)return null;
 const am=s.match(/(?:rs\.?|pkr|amount:?)\s*([\d,]+(?:\.\d{1,2})?)/i)||s.match(/([\d,]{3,}(?:\.\d{1,2})?)\s*(?:rs|pkr)\b/i);
 const amount=am?Math.round(parseFloat(am[1].replace(/,/g,''))*100):0;
 const outW=/(debited|deducted|sent|paid|withdrawn|withdrawal|purchase|spent|transferred to|has been charged|bill payment|you have paid|ATM)/i,inW=/(credited|received|deposited|has been added|transferred from|you have received|cash in|incoming)/i;
 const io=outW.exec(s),ii=inW.exec(s);let dir=null;if(io&&ii)dir=io.index<ii.index?'out':'in';else if(io)dir='out';else if(ii)dir='in';
 let acct='bank';if(/jazz ?cash/i.test(s))acct='jazzcash';else if(/easy ?paisa|telenor microfinance/i.test(s))acct='easypaisa';
 let party='';for(const pm of s.matchAll(/\b(?:from|by|to)\s+([A-Za-z][A-Za-z .'-]{2,40}?)(?=\s+(?:on|at|via|ref|tid|trx|a\/c|account|in|is|has|and|for)\b|[,.;:*]|\s+\d|$)/gi)){const v=pm[1].trim();if(!/^(your|you|a\/c|account|mobile|acc|bank|the)\b/i.test(v)&&!/\b(bank|a\/c|account|wallet)$/i.test(v)){party=v;break;}}
 const rm=s.match(/\b(?:TID|Trx\.?\s*ID|Txn\s*ID|Transaction\s*ID|Ref(?:erence)?(?:\s*No)?|RRN|STAN)[\s.:#-]*([A-Z0-9-]{5,})/i);
 let date=U.today();const dm=s.match(/\b(\d{1,2})[-\/ ](\d{1,2}|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[-\/ ](\d{2,4})\b/i);
 if(dm){const mo=isNaN(dm[2])?['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(dm[2].slice(0,3).toLowerCase())+1:+dm[2];let y=+dm[3];if(y<100)y+=2000;const d=`${y}-${U.pad(mo)}-${U.pad(+dm[1])}`;if(U.validDate(d)&&d<=U.today()&&U.daysBetween(d,U.today())<120)date=d;}
 return {amount,dir,acct,party,ref:rm?rm[1]:'',date,text:s,bank:(low.match(/\b(hbl|ubl|mcb|meezan|allied|abl|alfalah|faysal|askari|habib metro|bank islami|js bank|nbp|standard chartered|sadapay|nayapay)\b/i)||[])[1]||''};
}
function openSmsEntry(text){
 const ex=S.categories.expense,inc=S.categories.income;let P=parseBankSms(text)||{amount:0,dir:null,acct:'bank',party:'',ref:'',date:U.today(),text:''};let dir=P.dir||'out',acct=P.acct;
 const catOpts=()=>(dir==='in'?inc:ex).map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
 const el=Sheet.open('Entry from bank SMS',`<p class="lead">Paste the SMS from your bank or wallet. The app reads the amount and fills the entry. Nothing is saved until you tap Save.</p><div id="se-err"></div>
 <label class="field"><span>SMS</span><textarea id="se-t" rows="4" maxlength="2000" placeholder="Example: PKR 25,000.00 has been credited to your account on 11-Dec-2026. Ref No: 123456789">${esc(P.text)}</textarea></label>
 <div class="seg se-dir"><button type="button" data-d="in">${I('down','sm')}Money came in</button><button type="button" data-d="out">${I('up','sm')}Money went out</button></div>
 <form id="sef" novalidate>${amountField('amount','Amount',P.amount?U.amtStr(P.amount):'',true)}
 <div class="field"><span>Account</span><div class="chips wrap">${ACCTS.map(([k,l])=>`<button type="button" class="chip" data-ac="${k}">${l}</button>`).join('')}</div></div>
 <div class="row2"><label class="field"><span>Category</span><select name="cat" id="se-cat"></select></label><label class="field"><span>Date</span><input type="date" name="date" value="${P.date}" max="${U.today()}"></label></div>
 <label class="field"><span>Note</span><input name="note" maxlength="120" value="${esc(P.party?(P.dir==='in'?'From ':'To ')+P.party:'')}"></label><label class="field"><span>Reference</span><input name="ref" maxlength="40" value="${esc(P.ref)}"></label></form>
 <p class="hint" id="se-hint"></p><div class="sheet-actions"><button class="btn secondary" data-act="sheet-close">Cancel</button><button class="btn primary" id="se-go">${I('check','sm')}Save entry</button></div>`);
 const f=el.querySelector('#sef'),q=s=>el.querySelector(s);
 const paint=()=>{el.querySelectorAll('[data-d]').forEach(b=>b.classList.toggle('on',b.dataset.d===dir));el.querySelectorAll('[data-ac]').forEach(b=>b.classList.toggle('on',b.dataset.ac===acct));const v=q('#se-cat').value;q('#se-cat').innerHTML=catOpts();if([...q('#se-cat').options].some(o=>o.value===v))q('#se-cat').value=v;
  q('#se-hint').textContent=P.bank?`Read as ${P.bank.toUpperCase()} SMS.`:'';};
 el.querySelectorAll('[data-d]').forEach(b=>b.addEventListener('click',()=>{dir=b.dataset.d;paint();}));el.querySelectorAll('[data-ac]').forEach(b=>b.addEventListener('click',()=>{acct=b.dataset.ac;paint();}));
 q('#se-t').addEventListener('input',()=>{const p=parseBankSms(q('#se-t').value);if(!p)return;P=p;if(p.dir)dir=p.dir;acct=p.acct;if(p.amount)f.amount.value=groupAmount(U.amtStr(p.amount));f.date.value=p.date;if(p.ref)f.ref.value=p.ref;if(p.party)f.note.value=(p.dir==='in'?'From ':'To ')+p.party;paint();});
 paint();const lc=()=>{const r=learnedCat(dir,q('#se-t').value);if(r)q('#se-cat').value=r;};lc();q('#se-t').addEventListener('input',()=>setTimeout(lc,10));if(!P.text)setTimeout(()=>q('#se-t').focus(),250);
 q('#se-go').addEventListener('click',()=>{const a=U.parseAmount(f.amount.value),e=[];if(!a.ok||!a.value)e.push('Amount: '+(a.error||'write the amount'));if(!U.validDate(f.date.value))e.push('Choose a date');
  if(e.length){q('#se-err').innerHTML=`<div class="errors">${e.map(esc).join('<br>')}</div>`;return;}
  const ref=f.ref.value.trim(),dup=S.transactions.find(t=>!t.voided&&((ref&&t.reference===ref)||(t.amountPaisa===a.value&&t.date===f.date.value&&t.type===(dir==='in'?'income':'expense'))));
  if(dup&&!q('#se-go').dataset.ok){q('#se-go').dataset.ok=1;q('#se-err').innerHTML=`<div class="note warn">${I('alert')}<div>An entry of ${esc(fmtMoney(dup.amountPaisa))} on ${esc(U.fmtDate(dup.date))} already looks like this one. Tap Save again to add it anyway.</div></div>`;return;}
  const tid=U.uid('tx'),now=new Date().toISOString(),cat=q('#se-cat').value;
  if(commit(s=>{s.transactions.push({id:tid,type:dir==='in'?'income':'expense',category:cat,amountPaisa:a.value,date:f.date.value,method:ACCT_OF[acct],reference:ref,note:f.note.value.trim(),source:'sms',sms:q('#se-t').value.trim()?[{f:'',v:'sms',t:q('#se-t').value.trim().slice(0,1500),a:now}]:undefined,createdAt:now});audit('create','transaction',tid,`From bank SMS: ${dir==='in'?'money in':'money out'} ${fmtMoney(a.value)}`);})){
   Sheet.close(el);toast('Saved from SMS','success');render();if(dir==='out'){budgetAfter([{type:'expense',category:cat,amountPaisa:a.value,date:f.date.value}]);checkOdd(S.transactions.find(t=>t.id===tid));}}});
}

/* ---------------- 3. Budgets ---------------- */
const budgets=()=>S.settings.budgets||{};
function spentIn(cat,mk){return liveT().reduce((s,t)=>t.type==='expense'&&t.category===cat&&mkOf(t.date)===mk?s+t.amountPaisa:s,0);}
function budgetAfter(list){const mk=mkOf(U.today()),B=budgets();(list||[]).forEach(t=>{if(t.type!=='expense'||mkOf(t.date)!==mk||!B[t.category])return;const lim=B[t.category],now=spentIn(t.category,mk),was=now-t.amountPaisa,c=S.categories.expense.find(x=>x.id===t.category),nm=c?c.name:'This category';
 if(was<lim&&now>=lim)toast(`${nm}: budget of ${fmtMoney(lim)} is used up (${fmtMoney(now)})`,'error');else if(was<lim*.8&&now>=lim*.8)toast(`${nm}: ${Math.round(now/lim*100)}% of the budget used. ${fmtMoney(lim-now)} left`,'info');});}
function budgetAlerts(){const mk=mkOf(U.today()),B=budgets(),out=[];Object.keys(B).forEach(k=>{const lim=B[k];if(!lim)return;const sp=spentIn(k,mk);if(sp>=lim*.8){const c=S.categories.expense.find(x=>x.id===k);out.push({k,name:c?c.name:k,lim,sp});}});return out;}
function vBudget(){
 const mk=mkOf(U.today()),B=budgets(),cats=S.categories.expense,rows=cats.map(c=>({c,lim:B[c.id]||0,sp:spentIn(c.id,mk)})).filter(r=>r.lim||r.sp).sort((a,b)=>(b.lim?b.sp/b.lim:0)-(a.lim?a.sp/a.lim:0)||b.sp-a.sp);
 const rest=cats.filter(c=>!rows.some(r=>r.c.id===c.id)),tl=rows.reduce((s,r)=>s+r.lim,0),ts=rows.filter(r=>r.lim).reduce((s,r)=>s+r.sp,0),all=rows.reduce((s,r)=>s+r.sp,0);
 const day=+U.today().slice(8),dim=new Date(+mk.slice(0,4),+mk.slice(5,7),0).getDate();
 const bar=r=>{const p=r.lim?r.sp/r.lim:0,cls=!r.lim?'':p>=1?'over':p>=.8?'near':'ok';return `<div class="bud ${cls}"><div class="bud-h"><b>${esc(r.c.name)}</b><span>${money(r.sp)}${r.lim?` <small>of</small>`:''}</span><div class="amount-input bud-a"><b>Rs</b><input inputmode="decimal" data-bud="${esc(r.c.id)}" value="${r.lim?esc(U.amtStr(r.lim)):''}" placeholder="No limit" aria-label="Monthly limit for ${esc(r.c.name)}"></div></div>${r.lim?`<div class="meter"><i style="width:${Math.min(100,p*100).toFixed(1)}%"></i><em style="left:${(day/dim*100).toFixed(1)}%"></em></div><small class="bud-s">${p>=1?`Over by ${money(r.sp-r.lim)}`:`${money(r.lim-r.sp)} left, ${Math.round(p*100)}% used`}</small>`:''}</div>`;};
 return moreBack()+head('Budget',mkLabel(mk))+`<section class="card"><div class="col-k"><div><span>Spent this month</span><b>${money(all)}</b></div><div><span>Budget total</span><b>${tl?money(tl):'Not set'}</b></div></div>${tl?`<div class="meter ${ts>=tl?'over':ts>=tl*.8?'near':''}"><i style="width:${Math.min(100,ts/tl*100).toFixed(1)}%"></i><em style="left:${(day/dim*100).toFixed(1)}%"></em></div><p class="hint">${ts>=tl?`Over budget by ${money(ts-tl)}`:`${money(tl-ts)} left for ${dim-day+1} day${dim-day?'s':''}. The line shows how far the month has gone.`}</p>`:'<p class="hint">Set a monthly limit for any category. You get a warning at 80% and when it is used up.</p>'}</section>
 <section class="card">${cardH('Categories')}${rows.map(bar).join('')||'<p class="quiet">Nothing spent yet this month.</p>'}${rest.length?`<details class="bud-more"><summary>Set a limit for another category</summary>${rest.map(c=>bar({c,lim:0,sp:0})).join('')}</details>`:''}</section>`;
}
document.addEventListener('change',e=>{const t=e.target;if(!t.dataset||!t.dataset.bud)return;const k=t.dataset.bud,v=t.value.trim(),a=v?U.parseAmount(v):{ok:true,value:0};if(!a.ok){toast('Limit: '+a.error,'error');return;}
 const c=S.categories.expense.find(x=>x.id===k);if(commit(s=>{const b=Object.assign({},s.settings.budgets||{});if(a.value)b[k]=a.value;else delete b[k];s.settings.budgets=b;audit('update','settings','',`Budget for ${c?c.name:k}: ${a.value?fmtMoney(a.value):'removed'}`);})){toast(a.value?'Limit saved':'Limit removed','success');softRender();}});

/* ---------------- 4. Loan statement slip ---------------- */
function openLoanSlip(id){
 const l=getLoan(id);if(!l)return;const b=info(l).b,lent=l.direction==='lent',who=counterparty(l),list=S.transactions.filter(t=>t.loanId===id&&!t.voided).sort((a,c)=>a.date<c.date?-1:1);
 const W=440,x0=22,x1=W-22,e=s=>esc(String(s==null?'':s)),navy='#16215F',gold='#F4B53F',ink='#141B3C',mute='#5E6787',line='#E3E7F2';let y=0,g='';
 const star=Array.from({length:16},(_,i)=>{const a=-Math.PI/2+i*Math.PI/8,r=i%2?19:25;return (i?'L':'M')+(r*Math.cos(a)).toFixed(1)+' '+(r*Math.sin(a)).toFixed(1);}).join('')+'Z';
 g+=`<rect width="${W}" height="118" fill="${navy}"/><rect y="118" width="${W}" height="5" fill="${gold}"/><g transform="translate(${x0+22} 60) scale(.85)"><path d="${star}" fill="${gold}"/><circle r="14" fill="${navy}"/><text y="6" text-anchor="middle" font-size="17" font-weight="700" fill="${gold}">M</text></g><text x="${x0+50}" y="55" font-size="18" font-weight="700" fill="#fff">Mehar Finance</text><text x="${x0+50}" y="77" font-size="12.5" fill="#C9D1F6">${e(S.settings.userName||'')}</text><text x="${x1}" y="55" text-anchor="end" font-size="17" font-weight="700" fill="#fff">Loan statement</text><text x="${x1}" y="77" text-anchor="end" font-size="12" fill="#C9D1F6">${e(U.fmtDate(U.today()))}</text>`;
 y=160;g+=`<text x="${W/2}" y="${y}" text-anchor="middle" font-size="14" fill="${mute}">${lent?'Given to':'Taken from'}</text><text x="${W/2}" y="${y+26}" text-anchor="middle" font-size="21" font-weight="700" fill="${ink}">${e(who)}</text>`;
 y+=72;g+=`<text x="${W/2}" y="${y}" text-anchor="middle" font-size="14" fill="${mute}">${b.totalOwed<=0?'Fully settled':lent?'Still to give back':'Still to pay'}</text><text x="${W/2}" y="${y+46}" text-anchor="middle" font-size="40" font-weight="800" fill="${b.totalOwed<=0?'#0E7C66':ink}">${e(fmtMoney(Math.max(0,b.totalOwed)))}</text>`;
 y+=74;const sm=[[lent?'Money given':'Money taken',b.original+b.advances],['Charges',b.interest+b.fees],[lent?'Received back':'Paid back',b.repaid+b.chargesPaid]].filter((r,i)=>i!==1||r[1]);
 g+=`<rect x="${x0}" y="${y}" width="${x1-x0}" height="${sm.length*40+8}" rx="14" fill="#F6F8FC" stroke="${line}"/>`;sm.forEach(([k,v],i)=>{const yy=y+4+i*40;g+=`<text x="${x0+18}" y="${yy+26}" font-size="14" fill="${mute}">${k}</text><text x="${x1-18}" y="${yy+26}" text-anchor="end" font-size="15" font-weight="700" fill="${ink}">${e(fmtMoney(v))}</text>`+(i<sm.length-1?`<line x1="${x0+18}" x2="${x1-18}" y1="${yy+40}" y2="${yy+40}" stroke="${line}"/>`:'');});
 y+=sm.length*40+40;g+=`<text x="${x0}" y="${y}" font-size="14" font-weight="700" fill="${ink}">Entries</text>`;y+=10;
 const show=list.slice(-12);if(list.length>12){y+=20;g+=`<text x="${x0}" y="${y}" font-size="12" fill="${mute}">${list.length-12} older entries not shown</text>`;}
 show.forEach(t=>{y+=34;const add=owedEffect(t)>0;g+=`<line x1="${x0}" x2="${x1}" y1="${y-24}" y2="${y-24}" stroke="${line}"/><text x="${x0}" y="${y}" font-size="13" fill="${mute}">${e(U.fmtShort(t.date))}</text><text x="${x0+70}" y="${y}" font-size="13.5" fill="${ink}">${e(txLabel(t,l).slice(0,26))}</text><text x="${x1}" y="${y}" text-anchor="end" font-size="13.5" font-weight="700" fill="${add?ink:'#0E7C66'}">${add?'+':'−'}${e(fmtMoney(t.amountPaisa))}</text>`;});
 y+=40;g+=`<line x1="${x0}" x2="${x1}" y1="${y}" y2="${y}" stroke="#C5CCE0" stroke-dasharray="7 6"/>`;y+=28;g+=`<text x="${W/2}" y="${y}" text-anchor="middle" font-size="11.5" fill="${mute}">Made from entries in Mehar Finance. Tell me if anything differs.</text>`;y+=30;
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${y}" width="${W}" height="${y}" font-family="Roboto, 'Segoe UI', Arial, sans-serif" role="img" aria-label="Loan statement for ${e(who)}"><rect width="${W}" height="${y}" fill="#fff"/>${g}</svg>`;
 const D={inn:lent,no:'ST-'+U.today().replace(/-/g,'').slice(2)+'-'+id.replace(/[^a-z0-9]/gi,'').slice(-4).toUpperCase(),amt:Math.max(0,b.totalOwed),party:who,label:'Loan statement'};
 const el=Sheet.open('Loan statement',`<div class="slip-view">${svg}</div><div class="slip-acts"><button class="btn wa" data-s="wa">${I('phone','sm')}WhatsApp</button><button class="btn secondary" data-s="share">${I('share','sm')}Share</button><button class="btn secondary" data-s="save">${I('download','sm')}Save picture</button><button class="btn secondary" data-s="pdf">${I('file','sm')}PDF or print</button></div><div class="sheet-actions"><button class="btn primary" data-act="sheet-close">Done</button></div>`,{onMount:x=>x.querySelector('.sheet').classList.add('slip-sheet')});
 el.querySelectorAll('[data-s]').forEach(bt=>bt.addEventListener('click',()=>{if(bt.dataset.s==='pdf'){RV.open('Loan statement: '+who,`<div class="slip-pg">${svg}</div>`);return;}slipSend(D,svg,bt.dataset.s);}));
}

/* ---------------- 5. Installment plan ---------------- */
function planInfo(l){if(!['weekly','fortnightly','monthly'].includes(l.frequency)||!l.installmentPaisa||!l.firstDueDate)return null;const x=info(l);return {x,every:{weekly:'every week',fortnightly:'every 2 weeks',monthly:'every month'}[l.frequency]};}
function planStrip(l){if(!isOpen(l)||info(l).b.totalOwed<=0)return '';const p=planInfo(l),ID=esc(l.id);if(!p)return `<button class="rem-strip" data-act="loan-plan" data-id="${ID}">${I('calendar','sm')}<span>Make an installment plan</span>${I('chevR','sm')}</button>`;
 const late=p.x.overdue,n=p.x.next;return `<button class="rem-strip plan ${late?'late':'on'}" data-act="loan-plan" data-id="${ID}">${I('calendar','sm')}<span>${pm(l.installmentPaisa)} ${p.every}. ${late?`<b>Behind by ${pm(late)}</b>`:'<b>On track</b>'}${n?`<small>Next ${pm(n.remaining)} on ${U.fmtShort(n.date)}</small>`:''}</span>${I('chevR','sm')}</button>`;}
function openLoanPlan(id){
 const l=getLoan(id);if(!l)return;const p=planInfo(l),o=info(l).b.totalOwed,lent=l.direction==='lent';let fq=p?l.frequency:'monthly';
 const el=Sheet.open('Installment plan',`<p class="lead">${lent?counterparty(l)+' pays you back':'You pay back'} a fixed amount on a fixed day. The app shows if ${lent?'they fall':'you fall'} behind and reminds before each date.</p><div id="lp-err"></div><form id="lpf" novalidate>${amountField('amt','Each installment',p?U.amtStr(l.installmentPaisa):'',true)}
 <div class="field"><span>How often</span><div class="chips">${[['weekly','Every week'],['fortnightly','Every 2 weeks'],['monthly','Every month']].map(([k,t])=>`<button type="button" class="chip ${k===fq?'on':''}" data-f="${k}">${t}</button>`).join('')}</div></div>
 <label class="field"><span>First payment date</span><input type="date" name="first" value="${p?l.firstDueDate:U.addMonths(U.today(),1)}"></label></form><p class="hint" id="lp-calc"></p>
 ${p?`<button class="btn danger-ghost block" id="lp-off">${I('trash','sm')}Remove the plan</button>`:''}<div class="sheet-actions"><button class="btn secondary" data-act="sheet-close">Cancel</button><button class="btn primary" id="lp-go">Save plan</button></div>`);
 const f=el.querySelector('#lpf'),calc=()=>{const a=U.parseAmount(f.amt.value);el.querySelector('#lp-calc').textContent=a.ok&&a.value&&o>0?`${Math.ceil(o/a.value)} installments to finish ${fmtMoney(o)}.`:'';};
 el.querySelectorAll('[data-f]').forEach(b=>b.addEventListener('click',()=>{fq=b.dataset.f;el.querySelectorAll('[data-f]').forEach(x=>x.classList.toggle('on',x===b));}));f.amt.addEventListener('input',()=>setTimeout(calc));calc();
 const save=(v)=>{if(commit(s=>{const L=s.loans.find(x=>x.id===id);Object.assign(L,v,{updatedAt:new Date().toISOString()});audit('update','loan',id,v.frequency==='none'?'Installment plan removed':`Installment plan: ${fmtMoney(v.installmentPaisa)} ${fq}`);})){Sheet.close(el);toast('Plan saved','success');render();}};
 el.querySelector('#lp-go').addEventListener('click',()=>{const a=U.parseAmount(f.amt.value),e=[];if(!a.ok||!a.value)e.push('Amount: '+(a.error||'write the amount'));if(!U.validDate(f.first.value))e.push('Choose the first date');if(e.length){el.querySelector('#lp-err').innerHTML=`<div class="errors">${e.map(esc).join('<br>')}</div>`;return;}
  save({frequency:fq,installmentPaisa:a.value,firstDueDate:f.first.value,installmentsCount:0});});
 const off=el.querySelector('#lp-off');if(off)off.addEventListener('click',()=>save({frequency:'none',installmentPaisa:0,firstDueDate:'',installmentsCount:0}));
}

/* ---------------- 6. How long money has been out ---------------- */
function loanAge(l){if(!isOpen(l)||info(l).b.totalOwed<=0)return 0;const d=U.validDate(l.startDate)?l.startDate:mkOf(l.createdAt||U.today());return Math.max(0,U.daysBetween(d,U.today()));}
function ageBadge(l){const d=loanAge(l);if(d<30)return '';const k=d>=90?'a90':d>=60?'a60':'a30';return `<span class="badge age ${k}" title="${d} days since the loan started">${d>=90?'90+':d>=60?'60+':'30+'} days</span>`;}

/* ---------------- 7. Collection: last month still due ---------------- */
function colCarry(){const cur=mkOf(U.today());if(colMonth()!==cur)return '';const prev=U.addMonths(cur+'-01',-1).slice(0,7),paid=colPaid(prev);if(!Object.keys(paid).length)return '';
 const due=colPeople().filter(p=>!paid[p.id]);if(!due.length)return '';
 return `<section class="card col-carry">${I('alert','sm')}<div><b>${due.length} still to pay for ${mkLabel(prev)}</b><span>${due.slice(0,4).map(p=>esc(p.name.split(' ').slice(0,2).join(' '))).join(', ')}${due.length>4?` and ${due.length-4} more`:''}. ${money(due.reduce((s,p)=>s+p.amount,0))} in all.</span></div><button class="btn sm secondary" data-act="col-month" data-v="${prev}">Open ${U.fmtMonth(prev+'-01').split(' ')[0]}</button></section>`;}
/* ---------------- 8. Message everyone who has not paid ---------------- */
function openColBulk(){
 const mk=colMonth(),paid=colPaid(mk),list=colPeople().filter(p=>!paid[p.id]);let via='wa';
 const row=p=>{const sent=p.sent&&p.sent.m===mk;return `<div class="li static bulk ${sent?'done':''}" data-id="${esc(p.id)}">${av(p.name)}<div class="li-main"><div class="li-t">${esc(p.name)}</div><div class="li-s">${money(p.amount)}${p.phone?', '+esc(p.phone):', no phone number'}${sent?`, ${p.sent.via==='wa'?'WhatsApp':'SMS'} sent`:''}</div></div>${p.phone?`<button class="btn sm ${sent?'secondary':'primary'}" data-send="${esc(p.id)}">${sent?'Again':'Send'}</button>`:`<button class="btn sm secondary" data-act="col-edit" data-id="${esc(p.id)}">Add number</button>`}</div>`;};
 const el=Sheet.open('Message everyone not paid',`<p class="lead">${list.length} ${list.length===1?'person has':'people have'} not paid for ${mkLabel(mk)}. Each one gets their own message with their amount. Tap Send, press send in the app that opens, then come back for the next.</p><div class="seg"><button type="button" class="on" data-v="wa">WhatsApp</button><button type="button" data-v="sms">SMS</button></div><div class="list" id="bk-l">${list.map(row).join('')||'<p class="quiet">Everyone has paid.</p>'}</div><div class="sheet-actions"><button class="btn primary" data-act="sheet-close">Done</button></div>`);
 el.querySelectorAll('.seg [data-v]').forEach(b=>b.addEventListener('click',()=>{via=b.dataset.v;el.querySelectorAll('.seg [data-v]').forEach(x=>x.classList.toggle('on',x===b));}));
 el.querySelector('#bk-l').addEventListener('click',e=>{const b=e.target.closest('[data-send]');if(!b)return;const id=b.dataset.send,p=Object.assign({id},S.collect[id]),msg=colFill(colMsgFor(p),p,p.amount),ph=Contacts.clean(p.phone);
  colSet(id,{sent:{m:mk,via,at:new Date().toISOString()}},'');commit(s=>audit('create','collect',id,`Collection: ${via==='wa'?'WhatsApp':'SMS'} to ${p.name} for ${fmtMoney(p.amount)}`));
  if(via==='wa')openExt(waLink(ph,msg));else openExt('sms:'+ph+'?body='+encodeURIComponent(msg));
  const r=b.closest('.bulk');r.outerHTML=row(Object.assign({id},S.collect[id]));render();});
}

/* ---------------- 9. Home screen widget ---------------- */
const Widget={_t:null,_last:'',push(){if(!(window.AndroidBridge&&AndroidBridge.setWidget)||!Session.uid)return;clearTimeout(this._t);this._t=setTimeout(()=>{try{
 const h=S.settings.hideBalances,m=v=>h?'Rs ••••':fmtMoney(v),get=loans().filter(l=>l.direction==='lent'&&isOpen(l)).reduce((s,l)=>s+Math.max(0,info(l).b.totalOwed),0),pay=loans().filter(l=>l.direction==='borrowed'&&isOpen(l)).reduce((s,l)=>s+Math.max(0,info(l).b.totalOwed),0);
 const due=reminderItems().filter(i=>!i.dismissed&&!i.snoozed&&i.days<=0&&i.kind!=='backup');const d=new Date();
 const j=JSON.stringify({bal:m(cashNow().total),get:'Lene: '+m(get),pay:'Dene: '+m(pay),today:due.length?`${due.length} due today: ${due.slice(0,2).map(i=>i.title).join(', ')}`:'Nothing due today',time:'Updated '+fmtTime(U.pad(d.getHours())+':'+U.pad(d.getMinutes()))});
 if(j!==this._last){this._last=j;AndroidBridge.setWidget(j);}}catch(e){}},400);}};

/* ---------------- 10. Voice on the phone ---------------- */
function startVoiceNative(){const btn=$('#voice-btn');if(btn){btn.classList.add('listening');btn.querySelector('b').textContent='Listening…';}
 window.MFVoice=t=>{const b=$('#voice-btn');if(b&&b.isConnected){b.classList.remove('listening');b.querySelector('b').textContent='Add by voice';}if(t&&TX)applyVoice(t);};
 Lock.hold=Date.now()+120000;AndroidBridge.startVoice(S.settings.voiceLang||'en-PK');}

/* ---------------- 11. Monthly summary ---------------- */
function monthData(mk){const T=liveT().filter(t=>mkOf(t.date)===mk);let inn=0,out=0;const cat={},big=[];let lent=0,borrowed=0,back=0,paidBack=0,col=0;
 T.forEach(t=>{const l=t.loanId?getLoan(t.loanId):null,cf=cashFlow(t,l),a=t.amountPaisa;if(cf>0)inn+=a;else if(cf<0)out+=a;
  if(t.type==='expense'){const n=catName(t);cat[n]=(cat[n]||0)+a;big.push(t);}if(t.collect)col+=a;
  if(l&&(t.type==='principal'||t.type==='advance')){if(l.direction==='lent')lent+=a;else borrowed+=a;}if(l&&(t.type==='repayment'||t.type==='charge_payment')){if(l.direction==='lent')back+=a;else paidBack+=a;}});
 return {mk,n:T.length,inn,out,cat:Object.entries(cat).sort((a,b)=>b[1]-a[1]),big:big.sort((a,b)=>b.amountPaisa-a.amountPaisa).slice(0,5),lent,borrowed,back,paidBack,col,exp:Object.values(cat).reduce((s,v)=>s+v,0)};}
function vMonth(mk){
 if(!/^\d{4}-\d\d$/.test(mk||''))mk=mkOf(U.today());const D=monthData(mk),cur=mkOf(U.today()),prev=monthData(U.addMonths(mk+'-01',-1).slice(0,7)),diff=D.exp-prev.exp,mx=D.cat.length?D.cat[0][1]:1;
 const kv=(k,v,c)=>`<div><span>${k}</span><b class="${c||''}">${money(v)}</b></div>`;
 return back('reports','Reports')+head('Monthly summary','',`<button class="btn secondary" data-act="month-pdf" data-v="${mk}">${I('file','sm')}PDF</button>`)+`<div class="col-mo card"><a class="icon-btn" href="#/month/${U.addMonths(mk+'-01',-1).slice(0,7)}" aria-label="Previous month">${I('chevL')}</a><b>${mkLabel(mk)}</b>${mk<cur?`<a class="icon-btn" href="#/month/${U.addMonths(mk+'-01',1).slice(0,7)}" aria-label="Next month">${I('chevR')}</a>`:'<span class="icon-btn" aria-hidden="true"></span>'}</div>
 <section class="card"><div class="ms-k">${kv('Money in',D.inn,'pos')}${kv('Money out',D.out)}${kv(D.inn>=D.out?'Saved':'Spent more than came in',Math.abs(D.inn-D.out),D.inn>=D.out?'pos':'neg')}</div>${D.n?'':'<p class="quiet">No entries in this month.</p>'}</section>
 ${D.cat.length?`<section class="card">${cardH('Where the money went')}<p class="hint">Expenses ${money(D.exp)}${prev.exp?`, ${diff>0?'more':'less'} than ${mkLabel(prev.mk)} by ${money(Math.abs(diff))}`:''}</p>${D.cat.slice(0,8).map(([n,v])=>`<div class="ms-bar"><span>${esc(n)}</span><div><i style="width:${(v/mx*100).toFixed(1)}%"></i></div><b>${money(v)}</b></div>`).join('')}</section>`:''}
 <section class="card">${cardH('Loans and collection')}<div class="review">${[['Money given',D.lent],['Got back',D.back],['Money taken',D.borrowed],['Paid back',D.paidBack],['Collection received',D.col]].filter(r=>r[1]).map(([k,v])=>`<div class="kv"><span>${k}</span><span>${money(v)}</span></div>`).join('')||'<p class="quiet">No loan or collection entries.</p>'}</div></section>
 ${D.big.length?`<section class="card">${cardH('Biggest expenses')}<div class="list">${D.big.map(t=>`<button class="li" data-act="tx-detail" data-id="${esc(t.id)}"><div class="li-ic out">${I('receipt')}</div><div class="li-main"><div class="li-t">${esc(catName(t))}</div><div class="li-s">${esc(U.fmtDate(t.date))}${t.note?', '+esc(t.note):''}</div></div><div class="li-r">${money(t.amountPaisa)}</div></button>`).join('')}</div></section>`:''}`;
}
function monthPDF(mk){const D=monthData(mk);printHTML('Monthly summary: '+mkLabel(mk),`<div class="pr-grid"><div><span>Money in</span><b>${esc(fmtMoney(D.inn))}</b></div><div><span>Money out</span><b>${esc(fmtMoney(D.out))}</b></div><div><span>${D.inn>=D.out?'Saved':'Shortfall'}</span><b>${esc(fmtMoney(Math.abs(D.inn-D.out)))}</b></div></div>
 ${D.cat.length?`<h2>Expenses by category</h2><table><thead><tr><th>Category</th><th class="r">Amount</th><th class="r">Share</th></tr></thead><tbody>${D.cat.map(([n,v])=>`<tr><td>${esc(n)}</td><td class="r">${esc(fmtMoney(v))}</td><td class="r">${Math.round(v/D.exp*100)}%</td></tr>`).join('')}</tbody><tfoot><tr><td>Total</td><td class="r">${esc(fmtMoney(D.exp))}</td><td class="r">100%</td></tr></tfoot></table>`:''}
 <h2>Loans and collection</h2><table><tbody>${[['Money given',D.lent],['Got back',D.back],['Money taken',D.borrowed],['Paid back',D.paidBack],['Collection received',D.col]].map(([k,v])=>`<tr><td>${k}</td><td class="r">${esc(fmtMoney(v))}</td></tr>`).join('')}</tbody></table>`);}

/* ---------------- 12. Weekly backup to the phone ---------------- */
const AutoBk={busy:false,key:()=>'mf.autobk.'+Session.uid,async run(){
 if(this.busy||!(window.AndroidBridge&&AndroidBridge.saveBase64File)||!Session.uid||Sync.firstLoad||S.settings.autoBackup===false||!S.transactions.length)return;
 let last=0;try{last=+localStorage.getItem(this.key())||0;}catch(e){}if(Date.now()-last<7*864e5)return;this.busy=true;
 try{const o=backupObject();o.files=await Files.bundle();const j=JSON.stringify(o),b=btoa(unescape(encodeURIComponent(j)));AndroidBridge.saveBase64File(`mehar-finance-auto-backup-${U.today()}.json`,'application/json',b);
  try{localStorage.setItem(this.key(),String(Date.now()));}catch(e){}commit(s=>{s.settings.lastBackup=new Date().toISOString();audit('backup','app','','Weekly automatic backup saved to the phone');});}catch(e){console.error(e);}this.busy=false;}};

/* ---------------- Bank SMS read automatically (Android) ---------------- */
const BankSms={on:()=>!!(window.AndroidBridge&&AndroidBridge.smsReadState)&&S.settings.smsRead===true,state(){try{return AndroidBridge.smsReadState();}catch(e){return 'none';}},
 key:t=>{let h=0;for(const c of t)h=(h*31+c.charCodeAt(0))|0;return 'sms'+(h>>>0).toString(36);},
 catFor(dir,text){const low=text.toLowerCase(),ex=S.categories.expense,inc=S.categories.income,find=(l,id)=>l.find(c=>c.id===id);
  if(dir==='in')return (/salary|payroll/.test(low)&&find(inc,'salary')||find(inc,'other_income')||inc[0]).id;
  const map=[[/fuel|petrol|pso|shell|total parco|attock/,'transport'],[/k-?electric|lesco|iesco|fesco|mepco|sngpl|ssgc|wapda|bill/,'utilities'],[/pharma|hospital|clinic|medical/,'medical'],[/mart|store|grocery|imtiaz|carrefour|metro|al-?fatah/,'groceries'],[/daraz|shopping|outfitters|khaadi/,'shopping']];
  const hit=map.find(([r])=>r.test(low));return ((hit&&find(ex,hit[1]))||find(ex,'other')||ex[0]).id;},
 pull(){if(!(window.AndroidBridge&&AndroidBridge.takeBankSms)||!Session.uid||Sync.firstLoad)return;let list=[];try{list=JSON.parse(AndroidBridge.takeBankSms()||'[]');}catch(e){}if(!list.length)return;
  if(S.settings.smsAuto===false){openSmsEntry(list[list.length-1].body);if(list.length>1)toast(`${list.length-1} more bank SMS are waiting. Add them from the SMS screen.`,'info');return;}
  const made=[],now=new Date().toISOString();commit(s=>{list.forEach(m=>{const p=parseBankSms(m.body);if(!p||!p.amount||!p.dir)return;const k=this.key(m.body);
   if(s.transactions.some(t=>!t.voided&&(t.smsKey===k||(p.ref&&t.reference===p.ref))))return;
   const d=new Date(m.at),date=U.fromDate(d),id=U.uid('tx');s.transactions.push({id,type:p.dir==='in'?'income':'expense',category:this.catFor(p.dir,m.body),amountPaisa:p.amount,date:date<=U.today()?date:U.today(),method:ACCT_OF[p.acct],reference:p.ref,note:p.party?(p.dir==='in'?'From ':'To ')+p.party:(p.bank?p.bank.toUpperCase()+' SMS':'Bank SMS'),source:'sms-auto',smsKey:k,createdAt:now});
   audit('create','transaction',id,`Added from bank SMS: ${p.dir==='in'?'money in':'money out'} ${fmtMoney(p.amount)}`);made.push({id,type:p.dir==='in'?'income':'expense',category:this.catFor(p.dir,m.body),amountPaisa:p.amount,date,note:p.party?(p.dir==='in'?'From ':'To ')+p.party:(p.bank?p.bank.toUpperCase():'Bank SMS')});});});
  if(made.length){render();
   try{if(window.AndroidBridge&&AndroidBridge.notifyEntry){
    if(made.length===1){const e=made[0];AndroidBridge.notifyEntry(e.type==='income'?'Money received':'Money spent',`${fmtMoney(e.amountPaisa)}${e.note?' · '+e.note:''} — tap to view`,'#/tx/'+e.id);}
    else{const tin=made.filter(e=>e.type==='income').reduce((s,e)=>s+e.amountPaisa,0),tout=made.filter(e=>e.type==='expense').reduce((s,e)=>s+e.amountPaisa,0);AndroidBridge.notifyEntry(`${made.length} entries added`,`${tin?'In '+fmtMoney(tin):''}${tin&&tout?', ':''}${tout?'Out '+fmtMoney(tout):''} — tap to view`,'#/transactions');}
   }}catch(e){}
   toast(made.length===1?`${fmtMoney(made[0].amountPaisa)} added from bank alert.`:`${made.length} entries added from bank alerts.`,'success');budgetAfter(made);}}};
