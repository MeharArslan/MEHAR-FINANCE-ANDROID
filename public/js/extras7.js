'use strict';
/* 2.9.5: payment accounts on the hisaab link, "I have paid" from the link with one-tap approval,
   monthly entries (rent, salary, bills) and reading a shop bill from a photo. */

/* ---------------- My payment accounts ---------------- */
const PK_WALLETS=['JazzCash','Easypaisa','SadaPay','NayaPay','UPaisa','Zindigi','HBL Konnect','Alfa by Bank Alfalah','Meezan Digital','Finja','Keenu Wallet'];
const PK_BANKS=['Allied Bank (ABL)','Askari Bank','Bank Alfalah','Bank AL Habib','BankIslami','Bank Makramah (Summit)','Bank of Azad Jammu & Kashmir','Bank of Khyber','Bank of Punjab','Citibank Pakistan','Dubai Islamic Bank Pakistan','Faysal Bank','First Women Bank','Habib Bank Limited (HBL)','Habib Metropolitan Bank','Industrial and Commercial Bank of China','JS Bank','MCB Bank','MCB Islamic Bank','Meezan Bank','National Bank of Pakistan (NBP)','Punjab Provincial Cooperative Bank','Al Baraka Bank Pakistan','Samba Bank','Silkbank','Sindh Bank','Soneri Bank','Standard Chartered Pakistan','United Bank Limited (UBL)','Zarai Taraqiati Bank (ZTBL)'];
const PK_MFB=['Mobilink Microfinance Bank','Telenor Microfinance Bank','U Microfinance Bank','Khushhali Microfinance Bank','FINCA Microfinance Bank','HBL Microfinance Bank','NRSP Microfinance Bank','Apna Microfinance Bank','Pak Oman Microfinance Bank','LOLC Microfinance Bank'];
const OLD_T={jazzcash:['wallet','JazzCash'],easypaisa:['wallet','Easypaisa'],bank:['bank','Bank account'],raast:['raast','Raast ID'],other:['other','Other']};
/* older saved accounts used a short type; turn them into a type and a name */
const accKind=x=>x.b?x.t:(OLD_T[x.t]||['other',x.t])[0],accName=x=>x.b||(OLD_T[x.t]||[0,x.t])[1];
const payAccs=()=>(S.settings.payAcc||[]).filter(x=>x&&x.a);
const normNo=a=>String(a||'').replace(/[\s-]+/g,'').toUpperCase();
/* bank icon: logos bundled with the app (img/bank), so they work offline; initials for banks without one */
const BANK_ICO=new Set(["abl.com", "albaraka.com.pk", "apnabank.com.pk", "askaribank.com", "bankajk.com", "bankalfalah.com", "bankalhabib.com", "bankislami.com.pk", "bankmakramah.com", "bok.com.pk", "bop.com.pk", "citi.com", "dibpak.com", "easypaisa.com.pk", "faysalbank.com", "finca.pk", "finja.pk", "fwbl.com.pk", "habibmetro.com", "hbl.com", "hblmfb.com", "icbc.com.cn", "jazzcash.com.pk", "jsbl.com", "khushhalibank.com.pk", "mashreq.com", "mcb.com.pk", "mcbislamicbank.com", "meezanbank.com", "mobilinkbank.com", "nayapay.com", "nbp.com.pk", "nrspbank.com", "ppcbl.com.pk", "sadapay.pk", "samba.com.pk", "sc.com", "silkbank.com.pk", "sindhbankltd.com", "soneribank.com", "ubank.com.pk", "ubldigital.com", "upaisa.com.pk", "zindigi.pk", "ztbl.com.pk"]);
const BANK_DOM={'JazzCash':'jazzcash.com.pk','Easypaisa':'easypaisa.com.pk','SadaPay':'sadapay.pk','NayaPay':'nayapay.com','UPaisa':'upaisa.com.pk','Zindigi':'zindigi.pk','HBL Konnect':'hbl.com','Alfa by Bank Alfalah':'bankalfalah.com','Meezan Digital':'meezanbank.com','Finja':'finja.pk','Keenu Wallet':'keenu.pk',
 'Allied Bank (ABL)':'abl.com','Askari Bank':'askaribank.com','Bank Alfalah':'bankalfalah.com','Bank AL Habib':'bankalhabib.com','BankIslami':'bankislami.com.pk','Bank Makramah (Summit)':'bankmakramah.com','Bank of Azad Jammu & Kashmir':'bankajk.com','Bank of Khyber':'bok.com.pk','Bank of Punjab':'bop.com.pk','Citibank Pakistan':'citi.com','Dubai Islamic Bank Pakistan':'dibpak.com','Faysal Bank':'faysalbank.com','First Women Bank':'fwbl.com.pk','Habib Bank Limited (HBL)':'hbl.com','Habib Metropolitan Bank':'habibmetro.com','Industrial and Commercial Bank of China':'icbc.com.cn','JS Bank':'jsbl.com','MCB Bank':'mcb.com.pk','MCB Islamic Bank':'mcbislamicbank.com','Meezan Bank':'meezanbank.com','National Bank of Pakistan (NBP)':'nbp.com.pk','Punjab Provincial Cooperative Bank':'ppcbl.com.pk','Al Baraka Bank Pakistan':'albaraka.com.pk','Samba Bank':'samba.com.pk','Silkbank':'silkbank.com.pk','Sindh Bank':'sindhbankltd.com','Soneri Bank':'soneribank.com','Standard Chartered Pakistan':'sc.com','United Bank Limited (UBL)':'ubldigital.com','Zarai Taraqiati Bank (ZTBL)':'ztbl.com.pk',
 'Mobilink Microfinance Bank':'mobilinkbank.com','Telenor Microfinance Bank':'easypaisa.com.pk','U Microfinance Bank':'ubank.com.pk','Khushhali Microfinance Bank':'khushhalibank.com.pk','FINCA Microfinance Bank':'finca.pk','HBL Microfinance Bank':'hblmfb.com','NRSP Microfinance Bank':'nrspbank.com','Apna Microfinance Bank':'apnabank.com.pk','Pak Oman Microfinance Bank':'pakomanbank.com','LOLC Microfinance Bank':'lolcmfb.com','Mashreq Pakistan':'mashreq.com'};
const BADGE_C=['#1F7A5C','#B3264C','#2C4BB4','#8A5A00','#6B3FA0','#0E7490','#9A3412','#3F6212','#BE185D','#334155'];
function bankBadge(name,kind,big){let h=0;for(const ch of String(name))h=(h*31+ch.charCodeAt(0))>>>0;const c=kind==='raast'?'#8A5A00':BADGE_C[h%BADGE_C.length],d=BANK_DOM[name]||Object.entries(BANK_DOM).find(([k])=>k.toLowerCase()===String(name).toLowerCase())?.[1];const ico=d&&BANK_ICO.has(d);
 return `<span class="bb-badge${big?' big':''}${ico?' has-ico':''}" style="background:${c}"><span class="bb-i">${esc(bankInitials(name))}</span>${ico?`<img class="bk-ico" alt="" decoding="async" src="img/bank/${d}.png">`:''}</span>`;}
/* a logo that fails to load leaves the initials showing */
document.addEventListener('error',e=>{const im=e.target;if(im&&im.classList&&im.classList.contains('bk-ico')){const p=im.parentNode;im.remove();p&&p.classList.remove('has-ico');}},true);
function payForShare(l){if(l.direction!=='lent'||S.settings.payShow===false)return [];const A=payAccs().filter(x=>x.show!==false);A.sort((x,y)=>(y.main?1:0)-(x.main?1:0));
 return A.map(x=>({t:accKind(x),b:accName(x),n:x.n||'',a:x.a,qr:x.qr||'',m:!!x.main}));}
function vPayAcc(){const A=payAccs();
 return moreBack()+head('Payment details','Your accounts for the “How to pay” part of hisaab links',`<button class="btn primary" data-act="pa-new">${I('plus')}Add account</button>`)+
 `<section class="card">${A.length?`<div class="pa-list">${A.map(x=>`<div class="pa-row${x.show===false?' off':''}"><button type="button" class="pa-main-b" data-act="pa-edit" data-id="${esc(x.id)}">${bankBadge(accName(x),accKind(x),true)}<span class="bw-m"><b>${esc(accName(x))}${x.main?' <em class="pa-main">Main</em>':''}</b><small>${x.n?esc(x.n)+' · ':''}<span dir="ltr">${esc(x.a)}</span></small><small class="pa-flags">${x.show===false?'Hidden from links':'Shown on links'}</small></span></button>${x.qr?`<button type="button" class="pa-qrb" data-act="pa-qr" data-id="${esc(x.id)}" aria-label="View QR"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/></svg><span>QR</span></button>`:''}</div>`).join('')}</div>`:
  emptyState('cash','No accounts yet','Add JazzCash, Easypaisa or your bank account. People who owe you can then pay you straight from the hisaab link.',`<button class="btn primary" data-act="pa-new">${I('plus')}Add account</button>`)}</section>
 <section class="card"><label class="set-row pa-show"><div><div class="t">Show on hisaab links</div><div class="s">Only on loans where someone has to pay you.</div></div><input type="checkbox" data-bind="pa-on" ${S.settings.payShow!==false?'checked':''}></label></section>`;}
function openQrView(id){const x=payAccs().find(y=>y.id===id);if(!x||!x.qr)return;
 Sheet.open(accName(x)+' QR',`<div class="qrv">${bankBadge(accName(x),accKind(x),true)}<b>${esc(accName(x))}</b>${x.n?`<small>${esc(x.n)}</small>`:''}<div class="qrv-img">${qrSvg(x.qr,6)}</div><small dir="ltr">${esc(x.a)}</small>
 <p class="hint">${isPayQR(x.qr)?'This is the QR from your bank app. It shows on your hisaab links, and bank apps can scan it.':'This QR does not look like a payment QR. Add the “Receive money” QR from your bank app instead.'}</p></div><div class="sheet-actions"><button class="btn secondary" data-act="pa-edit" data-id="${esc(x.id)}">${I('edit','sm')}Change</button><button class="btn primary" data-act="sheet-close">Done</button></div>`);}
const ACC_HELP={wallet:['Mobile account number','03001234567','An 11-digit mobile number, like 03001234567'],bank:['IBAN or account number','PK36 SCBL 0000 0011 2345 6702','An IBAN has 24 characters and starts with PK, or type the account number'],raast:['Raast ID','03001234567','Your Raast ID is your 11-digit mobile number'],other:['Account number or ID','Account number, IBAN or ID','']};
const bankInitials=n=>String(n).replace(/\(.*?\)/g,'').split(/\s+/).filter(w=>/^[A-Za-z]/.test(w)&&!/^(of|and|the|by|&)$/i.test(w)).slice(0,2).map(w=>w[0].toUpperCase()).join('')||'B';
const titlesUsed=()=>[...new Set((S.settings.payTitles||[]).concat(payAccs().map(x=>x.n)).filter(Boolean).map(x=>x.trim()))].slice(0,6);
/* reads the payment QR from a screenshot of the bank app, so bank apps can scan the same code again */
function loadJsQR(){return window.jsQR?Promise.resolve():new Promise((res,rej)=>{const sc=document.createElement('script');sc.src='/js/jsqr.js';sc.onload=()=>res();sc.onerror=()=>rej(new Error('Could not load the QR reader'));document.head.appendChild(sc);});}
function readQR(file){return new Promise((res,rej)=>{const fr=new FileReader();fr.onerror=()=>rej(new Error('Could not read the picture'));fr.onload=()=>{const im=new Image();im.onerror=()=>rej(new Error('This file is not a picture'));
 im.onload=async()=>{try{await loadJsQR();const tryAt=side=>{const k=Math.min(1,side/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement('canvas');c.width=Math.round(im.naturalWidth*k);c.height=Math.round(im.naturalHeight*k);const x=c.getContext('2d');x.drawImage(im,0,0,c.width,c.height);const d=x.getImageData(0,0,c.width,c.height);const r=jsQR(d.data,c.width,c.height,{inversionAttempts:'attemptBoth'});return r&&r.data;};
  const v=tryAt(1400)||tryAt(900)||tryAt(2200);v?res(v):rej(new Error('No QR code was found in this picture. Use a clear screenshot of the QR from your bank app'));}catch(e){rej(e);}};im.src=fr.result;};fr.readAsDataURL(file);});}
const isPayQR=v=>/^000201/.test(v)||/raast|pk\d{2}[a-z]{4}/i.test(v);
function qrSvg(v,cell){if(!window.qrcode)return '';const q=qrcode(0,'M');q.addData(v);q.make();return q.createSvgTag({cellSize:cell||4,margin:2,scalable:true});}
function pickBank(cur){return new Promise(res=>{let done=false;const fin=v=>{if(done)return;done=true;res(v);};
 const groups=[['Mobile wallets','wallet',PK_WALLETS],['Banks','bank',PK_BANKS],['Microfinance banks','bank',PK_MFB],['Raast','raast',['Raast ID']]];
 const el=Sheet.open('Choose bank or wallet',`<label class="search bk-search">${I('search')}<input type="search" id="bp-q" placeholder="Search, e.g. Meezan, JazzCash" autocomplete="off" aria-label="Search banks and wallets"></label><div class="bp-list" id="bp-l"></div>`,{onClose:()=>fin(null)});
 const list=el.querySelector('#bp-l'),q=el.querySelector('#bp-q');
 const draw=()=>{const v=q.value.trim().toLowerCase();let html='';
  groups.forEach(([g,k,arr])=>{const m=arr.filter(n=>!v||n.toLowerCase().includes(v));if(m.length)html+=`<div class="bp-h">${g}</div>`+m.map(n=>`<button type="button" class="bp-row${cur&&cur.b===n?' on':''}" data-k="${k}" data-n="${esc(n)}">${bankBadge(n,k)}<span class="bp-n">${esc(n)}</span>${cur&&cur.b===n?I('check','sm'):''}</button>`).join('');});
  html+=`<div class="bp-h">Not in the list</div><button type="button" class="bp-row other" data-k="other" data-n=""><span class="bp-av other">${I('edit','sm')}</span><span class="bp-n">Other${v?`: use “${esc(q.value.trim())}”`:', type the name'}</span>${I('chevR','sm')}</button>`;list.innerHTML=html;};
 draw();q.addEventListener('input',draw);setTimeout(()=>q.focus(),250);
 list.addEventListener('click',async e=>{const b=e.target.closest('.bp-row');if(!b)return;let k=b.dataset.k,n=b.dataset.n;
  if(k==='other'){n=q.value.trim();if(!n){const t=await askText('Bank or wallet name','Write the name as it should show on your hisaab links.','text');if(t==null)return;n=t.trim();}if(!n)return;
   const all=PK_WALLETS.map(x=>['wallet',x]).concat(PK_BANKS.concat(PK_MFB).map(x=>['bank',x])),hit=all.find(([,x])=>x.toLowerCase()===n.toLowerCase());if(hit){k=hit[0];n=hit[1];}else{k=/wallet|pay|cash|paisa/i.test(n)?'wallet':'other';}}
  fin({k,b:n.slice(0,50)});Sheet.close(el);});});}
const NO_MAX={wallet:11,raast:11,bank:24,other:34};
function openPayAcc(id){Sheet.closeAll();const edit=id&&id!=='new'?payAccs().find(x=>x.id===id):null;let sel=edit?{k:accKind(edit),b:accName(edit)}:null,qr=edit?edit.qr||'':'';
 const el=Sheet.open(edit?'Change account':'Add account','<div id="pa"></div>'),box=el.querySelector('#pa');
 const formHTML=()=>{const k=sel?sel.k:'bank',h=ACC_HELP[k],T=titlesUsed(),num=k==='wallet'||k==='raast';return `<form id="paf" class="pa-form" novalidate>
  <div class="field"><span>Bank or wallet</span><button type="button" class="bp-field${sel?' set':''}" id="pa-b">${sel?`${bankBadge(sel.b,sel.k)}<span class="bp-n">${esc(sel.b)}</span>`:`<span class="bp-av ph">${I('search','sm')}</span><span class="bp-n ph">Choose from all banks and wallets</span>`}${I('chevR','sm')}</button></div>
  <label class="field"><span>Account title</span><input name="n" maxlength="40" placeholder="Name on the account" value="${esc(edit?edit.n||'':'')}" autocomplete="off"></label>
  ${T.length?`<div class="pa-chips">${T.map(t=>`<button type="button" class="ak-chip" data-title="${esc(t)}">${esc(t)}</button>`).join('')}</div>`:''}
  <label class="field"><span>${esc(h[0])}</span><input name="a" maxlength="${NO_MAX[k]}" placeholder="${esc(h[1].replace(/\s/g,''))}" dir="ltr" autocomplete="off" value="${esc(edit?normNo(edit.a):'')}" inputmode="${num?'numeric':'text'}" ${sel?'':'disabled'}><small class="pa-hint"><span>${esc(sel?h[2]:'Choose a bank or wallet first')}</span><b id="pa-cnt"></b></small></label>
  <div class="field"><span>Bank QR (optional)</span>${qr?`<div class="pa-qr"><button type="button" class="pa-qr-img" id="pa-qrv" aria-label="View QR">${qrSvg(qr,3)}</button><div><b>QR added</b><small>${isPayQR(qr)?'People can scan it in their bank app.':'This QR does not look like a payment QR. Check it was the “Receive money” QR.'}</small><span class="pa-qr-a"><button type="button" class="lnk" id="pa-qrv2">View</button><button type="button" class="lnk" id="pa-qrx">Remove</button></span></div></div>`:
   `<label class="pa-qradd"><input type="file" accept="image/*" id="pa-qrf" hidden>${I('camera','sm')}<span><b>Add the QR from your bank app</b><small>Open your bank app, go to “Receive money” or “My QR”, take a screenshot and choose it here. Bank apps can then scan it from your link.</small></span></label>`}</div>
  <label class="set-row"><div><div class="t">Show this account on links</div></div><input type="checkbox" name="show" ${!edit||edit.show!==false?'checked':''}></label>
  <label class="set-row"><div><div class="t">Main account</div><div class="s">Shown first and open on your links.</div></div><input type="checkbox" name="main" ${edit&&edit.main?'checked':''}></label>
  <div id="pa-err"></div><div class="sheet-actions">${edit?`<button type="button" class="btn danger-ghost" id="pa-del">${I('trash','sm')}Remove</button>`:`<button type="button" class="btn secondary" data-act="sheet-close">Cancel</button>`}<button class="btn primary">${edit?'Save changes':'Add account'}</button></div></form>`;};
 const fixNo=inp=>{const k=sel?sel.k:'bank';let v=inp.value;v=k==='wallet'||k==='raast'?v.replace(/\D/g,''):k==='bank'?v.toUpperCase().replace(/[^A-Z0-9]/g,''):v.replace(/\s{2,}/g,' ');v=v.slice(0,NO_MAX[k]);if(v!==inp.value)inp.value=v;
  const c=box.querySelector('#pa-cnt');if(c)c.textContent=k==='other'?'':k==='bank'&&!/^PK/.test(v)?`${v.length}/20`:`${v.length}/${NO_MAX[k]}`;};
 const draw=(v)=>{box.innerHTML=formHTML();const f=box.querySelector('#paf');if(v){f.n.value=v.n;f.a.value=v.a;f.show.checked=v.show;f.main.checked=v.main;}fixNo(f.a);
  const keep=()=>({n:f.n.value,a:f.a.value,show:f.show.checked,main:f.main.checked});
  f.a.addEventListener('input',()=>fixNo(f.a));
  box.querySelector('#pa-b').addEventListener('click',async()=>{const v0=keep(),r=await pickBank(sel);if(!r)return;const changed=!sel||sel.k!==r.k;sel=r;if(changed)v0.a='';draw(v0);setTimeout(()=>{const g=box.querySelector('#paf');(g.n.value?g.a:g.n).focus();},280);});
  box.querySelectorAll('[data-title]').forEach(b=>b.addEventListener('click',()=>{f.n.value=b.dataset.title;f.a.focus();}));
  const qf=box.querySelector('#pa-qrf');if(qf)qf.addEventListener('change',async e=>{const file=e.target.files&&e.target.files[0];e.target.value='';if(!file)return;const v0=keep();
   try{const t=await busy('Reading the QR…',()=>readQR(file));qr=t.slice(0,600);draw(v0);toast(isPayQR(qr)?'Bank QR added':'QR read, but it may not be a payment QR','info');}catch(er){toast(er.message,'error');}});
  const showQr=()=>Sheet.open('QR preview',`<div class="qrv"><div class="qrv-img">${qrSvg(qr,6)}</div><p class="hint">${isPayQR(qr)?'This is how it shows on your hisaab links. Bank apps can scan it.':'This QR does not look like a payment QR.'}</p></div><div class="sheet-actions"><button class="btn primary" data-act="sheet-close">Done</button></div>`);
  ['#pa-qrv','#pa-qrv2'].forEach(q=>{const b=box.querySelector(q);if(b)b.addEventListener('click',showQr);});
  const qx=box.querySelector('#pa-qrx');if(qx)qx.addEventListener('click',()=>{const v0=keep();qr='';draw(v0);});
  const del=box.querySelector('#pa-del');if(del)del.addEventListener('click',async()=>{const r=await confirmBox({title:`Remove ${esc(accName(edit))}?`,body:'It will no longer show on your hisaab links.',ok:'Remove',danger:true});if(!r)return;
   if(commit(s=>{s.settings.payAcc=(s.settings.payAcc||[]).filter(y=>y.id!==edit.id);audit('update','settings','','Removed payment account '+accName(edit));})){Sheet.closeAll();toast('Account removed','success');render();}});
  f.addEventListener('submit',e=>{e.preventDefault();const a=f.a.value.trim(),n=f.n.value.trim(),err=box.querySelector('#pa-err'),bad=m=>{err.innerHTML=`<div class="errors">${m}</div>`;err.scrollIntoView({block:'nearest'});};
   if(!sel){bad('Choose a bank or wallet first');return;}const clean=normNo(a);
   if(!n){bad('Write the account title');f.n.focus();return;}
   if(!clean){bad('Enter the '+ACC_HELP[sel.k][0].toLowerCase());return;}
   if((sel.k==='wallet'||sel.k==='raast')&&!/^03\d{9}$/.test(clean)){bad('Enter the 11-digit mobile number, like 03001234567');return;}
   if(sel.k==='bank'){if(/^PK/.test(clean)){if(!/^PK\d{2}[A-Z]{4}[A-Z0-9]{16}$/.test(clean)){bad('This IBAN is not complete. It has 24 characters, like PK36SCBL0000001123456702');return;}}else if(!/^\d{6,20}$/.test(clean)){bad('Enter the IBAN (starts with PK) or the account number in digits');return;}}
   if(payAccs().some(x=>(!edit||x.id!==edit.id)&&normNo(x.a)===clean&&accName(x).toLowerCase()===sel.b.toLowerCase())){bad(`This ${esc(sel.b)} account is already added`);return;}
   const shown=/^PK/.test(clean)?clean.replace(/(.{4})/g,'$1 ').trim():clean,main=f.main.checked,show=f.show.checked;
   if(commit(s=>{let L=(s.settings.payAcc||[]).slice();const d={t:sel.k,b:sel.b,n:n.slice(0,40),a:shown.slice(0,40),qr,show,main};
     if(main)L=L.map(y=>Object.assign({},y,{main:false}));
     if(edit)L=L.map(y=>y.id===edit.id?Object.assign({},y,d):y);else L.push(Object.assign({id:U.uid('pa')},d));
     s.settings.payAcc=L;s.settings.payTitles=[n].concat((s.settings.payTitles||[]).filter(t=>t.toLowerCase()!==n.toLowerCase())).slice(0,6);
     audit('update','settings','',(edit?'Changed':'Added')+' payment account '+sel.b);})){Sheet.closeAll();toast(edit?'Saved. Your links update in a moment.':`${sel.b} added. Your links update in a moment.`,'success');if(location.hash!=='#/payacc')location.hash='#/payacc';else render();}});};
 draw();}

/* ---------------- "I have paid" from the link ---------------- */
const fmtMethod=m=>m||'Other';
/* a picture held as text turned back into a file (fetch() of data: links is blocked by the page rules) */
const dataFile=(url,name)=>{const [h,b]=String(url).split(','),mime=(h.match(/data:([^;]+)/)||[0,'image/jpeg'])[1];return new File([b64Blob(b,mime)],name,{type:mime});};
function payDecision(l,mid){const M=(CHAT[l.id]&&CHAT[l.id].msgs)||[];const r=M.find(x=>x.from==='owner'&&x.ref===mid&&(x.kind==='payok'||x.kind==='payno'));return r?r.kind:'';}
function pendingPays(l){if(!l||!l.share)return [];const M=(CHAT[l.id]&&CHAT[l.id].msgs)||[];return M.filter(m=>m.from==='guest'&&m.kind==='pay'&&!payDecision(l,m.id));}
function payBubble(m){const l=(Sheet.stack.length&&getLoan(LD.id))||null;
 if(m.kind==='payok'||m.kind==='payno')return `<div class="mc mine ${m.kind}"><div class="mc-t" dir="auto">${m.kind==='payok'?'✓ ':''}${esc(m.text)}</div><div class="mc-at">${esc(U.fmtDT(m.at))}</div></div>`;
 if(m.kind!=='pay')return '';const lo=loans().find(x=>x.share&&CHAT[x.id]&&CHAT[x.id].msgs.some(y=>y.id===m.id))||l,st=lo?payDecision(lo,m.id):'';
 return `<div class="mc theirs paycard"><div class="pc-h">${I('cash','sm')}<span>Says they paid</span></div><div class="pc-a">${money(m.amt)}</div><div class="pc-s">${esc(fmtMethod(m.method))} · ${esc(U.fmtShort(m.pdate||m.at.slice(0,10)))}</div>${m.img?`<img class="mc-img" src="${esc(m.img)}" alt="Payment screenshot" data-mcimg>`:''}${m.text?`<div class="mc-t" dir="auto">${esc(m.text)}</div>`:''}
  ${st?`<div class="pc-st ${st}">${st==='payok'?'Confirmed and added':'Marked as not received'}</div>`:lo?`<button class="btn sm primary pc-go" data-act="pay-review" data-id="${esc(lo.id)}" data-m="${esc(m.id)}">Check payment</button>`:''}<div class="mc-at">${esc(U.fmtDT(m.at))}</div></div>`;}
async function openPayReview(lid,mid){const l=getLoan(lid);if(!l||!l.share)return;const tok=l.share.tok;let m=MC[tok]&&MC[tok][mid];
 if(!m)try{await busy('Loading the payment…',()=>msgSync(tok));m=MC[tok]&&MC[tok][mid];}catch(e){toast(e.message,'error');return;}
 if(!m){toast('This payment message was not found','error');return;}const done=payDecision(l,mid),who=counterparty(l);
 const el=Sheet.open('Check payment',`<div class="pyr-top"><span>${esc(who)} says they paid</span><b>${money(m.amt)}</b><small>${esc(fmtMethod(m.method))} · ${esc(U.fmtDate(m.pdate||m.at.slice(0,10)))} · sent ${esc(U.fmtDT(m.at))}</small></div>
 ${m.img?`<img class="pr-img" src="${esc(m.img)}" alt="Payment screenshot" data-prz>`:`<div class="note">${I('info')}<div>No screenshot was sent with this payment.</div></div>`}${m.text?`<div class="pr-note" dir="auto">“${esc(m.text)}”</div>`:''}
 ${done?`<div class="slip-ok">${I('check','sm')}${done==='payok'?'Already confirmed and added.':'Already marked as not received.'}</div><div class="sheet-actions"><button class="btn primary" data-act="sheet-close">Done</button></div>`:
 `<p class="hint">First check your ${esc(fmtMethod(m.method))} or bank app that the money has arrived.</p><div class="sheet-actions"><button class="btn secondary" id="pr-no">Not received</button><button class="btn primary" id="pr-ok">${I('check','sm')}Received, add it</button></div>`}`);
 const z=el.querySelector('[data-prz]');if(z)z.addEventListener('click',()=>openViewer(null,z.src));if(done)return;
 el.querySelector('#pr-ok').addEventListener('click',e=>btnBusy(e.currentTarget,'Preparing…',async()=>{let rid=null;
  if(m.img)try{rid=await Files.add(dataFile(m.img,'payment.jpg'));}catch(er){}
  Sheet.closeAll();const t=U.today(),meth=METHODS.includes(m.method)?m.method:m.method==='Raast'?'Bank transfer':'Other';
  openTx({type:'receive',loanId:l.id,amount:String(m.amt/100),date:m.pdate&&m.pdate<=t?m.pdate:t,method:meth,note:`Paid via hisaab link${m.text?': '+m.text.slice(0,120):''}`,receipts:rid?[rid]:[],payMsg:{lid:l.id,tok,id:m.id,amt:m.amt}});
  toast('Check the details and save. They will be told it is confirmed.','info');}));
 el.querySelector('#pr-no').addEventListener('click',async()=>{const why=await askText('Not received',`This note is sent to ${who} on the link.`,'text');if(why==null)return;
  const ok=await busy('Sending…',()=>payDecide({lid:l.id,tok,id:m.id,amt:m.amt},false,why.trim()));if(ok){Sheet.closeAll();render();}});}
async function payDecide(pm,ok,why){const m={id:newMsgId(),from:'owner',at:new Date().toISOString(),kind:ok?'payok':'payno',ref:pm.id,amt:pm.amt,
  text:ok?`Payment of ${fmtMoney(pm.amt)} received and added to the hisaab. Thank you.`:`Payment of ${fmtMoney(pm.amt)} has not been received yet${why?': '+why:''}.`};
 try{await msgPost(pm.tok,m);(MC[pm.tok]=MC[pm.tok]||{})[m.id]=m;const c=CHAT[pm.lid]||(CHAT[pm.lid]={msgs:[]});c.msgs.push({id:m.id,from:'owner',at:m.at,kind:m.kind,ref:m.ref,amt:m.amt});
  toast(ok?'Confirmed. They can see it on the link.':'Sent. They can see your note on the link.','success');return true;}catch(e){toast(e.message+'. The answer was not sent.','error');return false;}}
document.addEventListener('DOMContentLoaded',()=>{const _ts=txSave;txSave=function(){const pm=TX&&TX.payMsg,n=S.transactions.length,r=_ts.apply(this,arguments);if(pm&&S.transactions.length>n)payDecide(pm,true);return r;};});
/* show waiting payments everywhere a reply shows */
loanExtras=(function(orig){return function(l){const P=pendingPays(l);return P.map(m=>`<button class="rem-strip payq" data-act="pay-review" data-id="${esc(l.id)}" data-m="${esc(m.id)}">${I('cash','sm')}<span class="rs-m">${esc(counterparty(l))} says they paid ${money(m.amt)}<small class="rs-seen">${esc(fmtMethod(m.method))} · tap to check and add</small></span>${I('chevR','sm')}</button>`).join('')+orig(l);};})(loanExtras);
reminderItems=(function(orig){return function(){const a=orig(),t=U.today();
 loans().filter(l=>l.share).forEach(l=>pendingPays(l).forEach(m=>a.unshift({key:'pay:'+m.id,kind:'reply',payId:m.id,date:t,days:0,loan:l,title:`${counterparty(l)} says they paid ${fmtMoney(m.amt)}`,text:'Check it and add it to the hisaab',snoozed:false,dismissed:false})));
 recurDue().filter(r=>!r.auto).forEach(r=>a.push({key:`recur:${r.id}:${U.today().slice(0,7)}`,kind:'recur',rid:r.id,date:t,days:0,title:`${r.name}: ${fmtMoney(r.amt)}`,text:`Monthly ${r.type==='income'?'income':'expense'} due on the ${dayLabel(r.day)}`,snoozed:false,dismissed:false}));return a;};})(reminderItems);

/* ---------------- Monthly entries ---------------- */
const recurs=()=>(S.settings.recur||[]).filter(r=>r&&!r.deleted);
const dayLabel=d=>d>=31?'last day':d+(d%10===1&&d!==11?'st':d%10===2&&d!==12?'nd':d%10===3&&d!==13?'rd':'th');
function recurDate(r,mk){mk=mk||U.today().slice(0,7);const last=+U.addDays(U.addMonths(mk+'-01',1),-1).slice(8);return mk+'-'+U.pad(Math.min(r.day>=31?last:r.day,last));}
function recurDue(){const mk=U.today().slice(0,7),t=U.today();if(BOOK&&false)return [];return recurs().filter(r=>r.on!==false&&r.last!==mk&&recurDate(r,mk)<=t&&(!r.from||r.from<=mk));}
function recurTx(r){const mk=U.today().slice(0,7);return {id:U.uid('tx'),type:r.type,category:r.cat,amountPaisa:r.amt,date:recurDate(r,mk),method:ACCT_OF[r.acct]||'Cash',note:r.name,source:'recurring',recurId:r.id,createdAt:new Date().toISOString()};}
function recurAdd(id,quiet){const r=recurs().find(x=>x.id===id),mk=U.today().slice(0,7);if(!r||r.last===mk)return false;
 const ok=commit(s=>{const x=(s.settings.recur||[]).find(y=>y.id===id);if(!x||x.last===mk)return;s.transactions.push(recurTx(x));x.last=mk;audit('create','transaction','',`Monthly entry: ${x.name} ${fmtMoney(x.amt)}`);});
 if(ok&&!quiet){toast(`${r.name} added: ${fmtMoney(r.amt)}`,'success');render();}return ok;}
function recurSkip(id){const mk=U.today().slice(0,7);if(commit(s=>{const x=(s.settings.recur||[]).find(y=>y.id===id);if(x){x.last=mk;x.skipped=mk;}})){toast('Skipped for this month','info');render();}}
const RecurAuto={run(){if(!Session.uid||Sync.firstLoad||Lock.locked)return;const A=recurDue().filter(r=>r.auto);if(!A.length)return;let n=0;A.forEach(r=>{if(recurAdd(r.id,true))n++;});
 if(n){toast(n===1?`${A[0].name} added for this month (${fmtMoney(A[0].amt)})`:`${n} monthly entries added`,'success');render();}}};
document.addEventListener('DOMContentLoaded',()=>{setTimeout(()=>RecurAuto.run(),4000);setInterval(()=>RecurAuto.run(),60000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)setTimeout(()=>RecurAuto.run(),1500);});});
function recurCard(){const D=recurDue().filter(r=>!r.auto);if(!D.length)return '';
 return `<section class="card recur-card">${cardH('Monthly entries ready',`<a class="lnk" href="#/recur">All</a>`)}<div class="list">${D.map(r=>`<div class="li static"><div class="li-ic ${r.type==='income'?'in':'out'}">${I('calendar')}</div><div class="li-main"><div class="li-t">${esc(r.name)}</div><div class="li-s">${money(r.amt)} · ${esc((ACCTS.find(a=>a[0]===r.acct)||[0,'Cash'])[1])} · due ${esc(U.fmtShort(recurDate(r)))}</div></div><div class="li-r rc-btns"><button class="btn sm primary" data-act="recur-add" data-id="${esc(r.id)}">Add</button><button class="btn sm secondary" data-act="recur-skip" data-id="${esc(r.id)}">Skip</button></div></div>`).join('')}</div></section>`;}
replyStrip=(function(orig){return function(){return orig()+recurCard();};})(replyStrip);
function vRecur(){const R=recurs().sort((a,b)=>a.day-b.day),mk=U.today().slice(0,7);
 return moreBack()+head('Monthly entries','Rent, salary, school fees and bills that come every month',`<button class="btn primary" data-act="recur-new">${I('plus')}Add</button>`)+
 `<section class="card">${R.length?`<div class="list">${R.map(r=>{const st=r.last===mk?(r.skipped===mk?'Skipped this month':'Added this month'):recurDate(r,mk)<=U.today()?(r.auto?'Being added':'Waiting for you'):`Next on ${U.fmtShort(recurDate(r,mk))}`;
  return `<button class="li" data-act="recur-edit" data-id="${esc(r.id)}"><div class="li-ic ${r.type==='income'?'in':'out'}">${I(r.type==='income'?'down':'up')}</div><div class="li-main"><div class="li-t">${esc(r.name)}${r.on===false?' <span class="badge">Paused</span>':''}</div><div class="li-s">Every month on the ${dayLabel(r.day)} · ${r.auto?'added by itself':'asks first'} · ${esc(st)}</div></div><div class="li-r"><b class="${r.type==='income'?'pos':''}">${money(r.amt)}</b></div></button>`;}).join('')}</div>`:
  emptyState('calendar','No monthly entries yet','Add rent, salary, school fees or a committee. Each month they are added for you, or you are asked first.',`<button class="btn primary" data-act="recur-new">${I('plus')}Add a monthly entry</button>`)}</section>`;}
function openRecur(id,pre){const r=id?recurs().find(x=>x.id===id):Object.assign({type:'expense',name:'',amt:0,cat:'',acct:'cash',day:1,auto:false,on:true},pre||{});if(!r)return;
 const cats=t=>(t==='income'?S.categories.income:S.categories.expense).filter(c=>!c.deleted&&!c.archived);
 const el=Sheet.open(id?'Edit monthly entry':'New monthly entry',`<form id="rcf" novalidate><div class="seg" role="radiogroup">${[['expense','Money out'],['income','Money in']].map(([v,l])=>`<button type="button" class="${r.type===v?'on':''}" data-t="${v}">${l}</button>`).join('')}</div>
 <label class="field"><span>Name</span><input name="name" maxlength="40" value="${esc(r.name)}" placeholder="e.g. House rent, Salary, School fee"></label>
 <label class="field"><span>Amount (Rs)</span><input name="amt" inputmode="decimal" value="${r.amt?r.amt/100:''}" autocomplete="off"></label>
 <label class="field"><span>Kind</span><select name="cat" id="rc-cat">${opts(cats(r.type).map(c=>[c.id,c.name]),r.cat)}</select></label>
 <label class="field"><span>Account</span><select name="acct">${opts(ACCTS.map(a=>[a[0],a[1]]),r.acct)}</select></label>
 <label class="field"><span>Day of the month</span><select name="day">${opts(Array.from({length:28},(_,i)=>[i+1,dayLabel(i+1)]).concat([[31,'Last day of the month']]),r.day)}</select></label>
 <label class="set-row"><div><div class="t">Add by itself</div><div class="s">Off: you get a reminder and add it with one tap.</div></div><input type="checkbox" name="auto" ${r.auto?'checked':''}></label>
 ${id?`<label class="set-row"><div><div class="t">Active</div><div class="s">Turn off to pause it.</div></div><input type="checkbox" name="on" ${r.on!==false?'checked':''}></label>`:''}<div id="rc-err"></div>
 <div class="sheet-actions">${id?`<button type="button" class="btn danger-ghost" id="rc-del">${I('trash','sm')}Delete</button>`:`<button type="button" class="btn secondary" data-act="sheet-close">Cancel</button>`}<button class="btn primary">Save</button></div></form>`);
 let type=r.type;const f=el.querySelector('#rcf');
 f.querySelectorAll('[data-t]').forEach(b=>b.addEventListener('click',()=>{type=b.dataset.t;f.querySelectorAll('[data-t]').forEach(x=>x.classList.toggle('on',x===b));el.querySelector('#rc-cat').innerHTML=opts(cats(type).map(c=>[c.id,c.name]),'');}));
 f.addEventListener('submit',e=>{e.preventDefault();const name=f.name.value.trim(),a=U.parseAmount(f.amt.value),errs=[];if(!name)errs.push('Write a name');if(!a.ok||a.value<=0)errs.push('Enter the amount');
  if(errs.length){el.querySelector('#rc-err').innerHTML=`<div class="errors">${errs.join('<br>')}</div>`;return;}
  const mk=U.today().slice(0,7),d={type,name:name.slice(0,40),amt:a.value,cat:f.cat.value,acct:f.acct.value,day:+f.day.value,auto:f.auto.checked,on:f.on?f.on.checked:true};
  if(commit(s=>{s.settings.recur=s.settings.recur||[];if(id){const x=s.settings.recur.find(y=>y.id===id);Object.assign(x,d);}else{const x=Object.assign({id:U.uid('rc'),from:mk},d);
   if(pre&&pre.fromTx&&recurDate(x,mk)<=U.today())x.last=mk;s.settings.recur.push(x);}audit(id?'update':'create','settings','',`Monthly entry: ${d.name}`);})){Sheet.close(el);toast(id?'Saved':'Monthly entry added','success');render();setTimeout(()=>RecurAuto.run(),300);}});
 const del=el.querySelector('#rc-del');if(del)del.addEventListener('click',async()=>{const ok=await confirmBox({title:'Delete this monthly entry?',body:'Entries already added stay in History. It will not be added again.',ok:'Delete',danger:true});if(!ok)return;
  if(commit(s=>{const x=(s.settings.recur||[]).find(y=>y.id===id);if(x)x.deleted=true;audit('delete','settings','','Deleted monthly entry '+r.name);})){Sheet.closeAll();toast('Deleted','success');render();}});}
document.addEventListener('DOMContentLoaded',()=>{const _od=openTxDetail;openTxDetail=function(id){const r=_od.apply(this,arguments);const t=S.transactions.find(x=>x.id===id);
 if(t&&!t.voided&&!t.loanId&&(t.type==='expense'||t.type==='income')&&!t.recurId){const top=Sheet.stack[Sheet.stack.length-1],el=top&&top.el,act=el&&el.querySelector('.sheet-actions');
  if(act){act.insertAdjacentHTML('beforebegin',`<button class="btn secondary block rc-from" style="margin-bottom:10px">${I('calendar','sm')}Repeat every month</button>`);
   el.querySelector('.rc-from').addEventListener('click',()=>{const acct=Object.keys(ACCT_OF).find(k=>ACCT_OF[k]===t.method)||'cash';Sheet.close(el);openRecur(null,{type:t.type,name:t.note||catName(t),amt:t.amountPaisa,cat:t.category,acct,day:Math.min(28,+t.date.slice(8)),fromTx:true});});}}return r;};});

/* ---------------- Reading a shop bill from a photo ---------------- */
function parseShopBill(text){const raw=String(text||''),lines=raw.split(/\n/).map(x=>x.trim()).filter(Boolean);
 const nums=x=>(String(x).replace(/(?<=\d)[oO]|[oO](?=\d)/g,'0').match(/\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?/g)||[]).map(v=>Math.round(parseFloat(v.replace(/,/g,''))*100)).filter(v=>v>0&&v<1e10);
 const KEYS=[/grand\s*total/i,/net\s*(total|amount|payable|bill)/i,/(total\s*)?amount\s*(payable|due)|payable\s*amount|total\s*payable/i,/\btotal\b/i,/bill\s*amount|\bamount\b|\brs\b/i];
 const skip=/sub\s*-?\s*total|discount|saving|change|tender|cash\s*received|qty|quantity|items?\b|gst|tax|vat|fbr|pos\s*fee|service/i;let amount=0;
 for(const k of KEYS){for(let i=lines.length-1;i>=0;i--){const ln=lines[i];if(!k.test(ln)||(k!==KEYS[0]&&skip.test(ln)))continue;let n=nums(ln.replace(/\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}/g,''));if(!n.length&&lines[i+1])n=nums(lines[i+1]);const v=n.filter(x=>x<1e9).pop();if(v){amount=v;break;}}if(amount)break;}
 if(!amount){const dec=lines.filter(l=>/\d\.\d{2}\b/.test(l)&&!/\d{9,}/.test(l)).flatMap(nums);if(dec.length)amount=Math.max(...dec);}
 let date='',m;const t=U.today(),M={jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12},mkd=(y,mo,d)=>{y=+y<100?2000+ +y:+y;const s=`${y}-${U.pad(+mo)}-${U.pad(+d)}`;return U.validDate(s)&&s<=t&&U.daysBetween(s,t)<=400?s:'';};
 if((m=raw.match(/\b(20\d{2})[\/.-](\d{1,2})[\/.-](\d{1,2})\b/)))date=mkd(m[1],m[2],m[3]);
 if(!date&&(m=raw.match(/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})\b/)))date=mkd(m[3],m[2],m[1])||mkd(m[3],m[1],m[2]);
 if(!date&&(m=raw.toLowerCase().match(/\b(\d{1,2})[\s-]*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s,-]*(\d{2,4})\b/)))date=mkd(m[3],M[m[2]],m[1]);
 const shopL=lines.slice(0,5).find(l=>(l.match(/[a-z]/gi)||[]).length>=3&&!/invoice|receipt|bill\b|tax|ntn|strn|date|time|tel|ph[:#.\s]|phone|cashier|www|http|pos\b|order|customer|welcome/i.test(l));
 const shop=shopL?shopL.replace(/[^\w\s&'.-]/g,' ').replace(/\s+/g,' ').trim().slice(0,40).toLowerCase().replace(/\b\w/g,c=>c.toUpperCase()):'';
 let cat='';try{const words=raw.toLowerCase().replace(/[^a-z\s]/g,' ').split(/\s+/).filter(w=>w.length>2);cat=askCats(words,'out').ids[0]||'';}catch(e){}
 return {amount,date,shop,cat};}
function billImage(file){return new Promise((res,rej)=>{const fr=new FileReader();fr.onerror=()=>rej(new Error('Could not read the photo'));fr.onload=()=>{const im=new Image();im.onerror=()=>rej(new Error('This file is not a picture'));
 im.onload=()=>{const k=Math.min(1,1800/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement('canvas');c.width=Math.round(im.naturalWidth*k);c.height=Math.round(im.naturalHeight*k);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);res(c.toDataURL('image/jpeg',.85));};im.src=fr.result;};fr.readAsDataURL(file);});}
function ocrText(b64){return new Promise(res=>{if(!(window.AndroidBridge&&AndroidBridge.ocrImage)){res(undefined);return;}let done=false;const fin=v=>{if(done)return;done=true;window.MFOcr=null;res(v);};
 window.MFOcr=t=>fin(t||'');setTimeout(()=>fin(''),30000);try{AndroidBridge.ocrImage(b64);}catch(e){fin('');}});}
function scanBill(){const inp=document.createElement('input');inp.type='file';inp.accept='image/*';inp.style.display='none';document.body.appendChild(inp);Lock.hold=Date.now()+300000;
 inp.addEventListener('change',async()=>{const f=inp.files&&inp.files[0];inp.remove();if(!f)return;const bid=Busy.show('Reading the bill…');
  try{const url=await billImage(f),text=await ocrText(url.split(',')[1]),P=parseShopBill(text||'');let rid=null;
   try{rid=await Files.add(dataFile(url,'bill.jpg'));}catch(e){}
   Busy.hide(bid);const fill={amount:P.amount?String(P.amount/100):'',date:P.date||U.today(),note:P.shop||'',category:P.cat||''};
   if(TX&&TX.type==='expense'&&TX.step===2){Object.keys(fill).forEach(k=>{if(fill[k])TX[k]=fill[k];});TX.receipts=(TX.receipts||[]).concat(rid?[rid]:[]);txRender();}
   else{if(TX)Sheet.close(TX.el);setTimeout(()=>openTx(Object.assign({type:'expense',receipts:rid?[rid]:[]},Object.fromEntries(Object.entries(fill).filter(([,v])=>v)))),TX?260:0);}
   toast(text===undefined?'Reading bills works in the Android app. The photo is attached; type the amount.':P.amount?`Read ${fmtMoney(P.amount)}${P.shop?' at '+P.shop:''} from the bill. Check it and save.`:'Could not read the amount clearly. The photo is attached; please type it.',P.amount?'success':'info');}
  catch(e){Busy.hide(bid);toast(e.message||'Could not read the bill','error');}});inp.click();}
document.addEventListener('DOMContentLoaded',()=>{const _tr=txRender;txRender=function(){_tr.apply(this,arguments);if(!TX||!TX.el)return;const body=Sheet.body(TX.el),steps=body&&body.querySelector('.steps');if(!steps)return;
 if(TX.step===1&&S.settings.trackExpenses)steps.insertAdjacentHTML('afterend',`<button type="button" class="scan-tile" data-act="scan-bill">${I('camera')}<span><b>Scan a shop bill</b><small>Take a photo. The amount, date and shop are filled in for you.</small></span>${I('chevR','sm')}</button>`);
 if(TX.step===2&&TX.type==='expense')steps.insertAdjacentHTML('afterend',`<button type="button" class="scan-mini" data-act="scan-bill">${I('camera','sm')}Fill from a bill photo</button>`);};});

/* ---------------- Bank messages that are not real payments, or not my accounts ---------------- */
const SMS_PROMO=/(cash ?back|offer|discount|% off|reward|bonus|\bwin\b|jeet|lucky|promo|chance|apply now|get loan|click here|download app|subscribe|ya zyada|ya ziada|up ?to rs|t&c|terms apply|limited time)/i,
 SMS_DONE=/(debited|credited|received|has been|sent to|transferred|withdrawn|charged|deducted|paid (to|at|for)|deposited|successful)/i;
const smsIgnores=()=>(S.settings.smsIgnore||[]).filter(x=>x&&String(x).trim().length>=3);
const smsIgnored=body=>{const low=String(body||'').toLowerCase();return smsIgnores().find(k=>low.includes(String(k).toLowerCase().trim()));};
const smsPromo=body=>SMS_PROMO.test(body)&&!SMS_DONE.test(body);
parseBankSms=(function(orig){return function(raw){if(!raw||smsPromo(raw)||smsIgnored(raw))return null;return orig.apply(this,arguments);};})(parseBankSms);
function pushIgnoreToPhone(){try{if(window.AndroidBridge&&AndroidBridge.setSmsIgnore)AndroidBridge.setSmsIgnore(JSON.stringify(smsIgnores()));}catch(e){}}
document.addEventListener('DOMContentLoaded',()=>{setTimeout(pushIgnoreToPhone,3000);setInterval(pushIgnoreToPhone,120000);});
/* "ATIF ALI A/C *0863 is debited…" gives the name and the account ending */
function smsOwnerParts(text){const s=String(text||''),out=[];let m;
 if((m=s.match(/^\s*(?:dear\s+)?([A-Z][A-Z.]+(?:\s+[A-Z][A-Z.]+){0,3})\s*,?\s+(?:[aA]\/[cC]|[aA]cct|[aA]ccount)/)))out.push(m[1].trim());
 (s.match(/(?:a\/c|acct|account|card)\s*(?:no\.?\s*)?[*xX#.]*\s*([0-9]{3,6}\*+[0-9]{3,6}|\*+\s?[0-9]{3,5}|[xX]{2,}[0-9]{3,5})/gi)||[]).forEach(x=>{const k=x.replace(/^(a\/c|acct|account|card)\s*(no\.?\s*)?/i,'').trim();if(k&&!out.includes(k))out.push(k);});
 return out;}
function openNotMine(id){const t=S.transactions.find(x=>x.id===id);if(!t)return;const text=(t.sms||[]).map(x=>x.t).join('\n');const parts=smsOwnerParts(text);
 const el=Sheet.open('Not my account',`<p class="lead">Messages from these will no longer be added. Choose what identifies the other person’s account.</p>
 ${parts.length?`<div class="nm-list">${parts.map((p,i)=>`<label class="set-row"><div><div class="t" dir="ltr">${esc(p)}</div><div class="s">${/\d/.test(p)?'Account number ending':'Account holder name'}</div></div><input type="checkbox" data-nm="${esc(p)}" ${i===0?'checked':''}></label>`).join('')}</div>`:''}
 <label class="field"><span>Or type a name or account ending</span><input id="nm-x" maxlength="40" placeholder="e.g. ATIF ALI or *0863" autocomplete="off"></label>
 <label class="set-row"><div><div class="t">Remove this entry</div><div class="s">It goes to the recycle bin.</div></div><input type="checkbox" id="nm-del" checked></label>
 <div id="nm-err"></div><div class="sheet-actions"><button class="btn secondary" data-act="sheet-close">Cancel</button><button class="btn primary" id="nm-go">Stop adding these</button></div>`);
 el.querySelector('#nm-go').addEventListener('click',()=>{const keys=[...el.querySelectorAll('[data-nm]:checked')].map(x=>x.dataset.nm);const x=el.querySelector('#nm-x').value.trim();if(x)keys.push(x);
  if(!keys.length||keys.some(k=>k.length<3)){el.querySelector('#nm-err').innerHTML='<div class="errors">Choose or type at least one name or account ending (3 letters or more)</div>';return;}
  const del=el.querySelector('#nm-del').checked,now=new Date().toISOString(),low=keys.map(k=>k.toLowerCase());
  const others=S.transactions.filter(y=>!y.voided&&y.id!==id&&y.source==='sms-auto'&&(y.sms||[]).some(m=>low.some(k=>String(m.t).toLowerCase().includes(k))));
  if(commit(s=>{s.settings.smsIgnore=[...new Set((s.settings.smsIgnore||[]).concat(keys))].slice(0,30);if(del){const T=s.transactions.find(y=>y.id===id);T.voided=true;T.voidedAt=now;T.voidReason='Not my account';}
   audit('update','settings','','Ignoring bank messages for '+keys.join(', '));})){pushIgnoreToPhone();Sheet.closeAll();
   toast(`Messages for ${keys.join(', ')} will no longer be added`,'success');render();
   if(others.length)setTimeout(async()=>{const r=await confirmBox({title:`Remove ${others.length} more entr${others.length>1?'ies':'y'}?`,body:`${others.length} other entr${others.length>1?'ies were':'y was'} added from the same account (${others.slice(0,3).map(y=>fmtMoney(y.amountPaisa)+' on '+U.fmtShort(y.date)).join(', ')}${others.length>3?'…':''}). They go to the recycle bin.`,ok:'Remove them',danger:true});
    if(r&&commit(s=>{others.forEach(o=>{const T=s.transactions.find(y=>y.id===o.id);if(T){T.voided=true;T.voidedAt=now;T.voidReason='Not my account';}});audit('delete','transaction','',`Removed ${others.length} entries from another person's account`);})){toast('Removed. They are in the recycle bin.','success');render();}},400);}});}
function ignoreRow(){const L=smsIgnores();return `<div class="set-row"><div><div class="t">Not my accounts</div><div class="s">${L.length?L.map(esc).join(', ')+'. Their bank messages are not added.':'Messages from these are not added. Open an entry from someone else’s account and tap “Not my account”.'}</div></div>${L.length?`<button class="btn sm secondary" data-act="nm-manage">Edit</button>`:''}</div>`;}
function manageIgnores(){const draw=()=>{const L=smsIgnores();return L.length?`<div class="bw-list">${L.map(k=>`<div class="bw-row"><span class="bw-m"><b dir="ltr">${esc(k)}</b><small>Bank messages are not added</small></span><button class="btn sm secondary" data-rm="${esc(k)}">Add again</button></div>`).join('')}</div>`:'<p class="quiet">Nothing is being skipped.</p>';};
 const el=Sheet.open('Not my accounts','<div id="nmm"></div><div class="sheet-actions"><button class="btn primary" data-act="sheet-close">Done</button></div>'),box=el.querySelector('#nmm');
 const wire=()=>{box.innerHTML=draw();box.querySelectorAll('[data-rm]').forEach(b=>b.addEventListener('click',()=>{if(commit(s=>{s.settings.smsIgnore=(s.settings.smsIgnore||[]).filter(x=>x!==b.dataset.rm);}))
  {pushIgnoreToPhone();toast(`Messages for ${b.dataset.rm} will be added again`,'success');wire();}}));};wire();}
document.addEventListener('DOMContentLoaded',()=>{const _od=openTxDetail;openTxDetail=function(id){const r=_od.apply(this,arguments);const t=S.transactions.find(x=>x.id===id);
 if(t&&!t.voided&&t.source==='sms-auto'){const top=Sheet.stack[Sheet.stack.length-1],el=top&&top.el,box=el&&el.querySelector('.sms-box');
  if(box&&!el.querySelector('.nm-btn')){box.insertAdjacentHTML('afterend',`<button class="btn secondary block nm-btn" style="margin:-4px 0 14px">${I('x','sm')}Not my account</button>`);el.querySelector('.nm-btn').addEventListener('click',()=>{Sheet.close(el);openNotMine(id);});}}return r;};});
