'use strict';
/* Session, sign-in screens and app lock */
const MARK=`<svg class="mark" viewBox="0 0 56 56" aria-hidden="true"><rect width="56" height="56" rx="14" fill="#1B2A7A"/><path d="M28,28L28.00,7.00L34.15,13.15z" fill="#FCE0A1"/><path d="M28,28L34.15,13.15L42.85,13.15z" fill="#EAA630"/><path d="M28,28L42.85,13.15L42.85,21.85z" fill="#F4BD58"/><path d="M28,28L42.85,21.85L49.00,28.00z" fill="#C8841C"/><path d="M28,28L49.00,28.00L42.85,34.15z" fill="#E09C2A"/><path d="M28,28L42.85,34.15L42.85,42.85z" fill="#B06C0E"/><path d="M28,28L42.85,42.85L34.15,42.85z" fill="#D38F23"/><path d="M28,28L34.15,42.85L28.00,49.00z" fill="#B16D0F"/><path d="M28,28L28.00,49.00L21.85,42.85z" fill="#E19D2B"/><path d="M28,28L21.85,42.85L13.15,42.85z" fill="#C9851D"/><path d="M28,28L13.15,42.85L13.15,34.15z" fill="#F5BF5C"/><path d="M28,28L13.15,34.15L7.00,28.00z" fill="#ECA831"/><path d="M28,28L7.00,28.00L13.15,21.85z" fill="#FDE2A4"/><path d="M28,28L13.15,21.85L13.15,13.15z" fill="#F5C262"/><path d="M28,28L13.15,13.15L21.85,13.15z" fill="#FFEBB8"/><path d="M28,28L21.85,13.15L28.00,7.00z" fill="#F5C160"/><path d="M15.4,28a12.6,12.6 0,1 1,25.2 0a12.6,12.6 0,1 1,-25.2 0z" fill="#FFE7AE"/><path d="M16.66,28a11.34,11.34 0,1 1,22.68 0a11.34,11.34 0,1 1,-22.68 0z" fill="#16215F"/><path d="M21.98,32.96V23.04L28.00,29.77L34.02,23.04V32.96" fill="none" stroke="#FFD978" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const AUTH_ERR={'auth/email-already-in-use':'This email already has an account. Sign in instead.','auth/invalid-email':'Enter a valid email address.','auth/weak-password':'Choose a stronger password.','auth/user-not-found':'Email or password is incorrect.','auth/wrong-password':'Email or password is incorrect.','auth/invalid-credential':'Email or password is incorrect.','auth/invalid-login-credentials':'Email or password is incorrect.','auth/user-disabled':'This account has been disabled.','auth/network-request-failed':'No internet connection. Connect and try again.','auth/too-many-requests':'Too many attempts. Wait a few minutes or reset your password.','auth/operation-not-allowed':'Email sign-in is switched off in Firebase. Turn on Email/Password under Authentication.','auth/configuration-not-found':'Email sign-in is not set up in Firebase. Turn on Email/Password under Authentication.','auth/requires-recent-login':'For safety, sign out and sign in again, then retry.','auth/unauthorized-domain':'This web address is not authorised in Firebase Authentication settings.'};
const authMsg=e=>AUTH_ERR[e&&e.code]||((e&&e.message)||'Something went wrong').replace(/^Firebase:\s*/,'').replace(/\s*\(auth\/.*\)\.?$/,'');
const Session={uid:null,email:'',mode:'signin',pendingName:'',busy:false,resolved:false,draftEmail:'',
 saved(){try{return JSON.parse(localStorage.getItem('mf.session')||'null');}catch(e){return null;}},
 boot(){
  Legacy.pickupAndroid();
  if(!window.MFCloud){const s=this.saved();if(s&&s.uid){this.open(s);}else{this.fatal('The app could not load completely','Check your internet connection, then reload.');}return;}
  MFCloud.onUser(u=>{this.resolved=true;if(u)this.open(u);else this.closed();});
  /* Slow or no network: the device already holds a signed-in session, so open its own records. */
  setTimeout(()=>{if(this.resolved||this.uid)return;const s=this.saved();if(s&&s.uid)this.open(s);},3000);
  setTimeout(()=>{if(!this.resolved&&!this.uid)this.show('signin');},9000);
 },
 open(u){
  this.email=u.email||this.email;if(this.uid===u.uid){if(!Photo.data)Photo.load();return;}
  if(this.uid)this.wipeMemory();
  this.uid=u.uid;try{BOOK=localStorage.getItem('mf.book.'+u.uid)||'';}catch(e){BOOK='';}STORAGE_KEY=LEGACY_KEY+'.u.'+u.uid+(BOOK?'.b.'+BOOK:'');S=Store.load();VER++;endSplash();if(localStorage.getItem('mf.pinreset')===u.uid){localStorage.removeItem('mf.pinreset');if(S.settings.lockEnabled){Object.assign(S.settings,{lockEnabled:false,pinHash:'',pinSalt:'',bio:false,autoLockMin:0});try{Store.save(S);}catch(e){}}}
  const nm=this.pendingName||u.displayName||'';this.pendingName='';if(nm&&!S.settings.userName){S.settings.userName=nm.slice(0,40);try{Store.save(S);}catch(e){}}
  try{localStorage.setItem('mf.session',JSON.stringify({uid:u.uid,email:this.email}));}catch(e){}
  this.busy=false;$('#auth').innerHTML='';document.body.classList.remove('is-auth','is-boot');document.body.classList.add('is-in');
  applyTheme();if(S.settings.lockEnabled&&S.settings.pinHash)Lock.show();
  Photo.load();const p=Sync.start(u.uid);if(!Lock.locked){render();afterOpen();Alerts.collect();}try{if(window.AndroidBridge&&AndroidBridge.setSecure)AndroidBridge.setSecure(!!S.settings.secure);}catch(e){}autoKick();
  p.then(()=>{if(this.uid===u.uid)this.offerLegacy();});
 },
 offerLegacy(){if(Lock.locked||!Sync.meta||!Sync.meta.loaded||Sheet.stack.length)return;if(sessionStorage.getItem('mf.legacyAsked')===this.uid)return;if(!Legacy.sources().length)return;sessionStorage.setItem('mf.legacyAsked',this.uid);openLegacy();},
 wipeMemory(){Alerts.clear();Photo.data='';Sync.stop();Sheet.closeAll();STORAGE_KEY=null;S=defaultState();VER++;LOAD_ERROR=null;TX=null;LFS=null;$('#view').innerHTML='';$('#print-root').innerHTML='';Lock.hide();LAST_ROUTE='';
  Object.assign(TF,{q:'',type:'all',dir:'all',person:'all',src:'all',from:'',to:'',page:1,showVoid:false,open:false});Object.assign(LL,{dir:'lent',src:'all',status:'active',q:''});PL.q='';},
 closed(){if(this.uid)this.wipeMemory();this.uid=null;this.email='';try{localStorage.removeItem('mf.session');}catch(e){}if(location.hash)history.replaceState(null,'',location.pathname);this.show('signin');},
 fatal(t,m){endSplash();document.body.classList.remove('is-boot');document.body.classList.add('is-auth');$('#auth').innerHTML=`<div class="auth-form"><div class="auth-box">${MARK}<h1>${esc(t)}</h1><p class="auth-sub">${esc(m)}</p><button class="btn primary block" data-act="reload">Reload</button></div></div>`;},
 show(mode,info){
  this.mode=mode;document.body.classList.remove('is-boot','is-in');document.body.classList.add('is-auth');
  const e=esc(this.draftEmail);
  const email=`<label class="field"><span>Email</span><input name="email" type="email" inputmode="email" autocomplete="${mode==='signup'?'email':'username'}" autocapitalize="none" spellcheck="false" value="${e}"><em class="ferr" data-for="email"></em></label>`;
  const pw=(n,l,ac)=>`<label class="field"><span>${l}</span><span class="pw"><input name="${n}" type="password" autocomplete="${ac}"><button type="button" class="icon-btn" data-act="pw-eye" aria-label="Show password">${I('eye')}</button></span><em class="ferr" data-for="${n}"></em></label>`;
  const T={signin:['Welcome back','Sign in to see your loans, payments and spending.',email+pw('password','Password','current-password')+`<div class="auth-row"><button type="button" class="link-btn" data-act="auth-mode" data-v="reset">Forgot password?</button></div>`,'Sign in',`New to Mehar Finance? <button type="button" class="link-btn" data-act="auth-mode" data-v="signup">Create an account</button>`],
   signup:['Create your account','Your records stay private to this account and follow you to every device.',`<label class="field"><span>Your name</span><input name="name" autocomplete="name" maxlength="40"><em class="ferr" data-for="name"></em></label>`+email+pw('password','Password','new-password')+`<div class="pw-meter" aria-live="polite"><i></i><i></i><i></i><small>At least 8 characters, with a letter and a number</small></div>`+pw('confirm','Confirm password','new-password'),'Create account',`Already registered? <button type="button" class="link-btn" data-act="auth-mode" data-v="signin">Sign in</button>`],
   reset:['Reset your password','Enter your account email and we’ll send a link to set a new password.',email,'Send reset link',`<button type="button" class="link-btn" data-act="auth-mode" data-v="signin">${I('chevL','sm')}Back to sign in</button>`]}[mode];
  $('#auth').innerHTML=`<div class="auth-art" aria-hidden="true"><div class="auth-art-in">${MARK}<p class="auth-line">What you gave.<br>What you took.<br>All of it, exact.</p></div></div>
  <div class="auth-form"><div class="auth-box"><div class="auth-brand">${MARK}<b>Mehar Finance</b></div><h1>${T[0]}</h1><p class="auth-sub">${T[1]}</p>
  <div id="auth-msg" role="alert">${info?`<div class="note pos">${I('check')}<div>${esc(info)}</div></div>`:''}</div>
  <form id="authf" novalidate>${T[2]}<button class="btn primary block lg" type="submit" id="auth-go">${T[3]}</button></form>${mode!=='reset'?`<div class="or"><span>or</span></div><button class="btn secondary block lg" type="button" data-act="google">Continue with Google</button>`:''}<p class="auth-alt">${T[4]}</p></div>
  <p class="auth-foot">${I('shield','sm')}Protected by Firebase Authentication</p></div>`;
  if(window.innerWidth>900){const f=$('#authf input');if(f)f.focus();}endSplash();Google.take();
 },
 err(m){$('#auth-msg').innerHTML=m?`<div class="note neg">${I('alert')}<div>${esc(m)}</div></div>`:'';},
 strength(v){let n=0;if(v.length>=8&&/[a-z]/i.test(v)&&/\d/.test(v))n=1;if(n&&(v.length>=11||/[^a-z0-9]/i.test(v)))n=2;if(n===2&&v.length>=12&&/[A-Z]/.test(v)&&/[a-z]/.test(v))n=3;return n;},
 async submit(){
  if(this.busy)return;const f=$('#authf');const d=Object.fromEntries(new FormData(f));const m=this.mode;const E={};
  const em=(d.email||'').trim();this.draftEmail=em;
  if(!em)E.email='Enter your email';else if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em))E.email='Enter a valid email address';
  if(m==='signin'&&!d.password)E.password='Enter your password';
  if(m==='signup'){if(!(d.name||'').trim())E.name='Enter your name';if(!this.strength(d.password||''))E.password='Use at least 8 characters, with a letter and a number';if(d.password!==d.confirm)E.confirm='Passwords do not match';}
  $$('.ferr',f).forEach(x=>{x.textContent=E[x.dataset.for]||'';x.closest('.field').classList.toggle('bad',!!E[x.dataset.for]);});this.err('');
  const k=Object.keys(E)[0];if(k){const i=f.querySelector(`[name=${k}]`);if(i)i.focus();return;}
  if(!window.MFCloud){this.err('The sign-in module did not load. Reload the app.');return;}
  const b=$('#auth-go'),lbl=b.textContent;this.busy=true;b.disabled=true;b.innerHTML='<span class="spin"></span>'+({signin:'Signing in',signup:'Creating account',reset:'Sending'}[m]);
  try{
   if(m==='signin')await MFCloud.signIn(em,d.password);
   else if(m==='signup'){this.pendingName=d.name.trim().slice(0,40);await MFCloud.signUp(this.pendingName,em,d.password);}
   else{try{await MFCloud.reset(em);}catch(e){if(e.code!=='auth/user-not-found')throw e;}this.busy=false;this.show('signin','If an account exists for '+em+', a reset link is on its way. Check your inbox and spam folder.');return;}
  }catch(e){this.pendingName='';this.err(authMsg(e));if(b.isConnected){b.disabled=false;b.textContent=lbl;}}
  this.busy=false;
 }
};
async function signOutFlow(){
 const pend=Sync.hasPending(),conf=Sync.conflictList().length;const uid=Session.uid;
 const el=Sheet.open('Sign out?',`<p class="lead">You’ll need your email and password to open your records again.</p>${pend||conf?`<div class="note warn">${I('cloudoff')}<div><b>Some changes are only on this device.</b> They stay saved here and upload the next time you sign in on this device.</div></div>`:`<label class="check"><input type="checkbox" id="so-clear" checked><span>Remove this device’s copy. Everything is already saved in your account.</span></label>`}<div class="sheet-actions"><button class="btn secondary" data-act="sheet-close">Stay signed in</button><button class="btn primary" id="so-go">Sign out</button></div>`);
 el.querySelector('#so-go').addEventListener('click',async e=>{e.target.disabled=true;const c=el.querySelector('#so-clear');const clear=c&&c.checked&&!Sync.hasPending();
  if(!window.MFCloud){toast('Reload the app to sign out','error');return;}
  try{await MFCloud.signOut();if(clear){['.u.'+uid,'.u.'+uid+'.preRestore'].forEach(k=>localStorage.removeItem(LEGACY_KEY+k));localStorage.removeItem('mf.photo.'+uid);Files.clear(uid);localStorage.removeItem('meharFinance.sync.'+uid);}if(Session.uid)Session.closed();}catch(x){e.target.disabled=false;toast(authMsg(x),'error');}});
}
function openLegacy(){
 const src=Legacy.sources();if(!src.length){toast('No earlier records on this device');return;}
 const lock=Legacy.locked();const n=src.reduce((a,s)=>({people:Math.max(a.people,s.n.people),loans:Math.max(a.loans,s.n.loans),transactions:Math.max(a.transactions,s.n.transactions)}),{people:0,loans:0,transactions:0});
 const el=Sheet.open('Records found on this device',`<p class="lead">This device has records saved before accounts were added. Add them to <b>${esc(Session.email)}</b>?</p><div class="review">${[['People',n.people],['Loans',n.loans],['Entries',n.transactions]].map(([k,v])=>`<div class="kv"><span>${k}</span><span>${v}</span></div>`).join('')}</div><div class="note">${I('shield')}<div>Nothing already in your account is removed, and the original copy stays on this device. Sample records are left out.</div></div>${lock?`<div id="lg-err"></div><label class="field"><span>App PIN used for these records</span><input id="lg-pin" type="password" inputmode="numeric" maxlength="8" autocomplete="off"></label>`:''}<div class="sheet-actions"><button class="btn secondary" data-act="sheet-close">Not now</button><button class="btn primary" id="lg-go">Add to my account</button></div>`);
 el.querySelector('#lg-go').addEventListener('click',async e=>{e.target.disabled=true;
  if(lock&&await Lock.hash(el.querySelector('#lg-pin').value,lock.st.settings.pinSalt)!==lock.st.settings.pinHash){el.querySelector('#lg-err').innerHTML='<div class="errors">That PIN is not correct</div>';e.target.disabled=false;return;}
  try{const c=Legacy.claim();Sheet.close(el);applyTheme();render();toast(`${c} record${c===1?'':'s'} added to your account`,'success');Sync.touch();}catch(x){e.target.disabled=false;toast('Could not add the records: '+(x.name==='QuotaExceededError'?'storage is full':x.message),'error');}});
}
/* ---------- App lock ---------- */
const Lock={locked:false,buf:'',busy:false,hold:0,
 available(){return !!(window.crypto&&crypto.subtle&&window.TextEncoder);},
 async hash(pin,salt){const enc=new TextEncoder();const key=await crypto.subtle.importKey('raw',enc.encode(pin),'PBKDF2',false,['deriveBits']);const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode(salt),iterations:150000,hash:'SHA-256'},key,256);return Array.from(new Uint8Array(bits),b=>b.toString(16).padStart(2,'0')).join('');},
 show(){this.locked=true;this.buf='';Sheet.closeAll();$('#view').innerHTML='';$('#app').setAttribute('aria-hidden','true');$('#lock').innerHTML='';$('#lock').classList.add('on');if((+localStorage.getItem('mf.lockFails')||0)>=10)this.forgot();else this.paint('');if(Bio.on())setTimeout(()=>{if(!document.hidden)Bio.unlock();},$('#splash')?Math.max(0,900-performance.now())+150:120);},
 hide(){this.locked=false;this.buf='';$('#lock').classList.remove('on','bye');$('#lock').innerHTML='';$('#app').removeAttribute('aria-hidden');},
 unlock(){const el=$('#lock');this.locked=false;this.buf='';$('#app').removeAttribute('aria-hidden');lastActivity=Date.now();render();el.classList.add('bye');setTimeout(()=>{el.classList.remove('bye');if(!this.locked){el.classList.remove('on');el.innerHTML='';}},190);afterOpen();Session.offerLegacy();Alerts.collect();},
 paint(msg){if(!this.available()){$('#lock').innerHTML=`<div class="lock-box">${MARK}<h2>Mehar Finance is locked</h2><p>This browser cannot check your PIN securely. Open the app from its https address.</p></div>`;return;}
  const wait=this.wait();const len=+localStorage.getItem('mf.pinLen')||0;
  if(!$('#lock .keypad')){const first=(S.settings.userName||'').trim().split(/\s+/)[0];const k=(n,c,t,l)=>`<button class="key ${c||''}" data-k="${n}" ${l?`aria-label="${l}"`:''}>${t||n}</button>`;
   $('#lock').innerHTML=`<div class="lock-box pin"><div class="lk-top"><span class="lk-mark">${MARK}</span><h2>${first?'Welcome, '+esc(first):'Mehar Finance'}</h2><div class="pin-msg" role="alert"></div><div class="pin-dots"></div></div><div class="keypad">${[1,2,3,4,5,6,7,8,9].map(n=>k(n)).join('')}${Bio.on()?k('bio','t bio',I('finger'),'Use fingerprint'):len?'<span></span>':k('ok','t',I('check'),'Unlock')}${k(0)}${k('del','t','<svg class="ic" viewBox="0 0 24 24"><path d="M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1zM17 9.500l-5 5M12 9.500l5 5"/></svg>','Delete')}</div>${Bio.on()&&!len?'<button class="lock-bio" data-k="ok">Unlock</button>':''}<button class="lock-forgot" data-act="lock-forgot">Forgot PIN?</button></div>`;}
  $('#lock .pin-dots').innerHTML=Array.from({length:Math.max(len||4,this.buf.length)},(_,i)=>`<i class="${i<this.buf.length?'f':''}"></i>`).join('');
  $('#lock .pin-msg').textContent=wait?`Too many attempts. Try again in ${wait} seconds`:msg||'Enter your PIN';$('#lock .pin-msg').classList.toggle('bad',!!(wait||msg));$('#lock .keypad').classList.toggle('off',!!wait);
  clearTimeout(this._w);if(wait)this._w=setTimeout(()=>{if(this.locked&&$('#lock .keypad'))this.paint('');},1000);},
 wait(){const u=+(localStorage.getItem('mf.lockUntil')||0);return u>Date.now()?Math.ceil((u-Date.now())/1000):0;},
 buzz(p){try{navigator.vibrate&&navigator.vibrate(p);}catch(e){}},
 key(k){if(!$('#lock .keypad')||this.busy||this.wait())return;if(k==='bio'){Bio.unlock();return;}if(k==='ok'){this.tryUnlock();return;}this.buzz(10);if(k==='del')this.buf=this.buf.slice(0,-1);else if(this.buf.length<8)this.buf+=k;this.paint('');if(this.buf.length>=4&&this.buf.length===(+localStorage.getItem('mf.pinLen')||0))this.tryUnlock();},
 async tryUnlock(){if(!this.available()||this.busy)return;if(this.buf.length<4){this.paint('PIN has at least 4 digits');return;}this.busy=true;$('#lock .pin-dots').classList.add('wait');let h='';try{h=await this.hash(this.buf,S.settings.pinSalt);}finally{this.busy=false;}
  if(!this.locked||!$('#lock .keypad'))return;$('#lock .pin-dots').classList.remove('wait');
  if(h===S.settings.pinHash){localStorage.removeItem('mf.lockFails');localStorage.removeItem('mf.lockUntil');try{localStorage.setItem('mf.pinLen',this.buf.length);}catch(e){}this.buzz(18);this.unlock();return;}
  const f=(+localStorage.getItem('mf.lockFails')||0)+1;localStorage.setItem('mf.lockFails',f);this.buf='';this.buzz([40,60,40]);
  /* ten wrong tries: the PIN alone is no longer enough */
  if(f>=10){this.forgot();return;}
  if(f>=5)localStorage.setItem('mf.lockUntil',Date.now()+30000*(f-4));const b=$('#lock .pin-dots');b.classList.remove('shake');void b.offsetWidth;b.classList.add('shake');this.paint(f>=3?`Wrong PIN. ${10-f} tries left`:'Wrong PIN. Try again');},
 forgot(){if(!hasPassword()){$('#lock').innerHTML=`<div class="lock-box">${MARK}<h2>Sign in again</h2><p>Sign out, then continue with Google as ${esc(Session.email)}. The PIN is removed and your records stay safe.</p><button class="btn primary block" data-act="lock-signout">Sign out</button><button class="lock-forgot" data-act="lock-back">Back to PIN</button></div>`;return;}$('#lock').innerHTML=`<div class="lock-box">${MARK}<h2>Unlock with your password</h2><p>Enter the password for ${esc(Session.email)}. The PIN is removed and you can set a new one.</p><form id="lockf" novalidate><input class="input" name="pw" type="password" autocomplete="current-password" aria-label="Account password" placeholder="Account password"><div class="pin-msg" role="alert" id="lock-err"></div><button class="btn primary block" type="submit">Unlock</button></form><button class="lock-forgot" data-act="lock-back">Back to PIN</button></div>`;const i=$('#lockf input');i.focus();},
 async forgotGo(){const f=$('#lockf');const pw=f.pw.value;const b=f.querySelector('button');if(!pw)return;b.disabled=true;
  try{await MFCloud.reauth(pw);localStorage.removeItem('mf.lockFails');localStorage.removeItem('mf.lockUntil');commit(s=>{s.settings.lockEnabled=false;s.settings.pinHash='';s.settings.pinSalt='';s.settings.autoLockMin=0;audit('security','app','','PIN removed using account password');});this.unlock();toast('PIN removed. Set a new one in Security.','success');}
  catch(e){b.disabled=false;$('#lock-err').textContent=e.code==='auth/wrong-password'||e.code==='auth/invalid-credential'?'Password is incorrect':authMsg(e);}}
};
async function setPin(change){
 return Sheet.open(change?'Change PIN':'Set a PIN',`<div id="pin-err"></div><form id="pinf" novalidate>${change?`<label class="field"><span>Current PIN</span><input name="cur" type="password" inputmode="numeric" maxlength="8" autocomplete="off"></label>`:''}<label class="field"><span>New PIN (4–8 digits)</span><input name="p1" type="password" inputmode="numeric" maxlength="8" autocomplete="off"></label><label class="field"><span>Confirm PIN</span><input name="p2" type="password" inputmode="numeric" maxlength="8" autocomplete="off"></label></form><p class="hint">The PIN works on this device only. If you forget it, unlock with your account password.</p><div class="sheet-actions"><button class="btn secondary" data-act="sheet-close">Cancel</button><button class="btn primary" data-act="pin-save" data-change="${change?1:0}">Save PIN</button></div>`);
}
async function savePin(el,change){
 const d=Object.fromEntries(new FormData(el.querySelector('#pinf')));const err=m=>{el.querySelector('#pin-err').innerHTML=`<div class="errors">${esc(m)}</div>`;};
 if(change&&await Lock.hash(d.cur||'',S.settings.pinSalt)!==S.settings.pinHash)return err('Current PIN is incorrect');
 if(!/^\d{4,8}$/.test(d.p1||''))return err('PIN must be 4 to 8 digits');if(d.p1!==d.p2)return err('PINs do not match');
 const salt=U.uid('s');const h=await Lock.hash(d.p1,salt);
 if(commit(s=>{s.settings.pinHash=h;s.settings.pinSalt=salt;s.settings.lockEnabled=true;if(!+s.settings.autoLockMin)s.settings.autoLockMin=1;audit('security','app','',change?'PIN changed':'App lock enabled');})){try{localStorage.setItem('mf.pinLen',d.p1.length);}catch(e){}Sheet.close(el);toast('App lock is on','success');render();}
}
function pinOff(){return Sheet.open('Turn off app lock',`<div id="pin-err"></div><form id="pinf" novalidate><label class="field"><span>Current PIN</span><input name="cur" type="password" inputmode="numeric" maxlength="8" autocomplete="off"></label></form><div class="sheet-actions"><button class="btn secondary" data-act="sheet-close">Cancel</button><button class="btn danger" data-act="pin-off-do">Turn off</button></div>`);}
function openPassword(){
 if(!hasPassword()){confirmBox({title:'Set a password',body:'You sign in with Google. We can email <b>'+esc(Session.email)+'</b> a link to also set a password.',ok:'Send link'}).then(async r=>{if(!r)return;try{await MFCloud.reset(Session.email);toast('Link sent. Check your email.','success');}catch(e){toast(authMsg(e),'error');}});return;}
 const el=Sheet.open('Change password',`<div id="cp-err"></div><form id="cpf" novalidate><label class="field"><span>Current password</span><input name="cur" type="password" autocomplete="current-password"></label><label class="field"><span>New password</span><input name="p1" type="password" autocomplete="new-password"><small>At least 8 characters, with a letter and a number</small></label><label class="field"><span>Confirm new password</span><input name="p2" type="password" autocomplete="new-password"></label></form><div class="sheet-actions"><button class="btn secondary" data-act="sheet-close">Cancel</button><button class="btn primary" id="cp-go">Change password</button></div>`);
 el.querySelector('#cp-go').addEventListener('click',async e=>{const d=Object.fromEntries(new FormData(el.querySelector('#cpf')));const er=m=>{el.querySelector('#cp-err').innerHTML=`<div class="errors">${esc(m)}</div>`;};
  if(!d.cur)return er('Enter your current password');if(!Session.strength(d.p1||''))return er('New password needs at least 8 characters, with a letter and a number');if(d.p1!==d.p2)return er('New passwords do not match');
  e.target.disabled=true;try{await MFCloud.reauth(d.cur);await MFCloud.setPassword(d.p1);Sheet.close(el);toast('Password changed','success');}catch(x){e.target.disabled=false;er(x.code==='auth/invalid-credential'||x.code==='auth/wrong-password'?'Current password is incorrect':authMsg(x));}});
}
/* The opening screen stays long enough to be seen, then fades. */
function endSplash(){const s=$('#splash');if(!s||s.dataset.end)return;s.dataset.end='1';setTimeout(()=>{s.classList.add('out');setTimeout(()=>s.remove(),500);},Math.max(0,(Lock.locked||S.settings.lockEnabled?900:1400)-performance.now()));}
let lastActivity=Date.now();
function afterOpen(){
 try{if(S.settings.notify&&!window.AndroidBridge&&'Notification' in window&&Notification.permission==='granted'&&S.settings.lastNotified!==U.today()){const items=activeReminders().filter(i=>i.kind==='overdue'||(i.kind==='due'&&i.days===0));if(items.length){new Notification('Mehar Finance',{body:`${items.length} payment${items.length===1?'':'s'} need attention today`});commit(s=>{s.settings.lastNotified=U.today();});}}}catch(e){}
}
