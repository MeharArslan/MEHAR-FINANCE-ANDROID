'use strict';
/* Actions, events and start-up */
/* ============================ 16. EVENTS ============================ */
const ACT={
 'open-monitoring':()=>{try{MFCloud.user().getIdToken().then(function(t){try{AndroidBridge.openMonitoring(t);}catch(e){}});}catch(e){}},
 'sheet-close':(a)=>{const w=a.closest('.sheet-wrap');Sheet.close(w||undefined);},
 'add-tx':a=>{const pre={};if(a.dataset.type)pre.type=a.dataset.type;if(a.dataset.loan)pre.loanId=a.dataset.loan;if(a.dataset.person)pre.personId=a.dataset.person;openTx(pre);},
 'quick-repay':()=>{const hasB=loans().some(l=>l.direction==='borrowed'&&isOpen(l)),hasL=loans().some(l=>l.direction==='lent'&&isOpen(l));openTx(hasB&&!hasL?{type:'repay'}:hasL&&!hasB?{type:'receive'}:{});},
 'tx-for-row':a=>{const l=getLoan(a.dataset.loan);if(!l)return;openTx({type:l.direction==='lent'?'receive':'repay',loanId:l.id,amount:U.amtStr(+a.dataset.amt)});},
 'tx-type':a=>{txCollect();TX.type=a.dataset.type;TX.step=2;TX.errs=null;if((TX.type==='lend'||TX.type==='borrow')&&TX.loanId){const l=getLoan(TX.loanId);if(!l||l.direction!==(TX.type==='lend'?'lent':'borrowed')){TX.loanId=null;TX.mode='new';}}txRender();},
 'tx-back':()=>{txCollect();if(TX.step===2&&TX.voice){TX.voice=null;}TX.step=Math.max(1,TX.step-1);TX.errs=null;txRender();},
 'tx-review':()=>{txCollect();const P=txPlan();if(P.errs.length){TX.errs=P.errs;txRender();return;}TX.errs=null;TX.plan=P;TX.confirmExcess=false;TX.step=3;txRender();},
 'tx-save':()=>txSave(),
 'tx-voice':()=>startVoice(),
 'tx-fullloan':()=>{Sheet.close(TX.el);openLoanForm(null,{direction:'borrowed',sourceType:'jazzcash'});},
 'tx-addloan':a=>{Sheet.close(TX.el);openLoanForm(null,{direction:a.dataset.dir||'borrowed'});},
 'loan-new':a=>openLoanForm(null,{direction:a.dataset.dir||LL.dir}),
 'loan-edit':a=>{Sheet.closeAll();openLoanForm(a.dataset.id);},
 'lf-save':a=>{if(a.dataset.busy)return;a.dataset.busy='1';try{lfSave();}finally{delete a.dataset.busy;}},
 'lf-cs-add':()=>{lfReadCustom();LFS.custom.push({date:'',amount:''});$('#lf-custom',LFS.el).innerHTML=lfCustomRows();},
 'lf-cs-del':a=>{lfReadCustom();LFS.custom.splice(+a.dataset.i,1);if(!LFS.custom.length)LFS.custom.push({date:'',amount:''});$('#lf-custom',LFS.el).innerHTML=lfCustomRows();},
 'lf-att-del':a=>{LFS.attachments=LFS.attachments.filter(x=>x.id!==a.dataset.id);$('#lf-thumbs',LFS.el).innerHTML=lfThumbs();},
 'att-view':(a,e)=>{e.preventDefault();const l=getLoan(a.dataset.loan);const at=l&&l.attachments.find(x=>x.id===a.dataset.id);if(at)openViewer(null,at.dataUrl);},
 'loan-rem':a=>openLoanReminder(a.dataset.id),'ask-notify':()=>{Lock.hold=Date.now()+120000;AndroidBridge.askNotify();},'test-notify':()=>{AndroidBridge.testNotify();toast('Close the app. The alert comes in about 15 seconds.','success');},
 'rem-pick':()=>pickLoan('Which loan?',loans().filter(l=>isOpen(l)&&info(l).b.totalOwed>0),'loan-rem'),
 'st-pdf':()=>statementPDF(),'loan-share':a=>openShare(a.dataset.id),'ask':()=>openAsk(),'books':()=>openBooks(),'bkpw':()=>openBkPw(),'bill-add':()=>openBill(),'bill-pay':a=>{Sheet.closeAll();payBill(a.dataset.id);},'bill-del':a=>billDelete(a.dataset.id),'loan-chat':a=>{Sheet.closeAll();openChat(a.dataset.id);},'bulk-wa':()=>openBulk(),'pay-review':a=>openPayReview(a.dataset.id,a.dataset.m),'recur-add':a=>recurAdd(a.dataset.id),'recur-skip':a=>recurSkip(a.dataset.id),'recur-new':()=>openRecur(),'recur-edit':a=>openRecur(a.dataset.id),'pay-acc':()=>{location.hash='#/payacc';},'pa-new':()=>openPayAcc('new'),'nm-manage':()=>manageIgnores(),'pa-edit':a=>openPayAcc(a.dataset.id),'pa-qr':a=>openQrView(a.dataset.id),'scan-bill':()=>scanBill(),'score-why':a=>openScore(a.dataset.id),'bin-book':a=>restoreBook(a.dataset.id),'notif-access':()=>BankApps.open(),'po-how':a=>{PAY.how=a.dataset.v;render();},'split':()=>{Sheet.closeAll();openSplit();},'bin-loan':a=>binRestoreLoan(a.dataset.id),'bin-purge':a=>binPurge(a.dataset.k,a.dataset.id),'bin-empty':()=>binEmpty(),'goal-edit':a=>openGoal(a.dataset.id),'goal-add':a=>openGoalMove(a.dataset.id,false),'goal-take':a=>openGoalMove(a.dataset.id,true),'year-pdf':a=>yearPDF(a.dataset.v),'bc-edit':a=>openBC(a.dataset.id),'bc-pay':a=>bcMoneySheet(a.dataset.id,a.dataset.v,false),'bc-got':a=>bcMoneySheet(a.dataset.id,'',true),'bc-undo':a=>bcUndo(a.dataset.id,a.dataset.v),'imp-clear':()=>{IMP.rows=null;render();},'imp-acct':a=>{IMP.acct=a.dataset.v;render();},'imp-all':a=>{const on=a.checked;IMP.rows.forEach(r=>r.on=on);render();},'imp-go':()=>impGo(),'bal-fix':()=>balFix(),'loan-slip':a=>openLoanSlip(a.dataset.id),'loan-plan':a=>openLoanPlan(a.dataset.id),'col-bulk':()=>openColBulk(),'month-pdf':a=>monthPDF(a.dataset.v),'sms-entry':()=>{Sheet.closeAll();openSmsEntry('');},'slip':a=>openSlip(a.dataset.id),'tx-pdf':()=>historyPDF(),'rem-now':a=>remSendNow(a.dataset.id),'col-add':()=>openColEdit(),'col-edit':a=>openColEdit(a.dataset.id),'col-del':a=>colDel(a.dataset.id),'col-msg':()=>openColMsg(),'col-person':a=>openColPerson(a.dataset.id),'col-f':a=>{COL.f=a.dataset.v;render();},'col-tab':a=>{COL.tab=a.dataset.v;render();},'col-month':a=>{COL.mk=a.dataset.v;COL.tab='month';render();},'col-mo':a=>{COL.mk=U.addMonths(colMonth()+'-01',+a.dataset.v).slice(0,7);render();},'rv-close':()=>RV.close(),'rv-zoom':a=>RV.zoom(RV.z*(a.dataset.v==='in'?1.35:1/1.35)),'rv-print':()=>{Lock.hold=Date.now()+300000;RV.print();},'rv-save':()=>{Lock.hold=Date.now()+300000;RV.save&&RV.save();},'bc-range':a=>{BC.range=a.dataset.v;const y=scrollY;render();scrollTo(0,y);},'st-csv':()=>{Lock.hold=Date.now()+300000;statementCSV();},'st-show':a=>{ST.show=a.dataset.v;render();},'st-range':a=>{ST.range=a.dataset.v;if(ST.range==='custom'&&!ST.from){ST.from=U.today().slice(0,8)+'01';ST.to=U.today();}render();},'st-acct':a=>{ST.acct=a.dataset.v;render();},
 'contact':a=>{Lock.hold=Date.now()+300000;Contacts.into(a);},'google':a=>Google.go(a),'cash-set':()=>openCashSet(),'proof-view':a=>openViewer(a.dataset.id),
 'proof-del':a=>{const b=a.closest('.proof');const l=proofList(b.dataset.ctx);const i=l.findIndex(r=>r.id===a.dataset.id);if(i>=0)l.splice(i,1);b.querySelector('.thumbs').innerHTML=proofThumbs(l,true);fillThumbs(b);},
 'log-more':()=>{LOG.n+=100;render();},
 'log-del':async a=>{const e=S.audit.find(x=>x.id===a.dataset.id);if(!e)return;const r=await confirmBox({title:'Delete this activity?',body:esc(e.summary||e.action),ok:'Delete',danger:true});if(r&&logRemove([e.id])){toast('Activity deleted','success');render();}},
 'log-clear':async()=>{const r=await confirmBox({title:'Clear all activity?',body:'All '+S.audit.length+' lines are removed from every device. Your loans, payments and balance stay exactly the same.',ok:'Clear all',danger:true});if(!r)return;const ids=new Set(S.audit.map(x=>x.id));if(Sync.meta)Object.keys(Sync.meta.recs).forEach(k=>{if(k[0]==='a'&&!Sync.meta.recs[k][2])ids.add(k.slice(2));});if(logRemove([...ids])){toast('Activity cleared','success');render();}},
 'bio-unlock':()=>Bio.unlock(),'lock-signout':()=>{try{localStorage.setItem('mf.pinreset',Session.uid);}catch(e){}MFCloud.signOut();},
 'reload':()=>location.reload(),
 'auth-mode':a=>{const i=$('#authf [name=email]');if(i)Session.draftEmail=i.value.trim();Session.show(a.dataset.v);},
 'pw-eye':a=>{const i=a.parentElement.querySelector('input');const on=i.type==='password';i.type=on?'text':'password';a.innerHTML=I(on?'eyeoff':'eye');a.setAttribute('aria-label',on?'Hide password':'Show password');i.focus();},
 'sign-out':()=>signOutFlow(),'change-pw':()=>openPassword(),'legacy':()=>openLegacy(),
 'verify':async a=>{a.disabled=true;try{await MFCloud.reload();if(MFCloud.user().emailVerified){render();return;}await MFCloud.verify();toast('Verification email sent','success');}catch(e){a.disabled=false;toast(authMsg(e),'error');}},
 'sync-now':()=>{Sync.now();render();},'skip-load':()=>{Sync.firstLoad=false;render();},
 'cf-keep':a=>Sync.resolve(a.dataset.key,a.dataset.side),
 'theme':a=>{commit(s=>{s.settings.theme=a.dataset.v;});applyTheme();render();},
 'ov-chart':a=>{OV.chart=a.dataset.v;render();},
 'll-go':(a)=>{LL.dir=a.dataset.v;LL.status='active';LL.src='all';},
 'ld-tab':a=>{LD.tab=a.dataset.v;$$('.tabs button').forEach(b=>b.classList.toggle('on',b===a));$$('.pane').forEach(p=>p.classList.toggle('on',p.dataset.pane===LD.tab));},
 'loan-menu':a=>{const l=getLoan(a.dataset.id);if(!l)return;const ID=esc(l.id);const row=(act,ic,t,x)=>`<button class="li" data-act="menu-do" data-do="${act}" data-id="${ID}" ${x||''}><div class="li-ic ${act==='loan-delete'?'out':'br'}">${I(ic)}</div><div class="li-main"><div class="li-t">${t}</div></div></button>`;Sheet.open(l.title,`<div class="list">${row('loan-edit','edit','Edit loan')}${row('loan-share','share','Share hisaab link')}${row('loan-slip','phone','Send statement on WhatsApp')}${row('loan-plan','calendar','Installment plan')}${row('loan-print','file','View statement')}${row('rem-new','bell','Add a reminder',`data-loan="${ID}"`)}${row('loan-adjust','scale','Verified adjustment')}${row('loan-archive','archive',l.archived?'Unarchive':'Archive')}${row('loan-delete','trash','Delete loan')}</div>`);},
 'menu-do':a=>{const fn=ACT[a.dataset.do];Sheet.closeAll();fn(a);},
 'undo-restore':async()=>{let p=null;try{p=JSON.parse(localStorage.getItem(STORAGE_KEY+'.preRestore'));}catch(e){}if(!p||!p.data)return;const r=await confirmBox({title:'Undo last restore?',body:'Your records go back to how they were on '+esc(U.fmtDT(p.at))+'. Anything added since then is removed.',ok:'Undo restore',danger:true});if(!r)return;const keep=S.settings;const prev=S;S=migrate(p.data);S.settings=Object.assign(S.settings,{lockEnabled:keep.lockEnabled,pinHash:keep.pinHash,pinSalt:keep.pinSalt,bio:keep.bio,autoLockMin:keep.autoLockMin});audit('restore','app','','Restore undone');try{Store.save(S);localStorage.removeItem(STORAGE_KEY+'.preRestore');}catch(e){S=prev;toast('Could not undo','error');}VER++;Sync.touch();render();toast('Restore undone','success');},
 'erase-all':async()=>{const r=await confirmBox({title:'Erase all records?',body:'Every person, loan, entry and reminder in <b>'+esc(Session.email)+'</b> is deleted from this device and the cloud. This cannot be undone. Export a backup first if you might need it.',ok:'Erase everything',danger:true,typed:'ERASE'});if(!r)return;eraseAll();},
 'loan-settle':a=>settleLoan(a.dataset.id),
 'loan-reopen':a=>{if(commit(s=>{const L=s.loans.find(x=>x.id===a.dataset.id);L.status='active';delete L.settledDate;audit('reopen','loan',L.id,'Reopened '+L.title);})){toast('Loan reopened','success');render();}},
 'loan-archive':a=>{let on;if(commit(s=>{const L=s.loans.find(x=>x.id===a.dataset.id);L.archived=!L.archived;on=L.archived;audit(on?'archive':'unarchive','loan',L.id,(on?'Archived ':'Unarchived ')+L.title);})){toast(on?'Loan archived (still counted in totals while unpaid)':'Loan unarchived','success');render();}},
 'loan-delete':a=>deleteLoan(a.dataset.id),
 'loan-print':a=>printLoan(a.dataset.id),
 'loan-adjust':a=>openAdjust(a.dataset.id),
 'adj-save':a=>saveAdjust(a.dataset.id,a.closest('.sheet-wrap')),
 'prov-check':a=>openProvCheck(a.dataset.id),
 'pc-save':a=>saveProvCheck(a.dataset.id,a.closest('.sheet-wrap')),
 'loan-interest':a=>openInterest(a.dataset.id),
 'ic-save':a=>saveInterest(a.dataset.id,a.closest('.sheet-wrap')),
 'ld-void':()=>{LD.showVoid=!LD.showVoid;render();},
 'll-dir':a=>{LL.dir=a.dataset.v;if(a.dataset.v==='lent')LL.src='all';render();},
 'll-status':a=>{LL.status=a.dataset.v;render();},
 'person-new':()=>openPersonForm(null),
 'person-edit':a=>openPersonForm(a.dataset.id),
 'pf-save':a=>savePerson(a.dataset.id||null,a.closest('.sheet-wrap')),
 'person-delete':async a=>{const p=getPerson(a.dataset.id);if(!p)return;if(loans().some(l=>l.personId===p.id)){toast('This person has loans — delete or reassign those first','error');return;}const r=await confirmBox({title:'Delete person?',body:`Remove ${esc(p.name)} from People?`,ok:'Delete',danger:true});if(!r)return;if(commit(s=>{const P=s.people.find(x=>x.id===p.id);P.deleted=true;audit('delete','person',p.id,'Deleted person '+p.name);})){toast('Person deleted','success');go('people');}},
 'wa-send':a=>{const p=getPerson(a.dataset.id);const msg=$('#wa-msg').value;let ph=(p.phone||'').replace(/\D/g,'');if(ph.startsWith('00'))ph=ph.slice(2);if(ph.startsWith('0'))ph='92'+ph.slice(1);else if(ph.length===10&&ph.startsWith('3'))ph='92'+ph;window.open(`https://wa.me/${ph}?text=${encodeURIComponent(msg)}`,'_blank','noopener');},
 'wa-copy':()=>{const t=$('#wa-msg').value;(navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(()=>toast('Copied','success')).catch(()=>{$('#wa-msg').select();try{document.execCommand('copy');toast('Copied','success');}catch(e){toast('Copy failed','error');}});},
 'tx-detail':a=>openTxDetail(a.dataset.id),
 'tx-edit':a=>{Sheet.closeAll();openTxEdit(a.dataset.id);},
 'te-save':a=>saveTxEdit(a.dataset.id,a.closest('.sheet-wrap')),
 'tx-delete':a=>deleteTx(a.dataset.id),
 'tx-restore':a=>restoreTx(a.dataset.id),
 'tf-toggle':()=>{TF.open=!TF.open;$('#tf-panel').classList.toggle('hide',!TF.open);},
 'tf-reset':()=>{Object.assign(TF,{q:'',type:'all',dir:'all',person:'all',src:'all',from:'',to:'',page:1,showVoid:false});render();},
 'tf-page':a=>{TF.page=+a.dataset.v;$('#txlist').innerHTML=txListHTML();window.scrollTo(0,0);},
 'tx-csv':()=>exportTxCSV(txFiltered(),`mehar-finance-transactions-${U.today()}.csv`),
 'tx-csv-all':()=>exportTxCSV(S.transactions.slice().sort(sortTx),`mehar-finance-ledger-${U.today()}.csv`),
 'em-nav':a=>{const n=U.addMonths(EM+'-01',+a.dataset.v).slice(0,7);if(n<=U.today().slice(0,7)){EM=n;render();}},
 'toggle-exp':()=>{commit(s=>{s.settings.trackExpenses=true;});render();},
 'cat-del':a=>{commit(s=>{s.categories[a.dataset.type]=s.categories[a.dataset.type].filter(c=>c.id!==a.dataset.id);});render();},
 'rep-range':a=>{REP.range=a.dataset.v;if(a.dataset.v==='custom'&&!REP.from){REP.from=U.today().slice(0,8)+'01';REP.to=U.today();}render();},
 'rep-csv':()=>exportReportCSV(),'rep-print':()=>printReport(),
 'rem-new':a=>openReminderForm(a.dataset.loan||null),
 'rf-save':a=>saveReminder(a.closest('.sheet-wrap')),
 'rem-snooze':a=>openSnooze(a.dataset.key),
 'snooze-do':a=>{const k=a.dataset.key;commit(s=>{s.reminderState[k]=Object.assign({},s.reminderState[k],{snoozeUntil:U.addDays(U.today(),+a.dataset.d)});});Sheet.closeAll();toast('Snoozed until '+U.fmtDate(U.addDays(U.today(),+a.dataset.d)),'success');render();},
 'rem-dismiss':a=>{commit(s=>{s.reminderState[a.dataset.key]=Object.assign({},s.reminderState[a.dataset.key],{dismissed:true});});toast('Dismissed — the payment is still shown as due on the loan');render();},
 'rem-restore':a=>{commit(s=>{delete s.reminderState[a.dataset.key];});render();},
 'rem-done':a=>{commit(s=>{const r=s.reminders.find(x=>x.id===a.dataset.id);r.done=true;r.doneAt=new Date().toISOString();});toast('Reminder completed','success');render();},
 'rem-delete':a=>{commit(s=>{const r=s.reminders.find(x=>x.id===a.dataset.id);r.deleted=true;});render();},
 'backup-export':()=>exportBackup(),'backup-share':()=>shareBackup(),
 'integrity':()=>{const iss=integrityCheck();Sheet.open('Data integrity',iss.length?`<div class="note warn">${I('alert')}<div>${iss.length} issue${iss.length===1?'':'s'} found.</div></div><ul style="margin-left:18px;font-size:13.5px">${iss.map(i=>`<li>${esc(i)}</li>`).join('')}</ul>`:`<div class="note pos">${I('check')}<div>All ${S.transactions.length} entries, ${loans().length} loans and ${people().length} people passed the checks. Balances are derived from transactions.</div></div>`);},
 'privacy':()=>{commit(s=>{s.settings.hideBalances=!s.settings.hideBalances;});render();},
 'search':()=>openSmartSearch(),
 'sb-toggle':()=>{commit(s=>{s.settings.sidebarCollapsed=!s.settings.sidebarCollapsed;});updateChrome(route().view);},
 'pin-set':()=>setPin(false),'pin-change':()=>setPin(true),
 'pin-save':a=>savePin(a.closest('.sheet-wrap'),a.dataset.change==='1'),
 'pin-off':()=>pinOff(),
 'pin-off-do':async a=>{const el=a.closest('.sheet-wrap');const cur=el.querySelector('[name=cur]').value;if(await Lock.hash(cur,S.settings.pinSalt)!==S.settings.pinHash){el.querySelector('#pin-err').innerHTML='<div class="errors">Incorrect PIN</div>';return;}commit(s=>{s.settings.lockEnabled=false;s.settings.pinHash='';s.settings.pinSalt='';s.settings.autoLockMin=0;audit('security','app','','App lock disabled');});Sheet.close(el);toast('App lock turned off','success');render();},
 'lock-now':()=>Lock.show(),
 'lock-forgot':()=>Lock.forgot(),'lock-back':()=>Lock.paint(''),
};
function eraseAll(){const pics=Files.ids(),eu=Session.uid;const prev=S,k=S.settings;const n=defaultState();n.settings=Object.assign(n.settings,{userName:k.userName,theme:k.theme,lockEnabled:k.lockEnabled,pinHash:k.pinHash,pinSalt:k.pinSalt,bio:k.bio,autoLockMin:k.autoLockMin,trackExpenses:k.trackExpenses});S=n;audit('erase','app','','All records erased');try{Store.save(S);localStorage.removeItem(STORAGE_KEY+'.preRestore');}catch(x){S=prev;VER++;toast('Could not erase','error');return;}VER++;Sheet.closeAll();Sync.touch();toast('All records erased','success');Files.wait=new Set();Files.clear(eu);pics.forEach(i=>{try{MFCloud.store.delFile(eu,i).catch(()=>{});}catch(e){}});go('overview');}
const BIND={
 'll-q':t=>{LL.q=t.value;$('#loanlist').innerHTML=loanListHTML();},
 'pl-q':t=>{PL.q=t.value;$('#peoplelist').innerHTML=peopleListHTML();},
 'tf-q':t=>{TF.q=t.value;TF.page=1;$('#txlist').innerHTML=txListHTML();},
 'tf-type':t=>{TF.type=t.value;TF.page=1;$('#txlist').innerHTML=txListHTML();},
 'tf-dir':t=>{TF.dir=t.value;TF.page=1;$('#txlist').innerHTML=txListHTML();},
 'tf-person':t=>{TF.person=t.value;TF.page=1;$('#txlist').innerHTML=txListHTML();},
 'tf-src':t=>{TF.src=t.value;TF.page=1;$('#txlist').innerHTML=txListHTML();},
 'tf-from':t=>{TF.from=U.validDate(t.value)?t.value:'';TF.page=1;$('#txlist').innerHTML=txListHTML();},
 'tf-to':t=>{TF.to=U.validDate(t.value)?t.value:'';TF.page=1;$('#txlist').innerHTML=txListHTML();},
 'tf-void':t=>{TF.showVoid=t.checked;$('#txlist').innerHTML=txListHTML();},
 'rep-from':t=>{REP.from=t.value;render();},'rep-cm':t=>{REP.cm=t.value;render();},'rep-cp':t=>{REP.cp=t.value;render();},'rep-to':t=>{REP.to=t.value;render();},
 'gs-q':t=>{$('#gs-res').innerHTML=smartSearchHTML(t.value);},
 'll-src':t=>{LL.src=t.value;$('#loanlist').innerHTML=loanListHTML();},
 'pa-on':t=>{commit(s=>{s.settings.payShow=t.checked;});toast(t.checked?'Shown on hisaab links':'Hidden from hisaab links','success');},
 'll-sort':t=>{LL.sort=t.value;try{localStorage.setItem('mf.llsort',t.value);}catch(e){}$('#loanlist').innerHTML=loanListHTML();},
 
 'st-from':t=>{ST.from=t.value;render();},'st-to':t=>{ST.to=t.value;render();},'set-ntime':t=>{if(/^\d\d:\d\d$/.test(t.value)){commit(s=>{s.settings.notifyTime=t.value;});toast('Alerts will come at '+fmtTime(t.value),'success');}},'set-secure':t=>{commit(s=>{s.settings.secure=t.checked;});try{AndroidBridge.setSecure(t.checked);}catch(e){}},
 'set-bio':async t=>{const want=t.checked;const ok=await Bio.ask(want?'Turn on fingerprint unlock':'Turn off fingerprint unlock');if(!ok){t.checked=!want;toast('Not confirmed','error');return;}commit(s=>{s.settings.bio=want;audit('security','app','','Fingerprint unlock turned '+(want?'on':'off'));});toast(want?'Fingerprint unlock is on':'Fingerprint unlock is off','success');},
 'set-hide':t=>{commit(s=>{s.settings.hideBalances=t.checked;});render();},
 'set-exp':t=>{commit(s=>{s.settings.trackExpenses=t.checked;});render();},
 'set-autolock':t=>{commit(s=>{s.settings.autoLockMin=+t.value;});},
 'set-smsread':t=>{commit(s=>{s.settings.smsRead=t.checked;});try{AndroidBridge.setSmsRead(t.checked);}catch(e){}Lock.hold=Date.now()+120000;render();},'set-smsauto':t=>{commit(s=>{s.settings.smsAuto=t.checked;});render();},'set-bigguard':t=>{commit(s=>{s.settings.bigGuard=+t.value;});render();},'set-nudge':t=>{commit(s=>{s.settings.dailyNudge=t.value;});Alerts.push&&Alerts.push();render();},'set-autobk':t=>{commit(s=>{s.settings.autoBackup=t.checked;});render();if(t.checked)AutoBk.run();},'set-backupdays':t=>{commit(s=>{s.settings.backupDays=+t.value;});render();},
 'set-remdays':t=>{commit(s=>{s.settings.reminderDays=+t.value;});render();},
 'set-reviewdays':t=>{commit(s=>{s.settings.reviewDays=+t.value;});render();},
 'set-notify':async t=>{if(t.checked&&!window.AndroidBridge&&'Notification' in window){let p=Notification.permission;if(p!=='granted'){try{p=await Notification.requestPermission();}catch(e){}}if(p!=='granted'){t.checked=false;toast('Notification permission was not granted','error');return;}}commit(s=>{s.settings.notify=t.checked;});toast(t.checked?'Notifications are on':'Notifications are off');}
};
const LIVE_BINDS=new Set(['ll-q','pl-q','tf-q','gs-q']);
document.addEventListener('click',e=>{
 const a=e.target.closest('[data-act]');
 if(a){const wrap=a.closest('.sheet-wrap');if(wrap&&!Sheet.stack.some(x=>x.el===wrap)){e.preventDefault();return;}const fn=ACT[a.dataset.act];if(fn){if(a.tagName==='BUTTON'||a.dataset.act==='att-view')e.preventDefault();fn(a,e);}return;}
 const h=e.target.closest('[data-href]');if(h&&!e.target.closest('button,a')){location.hash=h.dataset.href;}
});
document.addEventListener('input',e=>{const t=e.target;if(t.name==='password'&&t.closest('#authf')&&$('.pw-meter'))$('.pw-meter').dataset.s=Session.strength(t.value);if(t.dataset&&t.dataset.bind&&LIVE_BINDS.has(t.dataset.bind))BIND[t.dataset.bind](t);});
document.addEventListener('change',e=>{const t=e.target;
 if(t.dataset&&t.dataset.bind&&!LIVE_BINDS.has(t.dataset.bind)&&BIND[t.dataset.bind]){BIND[t.dataset.bind](t);return;}
 if(t.closest&&t.closest('#txf')&&t.hasAttribute('data-txchange')){txCollect();TX.errs=null;txRender();return;}
 if(t.closest&&t.closest('#lf')&&t.hasAttribute('data-lfchange')){lfToggle();return;}
 if(t.classList&&t.classList.contains('proof-in')){proofPick(t);return;}
 if(t.id==='lf-att'){addAttachments(t.files);t.value='';return;}
 if(t.id==='restore-file'){handleRestoreFile(t.files[0]);t.value='';return;}
});
document.addEventListener('submit',e=>{e.preventDefault();const f=e.target;
 if(f.id==='authf'){Session.submit();return;}if(f.id==='lockf'){Lock.forgotGo();return;}
 if(f.dataset.form==='name'){const v=f.querySelector('[name=name]').value.trim().slice(0,40);if(!v){toast('Enter your name','error');return;}commit(s=>{s.settings.userName=v;});if(window.MFCloud&&MFCloud.user())MFCloud.setName(v).catch(()=>{});render();toast('Name saved','success');return;}
 if(f.dataset.form==='cat'){const type=f.dataset.type,name=f.querySelector('input').value.trim();if(!name){toast('Enter a category name','error');return;}if(S.categories[type].some(c=>c.name.toLowerCase()===name.toLowerCase())){toast('That category already exists','error');return;}commit(s=>{s.categories[type].push({id:'c_'+U.uid('c').slice(-8),name:name.slice(0,40),custom:true});audit('create','category','',`Added ${type} category ${name}`);});render();toast('Category added','success');return;}
 /* Enter inside a sheet form presses its main button */
 const sh=f.closest('.sheet');if(sh){const b=sh.querySelector('.sheet-actions .btn.primary,.sheet-actions .btn.danger');if(b&&!b.disabled)b.click();}
});
document.addEventListener('keydown',e=>{
 if(!Session.uid)return;
 if(Lock.locked){if(!$('#lock .keypad'))return;if(/^\d$/.test(e.key))Lock.key(e.key);else if(e.key==='Backspace')Lock.key('del');else if(e.key==='Enter')Lock.key('ok');return;}
 if(e.key==='Escape'&&Viewer.close){Viewer.close();return;}if(e.key==='Escape'&&Sheet.stack.length)Sheet.close();
 if(e.key==='Enter'&&TX&&TX.el===Sheet.top()&&e.target.tagName==='INPUT'){e.preventDefault();if(TX.step===2)ACT['tx-review']();}
});
['pointerdown','keydown','scroll','touchstart'].forEach(ev=>window.addEventListener(ev,()=>{lastActivity=Date.now();},{passive:true}));
setInterval(()=>{const m=+S.settings.autoLockMin;if(Session.uid&&!Lock.locked&&S.settings.lockEnabled&&m>0&&Date.now()-lastActivity>Math.max(m,1)*60000)Lock.show();},10000);
let hiddenAt=0;document.addEventListener('visibilitychange',()=>{if(document.hidden){hiddenAt=Date.now();Markup.run();Alerts.flush();return;}if(!Session.uid)return;const held=Lock.hold>Date.now();Lock.hold=0;autoKick();if(Lock.locked&&Bio.on()&&!Bio._r&&Date.now()-hiddenAt>1500)Bio.unlock();const m=+S.settings.autoLockMin;if(!held&&!Lock.locked&&S.settings.lockEnabled&&m>0&&hiddenAt&&Date.now()-hiddenAt>m*60000)Lock.show();else if(!Lock.locked){VER++;if(!Sheet.stack.length)softRender();}if(Date.now()-hiddenAt>15000||Sync.st==='offline'||Sync.st==='error')Sync.now();else if(Sync.hasPending())Sync.run(Sync._gen);});
window.addEventListener('online',()=>{if(Session.uid)Sync.now();});
window.addEventListener('offline',()=>{if(Session.uid)Sync.set('offline');});
window.addEventListener('hashchange',()=>{NAV_DEPTH++;Sheet.closeAll();render();});
window.addEventListener('scroll',()=>{$('#topbar').classList.toggle('scrolled',window.scrollY>4);},{passive:true});
window.addEventListener('storage',e=>{if(!Session.uid||!e.newValue)return;if(e.key===STORAGE_KEY){try{S=migrate(JSON.parse(e.newValue));VER++;softRender();}catch(_){}}else if(Sync.meta&&e.key===Sync.metaKey()){try{const m=JSON.parse(e.newValue);Object.keys(m.recs).forEach(k=>{if(!Sync.meta.recs[k]||Sync.meta.recs[k][0]<m.recs[k][0])Sync.meta.recs[k]=m.recs[k];});Sync.meta.base=m.base;}catch(_){}}});
if(window.matchMedia){try{matchMedia('(prefers-color-scheme: dark)').addEventListener('change',applyTheme);}catch(e){}}
/* PIN keys answer on touch, not on release */
$('#lock').addEventListener('pointerdown',e=>{const k=e.target.closest('[data-k]');if(k&&Lock.locked){e.preventDefault();k.classList.add('dn');setTimeout(()=>k.classList.remove('dn'),130);Lock.key(k.dataset.k);}});
$('#lock').addEventListener('click',e=>{const k=e.target.closest('[data-k]');if(k&&e.detail===0&&Lock.locked)Lock.key(k.dataset.k);});
/* a picker opens another app for a moment; that is not leaving */
document.addEventListener('click',e=>{if(e.target.closest('input[type=file],label:has(input[type=file]),[data-act=backup-export],[data-act=rep-csv],[data-act=tx-csv],[data-act=tx-csv-all],[data-act=loan-print],[data-act=rep-print],[data-act=google],[data-v=s]'))Lock.hold=Date.now()+300000;},true);
/* a long list of loans: search by name, title or amount, and filter by side */
function pickLoan(title,ls,act){
 const has=d=>ls.some(l=>l.direction===d),both=has('lent')&&has('borrowed');let side='all';
 const row=l=>`<button class="li" data-act="menu-do" data-do="${act}" data-id="${esc(l.id)}" data-s="${esc((counterparty(l)+' '+l.title+' '+(l.providerName||'')+' '+Math.round(info(l).b.totalOwed/100)).toLowerCase())}" data-d="${l.direction}">${avatarFor(l)}<div class="li-main"><div class="li-t">${esc(counterparty(l))}</div><div class="li-s">${l.direction==='lent'?'I will get':'I have to pay'}${counterparty(l)!==l.title?', '+esc(l.title):''}</div></div><div class="li-r">${money(info(l).b.totalOwed)}</div></button>`;
 const el=Sheet.open(title,`<div class="pick-top"><label class="search">${I('search')}<input type="search" id="pk-q" placeholder="Search name or amount" autocomplete="off" aria-label="Search loans"></label>${both?`<div class="seg mini-seg pk-seg">${[['all','All'],['lent','I will get'],['borrowed','I have to pay']].map(([k,t])=>`<button type="button" class="${k==='all'?'on':''}" data-pk="${k}">${t}</button>`).join('')}</div>`:''}<small id="pk-n"></small></div><div class="list" id="pk-l">${ls.map(row).join('')}</div><div id="pk-e" class="hide">${miniEmpty('No loan matches. Try another name or amount.')}</div>`,{onMount:e=>e.querySelector('.sheet').classList.add('pick')});
 const q=el.querySelector('#pk-q'),run=()=>{const w=q.value.trim().toLowerCase().replace(/,/g,'').split(/\s+/).filter(Boolean);let n=0;el.querySelectorAll('#pk-l .li').forEach(b=>{const v=(side==='all'||b.dataset.d===side)&&w.every(x=>b.dataset.s.includes(x));b.classList.toggle('hide',!v);if(v)n++;});el.querySelector('#pk-e').classList.toggle('hide',!!n);el.querySelector('#pk-n').textContent=n+' of '+ls.length+' loan'+(ls.length===1?'':'s');};
 q.addEventListener('input',run);el.querySelectorAll('[data-pk]').forEach(b=>b.addEventListener('click',()=>{side=b.dataset.pk;el.querySelectorAll('[data-pk]').forEach(x=>x.classList.toggle('on',x===b));run();}));run();if(ls.length>6&&window.innerWidth>720)q.focus();
}
/* the Add button slides away while scrolling down and comes back on the way up */
(()=>{let last=scrollY,tick=0;addEventListener('scroll',()=>{if(tick)return;tick=requestAnimationFrame(()=>{tick=0;const y=scrollY,f=$('#fab');if(!f)return;if(y<60||y<last-6)f.classList.remove('fab-off');else if(y>last+6)f.classList.add('fab-off');last=y;});},{passive:true});addEventListener('hashchange',()=>{const f=$('#fab');if(f)f.classList.remove('fab-off');});})();
/* chart tooltips */
(()=>{const tip=document.createElement('div');tip.id='tip';tip.setAttribute('role','tooltip');document.body.appendChild(tip);
 const show=g=>{const p=g.dataset.tip.split('|');tip.innerHTML=`<b>${esc(p[0])}</b>${p.slice(1).map(x=>`<span>${esc(x)}</span>`).join('')}`;const r=g.getBoundingClientRect();tip.classList.add('on');const w=tip.offsetWidth;tip.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left+r.width/2-w/2))+'px';tip.style.top=Math.max(8,r.top-tip.offsetHeight+8)+'px';};
 ['pointerover','pointerdown','focusin'].forEach(ev=>document.addEventListener(ev,e=>{const g=e.target.closest&&e.target.closest('[data-tip]');if(g)show(g);else tip.classList.remove('on');}));
 window.addEventListener('scroll',()=>tip.classList.remove('on'),{passive:true});})();
/* Android hardware back button: returns true when the app handled it */
window.MFBack=()=>{if(Viewer.close){Viewer.close();return true;}if(!Session.uid){if($('#auth').innerHTML&&Session.mode!=='signin'){Session.show('signin');return true;}return false;}if(Lock.locked)return false;if(RV.close())return true;if(Sheet.stack.length){Sheet.close();return true;}if(route().view!=='overview'){goBack();return true;}return false;};
if(window.AndroidBridge&&AndroidBridge.printPage)window.print=()=>AndroidBridge.printPage();
/* start */
buildShell();try{S.settings.theme=localStorage.getItem('mf.theme')||'system';}catch(e){}applyTheme();
if('serviceWorker' in navigator&&!window.AndroidBridge&&location.protocol==='https:')navigator.serviceWorker.register('/sw.js').catch(()=>{});
Session.boot();
/* Read-only hook for automated tests */
window.MeharFinance={version:APP_VERSION,_state:()=>U.clone(S),_info:id=>{const l=getLoan(id);return l?U.clone(Object.assign({},info(l),{rows:[...info(l).rows]})):null;},_totals:()=>JSON.parse(JSON.stringify(totals(),(k,v)=>k==='due'?v.length:v)),_flows:(a,b)=>flows(a,b),_integrity:()=>integrityCheck()};
