'use strict';
/* Report builder, backup/restore, CSV and integrity checks */
function repRange(){const t=U.today();const mk=t.slice(0,7);switch(REP.range){case 'month':return U.monthRange(mk);case 'last':return U.monthRange(U.addMonths(mk+'-01',-1).slice(0,7));case 'year':return [t.slice(0,4)+'-01-01',t.slice(0,4)+'-12-31'];case 'custom':return [U.validDate(REP.from)?REP.from:'1990-01-01',U.validDate(REP.to)?REP.to:t];default:return ['1990-01-01','2100-12-31'];}}
function buildReport(){
 const[from,to]=repRange();const M=v=>({m:v});let R={title:'',cols:[],rows:[],foot:null,note:''};
 const ol=loans();
 switch(REP.kind){
  case 'summary':{const t=totals();const f=flows(from,to);R.title='Financial summary';R.cols=['Item','Amount'];R.rows=[['I will get (now)',M(t.receivable)],['I have to pay (now)',M(t.payable)],['Difference (now)',M(t.receivable-t.payable)],['Late: I have to pay (now)',M(t.overduePay)],['Late: I will get (now)',M(t.overdueRecv)],['Money I paid back',M(f.repaidOut)],['Fees / interest I paid in period',M(f.chargesOut)],['Money I got back',M(f.receivedIn)],['Fees / interest I received in period',M(f.chargesIn)],['Money I gave',M(f.lentOut)],['Money I took',M(f.borrowedIn)],['Charges recorded in period',M(f.chargesRecorded)],['Income in period',M(f.income)],['Expenses in period',M(f.expense)]];R.note='Balances marked “now” are current; other rows cover the selected period.';break;}
  case 'lender':{R.title='Who I have to pay';R.cols=['Lender','Loans','Principal','Paid (incl. charges)','Charges','Outstanding'];const m=new Map();ol.filter(l=>l.direction==='borrowed'&&isOpen(l)).forEach(l=>{const k=counterparty(l);const b=info(l).b;const r=m.get(k)||[k,0,0,0,0,0];r[1]++;r[2]+=b.principalTotal;r[3]+=b.paid;r[4]+=b.interest+b.fees;r[5]+=b.totalOwed;m.set(k,r);});R.rows=[...m.values()].sort((a,b)=>b[5]-a[5]).map(r=>[r[0],r[1],M(r[2]),M(r[3]),M(r[4]),M(r[5])]);R.foot=['Total',R.rows.reduce((s,r)=>s+r[1],0),...[2,3,4,5].map(i=>M(R.rows.reduce((s,r)=>s+r[i].m,0)))];break;}
  case 'person':{R.title='Person-wise balances';R.cols=['Person','I will get','I have to pay','Difference'];R.rows=people().map(p=>{const s=personSummary(p.id);return [p.name,M(s.receivable),M(s.payable),M(s.net)];}).filter(r=>r[1].m||r[2].m);R.foot=['Total',...[1,2,3].map(i=>M(R.rows.reduce((s,r)=>s+r[i].m,0)))];break;}
  case 'wallet':{R.title='Wallet loan summary (JazzCash / Easypaisa)';R.cols=['Loan','Provider / product','Received','Charges','Paid','Calculated balance','Provider-reported','Verified','Difference'];R.rows=ol.filter(l=>srcGroup(l.sourceType)==='wallet').map(l=>{const x=info(l),b=x.b;return [l.title+(l.status==='settled'?' (settled)':''),(SOURCES[l.sourceType].label)+' — '+(l.providerName||''),M(l.receivedPaisa||b.original),M(b.interest+b.fees),M(b.paid),M(b.totalOwed),x.prov?M(x.prov.amountPaisa):'—',x.prov?U.fmtDate(x.prov.date):'Never',x.prov?M(x.mismatch):'—'];});R.note='Differences mean your entries and the provider’s figure disagree — reconcile from the loan page.';break;}
  case 'bank':{R.title='Bank & credit loan summary';R.cols=['Loan','Lender','Principal','Repaid','Charges','Outstanding','Next due'];R.rows=ol.filter(l=>srcGroup(l.sourceType)==='bank').map(l=>{const x=info(l),b=x.b;return [l.title+(l.status==='settled'?' (settled)':''),counterparty(l),M(b.principalTotal),M(b.paid),M(b.interest+b.fees),M(b.totalOwed),x.next?U.fmtDate(x.next.date):'—'];});break;}
  case 'monthly':{R.title='Monthly repayments';R.cols=['Month','Principal I repaid','Charges I paid','Principal I received','Charges I received'];const s=from<'2000'?(S.transactions.reduce((m,t)=>t.date<m?t.date:m,U.today())):from;const e=to>U.today()?U.today():to;let k=s.slice(0,7);const end=e.slice(0,7);let guard=0;while(k<=end&&guard++<600){const[a,b]=U.monthRange(k);const f=flows(a,b);if(f.repaidOut||f.chargesOut||f.receivedIn||f.chargesIn)R.rows.push([U.fmtMonth(k),M(f.repaidOut),M(f.chargesOut),M(f.receivedIn),M(f.chargesIn)]);k=U.addMonths(k+'-01',1).slice(0,7);}R.foot=['Total',...[1,2,3,4].map(i=>M(R.rows.reduce((s,r)=>s+r[i].m,0)))];break;}
  case 'fees':{R.title='Loan fees & interest';R.cols=['Date','Loan','Entry','Amount'];R.rows=liveTx().filter(t=>['interest','fee','charge_payment'].includes(t.type)&&t.date>=from&&t.date<=to&&getLoan(t.loanId)).sort((a,b)=>a.date<b.date?-1:1).map(t=>{const l=getLoan(t.loanId);return [U.fmtDate(t.date),l.title,txLabel(t,l)+(t.note?' — '+t.note:''),M(t.amountPaisa)];});const rec=liveTx().filter(t=>(t.type==='interest'||t.type==='fee')&&t.date>=from&&t.date<=to&&getLoan(t.loanId)).reduce((s,t)=>s+t.amountPaisa,0);const pd=liveTx().filter(t=>t.type==='charge_payment'&&t.date>=from&&t.date<=to&&getLoan(t.loanId)).reduce((s,t)=>s+t.amountPaisa,0);R.note=`Charges recorded: ${fmtMoney(rec)} · Charges paid/received: ${fmtMoney(pd)}`;break;}
  case 'incexp':{R.title='Income & expenses';R.cols=['Category','Type','Amount'];const f=flows(from,to);R.rows=Object.entries(f.incByCat).map(([k,v])=>[catName({type:'income',category:k}),'Income',M(v)]).concat(Object.entries(f.byCat).sort((a,b)=>b[1]-a[1]).map(([k,v])=>[catName({type:'expense',category:k}),'Expense',M(v)]));R.foot=['Net','',M(f.income-f.expense)];R.note=`Income ${fmtMoney(f.income)} · Expenses ${fmtMoney(f.expense)}. Loan repayments excluded.`;break;}
  case 'ledger':{R.title='Transaction ledger';R.cols=['Date','Entry','Loan / category','Person / lender','Money in','Money out','Non-cash','Note'];R.rows=liveTx().filter(t=>t.date>=from&&t.date<=to&&(!t.loanId||getLoan(t.loanId))).sort((a,b)=>a.date===b.date?(a.createdAt<b.createdAt?-1:1):(a.date<b.date?-1:1)).map(t=>{const l=getLoan(t.loanId);const cf=cashFlow(t,l);const amt=t.type==='adjustment'||t.type==='settlement'?t.delta:t.amountPaisa;return [U.fmtDate(t.date),txLabel(t,l),l?l.title:catName(t),l?counterparty(l):'',cf>0?M(amt):'',cf<0?M(amt):'',cf===0?M(amt):'',[t.note,t.reference?'Ref '+t.reference:''].filter(Boolean).join(' · ')];});break;}
 }
 R.period=REP.kind==='person'||REP.kind==='lender'||REP.kind==='wallet'||REP.kind==='bank'?'As of '+U.fmtDate(U.today()):(REP.range==='all'?'All time':U.fmtDate(from)+' – '+U.fmtDate(to));
 return R;
}
function cellHTML(c){if(c&&typeof c==='object'&&'m' in c)return money(c.m);return esc(c);}
function cellPlain(c){if(c&&typeof c==='object'&&'m' in c)return fmtMoney(c.m);return c==null?'':String(c);}
/* ============================ 13. BACKUP / RESTORE / CSV ============================ */
function backupObject(){const d=U.clone(S);d.settings.pinHash='';d.settings.pinSalt='';d.settings.lockEnabled=false;return{app:'mehar-finance',schemaVersion:SCHEMA,appVersion:APP_VERSION,exportedAt:new Date().toISOString(),data:d};}
function markBackup(){commit(s=>{s.settings.lastBackup=new Date().toISOString();audit('backup','app','','Backup exported');});render();}
async function exportBackup(){const o=backupObject();o.files=await Files.bundle();download(`mehar-finance-backup-${U.today()}.json`,JSON.stringify(o,null,1),'application/json');markBackup();toast('Backup downloaded — keep it somewhere safe','success');}
async function shareBackup(){try{const bo=backupObject();bo.files=await Files.bundle();const file=new File([JSON.stringify(bo)],`mehar-finance-backup-${U.today()}.json`,{type:'application/json'});if(window.AndroidBridge){exportBackup();return;}if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:'Mehar Finance backup'});markBackup();}else exportBackup();}catch(e){if(e.name!=='AbortError')toast('Share failed — use Export instead','error');}}
function validateBackup(obj){
 const errs=[];const d=obj&&obj.app==='mehar-finance'?obj.data:obj;
 if(!d||typeof d!=='object')return{errs:['This file is not a Mehar Finance backup']};
 ['people','loans','transactions'].forEach(k=>{if(!Array.isArray(d[k]))errs.push(`Missing “${k}” list`);});if(errs.length)return{errs};
 const ids=new Set();
 if(obj&&obj.schemaVersion>SCHEMA)errs.push('This backup was made by a newer version of the app');
 const uniq=(arr,label)=>{const seen=new Set();arr.forEach(x=>{if(x&&typeof x.id==='string'){if(seen.has(x.id))errs.push(`Duplicate ${label} id ${x.id}`);seen.add(x.id);}});};
 uniq(d.people,'person');uniq(d.loans,'loan');
 const okImg=u=>typeof u==='string'&&/^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(u);
 d.people.forEach((p,i)=>{if(!p||typeof p.id!=='string'||typeof p.name!=='string')errs.push(`Person #${i+1} is invalid`);});
 d.loans.forEach((l,i)=>{if(!l||typeof l.id!=='string'||!['borrowed','lent'].includes(l.direction)||!SOURCES[l.sourceType]){errs.push(`Loan #${i+1} is invalid`);return;}
  if(l.attachments!=null&&(!Array.isArray(l.attachments)||l.attachments.some(a=>!a||!okImg(a.dataUrl))))errs.push(`Loan #${i+1} has an invalid attachment`);
  if(l.providerChecks!=null&&(!Array.isArray(l.providerChecks)||l.providerChecks.some(c=>!c||!Number.isInteger(c.amountPaisa)||c.amountPaisa<0||!U.validDate(c.date))))errs.push(`Loan #${i+1} has an invalid provider balance record`);
  if(l.customSchedule!=null&&(!Array.isArray(l.customSchedule)||l.customSchedule.some(r=>!r||!U.validDate(r.date)||!Number.isInteger(r.amountPaisa)||r.amountPaisa<=0)))errs.push(`Loan #${i+1} has an invalid custom schedule`);
  ['installmentPaisa','receivedPaisa','contractualTotalPaisa'].forEach(k=>{if(l[k]!=null&&(!Number.isInteger(l[k])||l[k]<0))errs.push(`Loan #${i+1} has an invalid ${k}`);});});
 if(d.reminders!=null&&!Array.isArray(d.reminders))errs.push('Reminders list is invalid');
 const loanIds=new Set(d.loans.map(l=>l&&l.id));
 d.transactions.forEach((t,i)=>{if(!t||typeof t.id!=='string'){errs.push(`Transaction #${i+1} has no id`);return;}if(ids.has(t.id))errs.push(`Duplicate transaction id ${t.id}`);ids.add(t.id);
  if(!ALL_TX.includes(t.type))errs.push(`Transaction #${i+1} has unknown type`);if(!Number.isInteger(t.amountPaisa)||t.amountPaisa<0)errs.push(`Transaction #${i+1} has an invalid amount`);
  if(!U.validDate(t.date))errs.push(`Transaction #${i+1} has an invalid date`);if((t.type==='adjustment'||t.type==='settlement')&&!Number.isInteger(t.delta))errs.push(`Adjustment #${i+1} is invalid`);
  if(LOAN_TX.includes(t.type)&&!loanIds.has(t.loanId))errs.push(`Transaction #${i+1} references a missing loan`);});
 if(errs.length)return{errs:errs.slice(0,12).concat(errs.length>12?[`…and ${errs.length-12} more`]:[])};
 return{errs:[],data:migrate(U.clone(d)),meta:obj.exportedAt||null};
}
function handleRestoreFile(file){
 if(!file)return;if(file.size>40*1024*1024){toast('File is too large','error');return;}
 const fr=new FileReader();fr.onload=async()=>{let obj;try{obj=JSON.parse(fr.result);}catch(e){toast('Not a valid JSON file','error');return;}
  const v=validateBackup(obj);if(v.errs.length){Sheet.open('Backup cannot be restored',`<div class="errors"><ul>${v.errs.map(e=>`<li>${esc(e)}</li>`).join('')}</ul></div><div class="sheet-actions"><button class="btn secondary" data-act="sheet-close">Close</button></div>`);return;}
  const d=v.data;const saveS=S;S=d;VER++;const t=totals();S=saveS;VER++;
  const r=await confirmBox({title:'Restore this backup?',body:`<div class="review" style="margin-bottom:10px">${[['Exported',v.meta?U.fmtDT(v.meta):'Unknown'],['People',d.people.filter(p=>!p.deleted).length],['Loans',d.loans.filter(l=>!l.deleted).length],['Transactions',d.transactions.length],['I have to pay',fmtMoney(t.payable)],['I will get',fmtMoney(t.receivable)]].map(([k,val])=>`<div class="kv"><span>${k}</span><span>${esc(val)}</span></div>`).join('')}</div><b>This replaces all records in this account, on every device you sign in on.</b> Your current records are kept as a safety copy on this device.`,ok:'Replace & restore',danger:true,typed:'RESTORE'});
  if(!r)return;
  const keep={lockEnabled:S.settings.lockEnabled,pinHash:S.settings.pinHash,pinSalt:S.settings.pinSalt,bio:S.settings.bio,autoLockMin:S.settings.autoLockMin};
  try{localStorage.setItem(STORAGE_KEY+'.preRestore',JSON.stringify({at:new Date().toISOString(),data:S}));}catch(e){}
  const prev=S;S=d;Object.assign(S.settings,keep);S.settings.setupDone=true;
  audit('restore','app','','Backup restored ('+(v.meta||'unknown date')+')');
  try{Store.save(S);Sync.touch();}catch(e){try{localStorage.removeItem(STORAGE_KEY+'.preRestore');Store.save(S);Sync.touch();}catch(e2){S=prev;VER++;toast('Restore failed — your existing data was not changed ('+(e2.name==='QuotaExceededError'?'storage full':e2.message)+')','error');return;}}
  VER++;
  Files.unbundle(obj.files);LOAD_ERROR=null;applyTheme();Sheet.closeAll();toast('Backup restored','success');go('overview');
 };fr.readAsText(file);
}
function exportTxCSV(list,name){
 const rows=list.map(t=>{const l=t.loanId?S.loans.find(x=>x.id===t.loanId):null;const cf=cashFlow(t,l);const amt=t.type==='adjustment'||t.type==='settlement'?t.delta:t.amountPaisa;
  return [t.date,txLabel(t,l),t.type,l?l.title:'',l?counterparty(l):'',l?(SOURCES[l.sourceType]||{}).label:'',l?l.direction:'',t.category?catName(t):'',cf>0?csvAmt(amt):'',cf<0?csvAmt(amt):'',cf===0?csvAmt(amt):'',t.method||'',t.reference||'',t.note||'',t.voided?'deleted':'',t.id];});
 download(name,toCSV(['Date','Entry','Type','Loan','Counterparty','Source','Direction','Category','Money in (PKR)','Money out (PKR)','Non-cash (PKR)','Method','Reference','Note','Status','ID'],rows),'text/csv;charset=utf-8');toast('CSV exported','success');
}
function exportReportCSV(){const R=buildReport();const rows=R.rows.map(r=>r.map(c=>c&&typeof c==='object'&&'m' in c?csvAmt(c.m):c));if(R.foot)rows.push(R.foot.map(c=>c&&typeof c==='object'&&'m' in c?csvAmt(c.m):c));download(`mehar-finance-${REP.kind}-${U.today()}.csv`,toCSV(R.cols,rows),'text/csv;charset=utf-8');toast('Report exported','success');}
function printReport(){const R=buildReport();const isM=c=>c&&typeof c==='object'&&'m' in c;printHTML(R.title,`<div class="pr-sub">${esc(R.period)}</div><table><thead><tr>${R.cols.map((c,i)=>`<th class="${R.rows.some(r=>isM(r[i]))?'r':''}">${esc(c)}</th>`).join('')}</tr></thead><tbody>${R.rows.map(r=>`<tr>${r.map(c=>`<td class="${isM(c)?'r':''}">${esc(cellPlain(c))}</td>`).join('')}</tr>`).join('')}</tbody>${R.foot?`<tfoot><tr>${R.foot.map(c=>`<td class="${isM(c)?'r':''}"><b>${esc(cellPlain(c))}</b></td>`).join('')}</tr></tfoot>`:''}</table>${R.note?`<p style="margin-top:8px">${esc(R.note)}</p>`:''}`);}
function integrityCheck(){
 const issues=[];const ids=new Set();const loanIds=new Set(S.loans.map(l=>l.id));
 S.transactions.forEach(t=>{if(ids.has(t.id))issues.push('Duplicate transaction id '+t.id);ids.add(t.id);if(!Number.isInteger(t.amountPaisa)||t.amountPaisa<0)issues.push('Invalid amount on entry '+t.id);if(!U.validDate(t.date))issues.push('Invalid date on entry '+t.id);if(LOAN_TX.includes(t.type)&&!loanIds.has(t.loanId))issues.push('Entry '+t.id+' references a missing loan');if((t.type==='adjustment'||t.type==='settlement')&&!Number.isInteger(t.delta))issues.push('Adjustment '+t.id+' has no signed amount');});
 loans().forEach(l=>{if(!S.transactions.some(t=>t.loanId===l.id&&t.type==='principal'&&!t.voided))issues.push(`Loan “${l.title}” has no active principal entry`);if((l.direction==='lent'||isPersonal(l.sourceType))&&!S.people.find(p=>p.id===l.personId))issues.push(`Loan “${l.title}” is linked to a missing person`);if(l.status==='settled'&&info(l).b.totalOwed!==0)issues.push(`Loan “${l.title}” is settled but has a non-zero balance`);});
 return issues;
}
