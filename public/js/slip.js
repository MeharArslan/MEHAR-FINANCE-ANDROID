'use strict';
/* Payment slip: a receipt for money received, a voucher for money paid.
   Drawn once as SVG; the same picture is shown, shared as PNG and printed. */
function amountWords(p){
 const r=Math.floor(Math.abs(p)/100),ps=Math.abs(p)%100;
 const a=['','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'],t=['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];
 const two=n=>n<20?a[n]:t[Math.floor(n/10)]+(n%10?'-'+a[n%10]:''),three=n=>(n>=100?a[Math.floor(n/100)]+' Hundred'+(n%100?' ':''):'')+(n%100?two(n%100):'');
 const w=n=>{if(!n)return 'Zero';const o=[];const cr=Math.floor(n/1e7);if(cr)o.push((cr>=100?w(cr):two(cr))+' Crore');n%=1e7;const lk=Math.floor(n/1e5);if(lk)o.push(two(lk)+' Lakh');n%=1e5;const th=Math.floor(n/1000);if(th)o.push(two(th)+' Thousand');n%=1000;if(n)o.push(three(n));return o.join(' ');};
 return 'Rupees '+w(r)+(ps?' and '+two(ps)+' Paisa':'')+' Only';
}
/* who, what for, and which way the money went */
function slipData(t){
 const l=t.loanId?getLoan(t.loanId):null,cf=cashFlow(t,l),inn=cf>0,amt=t.amountPaisa;
 let party='',phone='',forWhat='';
 if(t.collect){const c=S.collect[t.collect]||{};party=c.name||t.personName||'';phone=c.phone||'';forWhat='Monthly collection, '+U.fmtMonth(t.month+'-01');}
 else if(l){party=counterparty(l);const p=l.personId&&getPerson(l.personId);phone=p&&p.phone||'';forWhat=txLabel(t,l)+(l.title&&l.title!==party?', '+l.title:'');}
 else forWhat=catName(t);
 const d=new Date(t.createdAt||t.date),sameDay=U.fromDate(d)===t.date;
 return {t,inn,amt,party,phone,forWhat,no:'MF-'+t.date.replace(/-/g,'').slice(2)+'-'+t.id.replace(/[^a-z0-9]/gi,'').slice(-5).toUpperCase(),
  when:U.fmtDate(t.date)+(sameDay?', '+fmtTime(U.pad(d.getHours())+':'+U.pad(d.getMinutes())):''),acct:t.method?acctName(acctOf(t.method)):'',proof:(t.receipts||[]).length};
}
function slipSVG(D){
 const W=440,x0=22,x1=W-22,e=s=>esc(String(s==null?'':s)),navy='#16215F',gold='#F4B53F',ink='#141B3C',mute='#5E6787',line='#E3E7F2',ok=D.inn?'#0E7C66':'#2743C9';
 const rows=[[D.inn?'Received from':'Paid to',D.party],['For',D.forWhat],['Date and time',D.when],[D.inn?'Received in':'Paid from',D.acct],['Reference',D.t.reference],['Note',D.t.collect?'':D.t.note],['Payment proof',D.proof?D.proof+' picture'+(D.proof>1?'s':'')+' attached':'']].filter(r=>r[1]);
 const wrap=(s,n)=>{const o=[];let c='';String(s).split(/\s+/).forEach(w=>{if((c+' '+w).trim().length>n&&c){o.push(c);c=w;}else c=(c+' '+w).trim();});if(c)o.push(c);return o.slice(0,3);};
 const words=wrap(amountWords(D.amt),46);let y=0,b='';
 const star=Array.from({length:16},(_,i)=>{const a=-Math.PI/2+i*Math.PI/8,r=i%2?19:25;return (i?'L':'M')+(r*Math.cos(a)).toFixed(1)+' '+(r*Math.sin(a)).toFixed(1);}).join('')+'Z';
 b+=`<rect width="${W}" height="128" fill="${navy}"/><rect y="128" width="${W}" height="5" fill="${gold}"/><g transform="translate(${x0+22} 64) scale(.85)"><path d="${star}" fill="${gold}"/><circle r="14" fill="${navy}"/><text y="6" text-anchor="middle" font-size="17" font-weight="700" fill="${gold}">M</text></g>`;
 b+=`<text x="${x0+50}" y="58" font-size="18" font-weight="700" fill="#fff">Mehar Finance</text><text x="${x0+50}" y="80" font-size="12.5" fill="#C9D1F6">${e(S.settings.userName||'')}</text>`;
 b+=`<text x="${x1}" y="56" text-anchor="end" font-size="17" font-weight="700" fill="#fff">${D.inn?'Payment receipt':'Payment voucher'}</text><text x="${x1}" y="80" text-anchor="end" font-size="12" fill="#C9D1F6">No. ${e(D.no)}</text>`;
 y=186;b+=`<rect x="${W/2-62}" y="${y-24}" width="124" height="34" rx="17" fill="${D.inn?'#DDF3EC':'#E4E9FB'}"/><text x="${W/2}" y="${y-1}" text-anchor="middle" font-size="15" font-weight="700" fill="${ok}">${D.inn?'✓ Received':'✓ Paid'}</text>`;
 y+=70;b+=`<text x="${W/2}" y="${y}" text-anchor="middle" font-size="${fmtMoney(D.amt).length>12?36:42}" font-weight="800" fill="${ink}" letter-spacing="-1">${e(fmtMoney(D.amt))}</text>`;
 words.forEach(w=>{y+=24;b+=`<text x="${W/2}" y="${y}" text-anchor="middle" font-size="13" fill="${mute}">${e(w)}</text>`;});
 y+=34;b+=`<rect x="${x0}" y="${y}" width="${x1-x0}" height="${rows.reduce((s,r)=>s+(wrap(r[1],26).length*20+30),0)+8}" rx="16" fill="#F6F8FC" stroke="${line}"/>`;y+=8;
 rows.forEach(([k,v],i)=>{const vs=wrap(v,26),h=vs.length*20+30;b+=`<text x="${x0+20}" y="${y+26}" font-size="13" fill="${mute}">${e(k)}</text>`+vs.map((s,j)=>`<text x="${x1-20}" y="${y+26+j*20}" text-anchor="end" font-size="15" font-weight="${j?500:650}" fill="${ink}">${e(s)}</text>`).join('');if(i<rows.length-1)b+=`<line x1="${x0+20}" x2="${x1-20}" y1="${y+h}" y2="${y+h}" stroke="${line}"/>`;y+=h;});
 y+=40;b+=`<line x1="${x0}" x2="${x1}" y1="${y}" y2="${y}" stroke="#C5CCE0" stroke-dasharray="7 6"/><circle cx="0" cy="${y}" r="14" fill="#E7EBF5"/><circle cx="${W}" cy="${y}" r="14" fill="#E7EBF5"/>`;
 y+=40;b+=`<text x="${W/2}" y="${y}" text-anchor="middle" font-size="17" font-weight="700" fill="${ink}">${D.inn?'Thank you':'Payment made'}</text>`;
 y+=26;b+=`<text x="${W/2}" y="${y}" text-anchor="middle" font-size="11.5" fill="${mute}">Computer-made slip from Mehar Finance. No signature needed.</text>`;
 y+=20;b+=`<text x="${W/2}" y="${y}" text-anchor="middle" font-size="11.5" fill="${mute}">Made on ${e(U.fmtDT(new Date().toISOString()))}</text>`;y+=34;
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${y}" width="${W}" height="${y}" font-family="Roboto, 'Segoe UI', Arial, sans-serif" class="slip-svg" role="img" aria-label="${D.inn?'Payment receipt':'Payment voucher'} for ${e(fmtMoney(D.amt))}"><rect width="${W}" height="${y}" rx="0" fill="#fff"/>${b}</svg>`;
}
function slipPNG(svg){return new Promise((ok,no)=>{const im=new Image();im.onload=()=>{const k=2,c=document.createElement('canvas');c.width=im.width*k;c.height=im.height*k;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(im,0,0,c.width,c.height);ok(c.toDataURL('image/png').split(',')[1]);};im.onerror=no;im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);});}
function b64Blob(b,mime){const s=atob(b),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return new Blob([u],{type:mime});}
async function slipSend(D,svg,how){
 let b;try{b=await slipPNG(svg);}catch(e){toast('Could not make the picture','error');return;}
 const name=`${D.label?'statement':D.inn?'receipt':'voucher'}-${D.no}.png`,text=`${D.label||(D.inn?'Payment receipt':'Payment voucher')} ${D.no}: ${fmtMoney(D.amt)}${D.party?(D.inn?' from ':' to ')+D.party:''}`,A=window.AndroidBridge;
 Lock.hold=Date.now()+300000;
 if(how==='save'){if(A&&A.saveBase64File)A.saveBase64File(name,'image/png',b);else{download(name,b64Blob(b,'image/png'),'image/png');toast('Picture saved','success');}return;}
 if(A&&A.shareFile){A.shareFile(name,'image/png',b,text,how==='wa'?'whatsapp':'');return;}
 const f=new File([b64Blob(b,'image/png')],name,{type:'image/png'});
 if(navigator.canShare&&navigator.canShare({files:[f]})){try{await navigator.share({files:[f],text});}catch(e){}return;}
 download(name,b64Blob(b,'image/png'),'image/png');toast('Sharing is not available here, so the picture was saved','info');
}
function openSlip(id,fresh){
 const t=S.transactions.find(x=>x.id===id);if(!t||t.voided)return;const D=slipData(t),svg=slipSVG(D);
 const el=Sheet.open(D.inn?'Payment receipt':'Payment voucher',`${fresh?`<div class="slip-ok">${I('check','sm')}${D.inn?'Payment received and saved':'Payment saved'}. Send this slip if you like.</div>`:''}<div class="slip-view">${svg}</div>
 <div class="slip-acts"><button class="btn wa" data-s="wa">${I('phone','sm')}WhatsApp</button><button class="btn secondary" data-s="share">${I('share','sm')}Share</button><button class="btn secondary" data-s="save">${I('download','sm')}Save picture</button><button class="btn secondary" data-s="pdf">${I('file','sm')}PDF or print</button></div><div class="sheet-actions"><button class="btn primary" data-act="sheet-close">Done</button></div>`,{onMount:e=>e.querySelector('.sheet').classList.add('slip-sheet')});
 el.querySelectorAll('[data-s]').forEach(b=>b.addEventListener('click',()=>{const s=b.dataset.s;if(s==='pdf'){RV.open((D.inn?'Payment receipt ':'Payment voucher ')+D.no,`<div class="slip-pg">${svg}</div>`);return;}slipSend(D,svg,s);}));
}
