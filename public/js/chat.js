'use strict';
/* Mehar Finance — Chat (WhatsApp-style) inside the app, under More.
   Firestore REST (same Firebase + Google login) with fast polling; media/voice
   via Firebase Storage REST; location via the browser. 1-to-1 only.            */
const ChatMod = (() => {
  const PROJ = 'mehar-finance-app';
  const BASE = `https://firestore.googleapis.com/v1/projects/${PROJ}/databases/(default)/documents`;
  const BUCKETS = ['mehar-finance-app.firebasestorage.app', 'mehar-finance-app.appspot.com'];
  let me = null, curChat = null, lastSig = '', poll = null, pres = null, refreshing = false, partner = null, recState = null;

  /* ---------- Firestore REST ---------- */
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
    if ('mapValue' in v) { const o = {}, f = v.mapValue.fields || {}; for (const k in f) o[k] = dec(f[k]); return o; }
    return null;
  }
  const toFields = o => { const f = {}; for (const k in o) f[k] = enc(o[k]); return { fields: f }; };
  const fromDoc = d => { const o = {}, f = (d && d.fields) || {}; for (const k in f) o[k] = dec(f[k]); o._name = d.name; return o; };
  async function tok() { const u = window.MFCloud && MFCloud.user && MFCloud.user(); return u ? await u.getIdToken() : null; }
  async function req(method, path, body) {
    const t = await tok(); if (!t) throw new Error('not signed in');
    const r = await fetch(BASE + path, { method, headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    if (!r.ok) throw new Error('firestore ' + r.status);
    return r.status === 204 ? {} : r.json();
  }
  const getDoc = p => req('GET', p).then(fromDoc).catch(() => null);
  const setDoc = (p, o) => { const m = Object.keys(o).map(k => 'updateMask.fieldPaths=' + encodeURIComponent(k)).join('&'); return req('PATCH', p + (p.includes('?') ? '&' : '?') + m, toFields(o)); };
  async function query(parent, coll, where, limit) {
    const sq = { from: [{ collectionId: coll }] }; if (where) sq.where = where; if (limit) sq.limit = limit;
    const res = await req('POST', (parent || '') + ':runQuery', { structuredQuery: sq });
    return (res || []).filter(x => x.document).map(x => fromDoc(x.document));
  }
  const arrHas = (f, v) => ({ fieldFilter: { field: { fieldPath: f }, op: 'ARRAY_CONTAINS', value: enc(v) } });

  /* ---------- Storage REST (media/voice) ---------- */
  async function upload(path, blob, mime) {
    const t = await tok(); if (!t) throw new Error('not signed in');
    let lastErr = '';
    for (const b of BUCKETS) {
      try {
        const r = await fetch(`https://firebasestorage.googleapis.com/v0/b/${b}/o?uploadType=media&name=${encodeURIComponent(path)}`,
          { method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': mime || 'application/octet-stream' }, body: blob });
        if (!r.ok) { lastErr = 'storage ' + r.status; continue; }
        const j = await r.json(); const dt = (j.downloadTokens || '').split(',')[0];
        return `https://firebasestorage.googleapis.com/v0/b/${b}/o/${encodeURIComponent(path)}?alt=media&token=${dt}`;
      } catch (e) { lastErr = e.message; }
    }
    throw new Error(lastErr || 'upload failed');
  }

  /* ---------- helpers ---------- */
  const esc2 = s => String(s == null ? '' : s).replace(/[<>&"]/g, m => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[m]));
  const clk = ms => { const d = new Date(+ms); return isNaN(d) ? '' : d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };
  const online = ls => ls && (Date.now() - ls) < 65000;
  const seenTxt = ls => online(ls) ? 'online' : (ls ? 'last seen ' + clk(ls) : 'offline');
  const chatId = (a, b) => [a, b].sort().join('__');
  const idOf = c => (c._name || '').split('/').pop();
  function dayLabel(ms) {
    const d = new Date(+ms), t = new Date(); const day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = (day(t) - day(d)) / 86400000;
    if (diff === 0) return 'Today'; if (diff === 1) return 'Yesterday';
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() === t.getFullYear() ? undefined : 'numeric' });
  }
  const tone = n => (Sync.hash(String(n || '')).charCodeAt(0) + String(n || '').length) % 5;

  /* ---------- identity / presence ---------- */
  async function ensureMe() {
    const u = window.MFCloud && MFCloud.user && MFCloud.user(); if (!u) return null;
    me = { uid: u.uid, email: (u.email || '').toLowerCase(), name: (window.S && S.settings && S.settings.userName) || u.displayName || (u.email || '').split('@')[0] };
    try { await setDoc('/profiles/' + me.uid, { uid: me.uid, email: me.email, name: me.name, lastSeen: Date.now() }); } catch (e) {}
    return me;
  }
  function startPresence() { if (pres) return; pres = setInterval(() => { if (me) setDoc('/profiles/' + me.uid, { lastSeen: Date.now() }).catch(() => {}); }, 30000); }

  /* ---------- list view ---------- */
  function view(id) { setTimeout(mount, 0);
    if (id) return `<div id="chatRoot" class="cv"></div>`;
    return `${typeof moreBack === 'function' ? moreBack() : ''}${head('Chat', 'Your messages')}
      <div class="btn-row" style="margin:0 0 12px"><button class="btn primary" data-act="chat-new">${I('plus')}New chat</button></div>
      <div id="chatList" class="chat-list"></div>`;
  }
  async function mount() {
    const r = route(); if (r.view !== 'chat') { stopPoll(); return; }
    if (!me) { await ensureMe(); if (!me) return; }
    startPresence();
    if (r.id) {
      if (curChat === r.id && document.getElementById('chatBody')) { ensurePoll(); return; } // already open — no rebuild (prevents churn/ANR)
      openConversation(r.id);
    } else { curChat = null; stopPoll2(); renderList(); }
  }

  async function renderList() {
    const box = document.getElementById('chatList'); if (!box) return;
    if (!box.innerHTML) box.innerHTML = `<div class="chat-load"><span class="spin dark"></span></div>`;
    let chats = [];
    try { chats = await query('', 'chats', arrHas('members', me.uid), 100); } catch (e) { box.innerHTML = `<div class="note warn">${I('alert')}<div>${esc2(e.message)}</div></div>`; return; }
    chats = chats.map(c => ({ ...c, id: idOf(c) })).sort((a, b) => (b.lastAt || 0) - (a.lastAt || 0));
    if (!chats.length) { box.innerHTML = emptyState('users', 'No chats yet', 'Tap “New chat” to message anyone who uses Mehar Finance.'); return; }
    const rows = await Promise.all(chats.map(async c => {
      const other = (c.members || []).find(x => x !== me.uid) || me.uid;
      const p = await getDoc('/profiles/' + other) || {};
      return { c, name: p.name || 'Unknown', ls: p.lastSeen };
    }));
    box.innerHTML = rows.map(r => `
      <a class="chat-row" href="#/chat/${encodeURIComponent(r.c.id)}">
        <span class="av lg" data-tone="${tone(r.name)}">${esc2(U.initials(r.name))}${online(r.ls) ? '<i class="dot-on"></i>' : ''}</span>
        <span class="chat-mid"><span class="chat-nm">${esc2(r.name)}</span><span class="chat-last">${esc2(preview(r.c))}</span></span>
        <span class="chat-when">${r.c.lastAt ? clk(r.c.lastAt) : ''}</span>
      </a>`).join('');
  }
  const preview = c => { const t = c.lastType; return t === 'image' ? '📷 Photo' : t === 'video' ? '🎬 Video' : t === 'audio' ? '🎤 Voice message' : t === 'location' ? '📍 Location' : t === 'file' ? '📎 File' : (c.lastText || '…'); };

  /* ---------- conversation ---------- */
  async function openConversation(cid) {
    curChat = cid; lastSig = ''; partner = null;
    const root = document.getElementById('chatRoot'); if (!root) return;
    root.innerHTML = `<div class="chat-load"><span class="spin dark"></span></div>`;
    const chat = await getDoc('/chats/' + cid);
    if (!chat) { root.innerHTML = `<div class="note warn" style="margin:16px">${I('alert')}<div>Chat not found.</div></div>`; return; }
    const other = (chat.members || []).find(x => x !== me.uid) || me.uid;
    partner = await getDoc('/profiles/' + other) || { name: 'Unknown' };
    const nm = partner.name || 'Unknown';
    root.innerHTML = `
      <div class="cv-top">
        <a class="cv-back" href="#/chat">${I('chevL')}</a>
        <span class="av" data-tone="${tone(nm)}">${esc2(U.initials(nm))}</span>
        <div class="cv-id"><div class="cv-nm">${esc2(nm)}</div><div class="cv-seen" id="cvSeen">${esc2(seenTxt(partner.lastSeen))}</div></div>
      </div>
      <div class="cv-body" id="chatBody"><div class="chat-load"><span class="spin dark"></span></div></div>
      <div class="cv-in">
        <button class="cv-attach" data-act="chat-attach" aria-label="Attach">${I('plus')}</button>
        <input id="chatText" class="cv-text" placeholder="Message" autocomplete="off">
        <button class="cv-send" id="cvSend" data-act="chat-send" aria-label="Send">${sendIcon()}</button>
      </div>
      <input type="file" id="chatFile" accept="image/*,video/*" style="display:none">
      <input type="file" id="chatDoc" style="display:none">`;
    const ti = document.getElementById('chatText');
    ti.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); send(); } });
    ti.addEventListener('input', () => toggleSendMic());
    document.getElementById('chatFile').onchange = e => pickFile(e, 'media');
    document.getElementById('chatDoc').onchange = e => pickFile(e, 'file');
    toggleSendMic();
    await refresh(true);
    ensurePoll();
  }
  const sendIcon = () => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>`;
  const micIcon = () => `<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/></svg>`;
  function toggleSendMic() {
    const inp = document.getElementById('chatText'), btn = document.getElementById('cvSend'); if (!inp || !btn) return;
    if (inp.value.trim()) { btn.dataset.act = 'chat-send'; btn.innerHTML = sendIcon(); btn.classList.remove('rec'); }
    else { btn.dataset.act = 'chat-mic'; btn.innerHTML = micIcon(); }
  }

  async function refresh(scroll) {
    if (refreshing || !curChat) return;
    const body = document.getElementById('chatBody'); if (!body) { stopPoll(); return; }
    refreshing = true;
    try {
      let msgs = await query('/chats/' + curChat, 'messages', null, 150);
      msgs = msgs.map(m => ({ ...m, id: idOf(m) })).filter(m => !(m.hiddenFor || []).includes(me.uid)).sort((a, b) => (a.at || 0) - (b.at || 0));
      _cache = msgs;
      const sig = msgs.map(m => m.id + (m.edited || '') + (m.deleted ? 'D' : '') + (m.url ? '1' : '')).join(',');
      if (sig !== lastSig) {
        lastSig = sig;
        const atBottom = body.scrollHeight - body.scrollTop - body.clientHeight < 160;
        body.innerHTML = renderMsgs(msgs);
        bindBubbles(body);
        if (scroll || atBottom) body.scrollTop = body.scrollHeight;
      }
      if (partner) { const p = await getDoc('/profiles/' + ((_members().find(x => x !== me.uid)) || '')); if (p) { partner = p; const s = document.getElementById('cvSeen'); if (s) s.textContent = seenTxt(p.lastSeen); } }
    } catch (e) {} finally { refreshing = false; }
  }
  let _cache = [], _chatCache = null;
  const _members = () => (partner && partner.uid) ? [me.uid, partner.uid] : (curChat ? curChat.split('__') : [me.uid]);

  function renderMsgs(msgs) {
    if (!msgs.length) return `<div class="cv-empty">👋 Say hello to start the conversation</div>`;
    let html = '', lastDay = '', lastFrom = '';
    msgs.forEach((m, i) => {
      const d = dayLabel(m.at);
      if (d !== lastDay) { html += `<div class="cv-day"><span>${esc2(d)}</span></div>`; lastDay = d; lastFrom = ''; }
      const mine = m.from === me.uid;
      const grp = (m.from === lastFrom); lastFrom = m.from;
      if (m.deleted) { html += `<div class="bub ${mine ? 'out' : 'in'} del ${grp ? 'grp' : ''}">🚫 This message was deleted</div>`; return; }
      html += `<div class="bub ${mine ? 'out' : 'in'} ${grp ? 'grp' : ''}" data-id="${m.id}">${bubbleBody(m)}
        <span class="bmeta">${m.edited ? 'edited · ' : ''}${clk(m.at)}${mine ? ` ${tick(m)}<button class="bmenu" data-mid="${m.id}" aria-label="Options">⋮</button>` : ''}</span></div>`;
    });
    return html;
  }
  const tick = m => `<svg class="tk" viewBox="0 0 18 12" width="16" height="11"><path d="M1 6l3.5 3.5L11 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M6.5 9.5L13 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  function bubbleBody(m) {
    if (m.type === 'image') return `<img class="bmedia" src="${esc2(m.url)}" data-full="${esc2(m.url)}" loading="lazy">${m.text ? `<div class="bt">${esc2(m.text)}</div>` : ''}`;
    if (m.type === 'video') return `<video class="bmedia" src="${esc2(m.url)}" controls preload="metadata"></video>${m.text ? `<div class="bt">${esc2(m.text)}</div>` : ''}`;
    if (m.type === 'audio') return `<audio class="baudio" src="${esc2(m.url)}" controls preload="none"></audio>`;
    if (m.type === 'file') return `<a class="bfile" href="${esc2(m.url)}" target="_blank" rel="noopener">${I('file') || '📎'}<span>${esc2(m.name || 'File')}</span></a>`;
    if (m.type === 'location') return `<a class="bloc" href="https://www.google.com/maps?q=${m.lat},${m.lng}" target="_blank" rel="noopener"><span class="bloc-pin">📍</span><span><b>Location</b><small>${(+m.lat).toFixed(5)}, ${(+m.lng).toFixed(5)}</small></span></a>`;
    return `<div class="bt">${esc2(m.text)}</div>`;
  }
  function bindBubbles(body) {
    body.querySelectorAll('.bmenu').forEach(b => b.onclick = ev => { ev.stopPropagation(); const m = _cache.find(x => x.id === b.dataset.mid); msgMenu(b.dataset.mid, m); });
    body.querySelectorAll('.bmedia[data-full]').forEach(im => im.onclick = () => window.open(im.dataset.full, '_blank'));
  }

  /* ---------- send / media / voice / location ---------- */
  async function pushMsg(obj) {
    const mid = Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    await setDoc(`/chats/${curChat}/messages/${mid}`, { from: me.uid, at: Date.now(), hiddenFor: [], type: 'text', ...obj });
    await setDoc('/chats/' + curChat, { lastText: obj.text || '', lastType: obj.type || 'text', lastAt: Date.now(), lastFrom: me.uid });
    lastSig = ''; refresh(true);
  }
  async function send() {
    const inp = document.getElementById('chatText'); if (!inp) return;
    const text = inp.value.trim(); if (!text) return; inp.value = ''; toggleSendMic();
    try { await pushMsg({ type: 'text', text }); } catch (e) { toast && toast('Could not send: ' + e.message); inp.value = text; toggleSendMic(); }
  }
  function attachMenu() {
    Sheet.open('Share', `
      <button class="menu-item" data-act="att-media">${I('camera')}Photo / Video</button>
      <button class="menu-item" data-act="att-file">${I('file') || '📎'}Document</button>
      <button class="menu-item" data-act="att-loc">📍 Location</button>`);
  }
  function pickFile(e, kind) {
    const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
    sendFile(f, kind);
  }
  async function sendFile(f, kind) {
    if (f.size > 60 * 1024 * 1024) { toast && toast('File too big (max 60 MB)'); return; }
    const tmpToast = toast && toast('Uploading…');
    try {
      const ext = (f.name.split('.').pop() || 'bin').toLowerCase();
      const mid = Date.now() + '_' + Math.random().toString(36).slice(2, 6);
      const url = await upload(`chats/${curChat}/${mid}.${ext}`, f, f.type);
      const type = kind === 'media' ? (f.type.startsWith('video') ? 'video' : 'image') : 'file';
      await pushMsg({ type, url, mime: f.type, name: f.name, size: f.size, text: '' });
    } catch (e) { toast && toast('Upload failed — enable Firebase Storage. ' + e.message); }
  }
  function shareLocation() {
    if (!navigator.geolocation) { toast && toast('Location not available'); return; }
    toast && toast('Getting location…');
    navigator.geolocation.getCurrentPosition(
      p => pushMsg({ type: 'location', lat: p.coords.latitude, lng: p.coords.longitude, text: '' }),
      () => toast && toast('Could not get location (allow location permission)'),
      { enableHighAccuracy: true, timeout: 12000 });
  }

  /* voice: hold the mic button */
  async function micDown(btn) {
    if (recState) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream); const chunks = [];
      mr.ondataavailable = e => chunks.push(e.data);
      mr.start(); recState = { mr, stream, chunks, t0: Date.now(), cancel: false };
      btn.classList.add('rec');
      let overlay = document.getElementById('recOv'); if (!overlay) { overlay = el2('div', 'rec-ov'); overlay.id = 'recOv'; document.body.appendChild(overlay); }
      overlay.innerHTML = `<span class="rec-dot"></span> Recording… release to send, slide to cancel`;
    } catch (e) { toast && toast('Mic permission needed'); }
  }
  async function micUp() {
    const st = recState; recState = null;
    const btn = document.getElementById('cvSend'); if (btn) btn.classList.remove('rec');
    const ov = document.getElementById('recOv'); if (ov) ov.remove();
    if (!st) return;
    const dur = Math.round((Date.now() - st.t0) / 1000);
    const done = new Promise(r => st.mr.onstop = r); st.mr.stop(); await done;
    st.stream.getTracks().forEach(t => t.stop());
    if (st.cancel || dur < 1) return;
    try {
      const blob = new Blob(st.chunks, { type: 'audio/webm' });
      const mid = Date.now() + '_' + Math.random().toString(36).slice(2, 6);
      const url = await upload(`chats/${curChat}/${mid}.webm`, blob, 'audio/webm');
      await pushMsg({ type: 'audio', url, mime: 'audio/webm', dur, text: '' });
    } catch (e) { toast && toast('Voice upload failed — enable Firebase Storage'); }
  }
  const el2 = (t, c) => { const e = document.createElement(t); if (c) e.className = c; return e; };

  /* ---------- message menu ---------- */
  function msgMenu(mid, m) {
    if (!m) return;
    const editable = m.type === 'text';
    Sheet.open('Message', `
      ${editable ? `<button class="menu-item" data-act="msg-edit" data-mid="${mid}">${I('edit')}Edit</button>` : ''}
      <button class="menu-item" data-act="msg-delall" data-mid="${mid}">${I('trash')}Delete for everyone</button>
      <button class="menu-item" data-act="msg-delme" data-mid="${mid}">Delete for me</button>`);
  }
  function editMsg(mid) {
    const cur = (_cache.find(x => x.id === mid) || {}).text || '';
    Sheet.open('Edit message', `<textarea id="chatEdit" class="chat-edit" rows="3"></textarea><div class="btn-row" style="justify-content:flex-end;margin-top:10px"><button class="btn primary" data-act="msg-editsave" data-mid="${mid}">Save</button></div>`);
    setTimeout(() => { const t = document.getElementById('chatEdit'); if (t) { t.value = cur; t.focus(); } }, 60);
  }
  async function editSave(mid) { const t = document.getElementById('chatEdit'); if (!t) return; const v = t.value.trim(); Sheet.close && Sheet.close(); if (!v) return; await setDoc(`/chats/${curChat}/messages/${mid}`, { text: v, edited: Date.now() }); lastSig = ''; refresh(); }
  async function delAll(mid) { await setDoc(`/chats/${curChat}/messages/${mid}`, { deleted: true, text: '', url: '' }); lastSig = ''; refresh(); }
  async function delMe(mid) { const m = _cache.find(x => x.id === mid); const h = (m && m.hiddenFor) || []; if (!h.includes(me.uid)) h.push(me.uid); await setDoc(`/chats/${curChat}/messages/${mid}`, { hiddenFor: h }); lastSig = ''; refresh(); }

  async function newChat() {
    let users = [];
    try { users = await query('', 'profiles', null, 300); } catch (e) { toast && toast(e.message); return; }
    users = users.map(u => ({ ...u, uid: u.uid || idOf(u) })).filter(u => u.uid !== me.uid).sort((a, b) => String(a.name || a.email).localeCompare(String(b.name || b.email)));
    if (!users.length) { Sheet.open('New chat', `<div style="padding:22px;text-align:center;color:var(--text-3)">No other users yet. They appear here automatically once they open Mehar Finance.</div>`); return; }
    Sheet.open('New chat', `<div class="chat-users">${users.map(u => { const nm = u.name || u.email || 'Unknown'; return `<button class="menu-item" data-act="chat-open-user" data-uid="${esc2(u.uid)}"><span class="av" data-tone="${tone(nm)}">${esc2(U.initials(nm))}</span><span style="text-align:left;min-width:0"><div style="font-weight:650">${esc2(nm)}</div><div style="font-size:12px;color:var(--text-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc2(u.email || '')}</div></span></button>`; }).join('')}</div>`);
  }
  async function openUser(uid) {
    const found = await getDoc('/profiles/' + uid); if (!found) { toast && toast('User not found'); return; }
    const cid = chatId(me.uid, uid);
    try { await setDoc('/chats/' + cid, { members: [me.uid, uid], emails: [me.email, found.email || ''], lastAt: Date.now(), lastText: '' }); } catch (e) {}
    Sheet.close && Sheet.close(); go('chat/' + encodeURIComponent(cid));
  }

  /* ---------- lifecycle ---------- */
  function ensurePoll() { if (poll) return; poll = setInterval(() => { if (document.hidden) return; if (!document.getElementById('chatBody')) { stopPoll(); return; } refresh(false); }, 4000); }
  function stopPoll2() { if (poll) clearInterval(poll); poll = null; }
  function stopPoll() { stopPoll2(); curChat = null; }

  /* ---------- delegated clicks ---------- */
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-act]'); if (!a) return;
    const act = a.dataset.act, mid = a.dataset.mid;
    if (act === 'chat-new') { e.preventDefault(); newChat(); }
    else if (act === 'chat-open-user') openUser(a.dataset.uid);
    else if (act === 'chat-send') { e.preventDefault(); send(); }
    else if (act === 'chat-attach') { e.preventDefault(); attachMenu(); }
    else if (act === 'att-media') { Sheet.close && Sheet.close(); document.getElementById('chatFile').click(); }
    else if (act === 'att-file') { Sheet.close && Sheet.close(); document.getElementById('chatDoc').click(); }
    else if (act === 'att-loc') { Sheet.close && Sheet.close(); shareLocation(); }
    else if (act === 'msg-edit') { Sheet.close && Sheet.close(); editMsg(mid); }
    else if (act === 'msg-editsave') editSave(mid);
    else if (act === 'msg-delall') { Sheet.close && Sheet.close(); delAll(mid); }
    else if (act === 'msg-delme') { Sheet.close && Sheet.close(); delMe(mid); }
  });
  // voice: press & hold mic
  document.addEventListener('pointerdown', e => { const b = e.target.closest('[data-act="chat-mic"]'); if (b) { e.preventDefault(); micDown(b); } });
  document.addEventListener('pointerup', e => { if (recState) micUp(); });
  document.addEventListener('pointermove', e => { if (recState && e.clientX < 80) recState.cancel = true; });

  // register profile as soon as signed in (so everyone shows up automatically)
  let _n = 0; const _w = setInterval(() => { _n++; const u = (window.MFCloud && MFCloud.user && MFCloud.user()); if (u) { clearInterval(_w); ensureMe().catch(() => {}); } if (_n > 180) clearInterval(_w); }, 1000);

  return { view, mount };
})();
function vChat(id) { return ChatMod.view(id); }
