'use strict';
/* Public page for one shared loan statement. Reads one document by its long secret id;
   the only thing a visitor can change is "this is right" or "something is wrong". */
(function(){
 const API='https://firestore.googleapis.com/v1/projects/mehar-finance-app/databases/(default)/documents/shares/';
 const tok=(location.hash||'').slice(1).replace(/[^A-Za-z0-9_-]/g,''),m=document.getElementById('m');
 const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const rs=p=>{const n=Math.abs(p)/100;return 'Rs '+n.toLocaleString('en-PK',{maximumFractionDigits:2});};
 const day=d=>{const x=new Date(d+'T00:00:00');return isNaN(x)?d:x.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});};
 const fail=t=>{m.innerHTML=`<div class="card err">${esc(t)}</div>`;};
 if(tok.length<20){fail('Ye link poora nahi hai. Bhejne wale se dobara link maangein.');return;}
 let doc=null;
 async function load(){try{const r=await fetch(API+tok,{cache:'no-store'});if(r.status===404||r.status===403){fail('Ye hisaab ab share nahi ho raha. Bhejne wale se baat karein.');return;}if(!r.ok)throw 0;
  const j=await r.json(),f=j.fields||{};doc={d:JSON.parse(f.data.stringValue),ack:f.ack?f.ack.booleanValue:null,ackAt:f.ackAt?f.ackAt.stringValue:'',ackNote:f.ackNote?f.ackNote.stringValue:''};draw();}catch(e){fail('Hisaab nahi khul saka. Internet check karke page dobara kholein.');}}
 function draw(){const d=doc.d,lent=d.dir==='lent',done=d.owed<=0;document.title='Hisaab: '+d.owner+' and '+d.who;
  const sum=[[lent?d.owner+' ne diye':d.who+' se liye',d.given],[lent?'Wapas mile':'Wapas kiye',d.back]].concat(d.charges?[['Charges',d.charges]]:[]).concat([['Updated',null]]);
  m.innerHTML=`<section class="card"><div class="who"><b>${esc(d.owner)}</b> aur <b>${esc(d.who)}</b> ka hisaab</div><div class="big ${done?'done':''}">${done?'Hisaab saaf':esc(rs(d.owed))}</div><div class="lbl">${done?'Koi raqam baaqi nahi':lent?esc(d.who)+' ne '+esc(d.owner)+' ko dene hain':esc(d.owner)+' ne '+esc(d.who)+' ko dene hain'}</div>
  <div class="sum">${sum.map(([k,v])=>`<div><span>${esc(k)}</span><b>${v==null?esc(day(d.updated.slice(0,10))):esc(rs(v))}</b></div>`).join('')}</div></section>
  <section class="card"><h2>Tafseel</h2><table>${d.rows.map(r=>`<tr><td class="d">${esc(day(r.d))}</td><td>${esc(r.t)}${r.n?`<br><small style="color:var(--mute)">${esc(r.n)}</small>`:''}</td><td class="a ${r.s<0?'g':''}">${r.s<0?'−':'+'}${esc(rs(r.a))}</td></tr>`).join('')}</table></section>
  <section class="card ack" id="ack">${ackHTML()}</section><p class="foot">Ye page sirf link wale log dekh sakte hain. Is mein koi tabdeeli sirf ${esc(d.owner)} kar sakte hain.</p>`;
  wire();}
 function ackHTML(){if(doc.ack===true)return `<div class="state g">✓ <div><b>Aap ne is hisaab ko theek kaha</b><br>${esc(when(doc.ackAt))}</div></div>`;
  if(doc.ack===false)return `<div class="state r">! <div><b>Aap ne kaha is mein ghalti hai</b><br>${esc(doc.ackNote)}<br><small>${esc(when(doc.ackAt))}</small></div></div><p style="margin-top:12px">Hisaab theek ho gaya ho to:</p><div class="btns"><button class="ok" data-a="1">Haan, ab theek hai</button></div>`;
  return `<p>Kya ye hisaab theek hai? Aap ka jawab ${esc(doc.d.owner)} ki app mein nazar aayega.</p><div class="btns"><button class="ok" data-a="1">Haan, ye theek hai</button><button class="no" data-a="0">Is mein ghalti hai</button></div>`;}
 const when=s=>{const x=new Date(s);return isNaN(x)?'':x.toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});};
 function wire(){document.querySelectorAll('[data-a]').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.a==='1')send(true,'');else{const box=document.getElementById('ack');box.innerHTML=`<p>Kya ghalti hai? Mukhtasar likhein.</p><textarea id="nt" maxlength="300" placeholder="Maslan: 5,000 maine 10 tareekh ko wapas diye thay"></textarea><div class="btns"><button class="no" id="sn">Bhej dein</button></div>`;document.getElementById('sn').addEventListener('click',()=>send(false,document.getElementById('nt').value.trim().slice(0,300)));}}));}
 async function send(ok,note){const at=new Date().toISOString(),q='?updateMask.fieldPaths=ack&updateMask.fieldPaths=ackAt&updateMask.fieldPaths=ackNote';
  try{const r=await fetch(API+tok+q,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({fields:{ack:{booleanValue:ok},ackAt:{stringValue:at},ackNote:{stringValue:note}}})});if(!r.ok)throw 0;doc.ack=ok;doc.ackAt=at;doc.ackNote=note;document.getElementById('ack').innerHTML=ackHTML();wire();}
  catch(e){alert('Jawab nahi bheja ja saka. Internet check karke dobara koshish karein.');}}
 load();
})();
