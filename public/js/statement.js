'use strict';
/* Bank-style statement: on screen, PDF and CSV */
const ST={acct:'all',range:'month',show:'all',from:'',to:''};
function stRange(){const t=U.today(),mk=t.slice(0,7);switch(ST.range){case 'last':return U.monthRange(U.addMonths(mk+'-01',-1).slice(0,7));case '3m':return [U.addMonths(mk+'-01',-2),t];case 'year':return [t.slice(0,4)+'-01-01',t];case 'custom':return [U.validDate(ST.from)?ST.from:mk+'-01',U.validDate(ST.to)?ST.to:t];default:return [mk+'-01',t];}}
/* signed effect of an entry on one account (or on all together) */
function stEffect(t,acct){const l=t.loanId?getLoan(t.loanId):null;if(t.voided||(t.loanId&&!l))return 0;if(t.type==='transfer')return acct==='all'?0:t.to===acct?t.amountPaisa:t.from===acct?-t.amountPaisa:0;const f=cashFlow(t,l);if(!f||(acct!=='all'&&acctOf(t.method)!==acct))return 0;return f*cashAmt(t,l);}
function stText(t){const l=t.loanId?getLoan(t.loanId):null;if(t.type==='transfer')return `${txLabel(t)} (${acctName(t.from)} to ${acctName(t.to)})`;return l?`${txLabel(t,l)}, ${counterparty(l)}`:t.type==='expense'?'Spent: '+catName(t):t.type==='income'?'Income: '+catName(t):txLabel(t,l);}
const acctName=k=>(ACCTS.find(a=>a[0]===k)||[])[1]||'';
function statement(){
 const[from,to]=stRange();const spend=ST.show==='spend';const c=cashNow();let bal=ST.acct==='all'?c.total:c.acc[ST.acct];
 const all=S.transactions.map(t=>[t,stEffect(t,ST.acct)]).filter(x=>x[1]).sort((a,b)=>a[0].date===b[0].date?(a[0].createdAt<b[0].createdAt?-1:1):a[0].date<b[0].date?-1:1);
 all.forEach(([t,e])=>{if(t.date>to)bal-=e;});const inR=all.filter(([t])=>t.date>=from&&t.date<=to);const closing=bal;const net=inR.reduce((s,x)=>s+x[1],0);const opening=closing-net;let run=opening,tin=0,tout=0;
 const rows=inR.map(([t,e])=>{run+=e;if(e>0)tin+=e;else tout-=e;return{t,e,bal:run,text:stText(t)};});
 const cats={};if(spend)rows.forEach(r=>{if(r.t.type==='expense'){const k=catName(r.t);cats[k]=(cats[k]||0)-r.e;}});
 const list=spend?rows.filter(r=>r.t.type==='expense'):rows;
 return{from,to,opening,closing,tin,tout,rows:list,spend,spent:rows.filter(r=>r.t.type==='expense').reduce((s,r)=>s-r.e,0),cats:Object.entries(cats).sort((a,b)=>b[1]-a[1])};
}
function vStatement(){
 const s=statement();
 return moreBack()+head('Statement','',`<button class="btn primary" data-act="st-pdf">${I('file','sm')}View statement</button><button class="btn secondary" data-act="st-csv">CSV</button>`)+
 `<div class="seg"><button class="${s.spend?'':'on'}" data-act="st-show" data-v="all">All money</button><button class="${s.spend?'on':''}" data-act="st-show" data-v="spend">My spending</button></div>
 <div class="chips">${[['month','This month'],['last','Last month'],['3m','3 months'],['year','This year'],['custom','Custom dates']].map(([k,l])=>`<button class="chip ${ST.range===k?'on':''}" data-act="st-range" data-v="${k}">${l}</button>`).join('')}</div>
 <div class="chips">${[['all','All accounts']].concat(ACCTS.map(a=>[a[0],a[1]])).map(([k,l])=>`<button class="chip ${ST.acct===k?'on':''}" data-act="st-acct" data-v="${k}">${l}</button>`).join('')}</div>
 ${ST.range==='custom'?`<div class="row2"><label class="field"><span>From</span><input type="date" value="${esc(ST.from)}" data-bind="st-from"></label><label class="field"><span>To</span><input type="date" value="${esc(ST.to)}" data-bind="st-to"></label></div>`:''}
 <section class="card"><p class="quiet">${U.fmtDate(s.from)} to ${U.fmtDate(s.to)}</p>${s.spend?`<div class="big" style="text-align:left">${money(s.spent)}</div><p class="quiet">spent in ${s.rows.length} payment${s.rows.length===1?'':'s'}</p>${s.cats.length?`<div style="margin-top:14px">${hbars(s.cats,'out')}</div>`:''}`:`<div class="st-sum"><div><span>Opening</span><b>${money(s.opening)}</b></div><div><span>Money in</span><b class="pos">${money(s.tin)}</b></div><div><span>Money out</span><b>${money(s.tout)}</b></div><div><span>Closing</span><b>${money(s.closing)}</b></div></div>`}</section>
 ${s.rows.length?`<section class="card">${'<div class="list">'+s.rows.slice().reverse().slice(0,120).map(r=>`<button class="li" data-act="tx-detail" data-id="${esc(r.t.id)}"><div class="date-chip sm"><b>${+r.t.date.slice(8)}</b>${U.fmtShort(r.t.date).split(' ')[1]}</div><div class="li-main"><div class="li-t">${esc(r.text)}</div><div class="li-s">${esc([acctName(r.t.type==='transfer'?r.t.from:acctOf(r.t.method)),r.t.note].filter(Boolean).join(', '))}</div></div><div class="li-r ${r.e>0?'pos':''}">${r.e>0?'+':'−'}${money(Math.abs(r.e))}${s.spend?'':`<small>bal. ${S.settings.hideBalances?'••••':fmtMoney(r.bal).replace('Rs ','')}</small>`}</div></button>`).join('')+'</div>'}${s.rows.length>120?'<p class="hint">Showing the latest 120. The PDF has all of them.</p>':''}</section>`:`<div class="card">${emptyState('receipt',s.spend?'No spending in this period':'No payments in this period',s.spend?'Record food, fuel, bills or anything else you pay for.':'Choose other dates or another account.',`<button class="btn primary" data-act="add-tx" data-type="expense">${I('plus')}I spent money</button>`)}</div>`}`;
}
function statementCSV(){const s=statement();const rows=s.rows.map(r=>[r.t.date,r.text,acctName(acctOf(r.t.method)),r.t.reference||'',r.t.note||'',r.e<0?csvAmt(-r.e):'',r.e>0?csvAmt(r.e):'',s.spend?'':csvAmt(r.bal)]);if(!s.spend)rows.unshift([s.from,'Opening balance','','','','','',csvAmt(s.opening)]);download(`mehar-finance-statement-${s.from}-to-${s.to}.csv`,toCSV(['Date','Details','Account','Reference','Note','Money out (PKR)','Money in (PKR)','Balance (PKR)'],rows),'text/csv;charset=utf-8');}
/* Small PDF writer: A4, Helvetica, text, boxes and shapes */
const HW=[278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
function PDF(){
 const pages=[],svgs=[];let c=null,v=null;const hx=k=>`rgb(${k.map(x=>Math.round(x*255)).join()})`;const n=v=>(+v).toFixed(2);const clean=s=>String(s==null?'':s).replace(/[−–—]/g,'-').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/\u00a0/g,' ').replace(/[^\x20-\x7e\xa1-\xff]/g,'?');
 const o={W:595,H:842,
  page(){c=[];pages.push(c);v=[];svgs.push(v);},
  width(s,z,b){let w=0;for(const ch of clean(s)){const k=ch.charCodeAt(0)-32;w+=HW[k]||556;}return w*z/1000*(b&&/[a-z]/i.test(s.replace('Rs',''))?1.06:1);},
  fit(s,z,max,b){s=clean(s);if(o.width(s,z,b)<=max)return s;while(s.length&&o.width(s+'...',z,b)>max)s=s.slice(0,-1);return s.trim()+'...';},
  text(x,y,s,z,opt={}){s=clean(s);v.push(`<text x="${n(x)}" y="${n(y)}" font-size="${z}" fill="${hx(opt.color||[.08,.11,.24])}"${opt.bold?' font-weight="700"':''}${opt.right?' text-anchor="end"':''}>${esc(s)}</text>`);if(opt.right)x-=o.width(s,z,opt.bold);const[r,g,b]=opt.color||[.08,.11,.24];c.push(`BT /F${opt.bold?2:1} ${z} Tf ${r} ${g} ${b} rg ${n(x)} ${n(842-y)} Td (${s.replace(/([\\()])/g,'\\$1')}) Tj ET`);},
  rect(x,y,w,h,col){v.push(`<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${hx(col)}"/>`);c.push(`${col.join(' ')} rg ${n(x)} ${n(842-y-h)} ${n(w)} ${n(h)} re f`);},
  line(x1,y1,x2,y2,col,w){v.push(`<path d="M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}" stroke="${hx(col)}" stroke-width="${w||.6}"/>`);c.push(`${col.join(' ')} RG ${w||.6} w ${n(x1)} ${n(842-y1)} m ${n(x2)} ${n(842-y2)} l S`);},
  poly(p,col){v.push(`<polygon points="${p.map(q=>q.map(n).join()).join(' ')}" fill="${hx(col)}"/>`);c.push(`${col.join(' ')} rg ${p.map(([x,y],i)=>`${n(x)} ${n(842-y)} ${i?'l':'m'}`).join(' ')} h f`);},
  on(i,fn){const k=c,kv=v;c=pages[i];v=svgs[i];fn();c=k;v=kv;},view:()=>svgs.map((p,i)=>`<svg class="pg" viewBox="0 0 595 842" role="img" aria-label="Page ${i+1}">${p.join('')}</svg>`).join(''),count:()=>pages.length,
  bytes(title){const obj=[];const add=s=>{obj.push(s);return obj.length;};add('<< /Type /Catalog /Pages 2 0 R >>');add('');add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');const kids=[];
   pages.forEach(p=>{const st=p.join('\n');const s=add(`<< /Length ${st.length} >>\nstream\n${st}\nendstream`);kids.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${s} 0 R >>`)+' 0 R');});
   obj[1]=`<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`;const inf=add(`<< /Title (${clean(title).replace(/([\\()])/g,'\\$1')}) /Producer (Mehar Finance) >>`);
   let out='%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';const off=[];obj.forEach((s,i)=>{off.push(out.length);out+=`${i+1} 0 obj\n${s}\nendobj\n`;});const x=out.length;out+=`xref\n0 ${obj.length+1}\n0000000000 65535 f \n${off.map(v=>String(v).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size ${obj.length+1} /Root 1 0 R /Info ${inf} 0 R >>\nstartxref\n${x}\n%%EOF`;
   const u=new Uint8Array(out.length);for(let i=0;i<out.length;i++)u[i]=out.charCodeAt(i)&255;return u;}
 };return o;
}
function statementPDF(){
 const s=statement(),d=PDF(),L=40,R=555,navy=[.086,.129,.373],gold=[.957,.71,.247],grey=[.4,.43,.56],lineC=[.87,.89,.94];const m=p=>(p<0?'-':'')+NF.format(Math.floor(Math.abs(p)/100))+'.'+U.pad(Math.abs(p)%100);
 const star=(cx,cy,r)=>{const q=r*.765,p=[];for(let i=0;i<16;i++){const a=-Math.PI/2+i*Math.PI/8,k=i%2?q:r;p.push([cx+k*Math.cos(a),cy+k*Math.sin(a)]);}d.poly(p,gold);d.poly(p.map(([x,y])=>[cx+(x-cx)*.55,cy+(y-cy)*.55]),navy);d.text(cx-r*.28,cy+r*.24,'M',r*.68,{bold:1,color:gold});};
 const cols=s.spend?[[L+8,'Date'],[L+78,'Details'],[L+320,'Paid from'],[R-8,'Amount (Rs)',1]]:[[L+8,'Date'],[L+72,'Details'],[R-168,'Money out',1],[R-88,'Money in',1],[R-8,'Balance',1]];
 let y=0;const headRow=()=>{d.rect(L,y,R-L,22,navy);cols.forEach(([x,t,r])=>d.text(x,y+14.5,t,8.5,{bold:1,color:[1,1,1],right:r}));y+=22;};
 d.page();d.rect(0,0,595,92,navy);d.rect(0,92,595,3,gold);star(66,46,25);d.text(104,43,'Mehar Finance',20,{bold:1,color:[1,1,1]});d.text(104,61,s.spend?'Spending statement':'Account statement',11,{color:[.79,.82,.96]});d.text(R,43,`${U.fmtDate(s.from)} to ${U.fmtDate(s.to)}`,10.5,{color:[1,1,1],bold:1,right:1});d.text(R,60,'All amounts in Pakistani rupees',9,{color:[.79,.82,.96],right:1});
 y=120;[['Account holder',S.settings.userName||Session.email],['Account',ST.acct==='all'?'All accounts':acctName(ST.acct)],['Email',Session.email],['Prepared on',U.fmtDT(new Date().toISOString())]].forEach(([k,v],i)=>{const x=i%2?310:L,yy=y+Math.floor(i/2)*32;d.text(x,yy,k,8.5,{color:grey});d.text(x,yy+14,d.fit(v,11,230,1),11,{bold:1});});
 y=192;const box=s.spend?[['Total spent',s.spent],['Payments',String(s.rows.length)]]:[['Opening balance',s.opening],['Total money in',s.tin],['Total money out',s.tout],['Closing balance',s.closing]];const bw=(R-L-(box.length-1)*10)/box.length;box.forEach(([k,v],i)=>{const x=L+i*(bw+10);d.rect(x,y,bw,50,[.945,.957,.984]);d.rect(x,y,3,50,i===box.length-1?gold:navy);d.text(x+12,y+19,k,8.5,{color:grey});const t=typeof v==='string'?v:'Rs '+m(v);d.text(x+12,y+37,t,t.length>15?10.5:13,{bold:1});});
 y+=70;
 if(s.spend&&s.cats.length){d.text(L,y+4,'Spending by category',11.5,{bold:1});y+=16;const mx=s.cats[0][1];s.cats.slice(0,12).forEach(([k,v])=>{d.text(L,y+10,d.fit(k,9.5,130),9.5);d.rect(L+140,y+3,250,8,[.93,.94,.97]);d.rect(L+140,y+3,Math.max(2,250*v/mx),8,[.85,.557,.016]);d.text(R,y+10,m(v),9.5,{bold:1,right:1});y+=18;});y+=14;}
 headRow();if(!s.spend){d.text(L+8,y+14,U.fmtDate(s.from),8.5,{color:grey});d.text(L+72,y+14,'Opening balance',9,{bold:1});d.text(R-8,y+14,m(s.opening),9,{bold:1,right:1});y+=21;d.line(L,y,R,y,lineC);}
 s.rows.forEach((r,i)=>{const sub=[s.spend?'':acctName(r.t.type==='transfer'?r.t.from:acctOf(r.t.method)),r.t.reference?'Ref '+r.t.reference:'',r.t.note].filter(Boolean).join(', ');const h=sub?31:22;if(y+h>782){d.page();y=40;headRow();}
  if(i%2)d.rect(L,y,R-L,h,[.976,.98,.992]);d.text(L+8,y+14,U.fmtDate(r.t.date),8.5,{color:grey});d.text(cols[1][0],y+14,d.fit(r.text,9,s.spend?232:220),9);if(sub)d.text(cols[1][0],y+25,d.fit(sub,7.5,s.spend?232:220),7.5,{color:grey});
  if(s.spend){d.text(L+320,y+14,r.t.method||'',8.5,{color:grey});d.text(R-8,y+14,m(-r.e),9,{bold:1,right:1});}
  else{d.text(r.e<0?R-168:R-88,y+14,m(Math.abs(r.e)),9,{right:1,color:r.e>0?[.03,.48,.45]:undefined});d.text(R-8,y+14,m(r.bal),9,{bold:1,right:1});}
  y+=h;d.line(L,y,R,y,lineC);});
 if(y+26>782){d.page();y=40;}d.rect(L,y,R-L,25,[.945,.957,.984]);d.text(L+72,y+16,s.spend?'Total':'Closing balance',9.5,{bold:1});if(s.spend)d.text(R-8,y+16,m(s.spent),10,{bold:1,right:1});else{d.text(R-168,y+16,m(s.tout),9,{bold:1,right:1});d.text(R-88,y+16,m(s.tin),9,{bold:1,right:1});d.text(R-8,y+16,m(s.closing),10,{bold:1,right:1});}
 const N=d.count();for(let i=0;i<N;i++)d.on(i,()=>{d.line(L,802,R,802,lineC);d.text(L,817,'Made from your own entries in Mehar Finance. This is not a bank document.',7.5,{color:grey});d.text(R,817,`Page ${i+1} of ${N}`,7.5,{color:grey,right:1});});
 RV.open(s.spend?'Spending statement':'Account statement',d.view(),()=>download(`mehar-finance-${s.spend?'spending':'statement'}-${s.from}-to-${s.to}.pdf`,new Blob([d.bytes('Mehar Finance statement')],{type:'application/pdf'}),'application/pdf'));
}
