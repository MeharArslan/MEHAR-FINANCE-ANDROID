/* Mehar Finance 2.9.12
   1. Categories that learn from your own earlier entries (manual entries, SMS entries, voice)
   2. A warning when an account goes below zero
   3. Voice entry in Urdu or English, with the account and new names understood */

/* ---------------- 1. Categories that learn ---------------- */
const CAT_SKIP=new Set('SMS HBL UBL MEEZAN MCB ABL NBP JAZZCASH EASYPAISA JAZZ EASY CASH TRANSFER FUND MONEY ONLINE MOBILE APP RAAST IBFT WALLET DIGITAL LIMITED LTD PVT'.split(' '));
function catTokens(text){return String(text||'').toUpperCase().replace(/[^A-Z\s]/g,' ').split(/\s+/).filter(w=>w.length>2&&!STOPW.has(w)&&!CAT_SKIP.has(w));}
/* the category you used most for entries with the same words (a name, a shop, "petrol") */
function histCat(dir,text){
 const tk=catTokens(text);if(!tk.length)return '';const type=dir==='in'?'income':'expense',list=type==='income'?S.categories.income:S.categories.expense,score={};let n=0;
 for(let i=S.transactions.length-1;i>=0&&n<800;i--){const t=S.transactions[i];
  if(t.voided||t.type!==type||t.collect||t.bc||OTHER_CAT.includes(t.category)||!list.some(c=>c.id===t.category))continue;n++;
  const tt=new Set(catTokens([t.note,t.label,t.reference].join(' ')));let hit=0;tk.forEach(w=>{if(tt.has(w))hit++;});if(hit)score[t.category]=(score[t.category]||0)+hit;}
 let best='',bs=0;for(const [c,v] of Object.entries(score))if(v>bs){best=c;bs=v;}return best;}
/* your own corrections first, then what you did before */
function learnedCat(dir,text){const R=S.settings.catRules||{},up=String(text||'').toUpperCase(),list=dir==='in'?S.categories.income:S.categories.expense;
 for(const k of Object.keys(R).sort((a,b)=>b.length-a.length))if(k&&up.includes(k)&&list.some(c=>c.id===R[k]))return R[k];
 return histCat(dir,text);}

/* new entry form: writing the note picks the category you used before */
let CAT_GUESS=null;
document.addEventListener('change',e=>{const s=e.target;if(e.isTrusted&&s&&s.name==='category'&&s.closest&&s.closest('#txf')&&TX){TX.catTouched=true;const h=document.getElementById('cat-learn');if(h)h.remove();}},true);
document.addEventListener('input',e=>{const n=e.target;if(!n||n.name!=='note'||!n.closest||!n.closest('#txf')||!TX||TX.catTouched||(TX.type!=='expense'&&TX.type!=='income'))return;
 clearTimeout(CAT_GUESS);CAT_GUESS=setTimeout(()=>{const f=n.closest('#txf'),sel=f&&f.querySelector('[name=category]');if(!sel)return;const g=learnedCat(TX.type==='income'?'in':'out',n.value);
  if(!g||g===sel.value||![...sel.options].some(o=>o.value===g))return;const prev=sel.value;sel.value=g;TX.category=g;
  let h=document.getElementById('cat-learn');if(!h){h=document.createElement('p');h.id='cat-learn';h.className='cat-learn';sel.closest('.field').after(h);}
  h.innerHTML=`${I('check','sm')}<span>Picked <b>${esc(catName({type:TX.type,category:g}))}</b> from your earlier entries</span><button type="button" data-prev="${esc(prev)}">Undo</button>`;
  h.querySelector('button').addEventListener('click',b=>{sel.value=b.currentTarget.dataset.prev;TX.category=sel.value;TX.catTouched=true;h.remove();});},450);},true);

/* ---------------- 2. Below-zero warning ---------------- */
function negAccts(){if(!S.cash||!S.cash.at)return [];const a=cashNow().acc;return ACCTS.map(([k])=>k).filter(k=>a[k]<0);}
const _commit8=commit;
commit=function(fn){let before=[];try{before=negAccts();}catch(e){}const ok=_commit8(fn);
 if(ok){try{const fresh=negAccts().filter(k=>!before.includes(k));if(fresh.length)setTimeout(()=>negWarn(fresh),400);}catch(e){}}return ok;};
const acctLabel=k=>(ACCTS.find(a=>a[0]===k)||[k,k])[1];
function negWarn(keys){const c=cashNow();if(document.querySelector('.sheet .neg-sheet'))return;
 const rows=keys.map(k=>{const recent=c.list.filter(([t])=>acctOf(t.method)===k).slice(-3).reverse();
  return `<div class="neg-acc"><div class="neg-h"><b>${esc(acctLabel(k))}</b><span class="neg">${esc(pm(c.acc[k]))}</span></div>${recent.length?`<p class="hint">Latest entries in ${esc(acctLabel(k))}:</p><div class="list">${recent.map(([t,a])=>`<button class="li" data-act="tx-detail" data-id="${esc(t.id)}"><div class="li-main"><div class="li-t">${esc(txLabel(t,t.loanId?getLoan(t.loanId):null))}</div><div class="li-s">${esc(U.fmtDate(t.date))}${t.note?' · '+esc(t.note.slice(0,40)):''}</div></div><div class="li-a ${a<0?'neg':'pos'}">${esc(pm(Math.abs(a)))}</div></button>`).join('')}</div>`:''}</div>`;}).join('');
 Sheet.open('Balance below zero',`<div class="neg-sheet"><div class="note warn">${I('alert')}<div>Money in an account can’t go below zero. Usually one entry has the wrong account, for example money that came into the bank saved as cash. Tap an entry to check it.</div></div>${rows}</div><div class="sheet-actions"><button class="btn secondary" data-act="sheet-close">OK</button><a class="btn primary" href="#/balance" data-act="sheet-close">See my balance</a></div>`);}
/* a note on the balance page while an account is below zero */
const _vBalance8=vBalance;
vBalance=function(){const h=_vBalance8();const n=negAccts();if(!n.length)return h;
 const msg=`<div class="note warn neg-note">${I('alert')}<div><b>${n.map(acctLabel).join(' and ')} below zero.</b> An entry probably has the wrong account. Open the entries below and correct the account instead of changing your balance.</div></div>`;
 const i=h.indexOf('</section>');return i<0?msg+h:h.slice(0,i+10)+msg+h.slice(i+10);};

/* ---------------- 3. Voice in Urdu or English ---------------- */
const UR_WORDS=[['جاز کیش',' jazzcash '],['ایزی پیسہ',' easypaisa '],['ایزی پیسے',' easypaisa '],['مل گئے',' mil gaye '],['واپس کیے',' wapas kiye '],['واپس کئے',' wapas kiye '],['واپس دیے',' wapas diye '],['واپس ملے',' wapas mile '],
 ['کو',' ko '],['سے',' se '],['نے',' ne '],['دیے',' diye '],['دیئے',' diye '],['دئیے',' diye '],['دیا',' diya '],['لیے',' liye '],['لئے',' liye '],['لیا',' liya '],['ملے',' mile '],['واپس',' wapas '],['ادھار',' udhaar '],['قسط',' qist '],
 ['خرچ',' kharch '],['پٹرول',' petrol '],['پیٹرول',' petrol '],['بینک',' bank '],['بنک',' bank '],['کیش',' cash '],['نقد',' cash '],['روپے',' rupay '],['روپیہ',' rupay '],['بل',' bill '],['کھانا',' khana '],['دوائی',' dawai '],['دوا',' dawai '],['راشن',' rashan '],['کرایہ',' kiraya '],['تنخواہ',' tankhwah '],['بجلی',' bijli '],['گیس',' gas '],['دودھ',' doodh '],['کرایا',' kiraya ']];
const NUM_W={ek:1,one:1,aik:1,do:2,two:2,teen:3,three:3,char:4,chaar:4,four:4,panch:5,paanch:5,five:5,chay:6,chhe:6,che:6,six:6,saat:7,seven:7,aath:8,aat:8,eight:8,nau:9,nine:9,das:10,dus:10,ten:10,pandra:15,fifteen:15,bees:20,twenty:20,pachees:25,tees:30,thirty:30,chalees:40,forty:40,pachas:50,pachaas:50,fifty:50,saath:60,sixty:60,sattar:70,assi:80,nabbe:90,
 'ایک':1,'دو':2,'تین':3,'چار':4,'پانچ':5,'چھ':6,'سات':7,'آٹھ':8,'نو':9,'دس':10,'پندرہ':15,'بیس':20,'پچیس':25,'تیس':30,'چالیس':40,'پچاس':50,'ساٹھ':60,'ستر':70,'اسی':80,'نوے':90,dedh:1.5,derh:1.5,dhai:2.5,adhai:2.5,'ڈیڑھ':1.5,'ڈھائی':2.5};
const NUM_M={sau:100,so:100,hundred:100,hazar:1000,hazaar:1000,hajar:1000,thousand:1000,lakh:100000,lac:100000,'سو':100,'ہزار':1000,'لاکھ':100000};
/* "paanch hazar", "five thousand", "ڈیڑھ لاکھ", "۵۰۰" become digits */
function voiceDigits(text){let s=String(text).replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d));
 const toks=s.split(/(\s+)/),out=[];let run=null;const flush=()=>{if(run){out.push(String(Math.round(run.total+run.cur))+' ');run=null;}};
 for(const tk of toks){if(/^\s+$/.test(tk)){if(!run)out.push(tk);continue;}const w=tk.toLowerCase().replace(/[.,!?؟،]/g,'');
  if(w in NUM_W&&!(w==='do'&&!run&&!/^\s*(sau|hazar|hazaar|lakh|so|hundred|thousand)/i.test(s.slice(s.indexOf(tk)+tk.length)))){if(!run)run={total:0,cur:0};run.cur+=NUM_W[w];continue;}
  if(w in NUM_M&&run){const m=NUM_M[w];if(m===100)run.cur=(run.cur||1)*100;else{run.total+=(run.cur||1)*m;run.cur=0;}continue;}
  if(/^\d+(\.\d+)?$/.test(w)&&!run){const nx=s.slice(s.indexOf(tk)+tk.length).trim().toLowerCase().split(/\s+/)[0]||'';if(NUM_M[nx]){run={total:0,cur:parseFloat(w)};continue;}}
  flush();out.push(tk+' ');}
 flush();return out.join('').replace(/\s+/g,' ').trim();}
function voiceRoman(text){let s=' '+String(text)+' ';for(const [u,r] of UR_WORDS)s=s.split(u).join(r);return s.replace(/\s+/g,' ').trim();}
const NOT_NAME=new Set('liya liye diya diye udhaar wapas kharch mile mila qist loan diye kiye kiya bank cash jazzcash easypaisa maine main mein mujhe mujh hum humne ap aap unhon usne us is ye wo rupay rupees petrol khana bill hazar hazaar lakh sau'.split(' '));
function voiceMethod(s){s=' '+s.toLowerCase()+' ';if(/jazz ?cash/.test(s))return 'JazzCash';if(/easy ?paisa|easypesa/.test(s))return 'Easypaisa';if(/\b(bank|ubl|hbl|meezan|mcb|online|transfer|account)\b/.test(s))return 'Bank transfer';if(/\b(cash|naqd|haath)\b/.test(s))return 'Cash';return '';}
function voiceName(s,type){const want=type==='lend'?['ko','ne']:type==='borrow'?['se','ne']:['ne','se','ko'];
 for(const m of s.matchAll(/([a-z\u0600-\u06FF]+(?:\s+[a-z\u0600-\u06FF]+)?)\s+(ko|se|ne)\b/gi)){if(!want.includes(m[2].toLowerCase()))continue;
  const w=m[1].trim().split(/\s+/).filter(x=>!NOT_NAME.has(x.toLowerCase())&&!/^\d/.test(x));if(!w.length)continue;
  return w.map(x=>/[a-z]/i.test(x)?x[0].toUpperCase()+x.slice(1).toLowerCase():x).join(' ').slice(0,60);}
 return '';}
document.addEventListener('DOMContentLoaded',()=>{
 const base=window.parseVoice;if(typeof base!=='function')return;
 window.parseVoice=parseVoice=function(text){const roman=voiceDigits(voiceRoman(text));const v=base(roman);v.text=text;v.method=voiceMethod(roman);
  if(!v.person&&v.type&&['lend','borrow','receive','repay'].includes(v.type))v.newName=voiceName(roman,v.type);
  if(v.category&&!(v.type==='income'?S.categories.income:S.categories.expense).some(c=>c.id===v.category))v.category=null;
  if((v.type==='expense'||v.type==='income')&&!v.category){const g=learnedCat(v.type==='income'?'in':'out',v.note||roman);if(g)v.category=g;}
  return v;};
 window.applyVoice=applyVoice=function(text){if(!TX)return;const v=parseVoice(text);TX.voice=text;TX.voiceErr=null;
  if(!v.type){TX.voiceErr=`Heard: “${text}”. Could not tell what kind of entry this is. Tap one of the options above.`;if(v.amount)TX.amount=v.amount;txRender();return;}
  TX.type=v.type;if(v.amount)TX.amount=v.amount;if(v.category){TX.category=v.category;TX.catTouched=true;}if(v.note)TX.note=v.note;if(v.method)TX.method=v.method;
  if(v.person){TX.personId=v.person.id;if(v.type==='lend'||v.type==='borrow'){TX.mode='new';}else{const dir=v.type==='receive'?'lent':'borrowed';const l=loans().find(l=>l.personId===v.person.id&&l.direction===dir&&isOpen(l));TX.loanId=l?l.id:null;}}
  else if(v.newName&&(v.type==='lend'||v.type==='borrow')){TX.personId='__new';TX.newName=v.newName;TX.mode='new';}
  TX.step=2;txRender();};
 /* choose the language you speak in, next to "Add by voice" */
 const st=window.txStep1;if(typeof st==='function')window.txStep1=txStep1=function(){const h=st();const ur=(S.settings.voiceLang||'').startsWith('ur');
  const chips=`<div class="vlang" role="group" aria-label="Voice language"><span>I will speak in</span><button type="button" data-vlang="en-PK" class="${ur?'':'on'}" aria-pressed="${!ur}">English / Roman Urdu</button><button type="button" data-vlang="ur-PK" class="${ur?'on':''}" aria-pressed="${ur}" lang="ur">اردو</button></div>`;
  return h.replace(/(<button class="vb" data-act="tx-voice"[\s\S]*?<\/button>)/,'$1'+chips);};
});
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-vlang]');if(!b)return;const v=b.dataset.vlang;commit(s=>{s.settings.voiceLang=v;});
 b.parentNode.querySelectorAll('[data-vlang]').forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-pressed',x===b);});toast(v==='ur-PK'?'Voice: Urdu':'Voice: English / Roman Urdu','info');});
