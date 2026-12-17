'use strict';
/* MEHAR FINANCE — core: money, dates, store, ledger, reminders, shared UI helpers.
   All money is integer PAISA. Balances are always DERIVED from transactions. */
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>Array.from(r.querySelectorAll(s));
const NF=new Intl.NumberFormat('en-PK',{maximumFractionDigits:0});
const APP_VERSION='2.9.10';

/* ============================ 1. UTILITIES ============================ */
const U={
 pad:n=>String(n).padStart(2,'0'),
 uid(p){let r='';try{r=Array.from(crypto.getRandomValues(new Uint8Array(5)),b=>b.toString(16).padStart(2,'0')).join('');}catch(e){r=Math.random().toString(16).slice(2,12);}return (p||'id')+'_'+Date.now().toString(36)+r;},
 esc:s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),
 today(){const d=new Date();return d.getFullYear()+'-'+U.pad(d.getMonth()+1)+'-'+U.pad(d.getDate());},
 validDate(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const[y,m,d]=s.split('-').map(Number);if(y<1990||y>2100)return false;const dt=new Date(y,m-1,d);return dt.getFullYear()===y&&dt.getMonth()===m-1&&dt.getDate()===d;},
 toDate(s){const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d);},
 fromDate(d){return d.getFullYear()+'-'+U.pad(d.getMonth()+1)+'-'+U.pad(d.getDate());},
 addDays(s,n){const d=U.toDate(s);d.setDate(d.getDate()+n);return U.fromDate(d);},
 addMonths(s,n){const[y,m,d]=s.split('-').map(Number);const t=new Date(y,m-1+n,1);const last=new Date(t.getFullYear(),t.getMonth()+1,0).getDate();t.setDate(Math.min(d,last));return U.fromDate(t);},
 daysBetween(a,b){return Math.round((U.toDate(b)-U.toDate(a))/864e5);},
 fmtDate(s){if(!s)return '—';if(!U.validDate(s))return U.esc(s);return U.toDate(s).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});},
 fmtShort(s){if(!U.validDate(s))return '—';return U.toDate(s).toLocaleDateString('en-GB',{day:'numeric',month:'short'});},
 fmtMonth(k){const[y,m]=k.split('-').map(Number);return new Date(y,m-1,1).toLocaleDateString('en-GB',{month:'short',year:'numeric'});},
 fmtDT(iso){try{return new Date(iso).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});}catch(e){return iso;}},
 monthRange(k){const[y,m]=k.split('-').map(Number);return [k+'-01',k+'-'+U.pad(new Date(y,m,0).getDate())];},
 /* Parse a user-typed rupee amount into integer paisa without floating point. */
 parseAmount(v){
  let s=String(v==null?'':v).trim().replace(/^rs\.?\s*/i,'').replace(/[,\s]/g,'');
  if(!s)return{ok:false,error:'Enter an amount'};
  if(/^-/.test(s))return{ok:false,error:'Negative amounts are not allowed — choose the correct transaction type instead'};
  if(!/^\d+(\.\d{1,2})?$/.test(s))return{ok:false,error:'Enter a valid amount (numbers only, up to 2 decimals)'};
  const[w,f='']=s.split('.');const wn=w.replace(/^0+(?=\d)/,'');
  if(wn.length>11)return{ok:false,error:'Amount is too large'};
  const p=Number(wn)*100+Number((f+'00').slice(0,2));
  if(!(p>0))return{ok:false,error:'Amount must be greater than zero'};
  return{ok:true,value:p};
 },
 amtStr(p){if(!p)return '';const a=Math.abs(p),w=Math.floor(a/100),f=a%100;return (p<0?'-':'')+NF.format(w)+(f?'.'+U.pad(f):'');},
 initials(n){return String(n||'?').replace(/\(.*?\)/g,'').trim().split(/\s+/).slice(0,2).map(w=>w[0]||'').join('').toUpperCase()||'?';},
 escRe:s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),
 clone:o=>JSON.parse(JSON.stringify(o))
};
function fmtMoney(p,o={}){p=p||0;const neg=p<0,a=Math.abs(p),w=Math.floor(a/100),f=a%100;const s='Rs '+NF.format(w)+(f?'.'+U.pad(f):'');return (neg?'−':(o.sign&&p>0?'+':''))+s;}
function money(p,o={}){if(S.settings.hideBalances)return '<span class="num masked">Rs ••••••</span>';const t=fmtMoney(p,o);const sz=t.length>18?' num-xl':t.length>14?' num-l':'';return `<span class="num${sz}${o.cls?' '+o.cls:''}">${t}</span>`;}
const tm=(p,o)=>S.settings.hideBalances?'<span class="num masked">••••</span>':`<span class="num">${fmtMoney(p,o).replace('Rs ','')}</span>`;
const pm=(p,o)=>S.settings.hideBalances?'Rs ••••':fmtMoney(p,o);
function compact(p){const r=Math.abs(p)/100;const sg=p<0?'−':'';if(r>=1e7)return sg+'Rs '+(r/1e7).toFixed(r>=1e8?0:1)+' Cr';if(r>=1e5)return sg+'Rs '+(r/1e5).toFixed(1)+' L';if(r>=1e3)return sg+'Rs '+(r/1e3).toFixed(r>=1e4?0:1)+'K';return sg+'Rs '+Math.round(r);}
const esc=U.esc;

/* ============================ 2. ICONS ============================ */
const ICONS={
 home:'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
 wallet:'M3 7.5A2.5 2.5 0 0 1 5.5 5H18v2.5M3 7.5V18a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-8.5a2 2 0 0 0-2-2H3zM16.5 14h.01',
 users:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
 list:'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
 receipt:'M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2zM9 8h6M9 12h6M9 16h3',
 minus:'M5 12h14',
 chart:'M3 3v18h18M7 15l4-4 3 3 6-6',
 bell:'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0',
 sliders:'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6',
 plus:'M12 5v14M5 12h14',
 eye:'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
 eyeoff:'M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19M1 1l22 22',
 lock:'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
 search:'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.35-4.35',
 up:'M7 17 17 7M8 7h9v9',
 down:'M17 7 7 17M16 17H7V8',
 chevR:'M9 18l6-6-6-6',chevL:'M15 18l-6-6 6-6',chevD:'m6 9 6 6 6-6',
 x:'M18 6 6 18M6 6l12 12',
 check:'M20 6 9 17l-5-5',
 mic:'M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v3',
 download:'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
 upload:'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12',
 print:'M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z',
 edit:'M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z',
 trash:'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6',
 archive:'M21 8v13H3V8M1 3h22v5H1zM10 12h4',
 calendar:'M3 5h18v16H3zM16 3v4M8 3v4M3 10h18',
 phone:'M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z',
 msg:'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z',
 alert:'M12 9v4M12 17h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z',
 more:'M4 6h16M4 12h16M4 18h10',
 moon:'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z',
 shield:'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
 clock:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
 userplus:'M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M8.5 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM20 8v6M23 11h-6',
 cart:'M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0',
 cash:'M2 6h20v12H2zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 12h.01M18 12h.01',
 percent:'M19 5 5 19M6.5 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM17.5 20a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
 scale:'M12 3v18M7 21h10M5 7h14M5 7l-3 7c0 1.66 1.34 3 3 3s3-1.34 3-3zM19 7l-3 7c0 1.66 1.34 3 3 3s3-1.34 3-3z',
 refresh:'M23 4v6h-6M1 20v-6h6M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15',
 file:'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h5',
 info:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01',
 share:'M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13',
 sidebar:'M3 3h18v18H3zM9 3v18',
 cloud:'M17.5 19H7a5 5 0 1 1 .9-9.92A6.5 6.5 0 0 1 20.4 11.1 4 4 0 0 1 17.5 19z',cloudoff:'M2 2l20 20M5.8 9.2A5 5 0 0 0 7 19h10.5c.5 0 .9 0 1.3-.2M21.6 16.4A4 4 0 0 0 20.4 11.1 6.5 6.5 0 0 0 10 6.2',user:'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',logout:'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',grid:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',tag:'M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8zM7.5 7.5h.01',mail:'M3 5h18v14H3zM3 6l9 7 9-7',sun:'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',phonebox:'M7 2h10a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM11 18h2',key:'M15 9a6 6 0 1 0-5.2 5.9L12 13h2v-2h2l1-1M7 8h.01M15 9l6 6v3h-3l-5-5',database:'M12 8c4.4 0 8-1.3 8-3s-3.6-3-8-3-8 1.3-8 3 3.6 3 8 3zM4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',gear:'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3.1 14H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 3.1V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.1a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
 clip:'M21 11.5l-8.6 8.6a5.6 5.6 0 0 1-8-8L13 3.6a3.7 3.7 0 0 1 5.300 5.300l-8.600 8.500a1.900 1.900 0 0 1-2.600-2.600l7.900-7.900',camera:'M3 8h4l2-3h6l2 3h4v12H3zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',finger:'M12 11v3a9 9 0 0 1-1.500 5M8 19.500A12 12 0 0 0 9 14v-2.500a3 3 0 0 1 6 0V14c0 2-.3 4-1 6M5 17a9 9 0 0 0 1-4v-1.500a6 6 0 0 1 9.500-4.900M18 11.500V14c0 1.600-.1 3-.4 4.400M4 8.500a9.500 9.500 0 0 1 16.500 1',book:'M5 3h13a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H5zM5 3v18M2 8h4M2 16h4M13 12.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM10 16a3 3 0 0 1 6 0',history:'M3 12a9 9 0 1 0 3-6.700L3 8M3 3v5h5M12 7v5l4 2',coins:'M9 14a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM17 10.300a6 6 0 1 1-6.700 8.400M7.500 6H9v4',
 flag:'M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7'
};
function I(n,c=''){return `<svg class="ic ${c}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n]||''}"/></svg>`;}

/* ============================ 3. CONSTANTS ============================ */
const SOURCES={
 person:{label:'Individual',group:'personal'},friend:{label:'Friend / Relative',group:'personal'},colleague:{label:'Colleague',group:'personal'},
 jazzcash:{label:'JazzCash',group:'wallet'},easypaisa:{label:'Easypaisa',group:'wallet'},
 bank:{label:'Bank loan',group:'bank'},card:{label:'Credit card / facility',group:'bank'},
 employer:{label:'Employer / salary advance',group:'other'},other:{label:'Other lender',group:'other'}
};
const GROUP_LABEL={personal:'Personal',wallet:'Wallet',bank:'Bank / card',other:'Other'};
const srcGroup=s=>(SOURCES[s]||{}).group||'other';
const isPersonal=s=>srcGroup(s)==='personal';
const FREQ={none:'No fixed schedule','one-time':'One-time payment',weekly:'Weekly',fortnightly:'Fortnightly',monthly:'Monthly',custom:'Custom / official schedule'};
const METHODS=['Cash','Bank transfer','JazzCash','Easypaisa','Cheque','Card','Other'];
const LOAN_TX=['principal','advance','repayment','interest','fee','charge_payment','adjustment','settlement'];
const ALL_TX=LOAN_TX.concat(['expense','income','transfer']);
const DEFAULT_EXP=[['household','Household'],['groceries','Groceries'],['utilities','Electricity / gas / water'],['transport','Transport / fuel'],['medical','Medical'],['family','Baby / family'],['shopping','Shopping'],['bills','Bills'],['other','Other']];
const DEFAULT_INC=[['salary','Salary'],['business','Business'],['other_income','Other income']];

/* ============================ 4. STORE ============================
   Every signed-in account has its own storage key, so records of different
   accounts on the same device can never mix. */
const LEGACY_KEY='meharFinance.v1',SCHEMA=1;
let STORAGE_KEY=null;
/* the open book (khata): '' is Personal, the main one */
let BOOK='';
let LOAD_ERROR=null;
function defaultSettings(){return{setupDone:true,userName:'',theme:'system',hideBalances:false,lockEnabled:false,pinHash:'',pinSalt:'',bio:false,autoLockMin:0,trackExpenses:true,reminderDays:7,backupDays:30,reviewDays:30,lastBackup:null,notify:true,notifyTime:'09:00',secure:false,lastNotified:'',sidebarCollapsed:false,recent:{},voiceLang:'en-PK'};}
function defaultState(){return{schemaVersion:SCHEMA,people:[],loans:[],transactions:[],reminders:[],reminderState:{},cash:{},collect:{},bc:{},categories:{expense:DEFAULT_EXP.map(([id,name])=>({id,name})),income:DEFAULT_INC.map(([id,name])=>({id,name}))},audit:[],settings:defaultSettings()};}
/* Removes sample records that older versions could insert. A sample loan on which
   the user recorded a genuine entry is kept in full, so nothing real is lost. */
function stripDemo(st){
 const real=new Set(st.transactions.filter(t=>!t.demo&&t.loanId).map(t=>t.loanId));
 const keepP=new Set();
 st.loans=st.loans.filter(l=>{const k=!l.demo||real.has(l.id);if(k&&l.personId)keepP.add(l.personId);if(k)delete l.demo;return k;});
 st.transactions=st.transactions.filter(t=>{const k=!t.demo||real.has(t.loanId);if(k)delete t.demo;return k;});
 st.people=st.people.filter(p=>{const k=!p.demo||keepP.has(p.id);if(k)delete p.demo;return k;});
 st.audit=st.audit.filter(a=>a.action!=='demo');
 delete st.settings.demo;return st;
}
function migrate(d){
 const out=defaultState();
 ['people','loans','transactions','reminders','audit'].forEach(k=>{if(Array.isArray(d[k]))out[k]=d[k];});
 if(d.reminderState&&typeof d.reminderState==='object'&&!Array.isArray(d.reminderState))out.reminderState=d.reminderState;
 if(d.categories&&Array.isArray(d.categories.expense)&&Array.isArray(d.categories.income))out.categories=d.categories;
 if(d.cash&&typeof d.cash==='object'&&!Array.isArray(d.cash))out.cash=d.cash;if(d.collect&&typeof d.collect==='object'&&!Array.isArray(d.collect))out.collect=d.collect;if(d.bc&&typeof d.bc==='object'&&!Array.isArray(d.bc))out.bc=d.bc;
 out.settings=Object.assign(defaultSettings(),d.settings||{});out.settings.setupDone=true;if(!d.settings||d.settings.notifyTime===undefined)out.settings.notify=true;
 if(!out.settings.recent||typeof out.settings.recent!=='object')out.settings.recent={};
 out.loans.forEach(l=>{if(!Array.isArray(l.providerChecks))l.providerChecks=[];if(!Array.isArray(l.attachments))l.attachments=[];if(!Array.isArray(l.customSchedule))l.customSchedule=[];});
 out.schemaVersion=SCHEMA;return stripDemo(out);
}
const Store={
 load(){let raw=null;LOAD_ERROR=null;if(!STORAGE_KEY)return defaultState();
  try{raw=localStorage.getItem(STORAGE_KEY);}catch(e){LOAD_ERROR='Storage is blocked on this device, so changes cannot be kept offline. Allow site storage and reopen the app.';return defaultState();}
  if(!raw)return defaultState();
  try{return migrate(JSON.parse(raw));}
  catch(e){LOAD_ERROR='The copy saved on this device could not be read. It was set aside safely and your cloud copy is being used.';try{localStorage.setItem(STORAGE_KEY+'.corrupt.'+Date.now(),raw);localStorage.removeItem(STORAGE_KEY);}catch(_){}return defaultState();}},
 save(s){if(!STORAGE_KEY)throw new Error('You are signed out');localStorage.setItem(STORAGE_KEY,JSON.stringify(s));}
};
let S=defaultState();
let VER=0;
function audit(action,entity,entityId,summary,extra){S.audit.push(Object.assign({id:U.uid('au'),ts:new Date().toISOString(),action,entity,entityId,summary,dev:typeof DEV!=='undefined'?DEV:''},extra||{}));if(S.audit.length>3000)S.audit.splice(0,S.audit.length-3000);}
/* Atomic mutation: apply, persist, roll back on failure. */
function commit(fn){
 const snap=JSON.stringify(S);
 try{fn(S);if(typeof stampDev==='function')stampDev(S);Store.save(S);VER++;Sync.touch();return true;}
 catch(e){S=JSON.parse(snap);VER++;console.error(e);toast(e&&(e.name==='QuotaExceededError'||e.code===22)?'Storage is full — remove attachments or export a backup.':'Could not save: '+(e.message||e),'error');return false;}
}

/* ============================ 5. LEDGER ============================ */
const loans=()=>S.loans.filter(l=>!l.deleted);
const people=()=>S.people.filter(p=>!p.deleted);
const getLoan=id=>S.loans.find(l=>l.id===id&&!l.deleted);
const getPerson=id=>S.people.find(p=>p.id===id&&!p.deleted);
const liveTx=()=>S.transactions.filter(t=>!t.voided);
const isOpen=l=>l.status!=='settled';
function counterparty(l){if(!l)return '';if(l.direction==='lent'||isPersonal(l.sourceType)){const p=S.people.find(x=>x.id===l.personId);return p?p.name:'Unknown person';}return l.providerName||(SOURCES[l.sourceType]||{}).label||'Lender';}
function principalTx(l){return S.transactions.find(t=>t.loanId===l.id&&t.type==='principal'&&!t.voided)||S.transactions.find(t=>t.loanId===l.id&&t.type==='principal');}
function balance(l){
 const b={original:0,advances:0,repaid:0,interest:0,fees:0,chargesPaid:0,adjP:0,adjC:0,lastPay:null};
 for(const t of S.transactions){
  if(t.loanId!==l.id||t.voided)continue;const a=t.amountPaisa;
  switch(t.type){
   case 'principal':b.original+=a;break;case 'advance':b.advances+=a;break;
   case 'repayment':b.repaid+=a;if(!b.lastPay||t.date>b.lastPay)b.lastPay=t.date;break;
   case 'interest':b.interest+=a;break;case 'fee':b.fees+=a;break;
   case 'charge_payment':b.chargesPaid+=a;if(!b.lastPay||t.date>b.lastPay)b.lastPay=t.date;break;
   case 'adjustment':case 'settlement':if(t.bucket==='charges')b.adjC+=t.delta;else b.adjP+=t.delta;break;
  }
 }
 b.principalTotal=b.original+b.advances;
 b.remainingPrincipal=b.principalTotal-b.repaid+b.adjP;
 b.chargesTotal=b.interest+b.fees+b.adjC;
 b.remainingCharges=b.chargesTotal-b.chargesPaid;
 b.totalOwed=b.remainingPrincipal+b.remainingCharges;
 b.paid=b.repaid+b.chargesPaid;
 const denom=b.principalTotal+b.interest+b.fees;
 b.pct=denom>0?Math.max(0,Math.min(100,Math.floor(b.paid/denom*1000)/10)):0;
 if(b.totalOwed<=0&&denom>0)b.pct=100;
 return b;
}
/* Schedule is generated only from explicitly entered terms. Recorded payments are
   allocated to installments oldest-first; planned payments are never counted as paid. */
/* Warnings when entered terms do not reconcile. Terms are never changed automatically. */
function scheduleWarnings(l,b,rows){
 const w=[];if(!rows.length||l.status==='settled')return w;
 const plan=rows.plan,sum=rows.reduce((s,r)=>s+r.amount,0);const basis=l.contractualTotalPaisa>0?('the contractual total'+(b.advances?' plus additional borrowing':'')):'principal plus recorded charges';
 if((l.frequency==='custom'||l.installmentsCount>0)&&sum!==plan)w.push(`The schedule totals ${pm(sum)} but ${basis} is ${pm(plan)} (difference ${pm(plan-sum,{sign:true})}). The schedule was not changed — edit the installment terms or enter the lender’s official schedule.`);
 if(l.contractualTotalPaisa>0){const ctr=l.contractualTotalPaisa+b.advances,rec=b.principalTotal+b.interest+b.fees+b.adjC;if(ctr!==rec)w.push(`Contractual total ${pm(ctr)} differs from principal + recorded charges ${pm(rec)} by ${pm(ctr-rec,{sign:true})}. Charges count toward your balance only when recorded — record them when the lender applies them, then verify the balance.`);}
 if(l.finalDueDate&&['weekly','fortnightly','monthly'].includes(l.frequency)){const last=rows[rows.length-1].date;if(last>l.finalDueDate)w.push(`The last installment (${U.fmtDate(last)}) falls after the final due date (${U.fmtDate(l.finalDueDate)}). Check the installment amount or count.`);}
 return w;
}
function schedule(l,b){
 const rows=[];const today=U.today();
 const plan=l.contractualTotalPaisa>0?l.contractualTotalPaisa+b.advances:b.principalTotal+b.interest+b.fees;
 const f=l.frequency;
 if(f==='custom'&&l.customSchedule&&l.customSchedule.length){
  l.customSchedule.slice().sort((a,c)=>a.date<c.date?-1:1).forEach(r=>rows.push({date:r.date,amount:r.amountPaisa}));
 }else if(f==='one-time'){
  const d=l.firstDueDate||l.finalDueDate;if(d&&plan>0)rows.push({date:d,amount:plan});
 }else if((f==='weekly'||f==='fortnightly'||f==='monthly')&&l.installmentPaisa>0&&l.firstDueDate){
  const inst=l.installmentPaisa;const fixed=l.installmentsCount>0;
  let n=fixed?l.installmentsCount:Math.max(1,Math.ceil(plan/inst));n=Math.min(n,600);
  for(let i=0;i<n;i++){
   const date=f==='monthly'?U.addMonths(l.firstDueDate,i):U.addDays(l.firstDueDate,i*(f==='weekly'?7:14));
   let amt=inst;if(!fixed&&i===n-1){const rem=plan-inst*(n-1);if(rem>0)amt=rem;}
   rows.push({date,amount:amt});
  }
 }else if(l.finalDueDate&&plan>0){rows.push({date:l.finalDueDate,amount:plan});}
 rows.plan=plan;
 let pool=b.paid;const settled=l.status==='settled';const cleared=b.totalOwed<=0;
 rows.forEach((r,i)=>{
  r.n=i+1;r.paid=Math.max(0,Math.min(pool,r.amount));pool-=r.paid;r.remaining=r.amount-r.paid;r.partial=r.paid>0&&r.remaining>0;
  const days=U.daysBetween(today,r.date);r.days=days;
  if(r.remaining<=0)r.status='paid';else if(settled)r.status='settled';else if(cleared)r.status='cleared';
  else if(days<0)r.status='overdue';else if(days<=7)r.status='due-soon';else r.status='upcoming';
 });
 return rows;
}
let MEMO={v:-1,m:new Map()};
function info(l){
 if(MEMO.v!==VER)MEMO={v:VER,m:new Map()};
 if(MEMO.m.has(l.id))return MEMO.m.get(l.id);
 const b=balance(l);const rows=schedule(l,b);
 let overdue=0,overdueCount=0,next=null;const dueSoon=[];
 for(const r of rows){if(r.status==='overdue'){overdue+=r.remaining;overdueCount++;}if(r.status==='due-soon')dueSoon.push(r);if(!next&&(r.status==='overdue'||r.status==='due-soon'||r.status==='upcoming'))next=r;}
 if(b.totalOwed>0)overdue=Math.min(overdue,b.totalOwed);
 const prov=(l.providerChecks||[]).slice().sort((a,c)=>a.date===c.date?(a.ts<c.ts?1:-1):(a.date<c.date?1:-1))[0]||null;
 const mismatch=prov&&isOpen(l)?prov.amountPaisa-b.totalOwed:0;
 const res={b,rows,overdue,overdueCount,dueSoon,next,prov,mismatch,warn:scheduleWarnings(l,b,rows)};
 MEMO.m.set(l.id,res);return res;
}
function totals(){
 const t={payable:0,receivable:0,credit:0,personalPayable:0,walletBank:0,otherPayable:0,walletPayable:0,bankPayable:0,activeBorrowed:0,activeLent:0,due:[],upcoming30:0,upcoming30Amt:0,overdueAmt:0,overdueCount:0,overduePay:0,overduePayN:0,overdueRecv:0,overdueRecvN:0,upPay:0,upPayN:0,upRecv:0,upRecvN:0};
 const today=U.today();
 for(const l of loans()){
  if(!isOpen(l))continue;const x=info(l);const o=x.b.totalOwed;const pos=Math.max(0,o);if(o<0)t.credit+=-o;
  const g=srcGroup(l.sourceType);
  if(l.direction==='borrowed'){t.payable+=pos;t.activeBorrowed++;if(g==='personal')t.personalPayable+=pos;else if(g==='wallet'){t.walletBank+=pos;t.walletPayable+=pos;}else if(g==='bank'){t.walletBank+=pos;t.bankPayable+=pos;}else t.otherPayable+=pos;}
  else{t.receivable+=pos;t.activeLent++;}
  for(const r of x.rows){
   const pay=l.direction==='borrowed';
   if(r.status==='overdue'){t.due.push({l,r});t.overdueAmt+=r.remaining;t.overdueCount++;if(pay){t.overduePay+=r.remaining;t.overduePayN++;}else{t.overdueRecv+=r.remaining;t.overdueRecvN++;}}
   else if(r.status==='due-soon')t.due.push({l,r});
   if((r.status==='due-soon'||r.status==='upcoming')&&r.days<=30){t.upcoming30++;t.upcoming30Amt+=r.remaining;if(pay){t.upPay+=r.remaining;t.upPayN++;}else{t.upRecv+=r.remaining;t.upRecvN++;}}
  }
 }
 t.due.sort((a,c)=>a.r.date<c.r.date?-1:1);
 return t;
}
function flows(from,to){
 const f={repaidOut:0,chargesOut:0,receivedIn:0,chargesIn:0,income:0,expense:0,lentOut:0,borrowedIn:0,chargesRecorded:0,byCat:{},incByCat:{}};
 for(const t of S.transactions){
  if(t.voided||t.date<from||t.date>to)continue;const a=t.amountPaisa;
  if(t.type==='expense'){f.expense+=a;f.byCat[t.category]=(f.byCat[t.category]||0)+a;continue;}
  if(t.type==='income'){f.income+=a;f.incByCat[t.category]=(f.incByCat[t.category]||0)+a;continue;}
  const l=getLoan(t.loanId);if(!l)continue;const bor=l.direction==='borrowed';
  if(t.type==='repayment'){if(bor)f.repaidOut+=a;else f.receivedIn+=a;}
  else if(t.type==='charge_payment'){if(bor)f.chargesOut+=a;else f.chargesIn+=a;}
  else if(t.type==='principal'||t.type==='advance'){if(bor)f.borrowedIn+=a;else f.lentOut+=a;}
  else if(t.type==='interest'||t.type==='fee')f.chargesRecorded+=a;
 }
 return f;
}
function personSummary(pid){
 const s={lent:0,repaidToMe:0,borrowed:0,iRepaid:0,receivable:0,payable:0,loans:[]};
 for(const l of loans()){if(l.personId!==pid)continue;s.loans.push(l);const x=info(l);
  if(l.direction==='lent'){s.lent+=x.b.principalTotal;s.repaidToMe+=x.b.repaid;if(isOpen(l))s.receivable+=Math.max(0,x.b.totalOwed);}
  else{s.borrowed+=x.b.principalTotal;s.iRepaid+=x.b.repaid;if(isOpen(l))s.payable+=Math.max(0,x.b.totalOwed);}}
 s.net=s.receivable-s.payable;return s;
}
function txLabel(t,l){const lent=l&&l.direction==='lent';switch(t.type){
 case 'principal':return lent?'Money given':'Money taken';case 'advance':return lent?'More money given':'More money taken';
 case 'repayment':return lent?'Money received back':'Money paid back';case 'interest':return 'Interest charged';case 'fee':return 'Fee / charge';
 case 'charge_payment':return lent?'Fee / interest received':'Fee / interest paid';case 'adjustment':return 'Verified adjustment';case 'settlement':return 'Settlement adjustment';
 case 'expense':return 'Expense';case 'income':return 'Income';case 'transfer':return t.to==='cash'?'Cash withdrawal':'Money moved';}return t.type;}
function cashFlow(t,l){if(t.type==='expense')return -1;if(t.type==='income')return 1;if(!l)return 0;const lent=l.direction==='lent';
 if(t.type==='principal'||t.type==='advance')return lent?-1:1;if(t.type==='repayment'||t.type==='charge_payment')return lent?1:-1;return 0;}
/* Effect of a transaction on the loan's total outstanding. */
function owedEffect(t){switch(t.type){case 'principal':case 'advance':case 'interest':case 'fee':return t.amountPaisa;case 'repayment':case 'charge_payment':return -t.amountPaisa;case 'adjustment':case 'settlement':return t.delta||0;}return 0;}
function catName(t){if(t.label)return t.label;const list=t.type==='income'?S.categories.income:S.categories.expense;const c=list.find(c=>c.id===t.category);return c?c.name:(t.category||'Uncategorised');}
function sortTx(a,b){return a.date===b.date?(a.createdAt<b.createdAt?1:-1):(a.date<b.date?1:-1);}

/* ============================ 6. REMINDERS ============================ */
function reminderItems(){
 const today=U.today();const lead=+S.settings.reminderDays||7;const items=[];
 for(const l of loans()){
  if(!isOpen(l)||l.archived)continue;const x=info(l);
  for(const r of x.rows){
   if(!['overdue','due-soon','upcoming'].includes(r.status))continue;if(r.days>lead)continue;
   items.push({key:`inst:${l.id}:${r.date}`,kind:r.days<0?'overdue':'due',date:r.date,days:r.days,loan:l,row:r,amount:r.remaining,
    title:(l.direction==='lent'?'Collect from ':'Pay ')+counterparty(l),text:`${l.title} · installment ${r.n}${r.partial?' (part-paid)':''}`});
  }
  if(l.direction==='borrowed'&&(srcGroup(l.sourceType)==='wallet'||srcGroup(l.sourceType)==='bank')){
   const last=x.prov?x.prov.date:l.startDate;if(U.validDate(last)&&U.daysBetween(last,today)>=(+S.settings.reviewDays||30))
    items.push({key:`review:${l.id}:${today.slice(0,7)}`,kind:'review',date:today,days:0,loan:l,title:'Verify balance with '+counterparty(l),text:x.prov?`Last verified ${U.fmtDate(x.prov.date)}`:'Provider balance never verified'});
  }
 }
 for(const c of S.reminders){if(c.done||c.deleted)continue;const days=U.daysBetween(today,c.date);
  items.push({key:'custom:'+c.id,kind:days<0?'overdue':(days<=lead?'due':'later'),custom:c,date:c.date,days,loan:c.loanId?getLoan(c.loanId):null,title:c.title,text:c.note||''});}
 if(S.transactions.length&&+S.settings.backupDays>0){
  const last=S.settings.lastBackup?S.settings.lastBackup.slice(0,10):null;const age=last?U.daysBetween(last,today):9999;
  if(age>=+S.settings.backupDays)items.push({key:'backup:'+today.slice(0,7)+':'+Math.floor((new Date().getDate()-1)/7),kind:'backup',date:today,days:0,title:'Back up your data',text:last?`Last backup ${U.fmtDate(last)}`:'No backup exported yet'});
 }
 if(typeof budgetAlerts==='function')budgetAlerts().forEach(b=>items.push({key:`budget:${b.k}:${today.slice(0,7)}:${b.sp>=b.lim?1:0}`,kind:'budget',date:today,days:0,title:b.sp>=b.lim?`${b.name}: budget used up`:`${b.name}: ${Math.round(b.sp/b.lim*100)}% of budget used`,text:`${fmtMoney(b.sp)} of ${fmtMoney(b.lim)} this month`}));
 if(typeof oddList==='function')oddList().forEach(o=>items.push({key:'odd:'+o.key,kind:'odd',date:today,days:0,tx:o.tx,title:o.title,text:o.text}));
 if(typeof billAlerts==='function')billAlerts().forEach(b=>{const d=U.daysBetween(today,b.due);items.push({key:'bill:'+b.id+':'+b.due,kind:'bill',date:b.due,days:0,bid:b.id,title:`${b.co} bill ${d<0?'is late':d===0?'due today':'due in '+d+' day'+(d>1?'s':'')}`,text:fmtMoney(b.amt)});});
 if(+today.slice(8)<=5&&S.transactions.length){const pm=U.addMonths(today.slice(0,7)+'-01',-1).slice(0,7);items.push({key:'month:'+pm,kind:'month',date:today,days:0,mk:pm,title:`${U.fmtMonth(pm+'-01')} summary is ready`,text:'Money in, money out and where it went'});}
 items.forEach(it=>{const st=S.reminderState[it.key]||{};it.snoozed=!!(st.snoozeUntil&&st.snoozeUntil>today);it.dismissed=!!st.dismissed;});
 return items.sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0);
}
const activeReminders=()=>reminderItems().filter(i=>!i.snoozed&&!i.dismissed&&i.kind!=='later');

/* ============================ 7. UI HELPERS ============================ */
/* Pakistani mobile numbers: digits only, 11 at most (+92 300... becomes 0300...) */
function phone11(v){let n=String(v||'').replace(/[^\d+]/g,'');if(n.startsWith('+92'))n='0'+n.slice(3);else if(n.startsWith('0092'))n='0'+n.slice(4);else if(/^92\d{10}$/.test(n))n='0'+n.slice(2);return n.replace(/\D/g,'').slice(0,11);}
document.addEventListener('input',e=>{const t=e.target;if(t.type!=='tel')return;const r=t.value.replace(/[^\d+]/g,''),d=r.replace(/\D/g,'');let v;if(/^(\+|00)$|^\+?9$|^009$|^\+?0{0,2}$/.test(r))v=r;else if(/^(\+|00)?92/.test(r))v='0'+d.replace(/^(00)?92/,'').slice(0,10);else v=d.slice(0,11);if(v!==t.value)t.value=v;});
function toast(msg,type='info'){const el=document.createElement('div');el.className='toast '+type;el.innerHTML=(type==='success'?I('check'):type==='error'?I('alert'):I('info'))+`<span>${esc(msg)}</span>`;$('#toasts').appendChild(el);setTimeout(()=>{el.style.opacity='0';el.style.transition='opacity .3s';setTimeout(()=>el.remove(),320);},type==='error'?4800:2800);}
const Sheet={stack:[],
 open(title,body,opts={}){
  const el=document.createElement('div');el.className='sheet-wrap';
  el.innerHTML=`<div class="sheet-backdrop" data-act="sheet-close"></div><div class="sheet ${opts.wide?'wide':''}" role="dialog" aria-modal="true"><div class="sheet-handle"></div><div class="sheet-head"><h3></h3><button class="icon-btn" data-act="sheet-close" aria-label="Close">${I('x')}</button></div><div class="sheet-body"></div></div>`;
  el.querySelector('h3').textContent=title;el.querySelector('.sheet-body').innerHTML=body;
  $('#sheets').appendChild(el);requestAnimationFrame(()=>el.classList.add('open'));
  this.stack.push({el,opts});document.body.classList.add('noscroll');
  if(opts.onMount)opts.onMount(el);
  const f=el.querySelector('[autofocus]');if(f&&window.innerWidth>720)setTimeout(()=>f.focus(),60);
  return el;
 },
 close(el){
  const i=el?this.stack.findIndex(s=>s.el===el):this.stack.length-1;if(i<0)return;
  const s=this.stack.splice(i,1)[0];s.el.classList.remove('open');s.el.classList.add('closing');setTimeout(()=>s.el.remove(),220);
  if(!this.stack.length)document.body.classList.remove('noscroll');
  if(s.opts.onClose)s.opts.onClose();
 },
 closeAll(){RV.close();while(this.stack.length)this.close();},
 top(){const s=this.stack[this.stack.length-1];return s?s.el:null;},
 body(el){return (el||this.top()).querySelector('.sheet-body');},
 title(el,t){(el||this.top()).querySelector('.sheet-head h3').textContent=t;}
};
function confirmBox(o){
 return new Promise(res=>{let result=null;
  const el=Sheet.open(o.title,`<div class="confirm-body" style="font-size:14px;color:var(--text-2);margin-bottom:12px">${o.body||''}</div>${o.reason?`<label class="field"><span>${esc(o.reasonLabel||'Reason / explanation')}</span><textarea id="cf-reason" rows="2" placeholder="${esc(o.placeholder||'')}"></textarea><small id="cf-err" class="neg"></small></label>`:''}${o.typed?`<label class="field"><span>Type <b>${esc(o.typed)}</b> to confirm</span><input id="cf-typed" autocomplete="off"></label>`:''}<div class="sheet-actions"><button class="btn secondary" data-cf="0">Cancel</button><button class="btn ${o.danger?'danger':'primary'}" data-cf="1">${esc(o.ok||'Confirm')}</button></div>`,{onClose:()=>res(result)});
  el.querySelectorAll('[data-cf]').forEach(b=>b.addEventListener('click',()=>{
   if(b.dataset.cf==='1'){
    if(o.reason){const v=el.querySelector('#cf-reason').value.trim();if(!v){el.querySelector('#cf-err').textContent='An explanation is required.';return;}result={ok:true,reason:v};}else result={ok:true};
    if(o.typed&&el.querySelector('#cf-typed').value.trim()!==o.typed){toast('Confirmation text does not match','error');result=null;return;}
   }
   Sheet.close(el);
  }));
 });
}
function emptyState(icon,title,text,btn){return `<div class="empty"><div class="e-ic">${I(icon)}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${btn||''}</div>`;}
const miniEmpty=t=>`<div class="mini-empty">${esc(t)}</div>`;
function download(name,content,mime){
 if(window.AndroidBridge&&AndroidBridge.saveBase64File){const b=new Blob([content],{type:mime});const fr=new FileReader();fr.onload=()=>AndroidBridge.saveBase64File(name,String(mime||'application/octet-stream').split(';')[0],String(fr.result).split(',')[1]||'');fr.readAsDataURL(b);return;}
 const blob=content instanceof Blob?content:new Blob([content],{type:mime});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(url);a.remove();},1500);}
function csvCell(v){if(v==null)return '';if(typeof v==='number')return String(v);let s=String(v);if(/^[=+\-@\t\r]/.test(s))s="'"+s;return /[",\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;}
const csvAmt=p=>(p<0?'-':'')+(Math.floor(Math.abs(p)/100))+'.'+U.pad(Math.abs(p)%100);
function toCSV(head,rows){return '\ufeff'+[head,...rows].map(r=>r.map(csvCell).join(',')).join('\r\n');}
/* Every report opens on screen first; printing and saving start from there */
const RV={el:null,z:1,save:null,
 open(title,pages,save){this.close();const el=document.createElement('div');el.id='rv';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label',title);
  el.innerHTML=`<header class="rv-bar"><button class="icon-btn" data-act="rv-close" aria-label="Close">${I('chevL')}</button><b>${esc(title)}</b><button class="icon-btn" data-act="rv-zoom" data-v="out" aria-label="Smaller">${I('minus')}</button><button class="icon-btn" data-act="rv-zoom" data-v="in" aria-label="Bigger">${I('plus')}</button></header><div class="rv-body"><div class="rv-in">${pages}</div></div><footer class="rv-foot">${save?`<button class="btn secondary" data-act="rv-print">${I('print','sm')}Print</button><button class="btn primary" data-act="rv-save">${I('download','sm')}Save PDF</button>`:`<button class="btn primary" data-act="rv-print">${I('print','sm')}Print or save PDF</button>`}</footer>`;
  document.body.appendChild(el);$('#print-root').innerHTML=pages;this.el=el;this.title=title;this.save=save||null;document.body.classList.add('noscroll');
  const b=el.querySelector('.rv-body');this.fit=Math.min(1.25,(b.clientWidth-24)/640);this.zoom(this.fit);
  let d0=0,z0=1;const dist=e=>Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);
  b.addEventListener('touchstart',e=>{if(e.touches.length===2){d0=dist(e);z0=this.z;}},{passive:true});
  b.addEventListener('touchmove',e=>{if(e.touches.length===2&&d0){e.preventDefault();const r=b.getBoundingClientRect();this.zoom(z0*dist(e)/d0,(e.touches[0].clientX+e.touches[1].clientX)/2-r.left,(e.touches[0].clientY+e.touches[1].clientY)/2-r.top);}},{passive:false});
  b.addEventListener('touchend',()=>{d0=0;});
  let last=0,mv=0;b.addEventListener('pointerdown',e=>{mv=e.clientY;});b.addEventListener('pointerup',e=>{if(Math.abs(e.clientY-mv)>8)return;const n=Date.now(),r=b.getBoundingClientRect();if(n-last<300){this.zoom(this.z>this.fit*1.2?this.fit:this.fit*2.2,e.clientX-r.left,e.clientY-r.top);last=0;}else last=n;});
 },
 zoom(z,x,y){const b=this.el.querySelector('.rv-body'),n=Math.max(this.fit,Math.min(this.fit*4,z)),k=n/this.z;if(x==null){x=b.clientWidth/2;y=0;}const sx=(b.scrollLeft+x)*k-x,sy=(b.scrollTop+y)*k-y;this.z=n;this.el.querySelector('.rv-in').style.zoom=n;b.scrollLeft=sx;b.scrollTop=sy;},
 print(){document.title=this.title;setTimeout(()=>{document.title='Mehar Finance';},4000);setTimeout(()=>window.print(),50);},
 close(){if(!this.el)return false;this.el.remove();this.el=null;this.save=null;this.z=1;$('#print-root').innerHTML='';if(!Sheet.stack.length)document.body.classList.remove('noscroll');return true;}};
function printHTML(title,inner){RV.open(title,`<div class="pr"><div class="pr-top"><svg viewBox="-27 -27 54 54"><path d="${Array.from({length:16},(_,i)=>{const a=-Math.PI/2+i*Math.PI/8,r=i%2?19:25;return (i?'L':'M')+(r*Math.cos(a)).toFixed(1)+' '+(r*Math.sin(a)).toFixed(1);}).join('')}Z" fill="#F4B53F"/><circle r="14" fill="#16215F"/><text y="6" text-anchor="middle" font-size="17" font-weight="700" fill="#F4B53F">M</text></svg><div><b>Mehar Finance</b><span>${esc(S.settings.userName||'')}</span></div><div class="r"><span>Prepared on</span><b>${esc(U.fmtDT(new Date().toISOString()))}</b></div></div><h1>${esc(title)}</h1>${inner}<div class="pr-foot">Made from your own entries in Mehar Finance. Balances may differ from a lender's own statement.</div></div>`);}
function opts(list,sel){return list.map(([v,l])=>`<option value="${esc(v)}" ${String(v)===String(sel)?'selected':''}>${esc(l)}</option>`).join('');}
function statusBadge(l){const x=info(l);if(l.status==='settled')return '<span class="badge pos">Settled</span>';if(x.b.totalOwed<0)return '<span class="badge info">Overpaid</span>';if(x.b.totalOwed===0)return '<span class="badge pos">Cleared</span>';if(x.overdue>0)return `<span class="badge neg">Late ${S.settings.hideBalances?'':compact(x.overdue)}</span>`;if(x.next)return `<span class="badge ${x.next.status==='due-soon'?'warn':''}">Due ${U.fmtShort(x.next.date)}</span>`;return '<span class="badge">No schedule</span>';}
const ROW_STATUS={paid:['pos','Paid'],overdue:['neg','Overdue'],'due-soon':['warn','Due soon'],upcoming:['','Upcoming'],settled:['pos','Settled'],cleared:['info','No balance']};
