'use strict';
/* Transaction wizard, loan form and every other entry form */
/* ============================ 10. ADD TRANSACTION WIZARD ============================ */
const TXT={lend:{t:'I gave money',d:'Maine paise diye',ic:'up',tone:'out'},borrow:{t:'I took money',d:'Maine paise liye',ic:'down',tone:'in'},receive:{t:'I got money back',d:'Mere paise wapis milay',ic:'down',tone:'in'},repay:{t:'I paid money back',d:'Maine paise wapis kiye',ic:'up',tone:'out'},expense:{t:'I spent money',d:'Kharcha: khana, bill, petrol',ic:'cart',tone:'out'},income:{t:'I earned money',d:'Aamdani: tankhwah',ic:'cash',tone:'in'},withdraw:{t:'I moved money',d:'Bank, JazzCash ya cash ke beech',ic:'refresh',tone:'nc'},fee:{t:'Loan fee or interest',d:'Fee, markup ya charges',ic:'percent',tone:'nc'}};
const OTHER_CAT=['other','other_income'];
let TX=null,LAST_FP={fp:'',t:0};
function openTx(pre){
 pre=pre||{};const rc=S.settings.recent||{};
 TX=Object.assign({step:1,type:null,loanId:null,personId:null,mode:'new',src:'person',newName:'',amount:'',chargePart:'',date:U.today(),method:rc.method||'Cash',note:'',ref:'',category:'',chargeKind:'fee',chargeMode:'paid',confirmExcess:false,voice:null,saving:false},pre);
 if(TX.loanId){const l=getLoan(TX.loanId);if(l){TX.mode='existing';TX.personId=l.personId||null;}}
 else if(TX.type&&rc['loan_'+TX.type]&&getLoan(rc['loan_'+TX.type])&&(TX.type==='repay'||TX.type==='receive'||TX.type==='fee')&&!TX.personId){TX.loanId=rc['loan_'+TX.type];}
 if(TX.type)TX.step=2;
 TX.el=Sheet.open('Add transaction','',{onClose:()=>{if(TX&&TX.rec){try{TX.rec.abort();}catch(e){}}TX=null;}});
 txRender();
}
function txRender(){if(!TX)return;const body=Sheet.body(TX.el);Sheet.title(TX.el,TX.step===1?'Add transaction':TX.step===2?TXT[TX.type].t:'Review & save');
 body.innerHTML=`<div class="steps"><i class="on"></i><i class="${TX.step>=2?'on':''}"></i><i class="${TX.step>=3?'on':''}"></i></div>`+(TX.step===1?txStep1():TX.step===2?txStep2():txStep3());body.scrollTop=0;fillThumbs(body);}
function txStep1(){const show=Object.keys(TXT).filter(k=>S.settings.trackExpenses||!['expense','income','withdraw'].includes(k));const SR=(window.AndroidBridge&&AndroidBridge.startVoice)||(!window.AndroidBridge&&(window.SpeechRecognition||window.webkitSpeechRecognition));
 return `<div class="tiles">${show.map(k=>`<button class="tile" data-act="tx-type" data-type="${k}"><span class="ti ${TXT[k].tone}">${I(TXT[k].ic)}</span><span><b>${TXT[k].t}</b><br><small>${TXT[k].d}</small></span></button>`).join('')}</div>
 <div class="tx-more">${SR?`<button class="vb" data-act="tx-voice" id="voice-btn"><span class="vb-i">${I('mic')}</span><span><b>Add by voice</b><small>Say the amount and what it was for. Example: 500 petrol, note bike</small></span></button>`:''}<button class="vb" data-act="split"><span class="vb-i">${I('users')}</span><span><b>Split a bill</b><small>You paid for a group; each share is saved as owed to you</small></span></button><button class="vb" data-act="sms-entry"><span class="vb-i">${I('msg')}</span><span><b>Add from bank SMS</b><small>Paste a bank or wallet message to fill the entry</small></span></button></div>
 ${TX.voiceErr?`<div class="note warn" style="margin-top:12px">${I('alert')}<div>${esc(TX.voiceErr)}</div></div>`:''}`;}
function loanOption(l,sel){const b=info(l).b;return `<option value="${esc(l.id)}" ${sel===l.id?'selected':''}>${esc(l.title.includes(counterparty(l))?l.title:l.title+', '+counterparty(l))} (${S.settings.hideBalances?'••••':fmtMoney(b.totalOwed)})</option>`;}
function amountField(name,label,val,big){return `<label class="field"><span>${label}</span><div class="amount-input ${big?'big':''}"><b>Rs</b><input name="${name}" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(groupAmount(val))}" ${big?'autofocus':''} aria-label="${esc(label)}"></div></label>`;}
function dateMethod(withMethod){return `<div class="row2"><label class="field"><span>Date</span><input type="date" name="date" value="${esc(TX.date)}" max="${U.today()}"></label>${withMethod?`<label class="field"><span>${TX.type==='expense'?'Paid from':TX.type==='income'?'Received in':'Method'}</span><select name="method">${opts(METHODS.map(m=>[m,m]),TX.method)}</select></label>`:'<div></div>'}</div>`;}
function txStep2(){
 const t=TX.type;let h=TX.voice?`<div class="note info">${I('mic')}<div>Filled from voice: “${esc(TX.voice)}”. <b>Check every field</b> before continuing.</div></div>`:'';
 if(TX.errs&&TX.errs.length)h+=`<div class="errors"><ul>${TX.errs.map(e=>`<li>${esc(e)}</li>`).join('')}</ul></div>`;
 h+='<form id="txf" autocomplete="off" novalidate>';
 if(t==='lend'||t==='borrow'){
  const dir=t==='lend'?'lent':'borrowed';const ex=loans().filter(l=>l.direction===dir&&isOpen(l)&&(!TX.personId||TX.mode==='existing'||l.personId===TX.personId||true));
  h+=`<label class="field"><span>New or existing</span><select name="target" data-txchange><option value="new" ${TX.mode==='new'?'selected':''}>New entry</option>${ex.length?`<optgroup label="Add to an earlier one">${ex.map(l=>loanOption(l,TX.mode==='existing'?TX.loanId:null)).join('')}</optgroup>`:''}</select></label>`;
  if(t==='borrow')h+=`<button type="button" class="link-btn" data-act="tx-fullloan" style="margin:-6px 0 10px">${I('wallet','sm')}New JazzCash / Easypaisa / bank / employer loan →</button>`;
  if(TX.mode==='new'){
   const ps=people();const pid=TX.personId||(ps.length?'':'__new');
   h+=`<label class="field"><span>${t==='lend'?'Who did you give it to?':'Who did you take it from?'}</span><select name="personId" data-txchange><option value="" ${!pid?'selected':''} disabled>Select a person</option>${ps.map(p=>`<option value="${esc(p.id)}" ${pid===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}<option value="__new" ${pid==='__new'?'selected':''}>+ New person</option></select></label>`;
   if(pid==='__new')h+=`<div class="field"><span>Person’s name</span><span class="pw"><input name="newName" value="${esc(TX.newName)}" maxlength="60" placeholder="Full name" aria-label="Person’s name">${contactBtn('[name=newName]','[name=newPhone]')}</span><input type="hidden" name="newPhone" value="${esc(TX.newPhone||'')}"></div>`;
   h+=`<div class="chips wrap" role="radiogroup" aria-label="Relationship">${['person','friend','colleague'].map(k=>`<label class="chip"><input type="radio" name="src" value="${k}" ${TX.src===k?'checked':''}>${SOURCES[k].label}</label>`).join('')}</div>`;
  }else{const l=getLoan(TX.loanId);if(l)h+=`<div class="note">${I('info')}<div>This adds to “${esc(l.title)}”. Current balance ${money(info(l).b.totalOwed)}.</div></div>`;}
  h+=amountField('amount','Amount',TX.amount,true)+dateMethod(true)+`<label class="field"><span>Note (optional)</span><input name="note" value="${esc(TX.note)}" maxlength="200" placeholder="Purpose, witness, etc."></label>`;
 }else if(t==='receive'||t==='repay'){
  const dir=t==='receive'?'lent':'borrowed';const ls=loans().filter(l=>l.direction===dir&&isOpen(l));
  if(!ls.length)return h+`</form>${emptyState('wallet','No active loans',dir==='lent'?'No one has to give you money right now.':'You do not have to pay anyone right now.',`<button class="btn primary" data-act="tx-addloan" data-dir="${dir}">Add a loan</button>`)}<div class="sheet-actions"><button class="btn secondary" data-act="tx-back">Back</button></div>`;
  if(!TX.loanId||!ls.find(l=>l.id===TX.loanId)){const byP=TX.personId&&ls.find(l=>l.personId===TX.personId);TX.loanId=byP?byP.id:(ls.length===1?ls[0].id:null);}
  h+=`<label class="field"><span>Which loan?</span><select name="loanId" data-txchange><option value="" ${!TX.loanId?'selected':''} disabled>Select a loan</option>${ls.map(l=>loanOption(l,TX.loanId)).join('')}</select></label>`;
  const l=getLoan(TX.loanId);
  if(l){const x=info(l);h+=`<div class="note">${I('info')}<div>Remaining <b>${money(x.b.remainingPrincipal)}</b> ${x.b.remainingCharges?` and charges <b>${money(x.b.remainingCharges)}</b>`:''}${x.next?`, next ${money(x.next.remaining)} on ${U.fmtShort(x.next.date)}`:''}</div></div>`;}
  h+=amountField('amount','Amount '+(t==='receive'?'received':'paid'),TX.amount,true);
  h+=`<details ${TX.chargePart?'open':''} style="margin-bottom:12px"><summary class="link-btn" style="cursor:pointer;list-style:none">${I('percent','sm')}Part of this was interest or a fee?</summary><div style="margin-top:10px">${amountField('chargePart','Interest / fee portion (optional)',TX.chargePart)}<div class="chips wrap">${[['fee','Fee / charge'],['interest','Interest']].map(([k,lb])=>`<label class="chip"><input type="radio" name="chargeKind" value="${k}" ${TX.chargeKind===k?'checked':''}>${lb}</label>`).join('')}</div></div></details>`;
  h+=dateMethod(true)+`<div class="row2"><label class="field"><span>Reference (optional)</span><input name="ref" value="${esc(TX.ref)}" maxlength="40" placeholder="TID / receipt no."></label><label class="field"><span>Note (optional)</span><input name="note" value="${esc(TX.note)}" maxlength="200"></label></div>`;
 }else if(t==='fee'){
  const ls=loans().filter(l=>isOpen(l));
  if(!ls.length)return h+`</form>${emptyState('wallet','No active loans','Fees and interest are recorded against a loan.',`<button class="btn primary" data-act="tx-addloan" data-dir="borrowed">Add a loan</button>`)}<div class="sheet-actions"><button class="btn secondary" data-act="tx-back">Back</button></div>`;
  if(TX.loanId&&!ls.find(l=>l.id===TX.loanId))TX.loanId=null;
  h+=`<label class="field"><span>Which loan?</span><select name="loanId" data-txchange><option value="" ${!TX.loanId?'selected':''} disabled>Select a loan</option><optgroup label="Money I took">${ls.filter(l=>l.direction==='borrowed').map(l=>loanOption(l,TX.loanId)).join('')}</optgroup><optgroup label="Money I gave">${ls.filter(l=>l.direction==='lent').map(l=>loanOption(l,TX.loanId)).join('')}</optgroup></select></label>`;
  const l=getLoan(TX.loanId);const lent=l&&l.direction==='lent';
  h+=`<div class="seg" role="radiogroup">${[['paid',lent?'Charge received now':'Charge paid now'],['owed','Charge added (not paid yet)']].map(([k,lb])=>`<label><input type="radio" name="chargeMode" value="${k}" ${TX.chargeMode===k?'checked':''} data-txchange>${lb}</label>`).join('')}</div>`;
  h+=`<div class="chips wrap">${[['fee','Fee / service charge'],['interest','Interest / markup']].map(([k,lb])=>`<label class="chip"><input type="radio" name="chargeKind" value="${k}" ${TX.chargeKind===k?'checked':''}>${lb}</label>`).join('')}</div>`;
  if(l)h+=`<div class="note">${I('info')}<div>Unpaid charges recorded on this loan: <b>${money(info(l).b.remainingCharges)}</b>. Enter the amount exactly as charged by the ${lent?'agreement':'lender'} — the app never estimates fees.</div></div>`;
  h+=amountField('amount','Amount',TX.amount,true)+dateMethod(TX.chargeMode==='paid')+`<label class="field"><span>Note (optional)</span><input name="note" value="${esc(TX.note)}" maxlength="200" placeholder="e.g. late fee as per SMS"></label>`;
 }else if(t==='withdraw'){
  const a=ACCTS.map(([k,l])=>[k,`${l} (${S.settings.hideBalances?'••••':fmtMoney(cashNow().acc[k])})`]);
  h+=amountField('amount','Amount',TX.amount,true)+`<div class="row2"><label class="field"><span>Taken from</span><select name="mvFrom">${opts(a,TX.mvFrom||'bank')}</select></label><label class="field"><span>Now in</span><select name="mvTo">${opts(a,TX.mvTo||'cash')}</select></label></div>`+dateMethod(false)+`<label class="field"><span>Note (optional)</span><input name="note" value="${esc(TX.note)}" maxlength="200"></label><p class="hint" style="margin:0 0 14px">This only moves your own money, so the total stays the same.</p>`;
 }else{
  const list=t==='income'?S.categories.income:S.categories.expense;if(!TX.category)TX.category=(S.settings.recent||{})['cat_'+t]||'';
  h+=amountField('amount','Amount',TX.amount,true)+`<label class="field"><span>Category</span><select name="category" data-txchange><option value="" ${!TX.category?'selected':''} disabled>Choose a category</option>${list.map(c=>`<option value="${esc(c.id)}" ${TX.category===c.id?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label>`+(OTHER_CAT.includes(TX.category)?`<label class="field"><span>${t==='income'?'Where did it come from?':'What was it for?'}</span><input name="catOther" value="${esc(TX.catOther||'')}" maxlength="60" placeholder="Write anything" autocomplete="off"></label>`:'')+dateMethod(true)+`<label class="field"><span>Note (optional)</span><input name="note" value="${esc(TX.note)}" maxlength="200"></label>`;
 }
 if(!(t==='fee'&&TX.chargeMode==='owed'))h+=proofField(TX.receipts,'tx');
 h+=`</form><div class="sheet-actions"><button class="btn secondary" data-act="tx-back">Back</button><button class="btn primary" data-act="tx-review">Review</button></div>`;
 return h;
}
function txCollect(){const f=TX&&TX.el.querySelector('#txf');if(!f)return;const d=new FormData(f);
 if(d.has('target')){const v=d.get('target');if(v==='new'){TX.mode='new';TX.loanId=null;}else{TX.mode='existing';TX.loanId=v;}}
 ['mvFrom','mvTo','catOther','personId','newName','newPhone','amount','chargePart','date','method','note','ref','category','loanId','src','chargeKind','chargeMode'].forEach(k=>{if(d.has(k))TX[k]=String(d.get(k));});
}
/* Build the exact set of records that will be saved. Nothing is written here. */
function txPlan(){
 const P={errs:[],txns:[],person:null,loan:null,loanRef:null,before:null,after:null,excess:0,unrecorded:0};
 const amt=U.parseAmount(TX.amount);if(!amt.ok)P.errs.push(amt.error);
 if(!U.validDate(TX.date))P.errs.push('Enter a valid date');else if(TX.date>U.today())P.errs.push('Date cannot be in the future — record money when it actually moves.');
 if(P.errs.length)return P;
 const a=amt.value,now=new Date().toISOString(),gid=U.uid('g');
 const base=o=>Object.assign({id:U.uid('tx'),date:TX.date,amountPaisa:a,note:(TX.note||'').trim().slice(0,200),method:TX.method||'',reference:(TX.ref||'').trim().slice(0,40),createdAt:now,groupId:gid},o);
 const t=TX.type;
 if(t==='lend'||t==='borrow'){
  const dir=t==='lend'?'lent':'borrowed';
  if(TX.mode==='existing'){const l=getLoan(TX.loanId);if(!l||l.direction!==dir){P.errs.push('Select a loan');return P;}P.loanRef=l;const b=info(l).b;P.before=b.totalOwed;P.after=b.totalOwed+a;P.txns.push(base({type:'advance',loanId:l.id,personId:l.personId||null}));}
  else{let pid=TX.personId;
   if(!pid||pid==='__new'){const nm=(TX.newName||'').trim();if(!nm){P.errs.push('Select a person or enter a new name');return P;}const ex=people().find(p=>p.name.toLowerCase()===nm.toLowerCase());if(ex)pid=ex.id;else{P.person={id:U.uid('p'),name:nm.slice(0,60),phone:/^\+?[\d\s-]{7,20}$/.test(TX.newPhone||'')?TX.newPhone:'',notes:'',createdAt:now};pid=P.person.id;}}
   else if(!getPerson(pid)){P.errs.push('Select a person');return P;}
   const pname=P.person?P.person.name:getPerson(pid).name;
   P.loan=Object.assign(baseLoan(),{id:U.uid('ln'),title:(dir==='lent'?'Given to ':'Taken from ')+pname,direction:dir,personId:pid,sourceType:SOURCES[TX.src]&&isPersonal(TX.src)?TX.src:'person',receivedPaisa:a,startDate:TX.date,paymentMethod:TX.method,createdAt:now});
   P.loanRef=P.loan;P.before=0;P.after=a;P.txns.push(base({type:'principal',loanId:P.loan.id,personId:pid}));}
 }else if(t==='receive'||t==='repay'){
  const dir=t==='receive'?'lent':'borrowed';const l=getLoan(TX.loanId);if(!l||l.direction!==dir){P.errs.push('Select a loan');return P;}
  P.loanRef=l;const b=info(l).b;let cp=0;
  if(String(TX.chargePart||'').trim()){const c=U.parseAmount(TX.chargePart);if(!c.ok){P.errs.push('Interest/fee portion: '+c.error);return P;}cp=c.value;if(cp>a){P.errs.push('Interest/fee portion cannot exceed the total amount');return P;}}
  else if(Markup.ok(l)&&b.remainingCharges>0){cp=Math.min(a,b.remainingCharges);P.markupFirst=cp;}
  const pp=a-cp;
  if(cp>0){const avail=Math.max(0,b.remainingCharges);if(cp>avail){P.unrecorded=cp-avail;P.txns.push(base({type:TX.chargeKind==='interest'?'interest':'fee',loanId:l.id,personId:l.personId||null,amountPaisa:P.unrecorded,note:'Charge recorded with payment'+(TX.note?' — '+TX.note.trim():''),autoCharge:true}));}
   P.txns.push(base({type:'charge_payment',loanId:l.id,personId:l.personId||null,amountPaisa:cp,chargeKind:TX.chargeKind}));}
  if(pp>0){if(pp>Math.max(0,b.remainingPrincipal))P.excess=pp-Math.max(0,b.remainingPrincipal);P.txns.push(base({type:'repayment',loanId:l.id,personId:l.personId||null,amountPaisa:pp,excessConfirmed:P.excess>0?P.excess:undefined}));}
  P.before=b.totalOwed;P.after=b.totalOwed-a+P.unrecorded;
 }else if(t==='fee'){
  const l=getLoan(TX.loanId);if(!l){P.errs.push('Select a loan');return P;}P.loanRef=l;const b=info(l).b;P.before=b.totalOwed;const kind=TX.chargeKind==='interest'?'interest':'fee';
  if(TX.chargeMode==='owed'){P.txns.push(base({type:kind,loanId:l.id,personId:l.personId||null,method:''}));P.after=b.totalOwed+a;}
  else{const avail=Math.max(0,b.remainingCharges);if(a>avail){P.unrecorded=a-avail;P.txns.push(base({type:kind,loanId:l.id,personId:l.personId||null,amountPaisa:P.unrecorded,method:'',autoCharge:true}));}P.txns.push(base({type:'charge_payment',loanId:l.id,personId:l.personId||null,chargeKind:kind}));P.after=b.totalOwed-a+P.unrecorded;}
 }else{
  if(t==='withdraw'){const a=TX.mvFrom||'bank',b=TX.mvTo||'cash';if(a===b){P.errs.push('Choose two different places');return P;}P.txns.push(base({type:'transfer',from:a,to:b,method:'',loanId:null,personId:null}));return P;}
  const list=t==='income'?S.categories.income:S.categories.expense;if(!list.find(c=>c.id===TX.category)){P.errs.push('Choose a category');return P;}
  const ot=OTHER_CAT.includes(TX.category)?(TX.catOther||'').trim().slice(0,60):'';if(OTHER_CAT.includes(TX.category)&&!ot){P.errs.push(t==='income'?'Write where it came from':'Write what it was for');return P;}
  P.txns.push(base({type:t,category:TX.category,label:ot||undefined,loanId:null,personId:null}));
 }
 return P;
}
function txStep3(){
 const P=TX.plan;const l=P.loanRef;const a=U.parseAmount(TX.amount).value;
 let rows=`<div class="kv"><span>Type</span><span>${esc(TXT[TX.type].t)}</span></div>`;
 if(l)rows+=`<div class="kv"><span>Loan</span><span>${esc(l.title)}${P.loan?' <span class="badge pos">new</span>':''}</span></div><div class="kv"><span>${l.direction==='lent'?'Given to':'Taken from'}</span><span>${esc(P.person?P.person.name:counterparty(l))}${P.person?' <span class="badge pos">new person</span>':''}</span></div>`;
 if(TX.type==='expense'||TX.type==='income')rows+=`<div class="kv"><span>Category</span><span>${esc(catName({type:TX.type,category:TX.category,label:OTHER_CAT.includes(TX.category)?TX.catOther:''}))}</span></div>`;
 rows+=`<div class="kv"><span>Date</span><span>${U.fmtDate(TX.date)}</span></div>`;
 if(TX.type==='withdraw')rows+=`<div class="kv"><span>Moved</span><span>${acctName(P.txns[0].from)} to ${acctName(P.txns[0].to)}</span></div>`;
 if(TX.method&&TX.type!=='withdraw'&&!(TX.type==='fee'&&TX.chargeMode==='owed'))rows+=`<div class="kv"><span>Method</span><span>${esc(TX.method)}</span></div>`;
 if(TX.ref)rows+=`<div class="kv"><span>Reference</span><span>${esc(TX.ref)}</span></div>`;
 if((TX.receipts||[]).length)rows+=`<div class="kv"><span>Payment proof</span><span class="thumbs end">${proofThumbs(TX.receipts)}</span></div>`;
 if(TX.note)rows+=`<div class="kv"><span>Note</span><span>${esc(TX.note)}</span></div>`;
 let h=TX.voice?`<div class="note info">${I('mic')}<div>Voice entry — confirm the amount and details are correct.</div></div>`:'';
 h+=`<div class="review"><div class="review-top"><span class="muted" style="font-size:13px">${esc(TXT[TX.type].t)}</span><span class="num">${fmtMoney(a)}</span></div>${rows}</div>`;
 h+=`<div style="font-size:12.5px;color:var(--text-3);margin:-2px 0 8px">Entries that will be saved:</div><div class="list" style="margin-bottom:12px">${P.txns.map(t=>`<div class="li static" style="min-height:44px;padding:6px 2px"><div class="li-main"><div class="li-t" style="font-size:13.5px">${esc(txLabel(t,l))}${t.autoCharge?' <span class="badge warn">charge incurred</span>':''}</div></div><div class="li-r" style="font-size:13.5px">${fmtMoney(t.amountPaisa)}</div></div>`).join('')}</div>`;
 if(l&&P.before!=null)h+=`<div class="preview"><span>${l.direction==='lent'?'You will get':'You have to pay'}</span><span><span class="num">${fmtMoney(P.before)}</span> → <span class="num ${P.after<P.before?'pos':''}">${fmtMoney(P.after)}</span></span></div>`;
 if(P.markupFirst)h+=`<div class="note">${I('info')}<div>${fmtMoney(P.markupFirst)} of this covers the markup first.</div></div>`;
 if(P.unrecorded)h+=`<div class="note warn">${I('info')}<div>${fmtMoney(P.unrecorded)} is more than the unpaid charges already recorded, so it will also be recorded as a ${TX.chargeKind==='interest'?'interest':'fee'} charge incurred on this date. Go back if that is not correct.</div></div>`;
 if(P.excess)h+=`<div class="note neg">${I('alert')}<div><b>This is ${fmtMoney(P.excess)} more than the remaining principal.</b> If part of it is interest or a fee, go back and enter it as the interest/fee portion. Otherwise you can record the excess as an overpayment credit.<label class="check" style="color:var(--text)"><input type="checkbox" id="tx-excess" ${TX.confirmExcess?'checked':''}><span>Yes, record ${fmtMoney(P.excess)} as an overpayment credit</span></label></div></div>`;
 h+=`<div class="sheet-actions"><button class="btn secondary" data-act="tx-back">Back</button><button class="btn primary" data-act="tx-save" id="tx-save-btn">${I('check')}Confirm & save</button></div>`;
 return h;
}
function txSave(){
 if(!TX||TX.saving)return;
 const ex=TX.el.querySelector('#tx-excess');if(ex)TX.confirmExcess=ex.checked;
 const P=txPlan();if(P.errs.length){TX.errs=P.errs;TX.step=2;txRender();return;}
 if(P.excess&&!TX.confirmExcess){toast('Confirm the overpayment or go back and correct the amount','error');return;}
 const fp=[TX.type,TX.loanId||TX.personId||(TX.newName||'').trim().toLowerCase(),U.parseAmount(TX.amount).value,TX.chargePart,TX.date,TX.category].join('|');
 if(LAST_FP.fp===fp&&Date.now()-LAST_FP.t<4000){toast('This entry was just saved — duplicate ignored','error');return;}
 TX.saving=true;const btn=TX.el.querySelector('#tx-save-btn');if(btn)btn.disabled=true;
 const type=TX.type,amount=U.parseAmount(TX.amount).value,ref=P.loanRef;
 if((TX.receipts||[]).length){const c=P.txns.filter(t=>cashFlow(t,ref)!==0).pop()||P.txns[P.txns.length-1];c.receipts=TX.receipts.slice();}
 const ok=commit(s=>{
  if(P.person){s.people.push(P.person);audit('create','person',P.person.id,'Added person '+P.person.name);}
  if(P.loan){s.loans.push(P.loan);audit('create','loan',P.loan.id,'Created loan '+P.loan.title);}
  P.txns.forEach(t=>{if(t.excessConfirmed===undefined)delete t.excessConfirmed;s.transactions.push(t);audit('create','transaction',t.id,`${txLabel(t,ref)} ${fmtMoney(t.amountPaisa)}`+(ref?' · '+ref.title:''));});
  s.settings.recent=Object.assign({},s.settings.recent,{method:TX.method||s.settings.recent.method});
  if(ref&&!P.loan)s.settings.recent['loan_'+type]=ref.id;
  if(TX.category)s.settings.recent['cat_'+type]=TX.category;
 });
 if(!ok){TX.saving=false;if(btn)btn.disabled=false;return;}
 LAST_FP={fp,t:Date.now()};
 Sheet.close(TX.el);render();
 budgetAfter(P.txns);P.txns.forEach(x=>checkOdd(S.transactions.find(y=>y.id===x.id)));const sl=P.txns.find(x=>x.loanId&&cashFlow(x,getLoan(x.loanId)));if(sl)openSlip(sl.id,true);
 else toast(`Saved — ${TXT[type].t.replace(/^I /,'')} ${S.settings.hideBalances?'':fmtMoney(amount)}`,'success');
}
/* ---- Voice entry: parses speech into the form; user must review before saving ---- */
function startVoice(){
 if(window.AndroidBridge&&AndroidBridge.startVoice){startVoiceNative();return;}
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR){toast('Voice entry is not supported in this browser','error');return;}
 const btn=$('#voice-btn');let rec;try{rec=new SR();}catch(e){toast('Voice entry unavailable','error');return;}
 TX.rec=rec;rec.lang=S.settings.voiceLang||'en-PK';rec.interimResults=false;rec.maxAlternatives=1;
 if(btn){btn.classList.add('listening');btn.querySelector('b').textContent='Listening…';}
 rec.onresult=e=>{const text=e.results[0][0].transcript;applyVoice(text);};
 rec.onerror=e=>{if(TX){TX.voiceErr='Voice input failed ('+e.error+'). You can type instead.';txRender();}};
 rec.onend=()=>{if(btn&&btn.isConnected){btn.classList.remove('listening');btn.querySelector('b').textContent='Add by voice';}};
 try{rec.start();}catch(e){toast('Could not start microphone','error');}
}
function parseVoice(text){
 const s=' '+String(text).toLowerCase().replace(/(\d),(\d)/g,'$1$2').replace(/rupees?|rupa[iy]e?|rupey|rs\.?/g,' ')+' ';const has=(...w)=>w.some(x=>s.includes(x));let type=null;
 const expHit=has('spent','expense',' bill','grocer','kharch','paid for','bought','petrol','fuel','medicine','dawai','rashan','khana','food','bijli',' gas','doodh','milk','kiraya','rent','fare','shopping','dinner','lunch','breakfast'),loanHit=has('udhaar','loan','borrow',' lent',' lend','gave ','took ');
 if(expHit&&!loanHit)type='expense';else if(has(' fee',' interest',' markup',' sood',' service charge'))type='fee';
 else if(has('received','got back','paid me','returned to me','wapas mil','mil gaye',' mile '))type='receive';
 else if(has('repaid','paid back','returned','lota','wapas kiye','wapas diye','installment','qist'))type='repay';
 else if(has(' lent',' lend','gave ','udhaar diya',' diye ',' diya '))type='lend';
 else if(has('borrow','took loan','loan from','udhaar liya',' liye ',' liya ',' took '))type='borrow';
 else if(has('salary','income','earned','tankhwah'))type='income';
 else if(has('spent','expense',' bill','grocer','kharch','paid for','bought','petrol','fuel','medicine','dawai','rashan','khana','food','bijli','gas','doodh','milk','kiraya','rent','fare','shopping'))type='expense';
 else if(/\d/.test(s))type='expense';
 let amount=null;const m=s.match(/(\d+(?:\.\d+)?)\s*(lakh|lac|thousand|hazar|hazaar|k\b)?/);
 if(m){let n=parseFloat(m[1]);const u=m[2]||'';if(/lakh|lac/.test(u))n*=100000;else if(u)n*=1000;amount=String(Math.round(n*100)/100);}
 let person=null;for(const p of people()){const first=p.name.toLowerCase().split(/\s+/)[0];if(first.length>1&&new RegExp('\\b'+U.escRe(first)+'\\b').test(s)){person=p;break;}}
 let category=null;if(type==='expense'){const map=[['grocer','groceries'],['bill','bills'],['electric','utilities'],['gas','utilities'],['water','utilities'],['petrol','transport'],['fuel','transport'],['fare','transport'],['medic','medical'],['doctor','medical'],['shop','shopping'],['baby','family'],['milk','family'],['doodh','family'],['rashan','groceries'],['dawai','medical'],['bijli','utilities'],['khana','food'],['food','food'],['kiraya','rent'],['rent','rent']];const hit=map.find(([k])=>s.includes(k));category=hit?hit[1]:null;}
 if(type==='income'&&has('salary','tankhwah'))category='salary';
 let note='';const nm=String(text).match(/\b(?:note|notes|likho|likh do)\b\s*[:,-]?\s*(.+)$/i);
 if(nm&&nm[1].trim().length>1)note=nm[1].trim();else{note=String(text).replace(/\d[\d,.]*\s*(lakh|lac|thousand|hazar|hazaar|k\b)?/gi,' ').replace(/\b(rupees?|rupa[iy]e?|rupey|rs\.?|pkr|spent|kharch|kharcha|kiye|kiya|mila|mile|received|paid)\b/gi,' ').replace(/\s+/g,' ').trim();}
 note=note.replace(/^(note|notes)\s*/i,'').slice(0,120);if(note)note=note[0].toUpperCase()+note.slice(1);
 return{type,amount,person,category,text,note};
}
function applyVoice(text){
 if(!TX)return;const v=parseVoice(text);TX.voice=text;TX.voiceErr=null;
 if(!v.type){TX.voiceErr=`Heard: “${text}”. Could not tell the transaction type — tap one of the options above.`;if(v.amount)TX.amount=v.amount;txRender();return;}
 TX.type=v.type;if(v.amount)TX.amount=v.amount;if(v.category)TX.category=v.category;if(v.note)TX.note=v.note;
 if(v.person){TX.personId=v.person.id;if(v.type==='lend'||v.type==='borrow'){TX.mode='new';}else{const dir=v.type==='receive'?'lent':'borrowed';const l=loans().find(l=>l.personId===v.person.id&&l.direction===dir&&isOpen(l));TX.loanId=l?l.id:null;}}
 TX.step=2;txRender();
}

/* ============================ 11. LOAN FORM ============================ */
function baseLoan(){return{id:'',title:'',direction:'borrowed',personId:null,sourceType:'person',providerName:'',receivedPaisa:0,startDate:U.today(),rateType:'none',rateValue:0,contractualTotalPaisa:0,frequency:'none',installmentPaisa:0,firstDueDate:'',finalDueDate:'',installmentsCount:0,customSchedule:[],paymentMethod:'Cash',reference:'',notes:'',attachments:[],providerChecks:[],status:'active',archived:false,createdAt:new Date().toISOString()};}
let LFS=null;
function openLoanForm(id,pre){
 const l=id?getLoan(id):null;pre=pre||{};
 const v=l?{title:l.title,direction:l.direction,sourceType:l.sourceType,personId:l.personId||'',providerName:l.providerName||'',principal:U.amtStr((principalTx(l)||{}).amountPaisa||0),received:U.amtStr(l.receivedPaisa),startDate:l.startDate,fee:'',contractual:U.amtStr(l.contractualTotalPaisa),rateType:l.rateType||'none',rateValue:l.rateValue||'',frequency:l.frequency||'none',installment:U.amtStr(l.installmentPaisa),firstDueDate:l.firstDueDate||'',finalDueDate:l.finalDueDate||'',installmentsCount:l.installmentsCount||'',paymentMethod:l.paymentMethod||'Cash',reference:l.reference||'',notes:l.notes||''}
 :Object.assign({title:'',direction:'borrowed',sourceType:'person',personId:'',providerName:'',principal:'',received:'',startDate:U.today(),fee:'',contractual:'',rateType:'none',rateValue:'',frequency:'none',installment:'',firstDueDate:'',finalDueDate:'',installmentsCount:'',paymentMethod:'Cash',reference:'',notes:''},pre);
 if(v.direction==='lent'&&!isPersonal(v.sourceType))v.sourceType='person';
 LFS={id:l?l.id:null,attachments:l?U.clone(l.attachments||[]):[],custom:l?(l.customSchedule||[]).map(r=>({date:r.date,amount:U.amtStr(r.amountPaisa)})):[{date:'',amount:''}]};
 if(!LFS.custom.length)LFS.custom=[{date:'',amount:''}];
 const el=Sheet.open(l?'Edit loan':'New loan',loanFormHTML(v,l),{wide:true});LFS.el=el;lfToggle();Markup.wire(el);
}
function loanFormHTML(v,l){
 const ps=people();
 return `<div id="lf-errs"></div><form id="lf" autocomplete="off" novalidate>
 <div class="form-section" style="border:0;padding-top:0;margin-top:0"><h4>Basics</h4>
  ${l?`<div class="note">${I('info')}<div>Direction: <b>${l.direction==='lent'?'Money I gave':'Money I took'}</b> (cannot be changed after creation).</div></div><input type="hidden" name="direction" value="${l.direction}">`:`<div class="seg" role="radiogroup" aria-label="Direction"><label><input type="radio" name="direction" value="borrowed" ${v.direction==='borrowed'?'checked':''} data-lfchange>I took money</label><label><input type="radio" name="direction" value="lent" ${v.direction==='lent'?'checked':''} data-lfchange>I gave money</label></div>`}
  <label class="field"><span>Source</span><select name="sourceType" data-lfchange>${Object.entries(SOURCES).map(([k,s])=>`<option value="${k}" ${v.sourceType===k?'selected':''}>${s.label}</option>`).join('')}</select></label>
  <div data-show="person"><label class="field"><span data-lbl="person">Person</span><select name="personId" data-lfchange><option value="" ${!v.personId?'selected':''} disabled>Select a person</option>${ps.map(p=>`<option value="${esc(p.id)}" ${v.personId===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}<option value="__new" ${!ps.length&&!v.personId?'selected':''}>+ New person</option></select></label>
   <div data-show="newperson"><label class="field"><span>New person’s name</span><input name="newPerson" maxlength="60" placeholder="Full name"></label><div class="field"><span>Phone (optional)</span><span class="pw"><input name="newPhone" inputmode="tel" maxlength="20" placeholder="03XX XXXXXXX" aria-label="Phone">${contactBtn('[name=newPerson]','[name=newPhone]')}</span></div></div></div>
  <div data-show="inst"><label class="field"><span>Lender / product name</span><input name="providerName" value="${esc(v.providerName)}" maxlength="80" placeholder="Exactly as shown by the provider"><small>Wallet and bank loan features differ — use the provider’s exact product name.</small></label></div>
  <label class="field"><span>Loan title</span><input name="title" value="${esc(v.title)}" maxlength="80" placeholder="Auto-generated if left empty"></label>
 </div>
 <div class="form-section"><h4>Amounts</h4>
  <div class="row2">${lfAmt('principal','Original principal',v.principal)}${lfAmt('received','Amount actually received / given',v.received,'Defaults to principal')}</div>
  <div class="row2"><label class="field"><span>Start date</span><input type="date" name="startDate" value="${esc(v.startDate)}" max="${U.today()}"></label>${l?'<div></div>':lfAmt('fee','Upfront fee / charges (optional)',v.fee,'Recorded as a separate fee entry')}</div>
  ${lfAmt('contractual','Contractual total repayable (optional)',v.contractual,'Only if the lender stated a total — used for the schedule')}
 </div>
 ${Markup.form(l,!l)}
 <div class="form-section"><h4>Repayment terms <span style="text-transform:none;letter-spacing:0;font-weight:500">— optional for informal loans</span></h4>
  <div class="row2 ${v.rateType==='none'?'hide':''}"><label class="field"><span>Rate</span><select name="rateType" data-lfchange>${opts([['none','No interest / unknown'],['annual','Annual %'],['monthly','Monthly %']],v.rateType)}</select></label><label class="field" data-show="rate"><span>Rate %</span><input name="rateValue" inputmode="decimal" value="${esc(v.rateValue)}" placeholder="e.g. 24"></label></div>
  <label class="field"><span>Repayment frequency</span><select name="frequency" data-lfchange>${opts(Object.entries(FREQ),v.frequency)}</select></label>
  <div data-show="periodic"><div class="row2">${lfAmt('installment','Installment amount',v.installment)}<label class="field"><span>Number of installments</span><input name="installmentsCount" inputmode="numeric" value="${esc(v.installmentsCount)}" placeholder="If known"></label></div></div>
  <div class="row2"><label class="field" data-show="due1"><span data-lbl="due1">First due date</span><input type="date" name="firstDueDate" value="${esc(v.firstDueDate)}"></label><label class="field" data-show="due2"><span data-lbl="due2">Final due date</span><input type="date" name="finalDueDate" value="${esc(v.finalDueDate)}"></label></div>
  <div data-show="custom"><div class="hint" style="margin-bottom:8px">Enter the lender’s official schedule (due date and amount for each installment).</div><div id="lf-custom">${lfCustomRows()}</div><button type="button" class="link-btn" data-act="lf-cs-add">${I('plus','sm')}Add installment</button></div>
  <div class="hint" data-show="calcnote">Interest is never added automatically. Record actual charges as fee/interest entries, or use “Calculate & record interest” on the loan page.</div>
 </div>
 <div class="form-section"><h4>Other details</h4>
  <div class="row2"><label class="field"><span>Payment method</span><select name="paymentMethod">${opts(METHODS.map(m=>[m,m]),v.paymentMethod)}</select></label><label class="field"><span>Account / reference (optional)</span><input name="reference" value="${esc(v.reference)}" maxlength="40" placeholder="e.g. last 4 digits"></label></div>
  <div class="hint" style="margin:-8px 0 12px">Never enter passwords, wallet PINs, OTPs or card codes.</div>
  <label class="field"><span>Notes</span><textarea name="notes" rows="3" maxlength="1000">${esc(v.notes)}</textarea></label>
  <div class="field"><span>Attachments / receipts (images, optional)</span><div class="thumbs" id="lf-thumbs">${lfThumbs()}</div><label class="btn sm secondary" style="width:max-content;cursor:pointer;margin-top:6px">${I('upload','sm')}Add image<input type="file" accept="image/*" id="lf-att" class="sr" multiple></label><small>Images are compressed and saved with your records (max 4).</small></div>
 </div>
 </form><div class="sheet-actions">${l?'':''}<button class="btn secondary" data-act="sheet-close">Cancel</button><button class="btn primary" data-act="lf-save">${I('check')}${l?'Save changes':'Create loan'}</button></div>`;
}
function lfAmt(name,label,val,hint){return `<label class="field"><span>${label}</span><div class="amount-input"><b>Rs</b><input name="${name}" inputmode="decimal" value="${esc(groupAmount(val))}" placeholder="0"></div>${hint?`<small>${hint}</small>`:''}</label>`;}
function lfCustomRows(){return LFS.custom.map((r,i)=>`<div class="cs-row"><input type="date" data-cs="date" data-i="${i}" value="${esc(r.date)}" aria-label="Due date ${i+1}"><input inputmode="decimal" data-cs="amount" data-i="${i}" value="${esc(r.amount)}" placeholder="Amount" aria-label="Amount ${i+1}"><button type="button" class="icon-btn" data-act="lf-cs-del" data-i="${i}" aria-label="Remove">${I('x')}</button></div>`).join('');}
function lfThumbs(){return LFS.attachments.map(a=>`<div class="thumb"><img src="${esc(a.dataUrl)}" alt="${esc(a.name)}"><button type="button" data-act="lf-att-del" data-id="${esc(a.id)}" aria-label="Remove image">${I('x','sm')}</button></div>`).join('');}
function lfReadCustom(){if(!LFS||!LFS.el)return;$$('[data-cs]',LFS.el).forEach(inp=>{const r=LFS.custom[+inp.dataset.i];if(r)r[inp.dataset.cs]=inp.value;});}
function lfToggle(){
 const f=LFS.el.querySelector('#lf');const d=new FormData(f);const dir=d.get('direction');const fe=n=>f.querySelector(`[name=${n}]`);const src=fe('sourceType').value;
 const srcSel=f.querySelector('[name=sourceType]');$$('option',srcSel).forEach(o=>{o.disabled=dir==='lent'&&!isPersonal(o.value);});
 if(dir==='lent'&&!isPersonal(src)){srcSel.value='person';}
 const personal=isPersonal(srcSel.value)||dir==='lent';const fq=fe('frequency').value;
 const show=(k,on)=>$$(`[data-show="${k}"]`,LFS.el).forEach(e=>e.classList.toggle('hide',!on));
 show('person',personal);show('inst',!personal);show('newperson',personal&&fe('personId').value==='__new');
 show('rate',fe('rateType').value!=='none');show('periodic',['weekly','fortnightly','monthly'].includes(fq));show('custom',fq==='custom');
 show('due1',fq!=='custom'&&fq!=='none');show('due2',fq!=='custom');show('calcnote',fe('rateType').value!=='none');
 const l1=$('[data-lbl="due1"]',LFS.el);if(l1)l1.textContent=fq==='one-time'?'Due date':'First due date';
 const l2=$('[data-lbl="due2"]',LFS.el);if(l2)l2.textContent=fq==='none'?'Due date (if any)':'Final due date (if known)';
 const lp=$('[data-lbl="person"]',LFS.el);if(lp)lp.textContent=dir==='lent'?'Given to':'Taken from';
}
function lfSave(){
 lfReadCustom();const f=LFS.el.querySelector('#lf');const d=Object.fromEntries(new FormData(f));const errs=[];const old=LFS.id?getLoan(LFS.id):null;
 const dir=old?old.direction:d.direction;const src=d.sourceType;const now=new Date().toISOString();
 if(!SOURCES[src])errs.push('Choose a source');if(dir==='lent'&&!isPersonal(src))errs.push('Money you lend must be to a person');
 let pid=null,newPerson=null;
 if(dir==='lent'||isPersonal(src)){
  if(!d.personId||d.personId==='__new'){const nm=(d.newPerson||'').trim();if(!nm)errs.push('Select a person or enter a new name');else{const ex=people().find(p=>p.name.toLowerCase()===nm.toLowerCase());if(ex)pid=ex.id;else{const ph=(d.newPhone||'').trim();if(ph&&!/^\+?[\d\s-]{7,20}$/.test(ph))errs.push('Enter a valid phone number');newPerson={id:U.uid('p'),name:nm.slice(0,60),phone:ph,notes:'',createdAt:now};pid=newPerson.id;}}}
  else if(!getPerson(d.personId))errs.push('Select a person');else pid=d.personId;
 }else if(!(d.providerName||'').trim())errs.push('Enter the lender / product name exactly as shown by the provider');
 const pr=U.parseAmount(d.principal);if(!pr.ok)errs.push('Principal: '+pr.error);
 let rec=pr.ok?pr.value:0;if((d.received||'').trim()){const r=U.parseAmount(d.received);if(!r.ok)errs.push('Amount received: '+r.error);else rec=r.value;}
 if(!U.validDate(d.startDate))errs.push('Enter a valid start date');else if(d.startDate>U.today())errs.push('Start date cannot be in the future');
 let fee=0;if(!old&&(d.fee||'').trim()){const r=U.parseAmount(d.fee);if(!r.ok)errs.push('Fee: '+r.error);else fee=r.value;}
 let contr=0;if((d.contractual||'').trim()){const r=U.parseAmount(d.contractual);if(!r.ok)errs.push('Contractual total: '+r.error);else{contr=r.value;if(pr.ok&&contr<pr.value)errs.push('Contractual total repayable cannot be less than the principal');}}
 let rv=0;if(d.rateType!=='none'){rv=Number(String(d.rateValue).trim());if(!String(d.rateValue).trim()||!isFinite(rv)||rv<0||rv>1000)errs.push('Enter a valid rate % (0–1000)');}
 const mk=Markup.read(d,errs);
 const fq=d.frequency;let inst=0,cnt=0;const fd=(d.firstDueDate||'').trim(),ld=(d.finalDueDate||'').trim();let custom=[];
 if(['weekly','fortnightly','monthly'].includes(fq)){const r=U.parseAmount(d.installment);if(!r.ok)errs.push('Installment amount: '+r.error);else inst=r.value;if(!U.validDate(fd))errs.push('Enter the first due date');
  if(String(d.installmentsCount).trim()){cnt=Number(d.installmentsCount);if(!Number.isInteger(cnt)||cnt<1||cnt>600)errs.push('Number of installments must be a whole number between 1 and 600');}}
 if(fq==='custom'){LFS.custom.forEach((r,i)=>{if(!r.date&&!r.amount)return;const a=U.parseAmount(r.amount);if(!U.validDate(r.date))errs.push(`Installment ${i+1}: enter a valid date`);if(!a.ok)errs.push(`Installment ${i+1}: ${a.error}`);else if(U.validDate(r.date))custom.push({date:r.date,amountPaisa:a.value});});if(!custom.length)errs.push('Add at least one installment to the custom schedule');}
 if(fd&&!U.validDate(fd))errs.push('First due date is invalid');if(ld&&!U.validDate(ld))errs.push('Final due date is invalid');
 if(U.validDate(d.startDate)){if(U.validDate(fd)&&fd<d.startDate&&fq!=='custom'&&fq!=='none')errs.push('First due date cannot be before the start date');if(U.validDate(ld)&&ld<d.startDate)errs.push('Final due date cannot be before the start date');}
 if(U.validDate(fd)&&U.validDate(ld)&&ld<fd&&fq!=='none')errs.push('Final due date cannot be before the first due date');
 if(/pin|otp|password|cvv|cvc/i.test(d.reference||''))errs.push('Do not store PINs, OTPs, passwords or card codes in the reference field');
 if(errs.length){$('#lf-errs',LFS.el).innerHTML=`<div class="errors"><ul>${errs.map(e=>`<li>${esc(e)}</li>`).join('')}</ul></div>`;Sheet.body(LFS.el).scrollTop=0;return;}
 const cpName=newPerson?newPerson.name:pid?getPerson(pid).name:(d.providerName||'').trim();
 const title=(d.title||'').trim()||(dir==='lent'?'Given to ':(isPersonal(src)?'Taken from ':''))+cpName;
 const fields={markup:mk,title:title.slice(0,80),sourceType:src,personId:(dir==='lent'||isPersonal(src))?pid:null,providerName:(dir==='lent'||isPersonal(src))?'':(d.providerName||'').trim().slice(0,80),receivedPaisa:rec,startDate:d.startDate,rateType:d.rateType,rateValue:d.rateType==='none'?0:rv,contractualTotalPaisa:contr,frequency:fq,installmentPaisa:['weekly','fortnightly','monthly'].includes(fq)?inst:0,installmentsCount:cnt,firstDueDate:fq==='custom'||fq==='none'?'':(U.validDate(fd)?fd:''),finalDueDate:fq==='custom'?'':(U.validDate(ld)?ld:''),customSchedule:fq==='custom'?custom:[],paymentMethod:d.paymentMethod,reference:(d.reference||'').trim(),notes:(d.notes||'').trim(),attachments:LFS.attachments};
 let newId=null;
 const ok=commit(s=>{
  if(newPerson){s.people.push(newPerson);audit('create','person',newPerson.id,'Added person '+newPerson.name);}
  if(old){const L=s.loans.find(x=>x.id===old.id);const before={};const changed=[];Object.keys(fields).forEach(k=>{if(k==='attachments')return;if(JSON.stringify(L[k])!==JSON.stringify(fields[k])){before[k]=L[k];changed.push(k);}});
   Object.assign(L,fields);L.updatedAt=now;
   const pt=s.transactions.find(t=>t.loanId===L.id&&t.type==='principal'&&!t.voided);
   if(pt&&(pt.amountPaisa!==pr.value||pt.date!==d.startDate)){(pt.edits=pt.edits||[]).push({at:now,before:{amountPaisa:pt.amountPaisa,date:pt.date},reason:'Loan edited'});changed.push('principal');before.principal=pt.amountPaisa;pt.amountPaisa=pr.value;pt.date=d.startDate;}
   else if(!pt){s.transactions.push({id:U.uid('tx'),type:'principal',loanId:L.id,personId:L.personId,amountPaisa:pr.value,date:d.startDate,note:'Principal re-entered',method:d.paymentMethod,reference:'',createdAt:now});changed.push('principal');}
   s.transactions.forEach(t=>{if(t.loanId===L.id)t.personId=L.personId;});
   audit('update','loan',L.id,'Edited loan '+L.title+(changed.length?' ('+changed.join(', ')+')':''),{before});
  }else{
   const L=Object.assign(baseLoan(),fields,{id:U.uid('ln'),direction:dir,createdAt:now});newId=L.id;s.loans.push(L);
   s.transactions.push({id:U.uid('tx'),type:'principal',loanId:L.id,personId:L.personId,amountPaisa:pr.value,date:d.startDate,note:'',method:d.paymentMethod,reference:L.reference,createdAt:now});
   if(fee>0)s.transactions.push({id:U.uid('tx'),type:'fee',loanId:L.id,personId:L.personId,amountPaisa:fee,date:d.startDate,note:'Upfront fee / charges',method:'',reference:'',createdAt:new Date(Date.now()+1).toISOString()});
   audit('create','loan',L.id,`Created loan ${L.title} ${fmtMoney(pr.value)}`);
  }
 });
 if(!ok)return;Sheet.close(LFS.el);toast(old?'Loan updated':'Loan created','success');
 if(newId)go('loan/'+newId);else render();
}
function addAttachments(files){
 const room=4-LFS.attachments.length;if(room<=0){toast('Maximum 4 images per loan','error');return;}
 Array.from(files).slice(0,room).forEach(file=>{if(!/^image\//.test(file.type)){toast('Only images are supported','error');return;}
  const fr=new FileReader();fr.onload=()=>{const img=new Image();img.onload=()=>{const max=1000;let w=img.width,h=img.height;if(w>max||h>max){const r=Math.min(max/w,max/h);w=Math.round(w*r);h=Math.round(h*r);}
   const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(img,0,0,w,h);const url=c.toDataURL('image/jpeg',0.72).length>190000?c.toDataURL('image/jpeg',0.45):c.toDataURL('image/jpeg',0.72);
   LFS.attachments.push({id:U.uid('at'),name:file.name.slice(0,60),dataUrl:url});const th=$('#lf-thumbs',LFS.el);if(th)th.innerHTML=lfThumbs();};img.onerror=()=>toast('Could not read image','error');img.src=fr.result;};fr.readAsDataURL(file);});
}

/* ============================ 12. OTHER FORMS ============================ */
function openPersonForm(id){
 const p=id?getPerson(id):null;
 const el=Sheet.open(p?'Edit person':'Add person',`<div id="pf-err"></div><form id="pf" novalidate><div class="field"><span>Phone (optional)</span><span class="pw"><input name="phone" type="tel" inputmode="tel" maxlength="14" value="${esc(p?phone11(p.phone):'')}" placeholder="03XX XXXXXXX" aria-label="Phone">${contactBtn('[name=name]','[name=phone]')}</span>${Contacts.ok()?'<small>Tap the phone icon to choose from your contacts</small>':''}</div><label class="field"><span>Name</span><input name="name" maxlength="60" value="${esc(p?p.name:'')}"></label><label class="field"><span>Notes (optional)</span><textarea name="notes" maxlength="500">${esc(p?p.notes:'')}</textarea></label></form><div class="sheet-actions"><button class="btn secondary" data-act="sheet-close">Cancel</button><button class="btn primary" data-act="pf-save" data-id="${p?esc(p.id):''}">${p?'Save':'Add person'}</button></div>`);
 return el;
}
function savePerson(id,el){
 const d=Object.fromEntries(new FormData(el.querySelector('#pf')));const name=(d.name||'').trim(),phone=(d.phone||'').trim();const errs=[];
 if(!name)errs.push('Enter a name');if(phone&&!/^\+?[\d\s-]{7,20}$/.test(phone))errs.push('Enter a valid phone number');
 const dup=people().find(p=>p.name.toLowerCase()===name.toLowerCase()&&p.id!==id);if(dup)errs.push('A person with this name already exists — add a surname or detail to tell them apart');
 if(errs.length){el.querySelector('#pf-err').innerHTML=`<div class="errors">${errs.map(esc).join('<br>')}</div>`;return;}
 let nid=id;const ok=commit(s=>{if(id){const P=s.people.find(x=>x.id===id);const before={name:P.name,phone:P.phone};Object.assign(P,{name,phone,notes:(d.notes||'').trim()});audit('update','person',id,'Edited person '+name,{before});}else{nid=U.uid('p');s.people.push({id:nid,name,phone,notes:(d.notes||'').trim(),createdAt:new Date().toISOString()});audit('create','person',nid,'Added person '+name);}});
 if(!ok)return;Sheet.close(el);toast(id?'Person updated':'Person added','success');if(!id&&route().view==='people')go('person/'+nid);else render();
}
function openTxDetail(id){
 const t=S.transactions.find(x=>x.id===id);if(!t)return;const l=t.loanId?S.loans.find(x=>x.id===t.loanId):null;const cf=cashFlow(t,l);const amt=t.type==='adjustment'||t.type==='settlement'?t.delta:t.amountPaisa;
 const kv=(k,v)=>v?`<div class="kv"><span>${k}</span><span>${v}</span></div>`:'';
 const edits=(t.edits||[]).map(e=>`<li>${esc(U.fmtDT(e.at))}: was ${e.before.amountPaisa!=null?fmtMoney(e.before.amountPaisa):''} ${e.before.date?'on '+U.fmtDate(e.before.date):''}${e.reason?' — '+esc(e.reason):''}</li>`).join('');
 const el=Sheet.open(txLabel(t,l),`<div class="review"><div class="review-top"><span class="muted" style="font-size:13px">${esc(txLabel(t,l))}${t.voided?' · deleted':''}</span><span class="num ${cf>0?'pos':''}">${cf>0?'+':cf<0?'−':''}${fmtMoney(Math.abs(amt))}</span></div>
  ${kv('Date',U.fmtDate(t.date))}${l?kv('Loan',`<a href="#/loan/${esc(l.id)}" data-act="sheet-close" style="color:var(--brand)">${esc(l.title)}</a>`):''}${l?kv(l.direction==='lent'?'Given to':'Taken from',esc(counterparty(l))):''}${t.category?kv('Category',esc(catName(t))):''}${kv('Method',esc(t.method||''))}${kv('Reference',esc(t.reference||''))}${kv('Note',esc(t.note||''))}${t.bucket?kv('Applies to',t.bucket==='charges'?'Charges':'Principal'):''}${t.reason?kv('Explanation',esc(t.reason)):''}${kv('Cash effect',cf>0?'Money in':cf<0?'Money out':'No cash movement')}${kv('Recorded',esc(U.fmtDT(t.createdAt)))}${t.by?kv('Added on',esc(t.by)):''}${t.voided?kv('Deleted',esc(U.fmtDT(t.voidedAt))+(t.voidReason?' — '+esc(t.voidReason):'')):''}</div>
  ${smsBlock(t)}
  ${(t.receipts||[]).length?`<div class="field"><span>Payment proof</span><div class="thumbs big">${proofThumbs(t.receipts)}</div></div>`:!t.voided&&cf?`<button class="btn secondary block" style="margin-bottom:14px" data-act="tx-edit" data-id="${esc(t.id)}" data-proof="1">${I('camera')}Add payment proof</button>`:''}
  ${edits?`<div class="note">${I('clock')}<div><b>Correction history</b><ul style="margin:4px 0 0 16px">${edits}</ul></div></div>`:''}
  ${t.type==='principal'&&!t.voided?`<div class="hint" style="margin-bottom:10px">The original principal is edited from the loan’s Edit form.</div>`:''}
  ${!t.voided&&cf?`<button class="btn secondary block" style="margin-bottom:12px" data-act="slip" data-id="${esc(t.id)}">${I('receipt','sm')}${cf>0?'Payment receipt':'Payment voucher'}</button>`:''}<div class="sheet-actions">${t.voided?`<button class="btn secondary" data-act="tx-restore" data-id="${esc(t.id)}">${I('refresh','sm')}Restore entry</button>`:`<button class="btn danger-ghost" data-act="tx-delete" data-id="${esc(t.id)}">${I('trash','sm')}Delete</button>${t.type==='principal'?`<button class="btn secondary" data-act="loan-edit" data-id="${esc(t.loanId)}">${I('edit','sm')}Edit loan</button>`:`<button class="btn primary" data-act="tx-edit" data-id="${esc(t.id)}">${I('edit','sm')}Edit</button>`}`}</div>`);
 fillThumbs(el);return el;
}
function openTxEdit(id){
 const t=S.transactions.find(x=>x.id===id);if(!t||t.voided)return;const l=t.loanId?getLoan(t.loanId):null;const adj=t.type==='adjustment'||t.type==='settlement';
 const list=t.type==='income'?S.categories.income:S.categories.expense;
 EDIT_PROOF={list:(t.receipts||[]).slice()};const pr=t.type==='principal';
 const teEl=Sheet.open(pr?'Payment proof':'Edit entry',`<div id="te-err"></div><form id="te" novalidate>${pr?`<div class="hide">`:''}${adj?`<div class="note">${I('info')}<div>Adjustment amounts can’t be edited — delete it and record a new verified adjustment instead.</div></div>`:amountField('amount','Amount',U.amtStr(t.amountPaisa))}
  <div class="row2"><label class="field"><span>Date</span><input type="date" name="date" value="${esc(t.date)}" max="${U.today()}"></label>${t.type==='interest'||t.type==='fee'||adj?'<div></div>':`<label class="field"><span>${t.type==='expense'?'Paid from':t.type==='income'?'Received in':'Method'}</span><select name="method">${opts(METHODS.map(m=>[m,m]),t.method)}</select></label>`}</div>
  ${(t.type==='expense'||t.type==='income')&&!t.collect&&!t.bc?`<label class="field"><span>Category</span><select name="category">${list.map(c=>`<option value="${esc(c.id)}" ${c.id===t.category?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label><div id="te-own" ${OTHER_CAT.includes(t.category)?'':'hidden'}><label class="field"><span>${t.type==='income'?'Where did it come from?':'What was it for?'}</span><input name="label" value="${esc(t.label||'')}" maxlength="40" placeholder="Write your own category" autocomplete="off"></label><label class="check" style="margin:-4px 0 14px"><input type="checkbox" name="keepCat" value="1" checked><span>Add it to my categories for next time</span></label></div>`:''}
  <label class="field"><span>Reference</span><input name="ref" value="${esc(t.reference||'')}" maxlength="40"></label><label class="field"><span>Note</span><input name="note" value="${esc(t.note||'')}" maxlength="200"></label>
  <label class="field"><span>Reason for correction (optional)</span><input name="reason" maxlength="200" placeholder="e.g. typed wrong amount"></label>${pr?'</div>':''}${cashFlow(t,l)?proofField(EDIT_PROOF.list,'edit'):''}</form>
  <div class="sheet-actions"><button class="btn secondary" data-act="sheet-close">Cancel</button><button class="btn primary" data-act="te-save" data-id="${esc(t.id)}">${pr?'Save':'Save correction'}</button></div>`);fillThumbs(teEl);
 const cs=teEl.querySelector('[name=category]'),own=teEl.querySelector('#te-own');if(cs&&own)cs.addEventListener('change',()=>{own.hidden=!OTHER_CAT.includes(cs.value);if(!own.hidden)setTimeout(()=>own.querySelector('input').focus(),50);});
}
async function saveTxEdit(id,el){
 const t=S.transactions.find(x=>x.id===id);if(!t)return;const d=Object.fromEntries(new FormData(el.querySelector('#te')));const errs=[];const adj=t.type==='adjustment'||t.type==='settlement';
 let amt=t.amountPaisa;if(!adj){const a=U.parseAmount(d.amount);if(!a.ok)errs.push(a.error);else amt=a.value;}
 if(!errs.length&&!await guardBig(Math.max(t.amountPaisa,amt),'Confirm to change an entry of '+fmtMoney(t.amountPaisa)))return;
 if(!U.validDate(d.date))errs.push('Enter a valid date');else if(d.date>U.today())errs.push('Date cannot be in the future');
 if(d.category&&OTHER_CAT.includes(d.category)&&!(d.label||'').trim())errs.push(t.type==='income'?'Write where it came from':'Write what it was for');
 if(errs.length){el.querySelector('#te-err').innerHTML=`<div class="errors">${errs.map(esc).join('<br>')}</div>`;return;}
 const l=t.loanId?getLoan(t.loanId):null;
 if(l&&t.type==='repayment'&&amt>t.amountPaisa){const b=info(l).b;const newRem=b.remainingPrincipal-(amt-t.amountPaisa);if(newRem<0){const r=await confirmBox({title:'Repayment exceeds principal',body:`With this change, repayments exceed the remaining principal by <b>${fmtMoney(-newRem)}</b>. Save anyway and record it as an overpayment credit?`,ok:'Record as credit'});if(!r)return;}}
 const now=new Date().toISOString();
 if(d.category&&OTHER_CAT.includes(d.category)&&d.keepCat&&(t.type==='expense'||t.type==='income')){const nm=d.label.trim().slice(0,40),L=S.categories[t.type];let c=L.find(x=>x.name.toLowerCase()===nm.toLowerCase());if(!c){c={id:'c_'+U.uid('c').slice(-8),name:nm,custom:true};if(!commit(s=>{s.categories[t.type].push(c);audit('create','category','',`Added ${t.type} category ${nm}`);}))return;}d.category=c.id;d.label='';}
 if(amt===t.amountPaisa&&d.date===t.date&&(d.method===undefined||d.method===t.method)&&(!d.category||d.category===t.category)&&(d.ref||'').trim()===(t.reference||'')&&(d.note||'').trim()===(t.note||'')&&(d.label===undefined||d.label.trim()===t.label)){/* only the pictures changed */if(commit(s=>{const T=s.transactions.find(x=>x.id===id);if(EDIT_PROOF.list.length)T.receipts=EDIT_PROOF.list.slice();else delete T.receipts;T.updatedAt=now;audit('update','transaction',id,'Payment proof updated for '+txLabel(T,l));})){Sheet.closeAll();toast('Saved','success');render();}return;}
 const ok=commit(s=>{const T=s.transactions.find(x=>x.id===id);(T.edits=T.edits||[]).push({at:now,before:{amountPaisa:T.amountPaisa,date:T.date,note:T.note,method:T.method,category:T.category},reason:(d.reason||'').trim()});
  const before=fmtMoney(T.amountPaisa)+' '+T.date;T.amountPaisa=amt;T.date=d.date;if(d.method!==undefined)T.method=d.method;if(d.category&&d.category!==T.category&&(T.type==='expense'||T.type==='income')){const k=learnFrom(T,d.category);if(k)setTimeout(()=>toast(`Learned: next time “${k}” goes to ${catName({type:T.type,category:d.category})}`,'info'),900);}if(d.category)T.category=d.category;if(!T.collect&&!T.bc&&(T.type==='expense'||T.type==='income')){const lb=(d.label||'').trim();if(OTHER_CAT.includes(T.category)&&lb)T.label=lb;else delete T.label;}T.reference=(d.ref||'').trim();T.note=(d.note||'').trim();T.updatedAt=now;if(EDIT_PROOF.list.length)T.receipts=EDIT_PROOF.list.slice();else delete T.receipts;
  audit('update','transaction',id,`Corrected ${txLabel(T,l)}: ${before} → ${fmtMoney(amt)} ${d.date}`+(d.reason?' — '+d.reason:''));});
 if(!ok)return;Sheet.closeAll();toast('Entry corrected — balances recalculated','success');render();
}
async function deleteTx(id){
 const t=S.transactions.find(x=>x.id===id);if(!t)return;if(!await guardBig(t.amountPaisa,'Confirm to delete an entry of '+fmtMoney(t.amountPaisa)))return;if(t.type==='principal'&&getLoan(t.loanId)&&!S.transactions.some(x=>x.loanId===t.loanId&&!x.voided&&x.id!==id)){Sheet.closeAll();return deleteLoan(t.loanId);}const l=t.loanId?getLoan(t.loanId):null;
 let negNote='';if(l){const b=info(l).b;const after=b.totalOwed-owedEffect(t);const ch=b.remainingCharges-(t.type==='interest'||t.type==='fee'?t.amountPaisa:0);if(after<0&&b.totalOwed>=0)negNote=`<br><br><b>Warning:</b> the balance will become ${fmtMoney(after)} — an overpayment credit.`;else if(ch<0&&b.remainingCharges>=0)negNote=`<br><br><b>Warning:</b> charges already paid will exceed recorded charges by ${fmtMoney(-ch)}.`;}
 const r=await confirmBox({title:'Delete this entry?',body:`${esc(txLabel(t,l))} of <b>${fmtMoney(t.amountPaisa)}</b> on ${U.fmtDate(t.date)} will be removed from all balances, schedules and reports. A trace is kept in the audit trail and the entry can be restored.${t.type==='principal'?'<br><br><b>This is the loan’s original principal.</b> Consider deleting the whole loan instead.':''}${t.groupId&&S.transactions.filter(x=>x.groupId===t.groupId&&!x.voided).length>1?'<br><br>This entry was saved together with other entries; only this one will be deleted.':''}${negNote}`,ok:'Delete entry',danger:true,reason:true,reasonLabel:'Reason for deleting',placeholder:'e.g. recorded twice'});
 if(!r)return;const now=new Date().toISOString();
 if(commit(s=>{const T=s.transactions.find(x=>x.id===id);T.voided=true;T.voidedAt=now;T.voidReason=r.reason;audit('delete','transaction',id,`Deleted ${txLabel(T,l)} ${fmtMoney(T.amountPaisa)} — ${r.reason}`);})){Sheet.closeAll();toast('Entry deleted — balances recalculated','success');render();}
}
async function restoreTx(id){
 const t=S.transactions.find(x=>x.id===id);if(!t)return;
 if(t.loanId&&!getLoan(t.loanId)){toast('This entry belongs to a deleted loan and cannot be restored on its own','error');return;}
 if(t.loanId){const l=getLoan(t.loanId);const b=info(l).b;const after=b.totalOwed+owedEffect(t);
  if(after<0&&b.totalOwed>=0){const r=await confirmBox({title:'Restore creates an overpayment',body:`Restoring this entry makes the balance <b>${fmtMoney(after)}</b> — an overpayment credit of ${fmtMoney(-after)}. Restore anyway?`,ok:'Restore as credit'});if(!r)return;}}
 if(commit(s=>{const T=s.transactions.find(x=>x.id===id);T.voided=false;(T.edits=T.edits||[]).push({at:new Date().toISOString(),before:{},reason:'Restored after deletion'});audit('restore','transaction',id,'Restored entry '+fmtMoney(T.amountPaisa));})){Sheet.closeAll();toast('Entry restored','success');render();}}
function openProvCheck(id){
 const l=getLoan(id);if(!l)return;const x=info(l);
 Sheet.open('Provider-reported balance',`<div id="pc-err"></div><div class="note">${I('info')}<div>Enter the outstanding amount exactly as shown by <b>${esc(counterparty(l))}</b> (app, SMS or statement). This does not change your entries — it is used to detect differences.</div></div><form id="pc" novalidate>${amountField('amount','Outstanding amount reported by provider','')}<label class="field"><span>Date verified</span><input type="date" name="date" value="${U.today()}" max="${U.today()}"></label><label class="field"><span>Note (optional)</span><input name="note" maxlength="200" placeholder="e.g. seen in app"></label></form><div class="preview"><span>Your calculated balance</span><span class="num">${fmtMoney(x.b.totalOwed)}</span></div><div class="sheet-actions"><button class="btn secondary" data-act="sheet-close">Cancel</button><button class="btn primary" data-act="pc-save" data-id="${esc(l.id)}">Save</button></div>`);
}
function saveProvCheck(id,el){
 const d=Object.fromEntries(new FormData(el.querySelector('#pc')));const errs=[];const s0=String(d.amount||'').trim();let amt=0;
 if(s0==='0'||s0==='0.00')amt=0;else{const a=U.parseAmount(s0);if(!a.ok)errs.push(a.error);else amt=a.value;}
 if(!U.validDate(d.date)||d.date>U.today())errs.push('Enter a valid date (not in the future)');
 if(errs.length){el.querySelector('#pc-err').innerHTML=`<div class="errors">${errs.map(esc).join('<br>')}</div>`;return;}
 if(commit(s=>{const L=s.loans.find(x=>x.id===id);L.providerChecks.push({id:U.uid('pc'),date:d.date,amountPaisa:amt,note:(d.note||'').trim(),ts:new Date().toISOString()});audit('verify','loan',id,`Provider balance ${fmtMoney(amt)} verified ${d.date}`);})){Sheet.close(el);const x=info(getLoan(id));toast(x.mismatch?'Saved — balances differ, reconciliation needed':'Saved — records match the provider',x.mismatch?'error':'success');render();}
}
function openAdjust(id){
 const l=getLoan(id);if(!l)return;const x=info(l);const diff=x.prov?x.mismatch:0;
 Sheet.open('Verified adjustment',`<div id="adj-err"></div><div class="note warn">${I('scale')}<div>Use this only after checking the lender’s statement. It adds a dated, explained adjustment — your original entries are never changed.</div></div>
 ${x.prov?`<div class="preview"><span>Provider ${fmtMoney(x.prov.amountPaisa)} vs calculated ${fmtMoney(x.b.totalOwed)}</span><span class="num">${fmtMoney(diff,{sign:true})}</span></div>`:''}
 <form id="adj" novalidate><div class="seg" role="radiogroup"><label><input type="radio" name="sign" value="1" ${diff>=0?'checked':''}>Increase balance</label><label><input type="radio" name="sign" value="-1" ${diff<0?'checked':''}>Decrease balance</label></div>
 ${amountField('amount','Adjustment amount',diff?U.amtStr(Math.abs(diff)):'')}
 <label class="field"><span>Applies to</span><select name="bucket">${opts([['charges','Charges (fees / markup / interest)'],['principal','Principal']],'charges')}</select></label>
 <label class="field"><span>Date</span><input type="date" name="date" value="${U.today()}" max="${U.today()}"></label>
 <label class="field"><span>Explanation (required)</span><textarea name="reason" maxlength="300" placeholder="e.g. Late payment charge shown in app on 12 Oct"></textarea></label></form>
 <div class="sheet-actions"><button class="btn secondary" data-act="sheet-close">Cancel</button><button class="btn primary" data-act="adj-save" data-id="${esc(l.id)}">Record adjustment</button></div>`);
}
function saveAdjust(id,el){
 const d=Object.fromEntries(new FormData(el.querySelector('#adj')));const errs=[];const a=U.parseAmount(d.amount);if(!a.ok)errs.push(a.error);
 if(!U.validDate(d.date)||d.date>U.today())errs.push('Enter a valid date');if(!(d.reason||'').trim())errs.push('An explanation is required');
 if(errs.length){el.querySelector('#adj-err').innerHTML=`<div class="errors">${errs.map(esc).join('<br>')}</div>`;return;}
 const l=getLoan(id);const delta=a.value*(d.sign==='-1'?-1:1);
 if(commit(s=>{const t={id:U.uid('tx'),type:'adjustment',loanId:id,personId:l.personId||null,amountPaisa:a.value,delta,bucket:d.bucket==='principal'?'principal':'charges',reason:d.reason.trim(),note:d.reason.trim().slice(0,200),date:d.date,method:'',reference:'',createdAt:new Date().toISOString()};s.transactions.push(t);audit('adjust','loan',id,`Verified adjustment ${fmtMoney(delta,{sign:true})} (${t.bucket}) — ${t.reason}`);})){Sheet.close(el);toast('Adjustment recorded','success');render();}
}
function openInterest(id){
 const l=getLoan(id);if(!l)return;const b=info(l).b;
 Sheet.open('Calculate interest',`<div class="note">${I('info')}<div><b>Method: simple interest</b> = remaining principal × rate × period. Lenders may calculate differently — if you have the lender’s figure, record that amount instead (Fee / interest).</div></div>
 <form id="ic" novalidate><div class="row2">${amountField('base','Principal base',U.amtStr(Math.max(0,b.remainingPrincipal)))}<label class="field"><span>Rate (${l.rateType==='annual'?'% per year':'% per month'})</span><input name="rate" inputmode="decimal" value="${esc(l.rateValue)}"></label></div>
 <div class="row2"><label class="field"><span>Period (months)</span><input name="months" inputmode="numeric" value="1"></label><label class="field"><span>Charge date</span><input type="date" name="date" value="${U.today()}" max="${U.today()}"></label></div></form>
 <div class="preview"><span>Calculated interest</span><span class="num" id="ic-out">—</span></div>
 <div class="sheet-actions"><button class="btn secondary" data-act="sheet-close">Cancel</button><button class="btn primary" data-act="ic-save" data-id="${esc(l.id)}">Record as interest charge</button></div>`,{onMount:el=>{const f=el.querySelector('#ic');const upd=()=>{const r=icCalc(l,f);el.querySelector('#ic-out').textContent=r.ok?fmtMoney(r.value):r.error;};f.addEventListener('input',upd);upd();}});
}
function icCalc(l,f){const g=n=>f.querySelector(`[name=${n}]`);const base=U.parseAmount(g('base').value);if(!base.ok)return{ok:false,error:'Enter base'};const rate=Number(g('rate').value),m=Number(g('months').value);if(!(rate>=0&&rate<=1000))return{ok:false,error:'Invalid rate'};if(!(m>0&&m<=600))return{ok:false,error:'Invalid period'};
 const monthly=l.rateType==='annual'?rate/12:rate;const v=Math.round(base.value*monthly*m/100);return v>0?{ok:true,value:v,desc:`Simple interest: ${fmtMoney(base.value)} × ${rate}% ${l.rateType==='annual'?'p.a.':'p.m.'} × ${m} month(s)`}:{ok:false,error:'Result is zero'};}
function saveInterest(id,el){const l=getLoan(id);const f=el.querySelector('#ic');const r=icCalc(l,f);if(!r.ok){toast(r.error,'error');return;}const fd=f.querySelector('[name=date]').value;if(!U.validDate(fd)||fd>U.today()){toast('Enter a valid date','error');return;}
 if(commit(s=>{s.transactions.push({id:U.uid('tx'),type:'interest',loanId:id,personId:l.personId||null,amountPaisa:r.value,date:fd,note:r.desc,method:'',reference:'',createdAt:new Date().toISOString(),calculated:true});audit('create','transaction',id,'Interest charge '+fmtMoney(r.value)+' — '+r.desc);})){Sheet.close(el);toast('Interest recorded','success');render();}}
async function settleLoan(id){
 const l=getLoan(id);if(!l)return;const b=info(l).b;
 if(b.totalOwed===0){const r=await confirmBox({title:'Mark as settled?',body:'The balance is zero. The loan will move to Settled; its full history stays available.',ok:'Mark settled'});if(!r)return;
  if(info(getLoan(id)).b.totalOwed!==0){toast('The balance changed — review it and settle again','error');render();return;}
  if(commit(s=>{const L=s.loans.find(x=>x.id===id);L.status='settled';L.settledDate=U.today();audit('settle','loan',id,'Settled '+L.title+' (zero balance)');})){toast('Loan settled','success');render();}return;}
 const r=await confirmBox({title:'Settle with an adjustment?',body:`The calculated balance is <b>${fmtMoney(b.totalOwed)}</b>${b.totalOwed<0?' (overpaid)':''}. Settling now will record a settlement adjustment of <b>${fmtMoney(-b.totalOwed,{sign:true})}</b> to bring it to zero (e.g. waived, discounted or agreed final settlement). Your existing entries are not changed.`,ok:'Record settlement',danger:true,reason:true,reasonLabel:'Explanation (required)',placeholder:'e.g. Lender waived the remaining Rs 2,000'});
 if(!r)return;const now=new Date().toISOString();
 const b2=info(getLoan(id)).b;if(b2.remainingPrincipal!==b.remainingPrincipal||b2.remainingCharges!==b.remainingCharges){toast('The balance changed while confirming — nothing was settled','error');render();return;}
 if(commit(s=>{const L=s.loans.find(x=>x.id===id);const base={type:'settlement',loanId:id,personId:L.personId||null,date:U.today(),method:'',reference:'',reason:r.reason,note:r.reason.slice(0,200),createdAt:now};
  if(b.remainingPrincipal!==0)s.transactions.push(Object.assign({id:U.uid('tx'),amountPaisa:Math.abs(b.remainingPrincipal),delta:-b.remainingPrincipal,bucket:'principal'},base));
  if(b.remainingCharges!==0)s.transactions.push(Object.assign({id:U.uid('tx'),amountPaisa:Math.abs(b.remainingCharges),delta:-b.remainingCharges,bucket:'charges'},base));
  L.status='settled';L.settledDate=U.today();audit('settle','loan',id,`Settled ${L.title} with adjustment ${fmtMoney(-b.totalOwed,{sign:true})} — ${r.reason}`);})){toast('Loan settled','success');render();}
}
async function deleteLoan(id){
 const l=getLoan(id);if(!l)return;if(!await guardBig(Math.max(info(l).b.original,info(l).b.totalOwed),'Confirm to delete the loan '+l.title))return;const n=S.transactions.filter(t=>t.loanId===id&&!t.voided).length;
 const r=await confirmBox({title:'Delete this loan?',body:`“${esc(l.title)}” and its ${n} entr${n===1?'y':'ies'} will be removed from all balances and reports. Consider <b>Archive</b> or <b>Settle</b> instead if the loan really happened. A trace stays in the audit trail.`,ok:'Delete loan',danger:true,reason:true,reasonLabel:'Reason',placeholder:'e.g. created by mistake'});
 if(!r)return;const now=new Date().toISOString();
 if(commit(s=>{const L=s.loans.find(x=>x.id===id);L.deleted=true;L.deletedAt=now;s.transactions.forEach(t=>{if(t.loanId===id&&!t.voided){t.voided=true;t.voidedAt=now;t.voidReason='Loan deleted: '+r.reason;}});audit('delete','loan',id,`Deleted loan ${L.title} — ${r.reason}`);})){toast('Loan deleted','success');go('loans');}
}
function printLoan(id){
 const l=getLoan(id);if(!l)return;const x=info(l),b=x.b;const tx=S.transactions.filter(t=>t.loanId===id&&!t.voided).sort((a,c)=>a.date===c.date?(a.createdAt<c.createdAt?-1:1):(a.date<c.date?-1:1));let run=0;
 const g=(k,v)=>`<div><span>${k}</span><b>${v}</b></div>`;
 printHTML('Loan statement: '+l.title,`<div class="pr-grid">${g(l.direction==='lent'?'Given to':'Taken from',esc(counterparty(l)))}${g('Source',esc(SOURCES[l.sourceType].label))}${g('Start date',U.fmtDate(l.startDate))}${g('Original principal',fmtMoney(b.original))}${g('Additional',fmtMoney(b.advances))}${g('Principal repaid',fmtMoney(b.repaid))}${g('Interest & fees recorded',fmtMoney(b.interest+b.fees))}${g('Charges paid',fmtMoney(b.chargesPaid))}${g('Adjustments',fmtMoney(b.adjP+b.adjC))}${g('Remaining principal',fmtMoney(b.remainingPrincipal))}${g('Remaining charges',fmtMoney(b.remainingCharges))}${g('Total outstanding',fmtMoney(b.totalOwed))}${g('Overdue',fmtMoney(x.overdue))}${g('Status',l.status==='settled'?'Settled':'Active')}${x.prov?g('Provider-reported',fmtMoney(x.prov.amountPaisa)+' ('+U.fmtDate(x.prov.date)+')'):''}</div>
 <h2>Transaction history</h2><table><thead><tr><th>Date</th><th>Entry</th><th>Note / ref</th><th class="r">Amount</th><th class="r">Balance</th></tr></thead><tbody>${tx.map(t=>{run+=owedEffect(t);return `<tr><td>${U.fmtDate(t.date)}</td><td>${esc(txLabel(t,l))}</td><td>${esc([t.note,t.reference].filter(Boolean).join(' · '))}</td><td class="r">${fmtMoney(owedEffect(t),{sign:true})}</td><td class="r">${fmtMoney(run)}</td></tr>`;}).join('')}</tbody></table>
 ${x.rows.length?`<h2>Installment schedule</h2><table><thead><tr><th>#</th><th>Due</th><th class="r">Expected</th><th class="r">Paid</th><th class="r">Remaining</th><th>Status</th></tr></thead><tbody>${x.rows.map(r=>`<tr><td>${r.n}</td><td>${U.fmtDate(r.date)}</td><td class="r">${fmtMoney(r.amount)}</td><td class="r">${fmtMoney(r.paid)}</td><td class="r">${fmtMoney(r.remaining)}</td><td>${(ROW_STATUS[r.status]||[])[1]||''}</td></tr>`).join('')}</tbody></table>`:''}`);
}
function openReminderForm(loanId){
 const ls=loans().filter(isOpen);
 Sheet.open('New reminder',`<div id="rf-err"></div><form id="rf" novalidate><label class="field"><span>Title</span><input name="title" maxlength="80" placeholder="e.g. Call about the payment" autofocus></label><div class="row2"><label class="field"><span>Date</span><input type="date" name="date" value="${U.addDays(U.today(),1)}"></label><label class="field"><span>Time</span><input type="time" name="time" value="${esc(S.settings.notifyTime||'09:00')}"></label></div><label class="field"><span>Related loan (optional)</span><select name="loanId"><option value="">None</option>${ls.map(l=>`<option value="${esc(l.id)}" ${l.id===loanId?'selected':''}>${esc(l.title)}</option>`).join('')}</select></label><label class="field"><span>Note (optional)</span><input name="note" maxlength="200"></label></form><div class="sheet-actions"><button class="btn secondary" data-act="sheet-close">Cancel</button><button class="btn primary" data-act="rf-save">Save reminder</button></div>`);
}
function saveReminder(el){const d=Object.fromEntries(new FormData(el.querySelector('#rf')));const errs=[];if(!(d.title||'').trim())errs.push('Enter a title');if(!U.validDate(d.date))errs.push('Enter a valid date');
 if(errs.length){el.querySelector('#rf-err').innerHTML=`<div class="errors">${errs.map(esc).join('<br>')}</div>`;return;}
 if(commit(s=>{const id=U.uid('rm');s.reminders.push({id,title:d.title.trim(),date:d.date,time:/^\d\d:\d\d$/.test(d.time)?d.time:'09:00',loanId:d.loanId||null,note:(d.note||'').trim(),done:false,createdAt:new Date().toISOString()});audit('create','reminder',id,'Reminder: '+d.title.trim());})){Sheet.close(el);toast('Reminder saved','success');render();}}
function openSnooze(key){
 const el=Sheet.open('Snooze reminder',`<div class="list">${[[1,'Tomorrow'],[3,'In 3 days'],[7,'In a week']].map(([d,l])=>`<button class="li" data-act="snooze-do" data-key="${esc(key)}" data-d="${d}"><div class="li-ic">${I('clock')}</div><div class="li-main"><div class="li-t">${l}</div><div class="li-s">${U.fmtDate(U.addDays(U.today(),d))}</div></div></button>`).join('')}</div><div class="hint" style="margin-top:8px">Snoozing does not record any payment.</div>`);return el;
}
function openSearch(){
 const el=Sheet.open('Search',`<label class="search" style="display:block;margin-bottom:12px">${I('search')}<input type="search" id="gs-q" data-bind="gs-q" placeholder="People, loans, lenders, notes, references" autofocus aria-label="Search everything"></label><div id="gs-res">${miniEmpty('Type to search across all records')}</div>`);
 setTimeout(()=>{const i=el.querySelector('#gs-q');if(i)i.focus();},80);
}
function searchHTML(q){
 q=q.trim().toLowerCase();if(q.length<1)return miniEmpty('Type to search across all records');
 const ps=people().filter(p=>p.name.toLowerCase().includes(q)||(p.phone||'').includes(q)||(p.notes||'').toLowerCase().includes(q)).slice(0,8);
 const ls=loans().filter(l=>loanMatches(l,q)).slice(0,8);
 const ts=S.transactions.filter(t=>!t.voided&&(!t.loanId||getLoan(t.loanId))&&[t.note,t.reference,t.reason].some(v=>v&&String(v).toLowerCase().includes(q))).sort(sortTx).slice(0,10);
 if(!ps.length&&!ls.length&&!ts.length)return miniEmpty('No results for “'+q+'”');
 return (ps.length?`<div class="day-h">People</div>${ps.map(p=>`<a class="li" href="#/person/${esc(p.id)}" data-act="sheet-close"><div class="av">${esc(U.initials(p.name))}</div><div class="li-main"><div class="li-t">${esc(p.name)}</div><div class="li-s">${esc(p.phone||'')}</div></div></a>`).join('')}`:'')+
 (ls.length?`<div class="day-h">Loans</div>${ls.map(l=>`<a class="li" href="#/loan/${esc(l.id)}" data-act="sheet-close">${avatarFor(l)}<div class="li-main"><div class="li-t">${esc(l.title)}</div><div class="li-s">${esc(counterparty(l))} · ${esc(SOURCES[l.sourceType].label)}</div></div><div class="li-r">${money(info(l).b.totalOwed)}</div></a>`).join('')}`:'')+
 (ts.length?`<div class="day-h">Transactions</div>${ts.map(txRow).join('')}`:'');
}

