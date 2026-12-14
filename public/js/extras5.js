'use strict';
/* 2.9.2: the bank message kept with each entry, deleted books in the recycle bin,
   and a two-way chat on shared hisaab links (text, pictures, voice) that survives stopping the link. */

/* ---------------- The bank message behind an entry ---------------- */
function smsBlock(t){const L=(t.sms||[]).filter(x=>x&&x.t);if(!L.length)return '';
 return `<div class="sms-box"><div class="sms-h">${I('msg','sm')}<span>${L.length>1?'Bank messages':'Bank message'}</span></div>${L.map(x=>`<div class="sms-one"><div class="sms-meta">${x.v==='app'?'App alert':'SMS'}${x.f?' from '+esc(x.f):''}${x.a?' · '+esc(U.fmtDT(x.a)):''}</div><div class="sms-t">${esc(x.t)}</div></div>`).join('')}</div>`;}

/* ---------------- Deleted books live in the recycle bin ---------------- */
const booksGone=()=>BOOK?[]:(S.settings.books||[]).filter(b=>b.deleted&&!b.purged&&b.deletedAt&&binAge(b.deletedAt)<BIN_DAYS);
const _vBin0=vBin;
vBin=function(){const html=_vBin0(),B=booksGone();if(!B.length)return html;
 const rows=B.map(b=>{const n=BIN_DAYS-binAge(b.deletedAt);return `<div class="li static bin-row"><div class="li-ic br">${I('book')}</div><div class="li-main"><div class="li-t">${esc(b.name)}</div><div class="li-s">Book, deleted ${esc(U.fmtShort(b.deletedAt.slice(0,10)))}. ${n<=1?'Goes today':n+' days left'}</div></div><div class="bin-a"><button class="btn sm primary" data-act="bin-book" data-id="${esc(b.id)}">Restore</button><button class="icon-btn" data-act="bin-purge" data-k="b" data-id="${esc(b.id)}" aria-label="Remove for good">${I('x')}</button></div></div>`;}).join('');
 if(html.includes('<section class="card"><div class="list">'))return html.replace('<section class="card"><div class="list">','<section class="card"><div class="list">'+rows);
 return moreBack()+head('Recycle bin',`Deleted entries stay here for ${BIN_DAYS} days`,`<button class="btn secondary" data-act="bin-empty">${I('trash','sm')}Empty bin</button>`)+`<section class="card"><div class="list">${rows}</div></section>`;};
const _binPurge0=binPurge;
binPurge=async function(k,id){if(k!=='b')return _binPurge0(k,id);const b=booksGone().find(x=>x.id===id);if(!b)return;
 const r=await confirmBox({title:'Remove this book for good?',body:`“${esc(b.name)}” will no longer show in the recycle bin and cannot be restored.`,ok:'Remove',danger:true});if(!r)return;
 if(!await verifyMe(`Remove the book “${b.name}” for good`,b.name))return;
 commit(s=>{s.settings.books=(s.settings.books||[]).map(x=>x.id===id?Object.assign({},x,{purged:true}):x);audit('delete','bin',id,'Removed book '+b.name+' from the recycle bin');});bookList();render();};
const _binEmpty0=binEmpty;
binEmpty=async function(){const B=booksGone();if(!B.length)return _binEmpty0();const {tx,ln}=binItems(),n=tx.length+ln.length+B.length;
 const r=await confirmBox({title:`Empty the bin (${n})?`,body:`Everything in the bin is removed for good, including ${B.length} book${B.length>1?'s':''}.`,ok:'Empty bin',danger:true});if(!r)return;
 if(!await verifyMe('Empty the recycle bin','empty'))return;
 commit(s=>{const ids=new Set(tx.map(t=>t.id)),lids=new Set(ln.map(l=>l.id)),bids=new Set(B.map(b=>b.id));s.transactions.forEach(t=>{if(ids.has(t.id)||lids.has(t.loanId))t.purged=true;});s.loans.forEach(l=>{if(lids.has(l.id))l.purged=true;});
  s.settings.books=(s.settings.books||[]).map(x=>bids.has(x.id)?Object.assign({},x,{purged:true}):x);audit('delete','bin','',`Emptied the recycle bin (${n})`);});bookList();render();};

/* ---------------- Hisaab chat ---------------- */
const MSG_URL=t=>SHARE_API+t+'/msgs';
async function ownerFetch(url,opt){opt=opt||{};const u=MFCloud.user();if(!u)throw new Error('Sign in first');const id=await u.getIdToken();
 opt.headers=Object.assign({'Authorization':'Bearer '+id,'Content-Type':'application/json'},opt.headers||{});const r=await fetch(url,opt);
 if(!r.ok&&!(opt.method==='DELETE'&&r.status===404))throw new Error('Could not reach the cloud ('+r.status+')');return r.json().catch(()=>null);}
const fsStr=v=>({stringValue:String(v)});
function msgDoc(d){const f=d.fields||{},g=k=>f[k]?(f[k].stringValue!=null?f[k].stringValue:f[k].integerValue!=null?+f[k].integerValue:''):'';
 return {id:d.name.split('/').pop(),from:g('from'),text:g('text')||'',at:g('at')||'',img:g('img')||'',voice:g('voice')||'',dur:+g('dur')||0};}
async function msgList(tok,light){const q='?pageSize=300'+(light?'&mask.fieldPaths=from&mask.fieldPaths=at&mask.fieldPaths=text':'');
 const j=await ownerFetch(MSG_URL(tok)+q);return ((j&&j.documents)||[]).map(msgDoc).sort((a,b)=>a.at<b.at?-1:a.at>b.at?1:0);}
async function msgSend(tok,m){const id=Date.now().toString(36)+Math.random().toString(36).slice(2,8),fields={from:fsStr('owner'),text:fsStr((m.text||'').slice(0,1000)),at:fsStr(new Date().toISOString())};
 if(m.img)fields.img=fsStr(m.img);if(m.voice){fields.voice=fsStr(m.voice);fields.dur={integerValue:String(Math.min(120,m.dur|0))};}
 await ownerFetch(MSG_URL(tok)+'?documentId='+id,{method:'POST',body:JSON.stringify({fields})});}
async function shareActive(tok,on){await ownerFetch(SHARE_API+tok+'?updateMask.fieldPaths=active',{method:'PATCH',body:JSON.stringify({fields:{active:{booleanValue:on}}})});}
/* a picture made small enough to send */
function shrinkImage(file,max){max=max||430000;return new Promise((res,rej)=>{const fr=new FileReader();fr.onerror=()=>rej(new Error('Could not read the picture'));fr.onload=()=>{const im=new Image();im.onerror=()=>rej(new Error('This file is not a picture'));
 im.onload=()=>{const w=im.naturalWidth,h=im.naturalHeight,draw=(side,q)=>{const k=Math.min(1,side/Math.max(w,h)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*k));c.height=Math.max(1,Math.round(h*k));const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);return c.toDataURL('image/jpeg',q);};
  let side=1280,q=.74,d=draw(side,q);while(d.length>max&&side>360){side=Math.round(side*.8);q=Math.max(.5,q-.05);d=draw(side,q);}d.length>max?rej(new Error('The picture is too big')):res(d);};im.src=fr.result;};fr.readAsDataURL(file);});}
/* voice note, up to 60 seconds */
const VoiceRec={r:null,
 async start(tick,done){Lock.hold=Date.now()+120000;const st=await navigator.mediaDevices.getUserMedia({audio:true});const mt=['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4','audio/webm'].find(x=>window.MediaRecorder&&MediaRecorder.isTypeSupported(x))||'';
  const r=new MediaRecorder(st,mt?{mimeType:mt,audioBitsPerSecond:24000}:{audioBitsPerSecond:24000}),chunks=[];this.r=r;this.cancelled=false;const t0=Date.now();
  r.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data);};
  r.onstop=()=>{st.getTracks().forEach(x=>x.stop());clearInterval(this.iv);this.r=null;if(this.cancelled){done(null);return;}const dur=Math.max(1,Math.round((Date.now()-t0)/1000)),b=new Blob(chunks,{type:r.mimeType||mt||'audio/webm'}),fr=new FileReader();fr.onload=()=>done({voice:fr.result,dur});fr.readAsDataURL(b);};
  r.start(1000);this.iv=setInterval(()=>{const s=Math.round((Date.now()-t0)/1000);tick(s);if(s>=60)this.stop();},500);},
 stop(){if(this.r&&this.r.state!=='inactive')this.r.stop();},cancel(){this.cancelled=true;this.stop();}};
const mmss=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
function bubble(m,mine,sys){if(sys)return `<div class="mc-sys">${m}</div>`;
 return `<div class="mc ${mine?'mine':'theirs'}">${m.img?`<img class="mc-img" src="${esc(m.img)}" alt="Picture" data-mcimg>`:''}${m.voice?`<div class="mc-voice">${I('mic','sm')}<audio controls preload="none" src="${esc(m.voice)}"></audio>${m.dur?`<small>${mmss(m.dur)}</small>`:''}</div>`:''}${m.text?`<div class="mc-t" dir="auto">${esc(m.text).replace(/\n/g,'<br>')}</div>`:''}<div class="mc-at">${esc(U.fmtDT(m.at))}</div></div>`;}
/* the "they say something is wrong" note shows in the chat too */
function chatThread(l,msgs){const a=ACK[l.id],who=esc(counterparty(l)),items=msgs.map(m=>({at:m.at,html:bubble(m,m.from==='owner')}));
 if(a&&a.at&&a.ack===false&&a.note&&!msgs.some(m=>m.from==='guest'&&m.text===a.note))items.push({at:a.at,html:bubble({text:a.note,at:a.at},false)});
 if(a&&a.at)items.push({at:a.at,html:bubble(a.ack?`${who} confirmed the hisaab · ${esc(U.fmtDT(a.at))}`:`${who} said something is wrong · ${esc(U.fmtDT(a.at))}`,false,true)});
 if(l.share&&l.share.stoppedAt)items.push({at:l.share.stoppedAt,html:bubble(`You stopped the link · ${esc(U.fmtDT(l.share.stoppedAt))}`,false,true)});
 items.sort((x,y)=>x.at<y.at?-1:x.at>y.at?1:0);return items.map(x=>x.html).join('');}
const CHAT={};const seenKey=t=>'mf.chatseen.'+t;
function chatUnread(l){const c=CHAT[l.id];if(!c)return 0;let seen='';try{seen=localStorage.getItem(seenKey(l.share.tok))||'';}catch(e){}return c.msgs.filter(m=>m.from==='guest'&&m.at>seen).length;}
const ChatPoll={busy:false,async run(){if(this.busy||!Session.uid||BOOK||!navigator.onLine||document.hidden)return;this.busy=true;
 try{for(const l of loans().filter(x=>x.share&&x.share.tok)){try{const before=chatUnread(l),msgs=await msgList(l.share.tok,true);CHAT[l.id]={msgs};const n=chatUnread(l);
   if(n>before&&n>0&&!document.querySelector('.chat-sheet'))toast(`${counterparty(l)} sent ${n>1?n+' new messages':'a new message'} about the hisaab`,'info');}catch(e){}}}finally{this.busy=false;}if(typeof softRender==='function'&&!Sheet.stack.length)softRender();}};
document.addEventListener('DOMContentLoaded',()=>{setTimeout(()=>ChatPoll.run(),5000);setInterval(()=>ChatPoll.run(),90000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)setTimeout(()=>ChatPoll.run(),1500);});});

/* status strip on the loan page */
shareStrip=function(l){if(!l.share)return '';const a=ACK[l.id];if(!a&&!l.share.stopped)shareAck(l);const n=chatUnread(l),who=esc(counterparty(l));
 const s=n?`${n} new message${n>1?'s':''} from ${who}`:l.share.stopped?'Link stopped. Chat history is kept.':!a||a.ack==null?'Shared. Waiting for them to confirm.':a.ack?`${who} confirmed this hisaab, ${esc(U.fmtDT(a.at))}`:`${who} says something is wrong: “${esc(a.note)}”`;
 return `<button class="rem-strip share ${n?'new':a&&a.ack===true?'ok':a&&a.ack===false?'late':''}" data-act="loan-chat" data-id="${esc(l.id)}">${I(n?'msg':a&&a.ack===true?'check':'share','sm')}<span>${s}</span>${n?`<em class="mc-badge">${n}</em>`:''}${I('chevR','sm')}</button>`;};
sharePush=(function(orig){return function(l){if(!l.share||l.share.stopped)return Promise.resolve();return orig(l);};})(sharePush);

function openChat(id){const l=getLoan(id);if(!l||!l.share)return;const tok=l.share.tok,who=counterparty(l);let msgs=(CHAT[id]&&CHAT[id].msgs)||[],sending=false,timer=null,sig='';
 const el=Sheet.open('Chat with '+who,`<div class="ch-top"><span class="ch-st ${l.share.stopped?'off':''}">${l.share.stopped?'Link stopped':'Link active'}</span><button class="btn sm secondary" id="ch-link">${I('share','sm')}Link</button></div>
 <div class="ch-list" id="ch-list"><p class="quiet">Loading messages…</p></div>
 ${l.share.stopped?`<div class="note">${I('info')}<div>The link is stopped, so ${esc(who)} cannot see or reply. Share it again to continue.</div></div><button class="btn primary block" id="ch-again">${I('share','sm')}Share again</button>`:
 `<div class="ch-rec" id="ch-rec" hidden><span class="ch-dot"></span><b id="ch-sec">0:00</b><span>Recording…</span><button type="button" class="btn sm secondary" id="ch-rx">Cancel</button><button type="button" class="btn sm primary" id="ch-rs">Send</button></div>
 <form class="ch-bar" id="chf" novalidate><label class="ch-ic" aria-label="Send a picture">${I('camera')}<input type="file" accept="image/*" id="ch-img" hidden></label><textarea id="ch-t" rows="1" maxlength="1000" placeholder="Write a message"></textarea><button type="button" class="ch-ic" id="ch-mic" aria-label="Record a voice message">${I('mic')}</button><button class="ch-send" aria-label="Send">${I('up')}</button></form>`}`,{onClose:()=>clearInterval(timer)});
 el.querySelector('.sheet').classList.add('chat-sheet');
 const list=el.querySelector('#ch-list'),draw=()=>{list.innerHTML=chatThread(getLoan(id)||l,msgs)||`<p class="quiet">No messages yet. Write to ${esc(who)} about the hisaab. They reply from the same link.</p>`;list.scrollTop=list.scrollHeight;
  const last=msgs.filter(m=>m.from==='guest').pop();if(last)try{localStorage.setItem(seenKey(tok),last.at);}catch(e){}};
 const load=async(force)=>{try{const light=await msgList(tok,true),s2=light.map(m=>m.id).join(',');if(!force&&s2===sig)return;sig=s2;msgs=await msgList(tok,false);CHAT[id]={msgs};draw();}catch(e){if(!msgs.length)list.innerHTML=`<p class="quiet">${esc(e.message)}. Check the internet.</p>`;}};
 if(msgs.length)draw();shareAck(l);load(true);timer=setInterval(()=>{if(!el.isConnected){clearInterval(timer);return;}load(false);},12000);
 el.querySelector('#ch-link').addEventListener('click',()=>{Sheet.close(el);openShare(id);});
 list.addEventListener('click',e=>{const im=e.target.closest('[data-mcimg]');if(im)openViewer(null,im.src);});
 const again=el.querySelector('#ch-again');if(again)again.addEventListener('click',()=>{Sheet.close(el);openShare(id);});
 if(l.share.stopped)return;
 const ta=el.querySelector('#ch-t'),grow=()=>{ta.style.height='auto';ta.style.height=Math.min(120,ta.scrollHeight)+'px';};ta.addEventListener('input',grow);
 const send=async m=>{if(sending)return;sending=true;el.querySelector('.ch-send').disabled=true;try{await msgSend(tok,m);await load(true);ta.value='';grow();}catch(e){toast(e.message,'error');}finally{sending=false;const b=el.querySelector('.ch-send');if(b)b.disabled=false;}};
 el.querySelector('#chf').addEventListener('submit',e=>{e.preventDefault();const t=ta.value.trim();if(t)send({text:t});});
 el.querySelector('#ch-img').addEventListener('change',async e=>{const f=e.target.files&&e.target.files[0];e.target.value='';if(!f)return;try{const img=await shrinkImage(f);await send({img,text:ta.value.trim()});}catch(er){toast(er.message,'error');}});
 const rec=el.querySelector('#ch-rec'),bar=el.querySelector('#chf');
 el.querySelector('#ch-mic').addEventListener('click',async()=>{if(!(navigator.mediaDevices&&window.MediaRecorder)){toast('Voice messages do not work on this phone','error');return;}
  try{await VoiceRec.start(s=>{el.querySelector('#ch-sec').textContent=mmss(s);},v=>{rec.hidden=true;bar.hidden=false;if(v){if(v.voice.length>440000){toast('The voice message is too long. Keep it under a minute.','error');return;}send({voice:v.voice,dur:v.dur});}});rec.hidden=false;bar.hidden=true;}
  catch(e){toast('Allow the microphone to record a voice message','error');}});
 el.querySelector('#ch-rx').addEventListener('click',()=>VoiceRec.cancel());el.querySelector('#ch-rs').addEventListener('click',()=>VoiceRec.stop());}

/* link sheet: stopping keeps the chat; deleting removes everything */
openShare=async function(id){const l=getLoan(id);if(!l)return;const p=l.personId&&getPerson(l.personId);
 if(!l.share){const r=await confirmBox({title:'Share this hisaab?',body:`${esc(counterparty(l))} gets a private link to see this loan’s entries, confirm them and chat with you about them. They cannot change anything. You can stop sharing any time.`,ok:'Make link'});if(!r)return;
  const b=crypto.getRandomValues(new Uint8Array(18)),tok=btoa(String.fromCharCode(...b)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  try{commit(s=>{s.loans.find(x=>x.id===id).share={tok,at:new Date().toISOString(),h:''};audit('create','share',id,'Shared hisaab link for '+l.title);});await sharePush(getLoan(id));}catch(e){commit(s=>{delete s.loans.find(x=>x.id===id).share;});toast(e.message+'. Check the internet and try again.','error');return;}}
 else if(l.share.stopped){const r=await confirmBox({title:'Share again?',body:`The same link starts working again, with the chat so far. ${esc(counterparty(l))} can see the hisaab and reply.`,ok:'Share again'});if(!r)return;
  try{await shareActive(l.share.tok,true);commit(s=>{const L=s.loans.find(x=>x.id===id);L.share=Object.assign({},L.share,{h:''});delete L.share.stopped;delete L.share.stoppedAt;audit('update','share',id,'Shared hisaab link again for '+l.title);});await sharePush(getLoan(id));}catch(e){toast(e.message,'error');return;}}
 const L=getLoan(id),url=SHARE_URL(L.share.tok),msg=`Assalam o Alaikum ${counterparty(L)},\nHamare len-den ka hisaab is link par hai (English aur Urdu dono mein): ${url}\nDekh kar tasdeeq kar dein. Koi baat ho to wahin message, tasveer ya voice bhej dein. Shukriya.`;
 const el=Sheet.open('Hisaab link',`<p class="lead">Anyone with this link can see this loan’s hisaab and write to you, so send it only to ${esc(counterparty(L))}. It updates by itself when you add entries.</p><div class="link-box"><code>${esc(url)}</code></div>
 <div class="slip-acts"><button class="btn wa" data-s="wa">${I('phone','sm')}WhatsApp</button><button class="btn secondary" data-s="copy">${I('file','sm')}Copy link</button></div>
 <button class="btn primary block" data-s="chat" style="margin-bottom:10px">${I('msg','sm')}Open chat${chatUnread(L)?` (${chatUnread(L)} new)`:''}</button>
 <button class="btn secondary block" data-s="stop" style="margin-bottom:10px">${I('x','sm')}Stop sharing (keeps the chat)</button><button class="btn danger-ghost block" data-s="del">${I('trash','sm')}Delete link and chat for good</button>`);
 el.querySelectorAll('[data-s]').forEach(b=>b.addEventListener('click',async()=>{const s=b.dataset.s,tok=L.share.tok;
  if(s==='wa')openExt(p&&p.phone?waLink(Contacts.clean(p.phone),msg):'https://wa.me/?text='+encodeURIComponent(msg));
  else if(s==='copy'){try{await navigator.clipboard.writeText(url);toast('Link copied','success');}catch(e){toast('Could not copy','error');}}
  else if(s==='chat'){Sheet.close(el);openChat(id);}
  else if(s==='stop'){const r=await confirmBox({title:'Stop sharing?',body:`The link stops working straight away. The messages stay here in the app, and you can share again later.`,ok:'Stop sharing',danger:true});if(!r)return;
   try{await shareActive(tok,false);}catch(e){toast(e.message,'error');return;}commit(s=>{const X=s.loans.find(x=>x.id===id);X.share=Object.assign({},X.share,{stopped:true,stoppedAt:new Date().toISOString()});audit('update','share',id,'Stopped sharing '+L.title);});Sheet.closeAll();toast('Link stopped. The chat is kept.','success');render();}
  else if(s==='del'){const r=await confirmBox({title:'Delete link and chat?',body:'The link and every message, picture and voice note in this chat are deleted for good.',ok:'Delete for good',danger:true});if(!r)return;
   if(!await verifyMe('Delete the hisaab link and chat',counterparty(L)))return;
   try{const m=await msgList(tok,true);for(const x of m)await ownerFetch(MSG_URL(tok)+'/'+x.id,{method:'DELETE'});await ownerFetch(SHARE_API+tok,{method:'DELETE'});}catch(e){toast(e.message,'error');return;}
   commit(s=>{delete s.loans.find(x=>x.id===id).share;audit('delete','share',id,'Deleted hisaab link and chat for '+L.title);});delete ACK[id];delete CHAT[id];Sheet.closeAll();render();}}));};
