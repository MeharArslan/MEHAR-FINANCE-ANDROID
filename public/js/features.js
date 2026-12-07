'use strict';
/* Money balance, payment proofs, contacts, typing helpers, fingerprint and Google sign-in */

/* ---------- My balance: how much money is with me now ----------
   Never stored as a running number. It is the amount the user confirmed (per place) plus and
   minus every entry recorded after that moment. Before it is confirmed, money lent out earlier is
   left out, because it was paid from savings this app never knew about. */
const ACCTS=[['cash','Cash','cash'],['bank','Bank','home'],['jazzcash','JazzCash','phonebox'],['easypaisa','Easypaisa','phonebox']];
const acctOf=m=>m==='JazzCash'?'jazzcash':m==='Easypaisa'?'easypaisa':['Bank transfer','Cheque','Card'].includes(m)?'bank':'cash';
function cashAmt(t,l){return t.type==='principal'&&l&&l.receivedPaisa>0?l.receivedPaisa:t.amountPaisa;}
let CASH_MEMO={v:-1};
function cashNow(){
 if(CASH_MEMO.v===VER&&CASH_MEMO.day===U.today())return CASH_MEMO.r;
 const c=S.cash||{},set=!!c.at;const r={set,total:0,acc:{},list:[]};ACCTS.forEach(([k])=>{r.acc[k]=set&&Number.isInteger(c[k])?c[k]:0;});
 for(const t of S.transactions){
  if(t.voided)continue;const l=t.loanId?getLoan(t.loanId):null;if(t.loanId&&!l)continue;
  if(t.type==='transfer'){if(set&&(!(t.createdAt>c.at)||t.date<c.day))continue;if(t.from in r.acc&&t.to in r.acc){r.acc[t.from]-=t.amountPaisa;r.acc[t.to]+=t.amountPaisa;}continue;}
  const f=cashFlow(t,l);if(!f)continue;
  if(set){if(!(t.createdAt>c.at)||t.date<c.day)continue;}
  else if(l&&l.direction==='lent'&&(t.type==='principal'||t.type==='advance'))continue;
  const a=f*cashAmt(t,l);r.acc[acctOf(t.method)]+=a;r.list.push([t,a]);}
 ACCTS.forEach(([k])=>{r.total+=r.acc[k];});r.list.sort((a,b)=>sortTx(a[0],b[0]));CASH_MEMO={v:VER,day:U.today(),r};return r;
}
function cashSeries(days){const c=cashNow();const by={};c.list.forEach(([t,a])=>{by[t.date]=(by[t.date]||0)+a;});let v=c.total;const out=[];for(let i=0;i<days;i++){const d=U.addDays(U.today(),-i);out.unshift({d,v});v-=by[d]||0;}return out;}
function cashMonths(n){const cur=U.today().slice(0,7)+'-01',m={};const out=[];for(let i=n-1;i>=0;i--){const k=U.addMonths(cur,-i).slice(0,7);out.push(m[k]={m:k,inn:0,out:0});}
 for(const t of S.transactions){if(t.voided)continue;const l=t.loanId?getLoan(t.loanId):null;if(t.loanId&&!l)continue;const f=cashFlow(t,l),x=m[t.date.slice(0,7)];if(!f||!x)continue;x[f>0?'inn':'out']+=cashAmt(t,l);}return out;}
function lineChart(pts,label){
 const hide=S.settings.hideBalances,W=560,H=210,l=hide?8:58,r=10,top=12,bot=26,ch=H-top-bot,cw=W-l-r;const vs=pts.map(p=>p.v);let hi=Math.max(...vs,0),lo=Math.min(...vs,0);if(hi===lo)hi=lo+10000;
 hi=hi>0?niceMax(hi/100)*100:0;lo=lo<0?-niceMax(-lo/100)*100:0;const X=i=>l+cw*i/(pts.length-1),Y=v=>top+ch*(hi-v)/(hi-lo);
 let g='';[hi,(hi+lo)/2,lo].forEach(v=>{g+=`<line x1="${l}" x2="${W-r}" y1="${Y(v)}" y2="${Y(v)}" class="gl"/>`;if(!hide)g+=`<text x="${l-8}" y="${Y(v)+4}" text-anchor="end" class="ax">${compact(v).replace('Rs ','')}</text>`;});
 let p=`M${X(0)},${Y(vs[0]).toFixed(1)}`;for(let i=1;i<pts.length;i++)p+=`H${X(i).toFixed(1)}V${Y(vs[i]).toFixed(1)}`;
 const step=cw/(pts.length-1);const hits=pts.map((q,i)=>`<rect class="ht" x="${(X(i)-step/2).toFixed(1)}" y="0" width="${step.toFixed(1)}" height="${H}" fill="transparent" data-tip="${esc(U.fmtDate(q.d)+'|'+(hide?'••••':fmtMoney(q.v)))}"/>`).join('');
 const last=pts.length-1;return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(label)}">${g}<path d="${p}V${Y(0)}H${X(0)}Z" class="area"/><path d="${p}" class="ln"/><circle cx="${X(last)}" cy="${Y(vs[last])}" r="5" class="pt"/><text x="${l}" y="${H-6}" class="ax">${U.fmtShort(pts[0].d)}</text><text x="${W-r}" y="${H-6}" text-anchor="end" class="ax">Today</text>${hits}</svg>`;
}
function vBalance(){
 const c=cashNow();const first=!c.set;
 return moreBack()+`<section class="hero bal"><div class="hero-top"><span>Money I have now</span><button class="icon-btn" data-act="privacy" aria-label="Hide or show balances">${I(S.settings.hideBalances?'eyeoff':'eye')}</button></div><div class="hero-amt">${money(c.total)}</div><p class="hero-sub">${first?'Counted from your entries. Set your real amount once to make it exact.':'Set on '+U.fmtDate(S.cash.day)+', updated with every entry since'}</p><button class="btn gold" data-act="cash-set">${I('edit','sm')}${first?'Set my balance':'Correct my balance'}</button><a class="btn ghosty" href="#/statement">${I('file','sm')}Statement</a></section>
 <div class="acct-grid">${ACCTS.map(([k,l,ic])=>`<div class="acct"><span class="li-ic br">${I(ic)}</span><small>${l}</small><b class="${c.acc[k]<0?'neg':''}">${money(c.acc[k])}</b></div>`).join('')}</div>
 ${c.total<0?`<div class="note warn">${I('info')}<div>The balance is below zero because some money you had is not recorded. Tap “${first?'Set my balance':'Correct my balance'}” and type what you really have.</div></div>`:''}
 <section class="card">${cardH('Last 30 days')}${lineChart(cashSeries(30),'Balance over the last 30 days')}</section>
 <section class="card">${cardH('What changed the balance')}${c.list.length?`<div class="list">${c.list.slice(0,40).map(([t])=>txRow(t)).join('')}</div>`:'<p class="quiet">Every payment you get or give will show here.</p>'}</section>`;
}
function openCashSet(){
 const c=cashNow();const el=Sheet.open('How much money do you have?',`<div id="cs-err"></div><p class="lead">Type what is with you right now. From here on, every entry adds to it or takes from it.</p><form id="csf" novalidate>${ACCTS.map(([k,l])=>lfAmt(k,l,c.acc[k]>0?U.amtStr(c.acc[k]):'')).join('')}</form><div class="preview"><span>Total</span><span class="num" id="cs-tot">${fmtMoney(0)}</span></div><div class="sheet-actions"><button class="btn secondary" data-act="sheet-close">Cancel</button><button class="btn primary" id="cs-go">Save balance</button></div>`);
 const read=()=>{const o={};let e='',t=0;ACCTS.forEach(([k,l])=>{const v=el.querySelector(`[name=${k}]`).value.trim();if(!v||/^0+(\.0+)?$/.test(v)){o[k]=0;return;}const a=U.parseAmount(v);if(!a.ok)e=l+': '+a.error;else{o[k]=a.value;t+=a.value;}});return{o,e,t};};
 const upd=()=>{el.querySelector('#cs-tot').textContent=fmtMoney(read().t);};el.querySelector('#csf').addEventListener('input',()=>setTimeout(upd));upd();
 el.querySelector('#cs-go').addEventListener('click',()=>{const r=read();if(r.e){el.querySelector('#cs-err').innerHTML=`<div class="errors">${esc(r.e)}</div>`;return;}
  if(commit(s=>{s.cash=Object.assign({at:new Date().toISOString(),day:U.today()},r.o);audit('balance','app','','Balance set to '+fmtMoney(r.t));})){Sheet.close(el);toast('Balance saved','success');render();}});
}
/* ---------- Activity log ---------- */
const LOG={n:60};
function logIcon(a){return {create:'plus',update:'edit',delete:'trash',restore:'refresh',settle:'flag',security:'shield',backup:'database',sync:'cloud',import:'upload',balance:'coins',adjust:'scale',verify:'check',setup:'home',archive:'archive'}[a]||'clock';}
function vLog(){
 const all=S.audit.slice().sort((a,b)=>a.ts<b.ts?1:-1);let last='',h='';
 all.slice(0,LOG.n).forEach(e=>{const dt=new Date(e.ts);const d=isNaN(dt)?'':U.fromDate(dt);if(d!==last){h+=`<div class="day-h">${d===U.today()?'Today':d===U.addDays(U.today(),-1)?'Yesterday':U.fmtDate(d)}</div>`;last=d;}
  h+=`<div class="li static"><div class="li-ic ${e.action==='delete'?'out':'br'}">${I(logIcon(e.action))}</div><div class="li-main"><div class="li-t wrap">${esc(e.summary||e.action)}</div><div class="li-s">${isNaN(dt)?'':dt.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})}</div></div><button class="icon-btn" data-act="log-del" data-id="${esc(e.id)}" aria-label="Delete this activity">${I('trash','sm')}</button></div>`;});
 return moreBack()+head('Activity log','Everything done in this account',all.length?`<button class="btn danger-ghost" data-act="log-clear">${I('trash','sm')}Clear all</button>`:'')+(all.length?`<div class="card flush">${h}</div>${all.length>LOG.n?`<button class="btn secondary block" data-act="log-more">Show older</button>`:''}<p class="hint">Deleting activity here does not change any loan, payment or balance.</p>`:`<div class="card">${emptyState('history','No activity','New changes will be listed here.','')}</div>`);
}
function logRemove(ids){const set=new Set(ids);Sync.forget([...set].map(i=>'a_'+i));return commit(s=>{s.audit=s.audit.filter(a=>!set.has(a.id));});}

/* ---------- Payment proofs ----------
   Pictures live in IndexedDB on the device and in users/{uid}/files in the cloud, never in the
   5 MB record store. An entry only holds the picture ids. */
const Files={db:null,wait:new Set(),
 open(){if(this.db)return this.db;this.db=new Promise((res,rej)=>{const r=indexedDB.open('mehar-files',1);r.onupgradeneeded=()=>r.result.createObjectStore('f');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});this.db.catch(()=>{this.db=null;});return this.db;},
 async tx(mode,fn){const d=await this.open();return new Promise((res,rej)=>{const t=d.transaction('f',mode);const q=fn(t.objectStore('f'));t.oncomplete=()=>res(q&&q.result);t.onerror=t.onabort=()=>rej(t.error);});},
 key:(uid,id)=>uid+'/'+id,
 put(uid,id,data,up){return this.tx('readwrite',s=>s.put({data,up:!!up},this.key(uid,id)));},
 local(uid,id){return this.tx('readonly',s=>s.get(this.key(uid,id)));},
 async start(uid){this.wait=new Set();try{const d=await this.open();await new Promise((res,rej)=>{const r=d.transaction('f').objectStore('f').openCursor(IDBKeyRange.bound(uid+'/',uid+'/￿'));r.onsuccess=()=>{const c=r.result;if(!c)return res();if(!c.value.up&&Session.uid===uid)this.wait.add(String(c.key).slice(uid.length+1));c.continue();};r.onerror=()=>rej(r.error);});}catch(e){console.warn('picture store unavailable');}},
 async flush(uid){for(const id of [...this.wait]){const f=await this.local(uid,id);if(f&&!f.up){await MFCloud.store.putFile(uid,id,f.data,Sync.dev);await this.put(uid,id,f.data,true);}if(Session.uid===uid)this.wait.delete(id);}},
 /* Save a picture the user picked */
 async add(file){const data=await shrinkImage(file);const id=U.uid('f');const uid=Session.uid;await this.put(uid,id,data,false);this.wait.add(id);return{id,name:(file.name||'Payment proof').slice(0,60)};},
 async get(id){const uid=Session.uid;let f=null;try{f=await this.local(uid,id);}catch(e){}if(f)return f.data;const d=await MFCloud.store.getFile(uid,id);if(d)try{await this.put(uid,id,d,true);}catch(e){}return d;},
 async clear(uid){try{await this.tx('readwrite',s=>s.delete(IDBKeyRange.bound(uid+'/',uid+'/￿')));}catch(e){}},
 ids:()=>S.transactions.flatMap(t=>(t.receipts||[]).map(r=>r.id)),
 async bundle(){const o={};for(const id of this.ids()){try{const d=await this.get(id);if(d)o[id]=d;}catch(e){}}return o;},
 async unbundle(o){if(!o||typeof o!=='object')return;for(const id of Object.keys(o)){if(!/^f_[a-z0-9]+$/.test(id)||!/^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/.test(o[id])||o[id].length>940000)continue;try{if(!await this.local(Session.uid,id)){await this.put(Session.uid,id,o[id],false);this.wait.add(id);}}catch(e){}}Sync.touch();}
};
function shrinkImage(file){return new Promise((res,rej)=>{const u=URL.createObjectURL(file);const im=new Image();im.onload=()=>{URL.revokeObjectURL(u);let max=1800,q=.85,out='';for(let i=0;i<7;i++){const k=Math.min(1,max/Math.max(im.width,im.height));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.width*k));c.height=Math.max(1,Math.round(im.height*k));const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);out=c.toDataURL('image/jpeg',q);if(out.length<700000)break;max*=.82;q-=.06;}out.length<900000?res(out):rej(new Error('This picture is too large'));};im.onerror=()=>{URL.revokeObjectURL(u);rej(new Error('This file is not a picture'));};im.src=u;});}
function proofField(list,ctx){return `<div class="field proof" data-ctx="${esc(ctx)}"><span>Payment proof (optional)</span><div class="thumbs">${proofThumbs(list,true)}</div><label class="btn secondary block proof-add">${I('camera')}Add slip or screenshot<input type="file" accept="image/*" class="sr proof-in" multiple></label></div>`;}
function proofThumbs(list,del){return (list||[]).map(r=>`<div class="thumb"><button type="button" class="th-b" data-act="proof-view" data-id="${esc(r.id)}" aria-label="View payment proof"><img data-file="${esc(r.id)}" alt=""></button>${del?`<button type="button" class="th-x" data-act="proof-del" data-id="${esc(r.id)}" aria-label="Remove picture">${I('x','sm')}</button>`:''}</div>`).join('');}
async function fillThumbs(root){for(const im of $$('img[data-file]',root||document)){if(im.src)continue;try{const d=await Files.get(im.dataset.file);if(d)im.src=d;else im.closest('.thumb').classList.add('miss');}catch(e){im.closest('.thumb').classList.add('miss');}}}
const proofList=ctx=>ctx==='tx'?(TX.receipts=TX.receipts||[]):(EDIT_PROOF.list);
let EDIT_PROOF={list:[]};
async function proofPick(inp){const box=inp.closest('.proof');const list=proofList(box.dataset.ctx);const files=Array.from(inp.files||[]);const b=box.querySelector('.proof-add');
 for(const f of files){if(list.length>=4){toast('Up to 4 pictures per entry','error');break;}b.classList.add('busy');try{list.push(await Files.add(f));}catch(e){toast(e.message||'Could not add the picture','error');}}
 b.classList.remove('busy');inp.value='';if(box.isConnected){box.querySelector('.thumbs').innerHTML=proofThumbs(list,true);fillThumbs(box);}}
async function openViewer(id,src){
 let d=src;if(!d){try{d=await Files.get(id);}catch(e){}}if(!d){toast(navigator.onLine===false?'Connect to the internet to see this picture':'This picture is still uploading from your other device','error');return;}
 const v=document.createElement('div');v.id='viewer';v.setAttribute('role','dialog');v.setAttribute('aria-label','Payment proof');v.innerHTML=`<div class="vw-bar"><button class="icon-btn" data-v="x" aria-label="Close">${I('x')}</button><span></span><button class="icon-btn" data-v="o" aria-label="Zoom out">−</button><button class="icon-btn" data-v="i" aria-label="Zoom in">+</button><button class="icon-btn" data-v="s" aria-label="Save picture">${I('download')}</button></div><img alt="Payment proof" draggable="false">`;
 const im=v.querySelector('img');im.src=d;document.body.appendChild(v);let z=1,x=0,y=0;const P=new Map();let dist=0,tap=0;
 const ap=()=>{z=Math.max(1,Math.min(6,z));if(z===1){x=0;y=0;}im.style.transform=`translate(${x}px,${y}px) scale(${z})`;};
 const close=()=>{v.remove();Viewer.close=null;};Viewer.close=close;
 v.addEventListener('click',e=>{const b=e.target.closest('[data-v]');if(!b)return;const k=b.dataset.v;if(k==='x')close();else if(k==='i'){z*=1.5;ap();}else if(k==='o'){z/=1.5;ap();}else{const[h,b64]=d.split(',');const bin=atob(b64);const a=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);download('payment-proof-'+U.today()+'.jpg',new Blob([a],{type:'image/jpeg'}),'image/jpeg');}});
 im.addEventListener('pointerdown',e=>{im.setPointerCapture(e.pointerId);P.set(e.pointerId,[e.clientX,e.clientY]);dist=0;const n=Date.now();if(P.size===1&&n-tap<300){z=z>1?1:2.5;ap();}tap=n;});
 im.addEventListener('pointermove',e=>{const o=P.get(e.pointerId);if(!o)return;if(P.size===1&&z>1){x+=e.clientX-o[0];y+=e.clientY-o[1];}P.set(e.pointerId,[e.clientX,e.clientY]);if(P.size===2){const[a,b]=[...P.values()];const n=Math.hypot(a[0]-b[0],a[1]-b[1]);if(dist)z*=n/dist;dist=n;}ap();});
 ['pointerup','pointercancel'].forEach(ev=>im.addEventListener(ev,e=>{P.delete(e.pointerId);dist=0;}));v.addEventListener('wheel',e=>{z*=e.deltaY<0?1.15:.87;ap();},{passive:true});
}
const Viewer={close:null};

/* ---------- Phone contacts ---------- */
const Contacts={_r:null,
 ok(){return !!(window.AndroidBridge&&AndroidBridge.pickContact)||!!(navigator.contacts&&navigator.contacts.select);},
 clean(n){n=String(n||'').replace(/[^\d+]/g,'');if(n.startsWith('+92'))n='0'+n.slice(3);else if(n.startsWith('0092'))n='0'+n.slice(4);else if(/^92\d{10}$/.test(n))n='0'+n.slice(2);return n.slice(0,20);},
 async pick(){
  if(window.AndroidBridge&&AndroidBridge.pickContact)return new Promise(r=>{this._r=r;AndroidBridge.pickContact();});
  const l=await navigator.contacts.select(['name','tel'],{multiple:false});const c=l&&l[0];return c?{name:(c.name||[])[0]||'',phone:(c.tel||[])[0]||''}:null;},
 async into(btn){let c=null;try{c=await this.pick();}catch(e){toast('Could not open contacts','error');return;}if(!c)return;const f=btn.closest('form');if(!f||!f.isConnected)return;
  const n=f.querySelector(btn.dataset.name),p=f.querySelector(btn.dataset.phone);if(n&&c.name)n.value=c.name.trim().slice(0,60);if(p&&c.phone)p.value=this.clean(c.phone);if(!c.phone)toast('This contact has no phone number','error');}
};
window.MFContact=j=>{const r=Contacts._r;Contacts._r=null;if(r)r(j||null);};
const contactBtn=(n,p)=>Contacts.ok()?`<button type="button" class="icon-btn c-btn" data-act="contact" data-name="${n}" data-phone="${p}" aria-label="Choose from phone contacts">${I('phone')}</button>`:'';

/* ---------- Fingerprint / face ---------- */
const Bio={_r:null,
 avail(){try{return !!(window.AndroidBridge&&AndroidBridge.biometricAvailable&&AndroidBridge.biometricAvailable());}catch(e){return false;}},
 ask(t){if(this._r)return Promise.resolve(false);return new Promise(r=>{this._r=r;try{AndroidBridge.biometricAsk(t);}catch(e){this._r=null;r(false);}});},
 on(){return !!(S.settings.bio&&this.avail());},
 async unlock(){if(!Lock.locked||!this.on())return;const ok=await this.ask('Unlock Mehar Finance');if(ok&&Lock.locked){localStorage.removeItem('mf.lockFails');Lock.unlock();}}
};
window.MFBio=ok=>{const r=Bio._r;Bio._r=null;if(r)r(!!ok);};

/* ---------- Google sign-in ---------- */
const hasPassword=()=>{const u=window.MFCloud&&MFCloud.user();return !u||!u.providerData||!u.providerData.length||u.providerData.some(p=>p.providerId==='password');};
const Google={
 async go(btn){if(Session.busy)return;Session.err('');
  if(window.AndroidBridge){if(!AndroidBridge.googleSignIn){Session.err('Install the latest app to use Google sign-in.');return;}AndroidBridge.googleSignIn();return;}
  Session.busy=true;btn.disabled=true;try{await MFCloud.googlePopup();}catch(e){if(!['auth/popup-closed-by-user','auth/cancelled-popup-request','auth/user-cancelled'].includes(e.code))Session.err(e.code==='auth/operation-not-allowed'?'Google sign-in is not switched on in Firebase yet.':e.code==='auth/popup-blocked'?'Allow pop-ups for this site, then try again.':authMsg(e));}
  Session.busy=false;if(btn.isConnected)btn.disabled=false;},
 async take(){try{if(!window.AndroidBridge||!AndroidBridge.takeGoogleToken||!window.MFCloud)return;const t=AndroidBridge.takeGoogleToken();if(!t||Session.uid)return;await MFCloud.googleToken(t);}catch(e){if($('#auth-msg'))Session.err(e.code==='auth/operation-not-allowed'?'Google sign-in is not switched on in Firebase yet.':authMsg(e));}}
};
window.MFGoogleReady=()=>Google.take();

/* ---------- Typing: 50,000 grouping and staying above the keyboard ---------- */
function groupAmount(v){let s=String(v||'').replace(/[^\d.]/g,'');const i=s.indexOf('.');let w=i<0?s:s.slice(0,i),f=i<0?null:s.slice(i+1).replace(/\./g,'').slice(0,2);w=w.replace(/^0+(?=\d)/,'').slice(0,11);return (w?NF.format(Number(w)):f!==null?'0':'')+(f!==null?'.'+f:'');}
document.addEventListener('input',e=>{const t=e.target;if(!t.matches||!t.matches('.amount-input input,input[data-cs="amount"]'))return;if(/^-/.test(t.value))return;
 const right=t.value.slice(t.selectionStart||0).replace(/[^\d.]/g,'').length;const n=groupAmount(t.value);if(n===t.value)return;t.value=n;let p=n.length,c=0;while(p>0&&c<right){p--;if(/[\d.]/.test(n[p]))c++;}if(n[p-1]===',')p--;try{t.setSelectionRange(p,p);}catch(_){}} ,true);
(()=>{const vv=window.visualViewport;let full=innerHeight,w=innerWidth;const isField=el=>el&&el.matches&&el.matches('input:not([type=checkbox]):not([type=radio]):not([type=file]),textarea,select');
 const reveal=()=>{const el=document.activeElement;if(!isField(el)||el.tagName==='SELECT')return;const box=el.closest('.field')||el;const r=box.getBoundingClientRect();const bar=el.closest('.sheet')&&el.closest('.sheet').querySelector('.sheet-actions');const bottom=(vv?vv.offsetTop+vv.height:innerHeight)-(bar?bar.offsetHeight:0)-12;const top=(vv?vv.offsetTop:0)+(el.closest('.sheet')?72:76);
  if(r.bottom<=bottom&&r.top>=top)return;const sc=el.closest('.sheet-body')||document.scrollingElement;const mid=top+(bottom-top-r.height)/2;sc.scrollBy({top:r.top-mid,behavior:'smooth'});};
 const size=()=>{if(innerWidth!==w){w=innerWidth;full=innerHeight;}const h=vv?vv.height:innerHeight;full=Math.max(full,innerHeight);const kb=isField(document.activeElement)&&full-h>140;document.body.classList.toggle('kb',kb);const st=document.documentElement.style;if(vv&&kb){st.setProperty('--vvh',h+'px');st.setProperty('--vvt',vv.offsetTop+'px');}else{st.removeProperty('--vvh');st.removeProperty('--vvt');}if(kb){requestAnimationFrame(reveal);setTimeout(reveal,180);}};
 if(vv){vv.addEventListener('resize',size);vv.addEventListener('scroll',()=>{if(document.body.classList.contains('kb'))document.documentElement.style.setProperty('--vvt',vv.offsetTop+'px');});}window.addEventListener('resize',size);
 document.addEventListener('focusin',e=>{if(isField(e.target)){setTimeout(size,60);setTimeout(reveal,380);}});document.addEventListener('focusout',()=>setTimeout(size,120));})();

/* ---------- Google profile picture ----------
   Shown from a small copy on the device, so it is there offline too. Without one, initials are shown. */
const Photo={data:'',key:()=>'mf.photo.'+Session.uid,
 url(){const u=window.MFCloud&&MFCloud.user();if(!u)return '';const g=(u.providerData||[]).find(p=>p.providerId==='google.com');const x=(g&&g.photoURL)||u.photoURL||'';return /^https:\/\/lh\d\.googleusercontent\.com\//.test(x)?x.replace(/=s\d+(-c)?$/,'=s256-c'):'';},
 load(){this.data='';const uid=Session.uid;let c=null;try{c=JSON.parse(localStorage.getItem(this.key())||'null');}catch(e){}if(c&&/^data:image\/jpeg;base64,/.test(c.data||''))this.data=c.data;
  const url=this.url();if(!url||(c&&c.url===url&&this.data))return;
  const im=new Image();im.crossOrigin='anonymous';im.referrerPolicy='no-referrer';im.onload=()=>{if(Session.uid!==uid)return;try{const k=document.createElement('canvas');k.width=k.height=256;k.getContext('2d').drawImage(im,0,0,256,256);this.data=k.toDataURL('image/jpeg',.88);localStorage.setItem(this.key(),JSON.stringify({url,data:this.data}));softRender();}catch(e){}};im.src=url;}
};
const meAv=(n,c)=>Photo.data?`<div class="av ${c||''} pic"><img src="${esc(Photo.data)}" alt=""></div>`:av(n,c);
