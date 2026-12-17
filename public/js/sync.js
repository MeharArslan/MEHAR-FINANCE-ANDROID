'use strict';
/* MEHAR FINANCE — sync engine.
   Records are saved on this device first. Changes are found by comparing each record with
   the copy last confirmed by the cloud, then sent in revision-checked transactions.
   Edits to different records merge on their own; if the SAME record was changed in two
   places, nothing is overwritten — it is listed as a conflict for the user to decide. */
const KINDS={p:'people',l:'loans',t:'transactions',r:'reminders',a:'audit'};
const SYNCED_SETTINGS=['userName','trackExpenses','reminderDays','backupDays','reviewDays','budgets','goals','bigGuard','dailyNudge','books','bills','catRules','recur','payAcc','payShow','payTitles','smsIgnore'];
const Sync={
 uid:null,meta:null,st:'idle',err:'',last:0,_t:null,_retry:null,_since:0,_busy:false,_again:false,_unsub:null,_gen:0,firstLoad:false,
 dev:(()=>{try{let d=localStorage.getItem('meharFinance.deviceId');if(!d){d=U.uid('dev');localStorage.setItem('meharFinance.deviceId',d);}return d;}catch(e){return 'dev';}})(),
 hash(s){let a=0xdeadbeef,b=0x41c6ce57;for(let i=0,c;i<s.length;i++){c=s.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677);}a=Math.imul(a^a>>>16,2246822507)^Math.imul(b^b>>>13,3266489909);b=Math.imul(b^b>>>16,2246822507)^Math.imul(a^a>>>13,3266489909);return (4294967296*(2097151&b)+(a>>>0)).toString(36);},
 metaKey(){return 'meharFinance.sync.'+(this.path||this.uid);},
 loadMeta(){let m=null;try{m=JSON.parse(localStorage.getItem(this.metaKey())||'null');}catch(e){}
  this.meta=Object.assign({cursor:0,last:0,recs:{},base:{},conflicts:{},gone:{},legacyCloud:false,loaded:false},m||{});this.last=this.meta.last||0;},
 saveMeta(){try{localStorage.setItem(this.metaKey(),JSON.stringify(this.meta));}catch(e){console.warn('sync state not saved',e.name);}},
 singles(st){const s={};SYNCED_SETTINGS.forEach(k=>{s[k]=st.settings[k];});return{'s_settings':s,'s_categories':st.categories,'s_reminderState':st.reminderState,'s_cash':st.cash||{},'s_collect':st.collect||{},'s_bc':st.bc||{}};},
 /* key -> JSON for every record in a state */
 flat(st){const m=new Map();for(const k in KINDS)for(const x of st[KINDS[k]])if(x&&x.id)m.set(k+'_'+x.id,x);const s=this.singles(st);for(const k in s)m.set(k,s[k]);return m;},
 hashOf(key,obj){return key[0]==='a'?'1':this.hash(JSON.stringify(obj));},
 start(uid){
  this.stop();this.uid=uid;this.path=uid+(BOOK?'/books/'+BOOK:'');this.loadMeta();const g=++this._gen;this.firstLoad=!this.meta.loaded;this.set(navigator.onLine===false?'offline':'syncing');
  Files.start(uid).then(()=>{if(g===this._gen&&Files.wait.size)this.touch();});
  return this.run(g);
 },
 stop(){this._gen++;clearTimeout(this._t);clearTimeout(this._retry);if(this._unsub){try{this._unsub();}catch(e){}this._unsub=null;}this.uid=null;this.meta=null;this._busy=false;this._again=false;this._since=0;this.st='idle';},
 set(st,err){this.st=st;this.err=err||'';paintSync();},
 /* Uploads shortly after the last edit, and never later than 4 seconds after the first one. */
 touch(){if(!this.uid)return;autoKick();if(this.st==='synced')this.st='pending';paintSync();const n=Date.now();if(!this._since)this._since=n;clearTimeout(this._t);this._t=setTimeout(()=>{this._since=0;this.run(this._gen);},Math.max(0,Math.min(800,this._since+4000-n)));},
 dirty(){
  const out=[];if(!this.meta)return out;const f=this.flat(S),R=this.meta.recs,C=this.meta.conflicts;
  for(const[key,obj]of f){if(C[key])continue;const r=R[key];const h=this.hashOf(key,obj);
   if(key[0]==='a'&&r)continue;
   if(!r||r[2]||r[1]!==h)out.push({key,kind:key[0],rid:key.slice(2),base:r?r[0]:0,del:false,obj});}
  for(const key in R){if((key[0]==='a'&&!this.meta.gone[key])||R[key][2]||f.has(key)||C[key])continue;out.push({key,kind:key[0],rid:key.slice(2),base:R[key][0],del:true,obj:null});}
  const ord={p:0,l:1,t:2,r:3,s:4,a:5};return out.sort((a,b)=>ord[a.kind]-ord[b.kind]);
 },
 pendingCount(){try{return this.dirty().filter(d=>d.kind!=='a'&&d.kind!=='s').length;}catch(e){return 0;}},
 hasPending(){return this.dirty().length>0||Files.wait.size>0;},
 /* Remove activity-log lines from every device. */
 forget(keys){if(!this.meta)return;keys.forEach(k=>{this.meta.gone[k]=1;});this.saveMeta();},
 conflictList(){return this.meta?Object.keys(this.meta.conflicts):[];},
 now(){if(!this.uid)return Promise.resolve();clearTimeout(this._t);this._since=0;if(this._unsub){try{this._unsub();}catch(e){}this._unsub=null;}return this.run(this._gen);},
 /* One sync pass: pull, adopt old snapshot once, push until nothing is left. */
 async run(g){
  if(g!==this._gen||!this.uid)return;
  if(this._busy){this._again=true;return this._p;}
  if(!window.MFCloud){this.set('error','The cloud module did not load. Reopen the app to try again.');return;}
  this._busy=true;clearTimeout(this._retry);this.set('syncing');
  this._p=this._pass(g);try{await this._p;}finally{if(g===this._gen){this._busy=false;if(this._again){this._again=false;this._t=setTimeout(()=>this.run(g),200);}}}
 },
 async _pass(g){
  const api=MFCloud.store,uid=this.path||this.uid,owner=this.uid;
  try{
   if(!this._unsub){
    const rows=await api.fetchSince(uid,this.meta.cursor-600000);if(g!==this._gen)return;
    this.apply(rows);
    if(!this.meta.legacyCloud&&!BOOK){const raw=await api.legacy(uid);if(g!==this._gen)return;
     if(raw){try{this.adopt(migrate(JSON.parse(raw)),false);}catch(e){console.error(e);}}
     this.meta.legacyCloud=true;}
    this.meta.loaded=true;if(this.firstLoad){this.firstLoad=false;softRender();}autoKick();
    this.saveMeta();
   }
   let stuck=0;for(let guard=0;guard<200;guard++){
    const d=this.dirty();if(!d.length)break;
    const batch=[];let size=0;
    for(const x of d){if(batch.length>=120)break;const data=x.del?'':JSON.stringify(x.obj);
     if(data.length>900000){throw Object.assign(new Error('One loan has attachments too large for the cloud. Remove an image from it and sync again.'),{code:'too-large'});}
     if(size&&size+data.length>2500000)break;size+=data.length;batch.push({key:x.key,kind:x.kind,rid:x.rid,base:x.base,del:x.del,data,h:x.del?'':this.hashOf(x.key,x.obj)});}
    const res=await api.push(uid,batch.map(({h,...o})=>o),this.dev);if(g!==this._gen)return;
    const by=new Map(batch.map(b=>[b.key,b]));
    res.saved.forEach(s=>{const b=by.get(s.key);this.meta.recs[s.key]=b.del?[s.rev,'',1]:[s.rev,b.h];if(b.del)delete this.meta.gone[s.key];if(b.kind==='s')this.meta.base[s.key]=JSON.parse(b.data);});
    if(res.clashes.length)this.apply(res.clashes,true);
    this.saveMeta();if(!res.saved.length&&++stuck>3)break;
   }
   await Files.flush(owner);if(g!==this._gen)return;
   if(!this._unsub)this._unsub=api.listen(uid,this.meta.cursor-600000,(rows,cached)=>{if(g!==this._gen)return;if(rows.length)this.apply(rows);if(!cached&&!this._busy){if(this.hasPending()){if(!this._since)this.touch();}else this.done();}},e=>{if(g!==this._gen)return;this._unsub=null;this.fail(e,g);});
   this.done();
  }catch(e){if(g===this._gen)this.fail(e,g);}
 },
 done(){this.last=this.meta.last=Date.now();this.saveMeta();this.set(this.conflictList().length?'conflict':'synced');},
 fail(e,g){
  const code=String(e&&e.code||'').replace('firestore/','');
    if(code==='permission-denied')this.set('error','The cloud refused access. The Firestore rules for this version still need to be deployed.');
  else if(code==='not-found'||code==='failed-precondition')this.set('error','The cloud database is not ready: '+(e.message||code));
  else if(code==='too-large')this.set('error',e.message);
  else if(code==='resource-exhausted')this.set('error','Today’s free cloud limit is used up. Records stay safe here and sync later.');
  else if(code==='unavailable'||code==='deadline-exceeded'||navigator.onLine===false||e instanceof TypeError)this.set('offline');
  else {console.error(e);this.set('error',e.message||'Sync failed');}
  if(this.firstLoad)softRender();
  clearTimeout(this._retry);this._retry=setTimeout(()=>this.run(g),code==='permission-denied'?120000:20000);
 },
 parse(c){if(c.del)return null;try{const o=JSON.parse(c.data);if(!o||typeof o!=='object')return undefined;if(c.kind!=='s'&&o.id!==c.rid)return undefined;
   if(c.kind==='t'&&(!ALL_TX.includes(o.type)||!Number.isInteger(o.amountPaisa)||o.amountPaisa<0||!U.validDate(o.date)))return undefined;
   if(c.kind==='l'&&(!['borrowed','lent'].includes(o.direction)||!SOURCES[o.sourceType]))return undefined;
   return o;}catch(e){return undefined;}},
 /* Merge cloud rows into this device. */
 apply(rows,clash){
  const M=this.meta;const f=this.flat(S);let changed=false;const puts=[];
  for(const c of rows){
   if(c.at>M.cursor)M.cursor=c.at;
   if(!KINDS[c.kind]&&!['s_settings','s_categories','s_reminderState','s_cash','s_collect','s_bc'].includes(c.key))continue;
   const rec=M.recs[c.key];if(rec&&rec[0]>=c.rev&&!(clash&&c.rev===0))continue;
   if(M.conflicts[c.key]&&M.conflicts[c.key].rev>=c.rev)continue;
   const obj=this.parse(c);if(obj===undefined){console.warn('Skipped an unreadable cloud record',c.key);continue;}
   const local=f.get(c.key);const lh=local?this.hashOf(c.key,local):'';const rh=c.del?'':this.hashOf(c.key,obj);
   const mark=()=>{M.recs[c.key]=c.del?[c.rev,'',1]:[c.rev,rh];delete M.conflicts[c.key];if(c.kind==='s'&&!c.del)M.base[c.key]=obj;};
   if(c.kind==='a'){if(c.del&&local){puts.push([c.key,null]);changed=true;}if(!local&&!c.del&&!M.gone[c.key]){puts.push([c.key,obj]);changed=true;}mark();continue;}
   if((local&&!c.del&&lh===rh)||(!local&&c.del)){mark();continue;}
   const isDirty=local?(!rec||!!rec[2]||rec[1]!==lh):!!(rec&&!rec[2]);
   if(c.kind==='s'){if(c.del)continue;const base=M.base[c.key]||this.singles(defaultState())[c.key];const merged=isDirty?this.merge3(c.key,base,local,obj):obj;mark();puts.push([c.key,merged]);changed=true;continue;}
   if(!isDirty||(c.kind==='t'&&c.rid.startsWith('tx_mk_')&&local&&!(local.edits&&local.edits.length)&&!(local.voided&&local.voidReason!=='auto'))){mark();puts.push([c.key,c.del?null:obj]);changed=true;continue;}
   M.conflicts[c.key]={rev:c.rev,del:c.del,data:c.data,kind:c.kind,seen:new Date().toISOString()};
  }
  if(puts.length)this.write(puts);
  this.saveMeta();if(changed){autoKick();softRender();}
 },
 write(puts){
  const idx={};
  for(const[key,obj]of puts){
   if(key==='s_settings'){SYNCED_SETTINGS.forEach(k=>{if(obj[k]!==undefined)S.settings[k]=obj[k];});continue;}
   if(key==='s_categories'){if(Array.isArray(obj.expense)&&Array.isArray(obj.income))S.categories=obj;continue;}
   if(key==='s_reminderState'){S.reminderState=obj;continue;}
   if(key==='s_cash'){S.cash=obj;continue;}if(key==='s_bc'){if(obj&&typeof obj==='object'&&!Array.isArray(obj))S.bc=obj;continue;}if(key==='s_collect'){if(obj&&typeof obj==='object'&&!Array.isArray(obj))S.collect=obj;continue;}
   const list=KINDS[key[0]],id=key.slice(2);const ix=idx[list]||(idx[list]=new Map(S[list].map((x,i)=>[x.id,i])));
   const i=ix.get(id);
   if(obj===null){if(i!==undefined)S[list][i]=null;ix.delete(id);}
   else if(i!==undefined)S[list][i]=obj;else{ix.set(id,S[list].length);S[list].push(obj);}
  }
  for(const l of Object.values(KINDS))if(idx[l])S[l]=S[l].filter(Boolean);
  if(idx.audit){S.audit.sort((a,b)=>a.ts<b.ts?-1:1);if(S.audit.length>3000)S.audit.splice(0,S.audit.length-3000);}
  VER++;Store.save(S);
 },
 merge3(key,base,local,remote){
  base=base||{};const J=JSON.stringify;
  if(key==='s_cash')return (local.at||'')>(remote.at||'')?local:remote;
  if(key==='s_categories'){const out={};['expense','income'].forEach(t=>{const B=new Map((base[t]||[]).map(c=>[c.id,c])),L=new Map(local[t].map(c=>[c.id,c]));const R=new Map((remote[t]||[]).map(c=>[c.id,c]));
    out[t]=[];R.forEach((c,id)=>{if(L.has(id))out[t].push(B.has(id)&&J(B.get(id))===J(L.get(id))?c:L.get(id));else if(!B.has(id))out[t].push(c);});L.forEach((c,id)=>{if(!R.has(id)&&!B.has(id))out[t].push(c);});});return out;}
  const out={};new Set([...Object.keys(remote),...Object.keys(local)]).forEach(k=>{const v=J(local[k])===J(base[k])?remote[k]:local[k];if(v!==undefined)out[k]=v;});return out;
 },
 resolve(key,side){
  const c=this.meta&&this.meta.conflicts[key];if(!c)return;
  const obj=c.del?null:JSON.parse(c.data);const rh=c.del?'':this.hashOf(key,obj);
  this.meta.recs[key]=c.del?[c.rev,'',1]:[c.rev,rh];delete this.meta.conflicts[key];
  if(side==='cloud')this.write([[key,obj]]);
  this.saveMeta();audit('sync','app',key.slice(2),'Sync conflict resolved: kept '+(side==='cloud'?'the cloud version':'this device’s version'));Store.save(S);VER++;
  if(!this.conflictList().length&&this.st==='conflict')this.st='pending';this.touch();render();
 },
 /* Latest moment a record is known to have changed (used only while importing older data). */
 stamp(st){const m=new Map();(st.audit||[]).forEach(a=>{if(a.entityId&&(!m.has(a.entityId)||m.get(a.entityId)<a.ts))m.set(a.entityId,a.ts);});
  return x=>{let s=m.get(x.id)||'';[x.createdAt,x.updatedAt,x.voidedAt,x.deletedAt,x.doneAt].concat((x.edits||[]).map(e=>e.at),(x.providerChecks||[]).map(p=>p.ts)).forEach(v=>{if(v&&v>s)s=v;});return s;};},
 /* Bring records from an earlier version into this account. Adds what is missing; replaces a record
    only when the incoming copy is provably newer; never touches something deleted from the account. */
 adopt(st,isDevice){
  const R=this.meta.recs,f=this.flat(S),sa=this.stamp(st),sb=this.stamp(S);const puts=[];let added=0;
  for(const k in KINDS)for(const x of st[KINDS[k]]){if(!x||!x.id)continue;const key=k+'_'+x.id;const loc=f.get(key);
   if(!loc){if(R[key]&&R[key][2])continue;puts.push([key,x]);if(k!=='a')added++;}
   else if(k!=='a'&&JSON.stringify(loc)!==JSON.stringify(x)&&sa(x)>sb(loc)){puts.push([key,x]);added++;}}
  if(puts.length)this.write(puts);
  const def=defaultSettings();SYNCED_SETTINGS.forEach(k=>{if(S.settings[k]===def[k]&&st.settings[k]!==def[k]&&st.settings[k]!==undefined)S.settings[k]=st.settings[k];});
  if(isDevice){['theme','hideBalances','autoLockMin','lockEnabled','pinHash','pinSalt','lastBackup'].forEach(k=>{if(st.settings[k])S.settings[k]=st.settings[k];});}
  S.categories=this.merge3('s_categories',{expense:[],income:[]},st.categories,S.categories);
  S.reminderState=Object.assign({},st.reminderState,S.reminderState);
  if(added)audit('import','app','',`Imported ${added} record${added===1?'':'s'} from the earlier version`);
  VER++;Store.save(S);return added;
 }
};
/* Records saved on this device before accounts existed. */
const Legacy={
 keys:[LEGACY_KEY,LEGACY_KEY+'.android'],
 pickupAndroid(){try{if(window.AndroidBridge&&AndroidBridge.getLegacyState){const raw=AndroidBridge.getLegacyState();if(raw&&!localStorage.getItem(LEGACY_KEY+'.android.seen')){if(localStorage.getItem(LEGACY_KEY)!==raw)localStorage.setItem(LEGACY_KEY+'.android',raw);localStorage.setItem(LEGACY_KEY+'.android.seen','1');}}}catch(e){}},
 sources(){const out=[];this.keys.forEach(k=>{try{const raw=localStorage.getItem(k);if(!raw)return;const st=migrate(JSON.parse(raw));const n={people:st.people.filter(x=>!x.deleted).length,loans:st.loans.filter(x=>!x.deleted).length,transactions:st.transactions.filter(x=>!x.voided).length};if(st.people.length||st.loans.length||st.transactions.length||st.reminders.length)out.push({key:k,st,n});}catch(e){}});return out;},
 locked(){return this.sources().find(s=>s.st.settings.lockEnabled&&s.st.settings.pinHash)||null;},
 claim(){let n=0;this.sources().forEach(s=>{n+=Sync.adopt(s.st,true);
   /* The original copy is renamed, never deleted. */
   const raw=localStorage.getItem(s.key);try{localStorage.setItem(s.key+'.imported',raw);}catch(e){try{localStorage.removeItem(s.key);localStorage.setItem(s.key+'.imported',raw);}catch(_){localStorage.setItem(s.key,raw);return;}}
   localStorage.removeItem(s.key);});return n;}
};
