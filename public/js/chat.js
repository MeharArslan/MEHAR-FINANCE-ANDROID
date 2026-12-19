'use strict';
/* Mehar Finance — Chat module (WhatsApp-style), inside the app under More.
   Backend: Firestore REST (same Firebase project + Google login). Near-real-time
   via fast polling while a chat is open. Media/voice/location come next.           */
const ChatMod = (() => {
  const PROJ = 'mehar-finance-app';
  const BASE = `https://firestore.googleapis.com/v1/projects/${PROJ}/databases/(default)/documents`;
  let me = null;               // {uid,email,name}
  let poll = null, pres = null, curChat = null, lastSig = '';

  // ---- Firestore value encode / decode ----
  function enc(v) {
    if (v === null || v === undefined) return { nullValue: null };
    if (typeof v === 'boolean') return { booleanValue: v };
    if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    if (Array.isArray(v)) return { arrayValue: { values: v.map(enc) } };
    if (typeof v === 'object') { const f = {}; for (const k in v) f[k] = enc(v[k]); return { mapValue: { fields: f } }; }
    return { stringValue: String(v) };
  }
  function dec(v) {
    if (!v) return null;
    if ('stringValue' in v) return v.stringValue;
    if ('integerValue' in v) return +v.integerValue;
    if ('doubleValue' in v) return v.doubleValue;
    if ('booleanValue' in v) return v.booleanValue;
    if ('nullValue' in v) return null;
    if ('arrayValue' in v) return (v.arrayValue.values || []).map(dec);
    if ('mapValue' in v) { const o = {}; const f = v.mapValue.fields || {}; for (const k in f) o[k] = dec(f[k]); return o; }
    return null;
  }
  const fields = o => { const f = {}; for (const k in o) f[k] = enc(o[k]); return { fields: f }; };
  const docData = d => { const o = {}; const f = (d && d.fields) || {}; for (const k in f) o[k] = dec(f[k]); o._name = d.name; return o; };

  async function tok() { const u = MFCloud.user(); return u ? await u.getIdToken() : null; }
  async function req(method, path, body) {
    const t = await tok(); if (!t) throw new Error('not signed in');
    const r = await fetch(BASE + path, {
      method, headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    });
    if (!r.ok) { const e = await r.text(); throw new Error('firestore ' + r.status + ' ' + e.slice(0, 120)); }
    return r.status === 204 ? {} : r.json();
  }
  const getDoc = p => req('GET', p).then(docData).catch(() => null);
  // merge-only upsert: updateMask keeps fields we don't send (REST PATCH would otherwise wipe them)
  const setDoc = (p, o) => {
    const mask = Object.keys(o).map(k => 'updateMask.fieldPaths=' + encodeURIComponent(k)).join('&');
    return req('PATCH', p + (p.includes('?') ? '&' : '?') + mask, fields(o));
  };
  const delDoc = p => req('DELETE', p);
  async function query(parent, coll, where, limit) {
    const sq = { from: [{ collectionId: coll }] };
    if (where) sq.where = where;
    if (limit) sq.limit = limit;
    const res = await req('POST', (parent || '') + ':runQuery', { structuredQuery: sq });
    return (res || []).filter(x => x.document).map(x => docData(x.document));
  }
  const arrContains = (field, val) => ({ fieldFilter: { field: { fieldPath: field }, op: 'ARRAY_CONTAINS', value: enc(val) } });
  const eqFilter = (field, val) => ({ fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: enc(val) } });

  // ---- identity / presence ----
  async function ensureMe() {
    const u = MFCloud.user(); if (!u) return null;
    me = { uid: u.uid, email: (u.email || '').toLowerCase(), name: (S && S.settings && S.settings.userName) || u.displayName || (u.email || '').split('@')[0] };
    try { await setDoc('/profiles/' + me.uid, { uid: me.uid, email: me.email, name: me.name, lastSeen: Date.now() }); } catch (e) {}
    return me;
  }
  function startPresence() { stopPresence(); pres = setInterval(() => { if (me) setDoc('/profiles/' + me.uid, { uid: me.uid, email: me.email, name: me.name, lastSeen: Date.now() }).catch(() => {}); }, 30000); }
  function stopPresence() { if (pres) clearInterval(pres); pres = null; }
  const clk = ms => { const d = new Date(+ms); return isNaN(d) ? '' : d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };
  const online = ls => ls && (Date.now() - ls) < 65000;
  const seenTxt = ls => online(ls) ? 'online' : (ls ? 'last seen ' + clk(ls) : '');

  const chatId = (a, b) => [a, b].sort().join('__');
  const esc2 = s => String(s == null ? '' : s).replace(/[<>&]/g, m => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[m]));

  // ---- views ----
  function view(id) {
    // id present => conversation, else => chat list
    setTimeout(mount, 0);
    if (id) return `<div id="chatRoot" class="chat-wrap"><div class="chat-load"><span class="spin dark"></span></div></div>`;
    return `${moreBack ? moreBack() : ''}${head('Chat', 'Your messages')}
      <div class="btn-row" style="margin:0 0 12px"><button class="btn primary" data-act="chat-new">${I('plus')}New chat</button></div>
      <div id="chatList" class="chat-list"><div class="chat-load"><span class="spin dark"></span></div></div>`;
  }

  async function mount() {
    const r = route(); if (r.view !== 'chat') { stopPoll(); stopPresence(); return; }
    await ensureMe(); if (!me) return;
    startPresence();
    if (r.id) openConversation(r.id); else renderList();
  }

  async function renderList() {
    const box = document.getElementById('chatList'); if (!box) return;
    let chats = [];
    try { chats = await query('', 'chats', arrContains('members', me.uid), 100); } catch (e) { box.innerHTML = `<div class="note warn">${I('alert')}<div>${esc2(e.message)}</div></div>`; return; }
    chats.sort((a, b) => (b.lastAt || 0) - (a.lastAt || 0));
    if (!chats.length) { box.innerHTML = emptyState('users', 'No chats yet', 'Tap “New chat” and enter someone’s email (they must use this app too).'); return; }
    // fetch partner profiles for names/presence
    const rows = await Promise.all(chats.map(async c => {
      const other = (c.members || []).find(x => x !== me.uid) || me.uid;
      const p = await getDoc('/profiles/' + other) || {};
      return { c, other, name: p.name || (c.emails || []).find(e => e !== me.email) || 'Unknown', ls: p.lastSeen };
    }));
    box.innerHTML = rows.map(r => `
      <a class="chat-row" href="#/chat/${encodeURIComponent(r.c.id || idOf(r.c))}">
        <span class="av" data-tone="${(Sync.hash(r.name).charCodeAt(0) + r.name.length) % 5}">${esc2(U.initials(r.name))}${online(r.ls) ? '<i class="dot-on"></i>' : ''}</span>
        <span class="chat-mid"><span class="chat-nm">${esc2(r.name)}</span><span class="chat-last">${esc2((r.c.lastText || '').slice(0, 42) || '…')}</span></span>
        <span class="chat-when">${r.c.lastAt ? clk(r.c.lastAt) : ''}</span>
      </a>`).join('');
  }
  const idOf = c => (c._name || '').split('/').pop();

  async function openConversation(cid) {
    curChat = cid; lastSig = '';
    const root = document.getElementById('chatRoot'); if (!root) return;
    const chat = await getDoc('/chats/' + cid);
    if (!chat) { root.innerHTML = `<div class="note warn">${I('alert')}<div>Chat not found.</div></div>`; return; }
    const other = (chat.members || []).find(x => x !== me.uid) || me.uid;
    const prof = await getDoc('/profiles/' + other) || {};
    const nm = prof.name || 'Unknown';
    root.innerHTML = `
      <div class="chat-head">
        <a class="back m-back" href="#/chat">${I('chevL')}</a>
        <span class="av sm" data-tone="${(Sync.hash(nm).charCodeAt(0) + nm.length) % 5}">${esc2(U.initials(nm))}</span>
        <div class="chat-hid"><div class="chat-hn">${esc2(nm)}</div><div class="chat-hs" id="chatSeen">${esc2(seenTxt(prof.lastSeen))}</div></div>
      </div>
      <div class="chat-body" id="chatBody"><div class="chat-load"><span class="spin dark"></span></div></div>
      <form class="chat-input" id="chatForm" autocomplete="off">
        <input id="chatText" placeholder="Message" autocomplete="off">
        <button class="chat-send" type="submit" aria-label="Send"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg></button>
      </form>`;
    document.getElementById('chatForm').onsubmit = e => { e.preventDefault(); send(); };
    await refresh(true);
    startPoll();
  }

  async function refresh(scroll) {
    if (!curChat) return;
    const body = document.getElementById('chatBody'); if (!body) { stopPoll(); return; }
    let msgs = [];
    try { msgs = await query('/chats/' + curChat, 'messages', null, 300); } catch (e) { return; }
    msgs = msgs.map(m => ({ ...m, id: idOf(m) })).filter(m => !(m.hiddenFor || []).includes(me.uid)).sort((a, b) => (a.at || 0) - (b.at || 0));
    _cache = msgs;
    const sig = msgs.map(m => m.id + (m.edited || '') + (m.deleted ? 'D' : '')).join(',');
    if (sig === lastSig) return; lastSig = sig;
    body.innerHTML = msgs.map(m => {
      const mine = m.from === me.uid;
      if (m.deleted) return `<div class="bub ${mine ? 'out' : 'in'} del">🚫 This message was deleted</div>`;
      return `<div class="bub ${mine ? 'out' : 'in'}" data-id="${m.id}">
        <div class="bt">${esc2(m.text)}</div>
        <div class="bmeta">${m.edited ? 'edited · ' : ''}${clk(m.at)}${mine ? ` <button class="bmenu" data-mid="${m.id}">⋮</button>` : ''}</div></div>`;
    }).join('') || '<div class="chat-empty">Say hello 👋</div>';
    body.querySelectorAll('.bmenu').forEach(b => b.onclick = () => msgMenu(b.dataset.mid, msgs.find(x => x.id === b.dataset.mid)));
    // refresh partner presence line
    const chat = await getDoc('/chats/' + curChat);
    if (chat) { const other = (chat.members || []).find(x => x !== me.uid); if (other) { const p = await getDoc('/profiles/' + other); const s = document.getElementById('chatSeen'); if (s && p) s.textContent = seenTxt(p.lastSeen); } }
    if (scroll) body.scrollTop = body.scrollHeight;
    else if (body.scrollHeight - body.scrollTop - body.clientHeight < 200) body.scrollTop = body.scrollHeight;
  }

  async function send() {
    const inp = document.getElementById('chatText'); if (!inp) return;
    const text = inp.value.trim(); if (!text) return; inp.value = '';
    const mid = Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    const at = Date.now();
    try {
      await setDoc(`/chats/${curChat}/messages/${mid}`, { from: me.uid, text, at, hiddenFor: [] });
      await setDoc('/chats/' + curChat, { lastText: text, lastAt: at, lastFrom: me.uid });
      lastSig = ''; refresh(true);
    } catch (e) { toast ? toast('Could not send: ' + e.message) : alert(e.message); inp.value = text; }
  }

  function msgMenu(mid, m) {
    if (!m) return;
    Sheet.open('Message', `
      <button class="menu-item" data-act="msg-edit" data-mid="${mid}">${I('edit')}Edit</button>
      <button class="menu-item" data-act="msg-delall" data-mid="${mid}">${I('trash')}Delete for everyone</button>
      <button class="menu-item" data-act="msg-delme" data-mid="${mid}">Delete for me</button>`);
  }
  function editMsg(mid) {
    const cur = (lastMsgs().find(x => x.id === mid) || {}).text || '';
    Sheet.open('Edit message', `<textarea id="chatEdit" class="chat-edit" rows="3"></textarea>
      <div class="btn-row" style="justify-content:flex-end;margin-top:10px"><button class="btn primary" data-act="msg-editsave" data-mid="${mid}">Save</button></div>`);
    setTimeout(() => { const t = document.getElementById('chatEdit'); if (t) { t.value = cur; t.focus(); } }, 60);
  }
  async function editSave(mid) {
    const t = document.getElementById('chatEdit'); if (!t) return;
    const val = t.value.trim(); Sheet.close && Sheet.close(); if (!val) return;
    await setDoc(`/chats/${curChat}/messages/${mid}`, { text: val, edited: Date.now() }); lastSig = ''; refresh();
  }
  async function delAll(mid) { await setDoc(`/chats/${curChat}/messages/${mid}`, { deleted: true, text: '' }); lastSig = ''; refresh(); }
  async function delMe(mid) {
    const m = lastMsgs().find(x => x.id === mid); const hid = (m && m.hiddenFor) || [];
    if (!hid.includes(me.uid)) hid.push(me.uid);
    await setDoc(`/chats/${curChat}/messages/${mid}`, { hiddenFor: hid }); lastSig = ''; refresh();
  }
  let _cache = [];
  const lastMsgs = () => _cache;

  async function newChat() {
    let users = [];
    try { users = await query('', 'profiles', null, 300); } catch (e) { toast && toast(e.message); return; }
    users = users.map(u => ({ ...u, uid: u.uid || idOf(u) })).filter(u => u.uid !== me.uid)
      .sort((a, b) => String(a.name || a.email || '').localeCompare(String(b.name || b.email || '')));
    if (!users.length) { Sheet.open('New chat', `<div style="padding:22px;text-align:center;color:var(--text-3)">No other users yet. When someone else opens Mehar Finance, they will appear here automatically.</div>`); return; }
    const body = users.map(u => {
      const nm = u.name || u.email || 'Unknown';
      return `<button class="menu-item" data-act="chat-open-user" data-uid="${esc2(u.uid)}">
        <span class="av sm" data-tone="${(Sync.hash(nm).charCodeAt(0) + nm.length) % 5}">${esc2(U.initials(nm))}</span>
        <span style="text-align:left;min-width:0"><div style="font-weight:650">${esc2(nm)}</div><div style="font-size:12px;color:var(--text-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc2(u.email || '')}</div></span></button>`;
    }).join('');
    Sheet.open('New chat', `<div class="chat-users">${body}</div>`);
  }
  async function openUser(uid) {
    const found = await getDoc('/profiles/' + uid); if (!found) { toast && toast('User not found'); return; }
    const cid = chatId(me.uid, uid);
    try { await setDoc('/chats/' + cid, { members: [me.uid, uid], emails: [me.email, found.email || ''], lastAt: Date.now(), lastText: '' }); } catch (e) {}
    Sheet.close && Sheet.close(); go('chat/' + encodeURIComponent(cid));
  }

  function startPoll() { stopPoll2(); poll = setInterval(() => { if (!document.getElementById('chatBody')) { stopPoll(); return; } refresh(false); }, 2500); }
  function stopPoll2() { if (poll) clearInterval(poll); poll = null; }
  function stopPoll() { stopPoll2(); curChat = null; }

  // delegated actions
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-act]'); if (!a) return;
    const act = a.dataset.act, mid = a.dataset.mid;
    if (act === 'chat-new') { e.preventDefault(); newChat(); }
    else if (act === 'chat-open-user') { openUser(a.dataset.uid); }
    else if (act === 'msg-edit') { Sheet.close && Sheet.close(); editMsg(mid); }
    else if (act === 'msg-editsave') { editSave(mid); }
    else if (act === 'msg-delall') { Sheet.close && Sheet.close(); delAll(mid); }
    else if (act === 'msg-delme') { Sheet.close && Sheet.close(); delMe(mid); }
  });

  // register this user's profile as soon as the app is signed in, so everyone
  // who uses Mehar Finance shows up in chat automatically (no manual adding)
  let _rn = 0; const _rw = setInterval(() => {
    _rn++; const u = (window.MFCloud && MFCloud.user && MFCloud.user());
    if (u) { clearInterval(_rw); ensureMe().catch(() => {}); }
    if (_rn > 180) clearInterval(_rw);
  }, 1000);

  return { view, mount, register: ensureMe };
})();
function vChat(id) { return ChatMod.view(id); }
