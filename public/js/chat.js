'use strict';
/* Mehar Finance — Chat (WhatsApp-style) inside the app, under More.
   Firestore REST (same Firebase + Google login) for messages/presence with light
   polling; media/voice uploaded to the user's own VPS (meharbackup) so no Firebase
   Storage is needed; location via the browser. 1-to-1 only.
   Smooth: repaint from cache on re-mount (no spinner flash), rebuild only on real
   change. Ticks: sent (✓) / delivered (✓✓) / read (✓✓ blue). Offline banner.      */
const ChatMod = (() => {
  const PROJ = 'mehar-finance-app';
  const BASE = `https://firestore.googleapis.com/v1/projects/${PROJ}/databases/(default)/documents`;
  const VPS = 'https://meharbackup.duckdns.org';            // media/voice host
  let me = null, curChat = null, lastSig = '', poll = null, pres = null, refreshing = false, partner = null, recState = null, offline = false;
  const cacheByChat = {};                                    // cid -> last messages (instant repaint)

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

  /* ---------- VPS media/voice upload ---------- */
  async function vpsUpload(blob, mime, name) {
    const t = await tok(); if (!t) throw new Error('not signed in');
    const fd = new FormData();
    fd.append('mime', mime || 'application/octet-stream');
    if (name) fd.append('name', name);
    fd.append('blob', blob, name || 'file');
    const r = await fetch(VPS + '/api/chat/upload', { method: 'POST', headers: { Authorization: 'Bearer ' + t }, body: fd });
    if (!r.ok) throw new Error('upload ' + r.status);
    const j = await r.json();
    return VPS + j.url;                                     // absolute URL for <img>/<audio>/<video>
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
  function startPresence() { if (pres) return; pres = setInterval(() => { if (me && !document.hidden) setDoc('/profiles/' + me.uid, { lastSeen: Date.now() }).catch(() => {}); }, 30000); }

  /* ---------- list view ---------- */
  // both the list and the conversation are full-screen body overlays, not inside #view
  function view(id) { setTimeout(mount, 0); return `<div class="cv-ph"></div>`; }
  // The conversation lives in a full-screen overlay on <body> — survives the app's #view
  // re-renders (no rebuild churn / ANR) and sits above the app chrome (WhatsApp feel).
  function overlay() {
    let o = document.getElementById('cvOverlay');
    if (!o) { o = document.createElement('div'); o.id = 'cvOverlay'; o.className = 'cv-overlay'; document.body.appendChild(o); }
    return o;
  }
  function hideOverlay() { const o = document.getElementById('cvOverlay'); if (o) { o.style.display = 'none'; o.innerHTML = ''; } curChat = null; stopPoll2(); }
  async function mount() {
    const r = route();
    if (r.view !== 'chat') { hideOverlay(); return; }
    if (!me) { await ensureMe(); if (!me) return; }
    startPresence();
    const o = overlay(); o.style.display = 'flex';
    if (r.id) {
      if (curChat === r.id && document.getElementById('chatBody')) { ensurePoll(); return; } // already open, intact
      openConversation(r.id);
    } else { curChat = null; stopPoll2(); openListView(); }
  }
  // leaving chat (any navigation) must drop the overlay
  window.addEventListener('hashchange', () => { const r = route(); if (r.view === 'chat') mount(); else hideOverlay(); });

  const searchIcon = () => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>`;
  // full-screen chat list (own header, search, FAB, long-press delete)
  function openListView() {
    const o = overlay(); o.style.display = 'flex';
    if (document.getElementById('chatListFS')) { renderList(); return; }
    o.innerHTML = `
      <div class="cv-top list-top">
        <a class="cv-back" href="#/more">${I('chevL')}</a>
        <div class="cv-id"><div class="cv-nm">Chats</div></div>
        <button class="cv-menu" id="listSearchBtn" aria-label="Search">${searchIcon()}</button>
      </div>
      <div class="list-search" id="listSearchWrap" style="display:none"><input id="listSearch" class="ls-input" placeholder="Search name…" autocomplete="off"></div>
      <div id="chatListFS" class="chat-list cv-body"></div>
      <button class="cv-fab" data-act="chat-new" aria-label="New chat">${I('plus')}</button>`;
    const sb = document.getElementById('listSearchBtn');
    sb.onclick = () => { const w = document.getElementById('listSearchWrap'); const on = w.style.display === 'none'; w.style.display = on ? 'block' : 'none'; const s = document.getElementById('listSearch'); if (on) { s.oninput = () => renderList(s.value); s.focus(); } else { s.value = ''; renderList(''); } };
    renderList();
  }
  let _listCache = [];
  async function renderList(q) {
    const box = document.getElementById('chatListFS'); if (!box) return;
    if (!box.innerHTML) box.innerHTML = `<div class="chat-load"><span class="spin dark"></span></div>`;
    let rows = _listCache;
    try {
      let chats = await query('', 'chats', arrHas('members', me.uid), 100);
      chats = chats.map(c => ({ ...c, id: idOf(c) })).filter(c => !c['hidden_' + me.uid]).sort((a, b) => (b.lastAt || 0) - (a.lastAt || 0));
      rows = await Promise.all(chats.map(async c => {
        const other = (c.members || []).find(x => x !== me.uid) || me.uid;
        const p = await getDoc('/profiles/' + other) || {};
        return { c, name: p.name || 'Unknown', email: p.email || '', ls: p.lastSeen };
      }));
      _listCache = rows;
      try { localStorage.setItem('mfChatList', JSON.stringify(rows)); } catch (e) {}   // offline cache
    } catch (e) {
      if (!rows.length) { try { rows = JSON.parse(localStorage.getItem('mfChatList') || '[]'); } catch (_) { rows = []; } }
    }
    const f = (q || '').trim().toLowerCase();
    const shown = f ? rows.filter(r => (r.name + ' ' + r.email).toLowerCase().includes(f)) : rows;
    if (!shown.length) { box.innerHTML = f ? `<div class="cv-empty">No matches</div>` : emptyState('users', 'No chats yet', 'Tap + to message anyone who uses Mehar Finance.'); return; }
    box.innerHTML = shown.map(r => `
      <div class="chat-row" data-cid="${esc2(r.c.id)}" data-nm="${esc2(r.name)}">
        <span class="av lg" data-tone="${tone(r.name)}">${esc2(U.initials(r.name))}${online(r.ls) ? '<i class="dot-on"></i>' : ''}</span>
        <span class="chat-mid"><span class="chat-nm">${esc2(r.name)}</span><span class="chat-last">${esc2(preview(r.c))}</span></span>
        <span class="chat-when">${r.c.lastAt ? clk(r.c.lastAt) : ''}</span>
      </div>`).join('');
    box.querySelectorAll('.chat-row').forEach(row => {
      const cid = row.dataset.cid;
      row.onclick = () => go('chat/' + encodeURIComponent(cid));
      let t = null, moved = false;
      row.addEventListener('pointerdown', () => { moved = false; t = setTimeout(() => { if (!moved) listRowMenu(cid, row.dataset.nm); }, 450); });
      row.addEventListener('pointermove', () => { moved = true; clearTimeout(t); });
      row.addEventListener('pointerup', () => clearTimeout(t));
      row.addEventListener('contextmenu', e => { e.preventDefault(); clearTimeout(t); listRowMenu(cid, row.dataset.nm); });
    });
  }
  function listRowMenu(cid, nm) {
    Sheet.open(nm || 'Chat', `
      <button class="menu-item" data-act="lrow-mute" data-cid="${esc2(cid)}">${I('bell') || ''}Mute / Unmute</button>
      <button class="menu-item" data-act="lrow-clear" data-cid="${esc2(cid)}">${I('trash') || ''}Clear chat</button>
      <button class="menu-item danger" data-act="lrow-del" data-cid="${esc2(cid)}">Delete chat</button>`);
  }
  async function toggleMute(cid) {
    const c = await getDoc('/chats/' + cid) || {};
    const now = !c['muted_' + me.uid];
    await setDoc('/chats/' + cid, { ['muted_' + me.uid]: now });
    toast && toast(now ? 'Muted' : 'Unmuted');
  }
  const preview = c => { const t = c.lastType; return t === 'image' ? '📷 Photo' : t === 'video' ? '🎬 Video' : t === 'audio' ? '🎤 Voice message' : t === 'location' ? '📍 Location' : t === 'file' ? '📎 File' : (c.lastText || '…'); };

  /* ---------- conversation ---------- */
  function convShell(nm, lastSeen) {
    return `
      <div class="cv-top">
        <a class="cv-back" href="#/chat">${I('chevL')}</a>
        <span class="av" data-tone="${tone(nm)}">${esc2(U.initials(nm))}</span>
        <div class="cv-id"><div class="cv-nm">${esc2(nm)}</div><div class="cv-seen" id="cvSeen">${esc2(seenTxt(lastSeen))}</div><div class="cv-mail" id="cvMail"></div></div>
        <button class="cv-menu" data-act="chat-menu" aria-label="Menu">⋮</button>
      </div>
      <div id="chatOffline" class="cv-off" style="display:none">${I('alert')}<span>No internet — reconnecting…</span></div>
      <div class="cv-body" id="chatBody"></div>
      <div class="cv-in" id="cvIn">
        <div class="cv-pill">
          <button class="pill-btn" id="emoBtn" data-act="chat-emoji" aria-label="Emoji">${emojiIcon()}</button>
          <input id="chatText" class="cv-text" placeholder="Message" autocomplete="off" enterkeyhint="send">
          <button class="pill-btn" id="attBtn" data-act="chat-attach" aria-label="Attach">${clipIcon()}</button>
          <button class="pill-btn" id="camBtn" data-act="chat-camera" aria-label="Camera">${camIcon()}</button>
        </div>
        <button class="cv-send" id="cvSend" data-act="chat-mic" aria-label="Send">${micIcon()}</button>
      </div>
      <div class="rec-bar" id="recBar" style="display:none">
        <span class="rec-dot"></span><span id="recTime">0:00</span>
        <span class="rec-slide">◀ slide to cancel</span>
        <button class="rec-stop" id="recStop">${sendIcon()}</button>
      </div>
      <div id="emojiBar" class="emoji-bar" style="display:none"></div>
      <input type="file" id="chatFile" accept="image/*,video/*" class="hidden-file">
      <input type="file" id="chatCam" accept="image/*" capture="environment" class="hidden-file">
      <input type="file" id="chatDoc" class="hidden-file">`;
  }
  async function openConversation(cid) {
    curChat = cid; lastSig = ''; partner = null;
    const root = overlay(); root.style.display = 'flex';
    // paint instantly from cache so re-mounts never flash a spinner
    const cached = cacheByChat[cid];
    let chat = null, nm = 'Chat', ls = null;
    if (cached && cached.partner) { nm = cached.partner.name || 'Chat'; ls = cached.partner.lastSeen; partner = cached.partner; }
    root.innerHTML = convShell(nm, ls);
    const body = document.getElementById('chatBody');
    if (cached && cached.msgs) { paint(body, cached.msgs, true); }
    else if (body) {
      let off = null; try { off = JSON.parse(localStorage.getItem('mfMsgs_' + cid) || 'null'); } catch (e) {}   // instant offline paint
      if (off && off.length) { _cache = off; paint(body, off, true); }
      else body.innerHTML = `<div class="chat-load"><span class="spin dark"></span></div>`;
    }
    wireInputs();
    // load fresh details if we had no cache
    if (!partner) {
      chat = await getDoc('/chats/' + cid);
      if (!chat) { if (body) body.innerHTML = `<div class="note warn" style="margin:16px">${I('alert')}<div>Chat not found.</div></div>`; return; }
      const other = (chat.members || []).find(x => x !== me.uid) || me.uid;
      partner = await getDoc('/profiles/' + other) || { name: 'Unknown' };
      const top = document.querySelector('.cv-nm'), sn = document.getElementById('cvSeen'), ml = document.getElementById('cvMail');
      if (top) top.textContent = partner.name || 'Unknown';
      if (sn) sn.textContent = seenTxt(partner.lastSeen);
      if (ml) ml.textContent = partner.email || '';
      const av = document.querySelector('.cv-top .av'); if (av) { av.textContent = U.initials(partner.name || 'Unknown'); av.dataset.tone = tone(partner.name || ''); }
    }
    await refresh(true);
    ensurePoll();
  }
  function wireInputs() {
    const ti = document.getElementById('chatText'); if (!ti) return;
    ti.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); send(); } });   // keyboard Send key
    ti.addEventListener('input', () => { toggleSendMic(); setTyping('typing'); });
    ti.addEventListener('blur', () => setTyping(''));
    ti.addEventListener('focus', () => { hideEmoji(); setEmojiIcon(false); });   // typing on keyboard closes emoji panel
    const cf = document.getElementById('chatFile'); if (cf) cf.onchange = e => pickFile(e, 'media');
    const cc = document.getElementById('chatCam'); if (cc) cc.onchange = e => pickFile(e, 'media');
    const cd = document.getElementById('chatDoc'); if (cd) cd.onchange = e => pickFile(e, 'file');
    const rs = document.getElementById('recStop'); if (rs) rs.onclick = () => { if (recState) micUp(); };
    toggleSendMic();
  }
  const sendIcon = () => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>`;
  const micIcon = () => `<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/></svg>`;
  const emojiIcon = () => `<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>`;
  const clipIcon = () => `<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>`;
  const camIcon = () => `<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>`;
  function toggleSendMic() {
    const inp = document.getElementById('chatText'), btn = document.getElementById('cvSend'), cam = document.getElementById('camBtn');
    if (!inp || !btn) return;
    if (inp.value.trim()) { btn.dataset.act = 'chat-send'; btn.innerHTML = sendIcon(); btn.classList.remove('rec'); if (cam) cam.style.display = 'none'; }  // typing: camera hides, mic→send
    else { btn.dataset.act = 'chat-mic'; btn.innerHTML = micIcon(); if (cam) cam.style.display = ''; }
  }

  /* ---------- emoji (categorized + recents + multi-select, WhatsApp style) ---------- */
  const keyboardIcon = () => `<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h0M10 9h0M14 9h0M18 9h0M6 13h0M18 13h0M9 13h6"/></svg>`;
  const EMOJI_CATS = [
    ['😀', ['😀','😃','😄','😁','😆','😅','😂','🤣','🥲','😊','😇','🙂','🙃','😉','😌','😍','🥰','😘','😗','😙','😚','😋','😛','😝','😜','🤪','🤨','🧐','🤓','😎','🥸','🤩','🥳','😏','😒','😞','😔','😟','😕','🙁','☹️','😣','😖','😫','😩','🥺','😢','😭','😤','😠','😡','🤬','🤯','😳','🥵','🥶','😱','😨','😰','😥','😓','🤗','🤔','🤭','🤫','🤥','😬','🙄','😮','😯','😲','😴','🤤','😪','😵','🤐','🥴','🤢','🤮','🤧','😷','🤒','🤕','🤑','😈','👿','👻','💀','☠️','👽','🤖','💩']],
    ['👋', ['👋','🤚','✋','🖐️','👌','🤌','🤏','✌️','🤞','🤟','🤘','🤙','👈','👉','👆','👇','☝️','👍','👎','✊','👊','🤛','🤜','👏','🙌','👐','🤲','🙏','✍️','💪','🦾','🖕','💅','🤳','💋','👄','👅','👂','👃','👀','🧠','🫀','🦷','🦴']],
    ['❤️', ['❤️','🧡','💛','💚','💙','💜','🖤','🤍','🤎','💔','❣️','💕','💞','💓','💗','💖','💘','💝','💟','♥️','💯','💢','💥','💫','💦','💨','🕳️','💬','💭','🔥','⭐','🌟','✨','⚡','☀️','🌈']],
    ['🐻', ['🐶','🐱','🐭','🐹','🐰','🦊','🐻','🐼','🐨','🐯','🦁','🐮','🐷','🐸','🐵','🐔','🐧','🐦','🐤','🦆','🦅','🦉','🐺','🐗','🐴','🦄','🐝','🐛','🦋','🐌','🐞','🐢','🐍','🐙','🦑','🦀','🐠','🐟','🐬','🐳','🐋','🦈','🐊','🐅','🐆','🦓','🦍','🐘','🐫','🦒','🐄','🐑','🐕','🐈','🌸','🌺','🌻','🌹','🌷','🌴','🌵','🍀','🍁','🍂']],
    ['🍔', ['🍏','🍎','🍐','🍊','🍋','🍌','🍉','🍇','🍓','🫐','🍈','🍒','🍑','🥭','🍍','🥥','🥝','🍅','🍆','🥑','🥦','🥕','🌽','🌶️','🥒','🥬','🧄','🧅','🥔','🍠','🥐','🍞','🥖','🧀','🥚','🍳','🥞','🧇','🥓','🍔','🍟','🍕','🌭','🥪','🌮','🌯','🥙','🍗','🍖','🍜','🍲','🍝','🍱','🍛','🍚','🍙','🍣','🍤','🍦','🍰','🎂','🍫','🍬','🍭','🍩','🍪','☕','🍵','🥤','🧃','🍺','🍻','🥂','🍷']],
    ['⚽', ['⚽','🏀','🏈','⚾','🥎','🎾','🏐','🏉','🎱','🏓','🏸','🥅','🏒','🏑','🏏','⛳','🏹','🎣','🥊','🥋','🎽','⛸️','🥌','🛷','🎿','⛷️','🏂','🏋️','🤼','🤸','⛹️','🤺','🤾','🏌️','🏇','🧘','🏄','🏊','🤽','🚣','🧗','🚴','🚵','🎮','🕹️','🎲','🎯','🎳','🎰','🧩','🎭','🎨','🎬','🎤','🎧','🎼','🎹','🥁','🎸','🎺','🎻']],
    ['🚗', ['🚗','🚕','🚙','🚌','🚎','🏎️','🚓','🚑','🚒','🚐','🚚','🚛','🚜','🛵','🏍️','🚲','🛴','✈️','🚀','🛸','🚁','⛵','🚤','🛳️','⛴️','🚢','⚓','🚂','🚆','🚇','🚊','🚉','🗺️','🗿','🗽','🗼','🏰','🏯','🏟️','🎡','🎢','🎠','⛲','⛱️','🏖️','🏝️','🏔️','⛰️','🌋','🏕️','🏜️','🏠','🏡','🏢','🏬','🏭','🏥','🏦','🏨','⛪','🕌','🕋']],
    ['💡', ['⌚','📱','💻','⌨️','🖥️','🖨️','🖱️','💽','💾','💿','📷','📸','📹','🎥','📞','☎️','📟','📠','📺','📻','🧭','⏱️','⏰','🔋','🔌','💡','🔦','🕯️','🧯','🛢️','💸','💵','💴','💶','💷','💰','💳','💎','⚖️','🔧','🔨','🛠️','⚙️','🧲','🔫','💣','🔪','🚬','⚰️','🔮','📿','💈','🔭','🔬','📡','💊','💉','🩸','🧬','🦠','🧪','🌡️','🧹','🧺','🧻','🚽','🚿','🛁','🔑','🗝️','🚪','🛋️','🛏️','🖼️','🛒']],
    ['🔣', ['✅','❌','❎','✔️','☑️','⭕','🚫','❓','❔','❗','❕','‼️','⁉️','💲','➕','➖','➗','✖️','♻️','⚜️','🔱','📛','🔰','⭐','🌟','✨','⚡','🔥','💥','🎉','🎊','🎈','🎁','🎀','🎗️','🏆','🏅','🥇','🥈','🥉','🏵️','🎯','📍','📌','🔖','🏷️','📎','🔗','✏️','🖊️','🖌️','📝','📅','📆','📊','📈','📉','🔒','🔓','🔔','🔕','📢','📣','👁️‍🗨️','💤','🆗','🆕','🆒','🔝','🔜']]
  ];
  let emojiOpen = false;
  function setEmojiIcon(open) { const b = document.getElementById('emoBtn'); if (b) b.innerHTML = open ? keyboardIcon() : emojiIcon(); emojiOpen = open; }
  function recents() { try { return JSON.parse(localStorage.getItem('mfEmoRecent') || '[]'); } catch (e) { return []; } }
  function pushRecent(e) { try { let r = recents().filter(x => x !== e); r.unshift(e); localStorage.setItem('mfEmoRecent', JSON.stringify(r.slice(0, 32))); } catch (_) {} }
  function buildEmojiPanel() {
    const bar = document.getElementById('emojiBar'); if (!bar) return;
    const rec = recents();
    let tabs = `<div class="emo-tabs">${rec.length ? `<button class="emo-tab" data-i="rec">🕑</button>` : ''}${EMOJI_CATS.map((c, i) => `<button class="emo-tab" data-i="${i}">${c[0]}</button>`).join('')}</div>`;
    let grids = `<div class="emo-scroll" id="emoScroll">`;
    if (rec.length) grids += `<div class="emo-grid" id="emo-rec">${rec.map(e => `<button class="emoji-btn" data-emo="${e}">${e}</button>`).join('')}</div>`;
    grids += EMOJI_CATS.map((c, i) => `<div class="emo-grid" id="emo-${i}">${c[1].map(e => `<button class="emoji-btn" data-emo="${e}">${e}</button>`).join('')}</div>`).join('');
    grids += `</div>`;
    bar.innerHTML = tabs + grids;
    bar.querySelectorAll('.emoji-btn').forEach(b => b.onclick = () => insertEmoji(b.dataset.emo));
    bar.querySelectorAll('.emo-tab').forEach(t => t.onclick = () => { const g = document.getElementById('emo-' + t.dataset.i); if (g) g.scrollIntoView({ block: 'start', behavior: 'smooth' }); });
  }
  function toggleEmoji() {
    const bar = document.getElementById('emojiBar'), ti = document.getElementById('chatText'); if (!bar) return;
    if (emojiOpen) { bar.style.display = 'none'; setEmojiIcon(false); if (ti) ti.focus(); }       // back to keyboard
    else { buildEmojiPanel(); bar.style.display = 'block'; setEmojiIcon(true); if (ti) ti.blur(); } // show panel, hide keyboard
  }
  function hideEmoji() { const bar = document.getElementById('emojiBar'); if (bar) bar.style.display = 'none'; }
  function insertEmoji(e) {   // insert at cursor, keep panel open (multi-select), keep keyboard hidden
    const t = document.getElementById('chatText'); if (!t) return;
    const s = (t.selectionStart != null) ? t.selectionStart : t.value.length, en = (t.selectionEnd != null) ? t.selectionEnd : t.value.length;
    t.value = t.value.slice(0, s) + e + t.value.slice(en);
    const pos = s + e.length; try { t.setSelectionRange(pos, pos); } catch (_) {}
    pushRecent(e); toggleSendMic();
  }

  /* ---------- refresh (smooth, offline-aware, read receipts) ---------- */
  async function refresh(forceScroll) {
    if (refreshing || !curChat) return;
    const body = document.getElementById('chatBody'); if (!body) { stopPoll(); return; }
    refreshing = true;
    try {
      const otherUid = _members().find(x => x !== me.uid) || '';
      const chatDoc = await getDoc('/chats/' + curChat) || {};
      const clearedMe = +chatDoc['cleared_' + me.uid] || 0;
      let msgs = await query('/chats/' + curChat, 'messages', null, 30);
      msgs = msgs.map(m => ({ ...m, id: idOf(m) })).filter(m => !(m.hiddenFor || []).includes(me.uid) && (m.at || 0) > clearedMe).sort((a, b) => (a.at || 0) - (b.at || 0));
      // keep just-sent (optimistic) messages the server hasn't returned yet, so they don't vanish
      const pend = (_cache || []).filter(x => x._pending && !msgs.some(s => s.id === x.id));
      if (pend.length) msgs = msgs.concat(pend).sort((a, b) => (a.at || 0) - (b.at || 0));
      setOffline(false);
      _cache = msgs;
      for (const k in cacheByChat) if (k !== curChat) delete cacheByChat[k];   // keep only current (bound memory)
      cacheByChat[curChat] = { msgs, partner };
      try { localStorage.setItem('mfMsgs_' + curChat, JSON.stringify(msgs.slice(-40))); } catch (e) {}   // offline cache
      // signature excludes tick state, so delivered/read changes do NOT rebuild (no image re-decode)
      const sig = msgs.map(m => m.id + (m.edited || '') + (m.deleted ? 'D' : '') + (m.url ? '1' : '')).join(',');
      if (sig !== lastSig) { lastSig = sig; paint(body, msgs, forceScroll); }
      else updateTicks(body, msgs);
      markSeen(msgs);
      // partner presence + typing/recording indicator
      if (otherUid) {
        const p = await getDoc('/profiles/' + otherUid); if (p) partner = p;
        const s = document.getElementById('cvSeen');
        if (s) {
          const act = chatDoc['act_' + otherUid], actAt = +chatDoc['actAt_' + otherUid] || 0;
          if (act && (Date.now() - actAt) < 6000) s.textContent = act === 'rec' ? 'recording…' : 'typing…';
          else s.textContent = seenTxt(partner && partner.lastSeen);
        }
      }
    } catch (e) { setOffline(true); } finally { refreshing = false; }
  }
  function paint(body, msgs, forceScroll) {
    const atBottom = body.scrollHeight - body.scrollTop - body.clientHeight < 160;
    body.innerHTML = renderMsgs(msgs);
    bindBubbles(body);
    if (forceScroll || atBottom) body.scrollTop = body.scrollHeight;
  }
  function setOffline(on) {
    if (on === offline) return; offline = on;
    const el = document.getElementById('chatOffline'); if (el) el.style.display = on ? 'flex' : 'none';
  }
  // recipient marks incoming messages delivered + read (chat is open & visible)
  function markSeen(msgs) {
    if (document.hidden) return;
    let n = 0;                                   // cap per cycle so a big backlog can't storm the network
    for (let i = msgs.length - 1; i >= 0 && n < 12; i--) {
      const m = msgs[i];
      if (m.from === me.uid) continue;
      if (m.delivered && m.read) continue;
      setDoc(`/chats/${curChat}/messages/${m.id}`, { delivered: true, read: true }).catch(() => {});
      n++;
    }
  }
  let _cache = [];
  const _members = () => (partner && partner.uid) ? [me.uid, partner.uid] : (curChat ? curChat.split('__') : [me.uid]);

  // typing / recording indicator (debounced writes to the chat doc)
  let typingAt = 0;
  function setTyping(kind) {
    if (!curChat) return;
    const now = Date.now();
    if (kind && now - typingAt < 2500) return;
    typingAt = kind ? now : 0;
    setDoc('/chats/' + curChat, { ['act_' + me.uid]: kind || '', ['actAt_' + me.uid]: kind ? now : 0 }).catch(() => {});
  }

  /* ---------- chat-level menu: clear / delete ---------- */
  function chatMenu() {
    Sheet.open('Options', `
      <button class="menu-item" data-act="chat-clear">${I('trash') || ''}Clear chat</button>
      <button class="menu-item danger" data-act="chat-delete">Delete chat</button>`);
  }
  async function clearChat() {
    Sheet.close && Sheet.close();
    if (!curChat) return;
    await setDoc('/chats/' + curChat, { ['cleared_' + me.uid]: Date.now() });
    lastSig = ''; refresh(true);
  }
  async function deleteChat() {
    Sheet.close && Sheet.close();
    if (!curChat) return;
    await setDoc('/chats/' + curChat, { ['cleared_' + me.uid]: Date.now(), ['hidden_' + me.uid]: true });
    go('chat');
  }

  function renderMsgs(msgs) {
    if (!msgs.length) return `<div class="cv-empty">👋 Say hello to start the conversation</div>`;
    let html = '', lastDay = '', lastFrom = '';
    msgs.forEach(m => {
      const d = dayLabel(m.at);
      if (d !== lastDay) { html += `<div class="cv-day"><span>${esc2(d)}</span></div>`; lastDay = d; lastFrom = ''; }
      const mine = m.from === me.uid;
      const grp = (m.from === lastFrom); lastFrom = m.from;
      if (m.deleted) { html += `<div class="bub ${mine ? 'out' : 'in'} del ${grp ? 'grp' : ''}">🚫 This message was deleted</div>`; return; }
      html += `<div class="bub ${mine ? 'out' : 'in'} ${grp ? 'grp' : ''}" data-id="${m.id}">${bubbleBody(m)}
        <span class="bmeta">${m.edited ? 'edited · ' : ''}${clk(m.at)}${mine ? ` ${tick(m)}` : ''}</span></div>`;
    });
    return html;
  }
  // ✓ sent | ✓✓ delivered | ✓✓ blue = read
  function tick(m) {
    const st = m.read ? 'r' : (m.delivered ? 'v' : 's');
    const cls = 'tk' + (m.read ? ' read' : '');
    if (st !== 's') return `<svg class="${cls}" data-s="${st}" viewBox="0 0 20 12" width="18" height="11" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M1 6.5l3.2 3.2L10 3.5"/><path d="M7 9.7L12.8 3.5"/></svg>`;
    return `<svg class="tk" data-s="s" viewBox="0 0 14 12" width="13" height="11" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6.5l3.2 3.2L11 3.5"/></svg>`;
  }
  // update only the tick SVGs in place — never rebuilds bubbles, so images are not re-decoded
  function updateTicks(body, msgs) {
    msgs.forEach(m => {
      if (m.from !== me.uid) return;
      const meta = body.querySelector('.bub[data-id="' + m.id + '"] .bmeta'); if (!meta) return;
      const old = meta.querySelector('.tk'); if (!old) return;
      const want = m.read ? 'r' : (m.delivered ? 'v' : 's');
      if (old.dataset.s !== want) old.outerHTML = tick(m);
    });
  }
  function bubbleBody(m) {
    if (m.type === 'image') return `<img class="bmedia" src="${esc2(m.url)}" data-full="${esc2(m.url)}" data-vid="0" loading="lazy">${m.text ? `<div class="bt">${esc2(m.text)}</div>` : ''}`;
    if (m.type === 'video') return `<div class="bvid bmedia" data-full="${esc2(m.url)}" data-vid="1"><video src="${esc2(m.url)}#t=0.1" preload="metadata" muted></video><span class="bvid-play">${playIcon()}</span></div>${m.text ? `<div class="bt">${esc2(m.text)}</div>` : ''}`;
    if (m.type === 'audio') return `<div class="vn" data-url="${esc2(m.url)}" data-dur="${+m.dur || 0}">
      <button class="vn-play" aria-label="Play">${playIcon()}</button>
      <div class="vn-track"><div class="vn-fill"></div><div class="vn-dot"></div></div>
      <span class="vn-time">${vdur(m.dur)}</span></div>`;
    if (m.type === 'file') return `<a class="bfile" href="${esc2(m.url)}" target="_blank" rel="noopener">${I('file') || '📎'}<span>${esc2(m.name || 'File')}</span></a>`;
    if (m.type === 'location') return `<a class="bloc" href="https://www.google.com/maps?q=${m.lat},${m.lng}" target="_blank" rel="noopener"><span class="bloc-pin">📍</span><span><b>Location</b><small>${(+m.lat).toFixed(5)}, ${(+m.lng).toFixed(5)}</small></span></a>`;
    return `<div class="bt">${esc2(m.text)}</div>`;
  }
  const playIcon = () => `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>`;
  const pauseIcon = () => `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>`;
  const vdur = s => { s = +s || 0; return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  let vAudio = null, vEl = null;
  function wireVoice(body) {
    body.querySelectorAll('.vn').forEach(vn => {
      const playBtn = vn.querySelector('.vn-play'), fill = vn.querySelector('.vn-fill'), dot = vn.querySelector('.vn-dot'), timeEl = vn.querySelector('.vn-time'), track = vn.querySelector('.vn-track');
      const url = vn.dataset.url, dur = +vn.dataset.dur || 0;
      playBtn.onclick = () => {
        if (vEl === vn && vAudio && !vAudio.paused) { vAudio.pause(); return; }
        if (vAudio) { try { vAudio.pause(); } catch (e) {} }
        vAudio = new Audio(url); vEl = vn; playBtn.innerHTML = pauseIcon();
        vAudio.play().catch(() => { playBtn.innerHTML = playIcon(); toast && toast('Cannot play voice'); });
        vAudio.ontimeupdate = () => { const d = vAudio.duration || dur || 1; const p = Math.min(100, (vAudio.currentTime / d) * 100); fill.style.width = p + '%'; dot.style.left = p + '%'; timeEl.textContent = vdur(Math.floor(vAudio.currentTime)); };
        vAudio.onended = () => { playBtn.innerHTML = playIcon(); fill.style.width = '0%'; dot.style.left = '0%'; timeEl.textContent = vdur(dur); vAudio = null; vEl = null; };
        vAudio.onpause = () => { playBtn.innerHTML = playIcon(); };
        vAudio.onplay = () => { playBtn.innerHTML = pauseIcon(); };
      };
      if (track) track.onclick = e => { if (vEl !== vn || !vAudio) return; const r = track.getBoundingClientRect(); vAudio.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (vAudio.duration || dur); };
    });
  }
  // full-screen media viewer (WhatsApp style)
  function openViewer(url, isVid) {
    let v = document.getElementById('mediaView');
    if (!v) { v = document.createElement('div'); v.id = 'mediaView'; v.className = 'media-view'; document.body.appendChild(v); }
    v.innerHTML = `<button class="mv-x" id="mvX" aria-label="Close">✕</button>
      <div class="mv-body">${isVid ? `<video src="${esc2(url)}" controls autoplay playsinline class="mv-media"></video>` : `<img src="${esc2(url)}" class="mv-media">`}</div>`;
    v.style.display = 'flex';
    try { history.pushState({ mv: 1 }, ''); } catch (e) {}
    const onPop = () => close();
    const close = () => { v.style.display = 'none'; v.innerHTML = ''; window.removeEventListener('popstate', onPop); };
    window.addEventListener('popstate', onPop);                       // hardware back closes the viewer
    document.getElementById('mvX').onclick = () => { try { history.back(); } catch (e) { close(); } };
    v.querySelector('.mv-body').onclick = e => { if (e.target.classList.contains('mv-body')) { try { history.back(); } catch (x) { close(); } } };
  }
  function bindBubbles(body) {
    wireVoice(body);
    body.querySelectorAll('.bmedia[data-full]').forEach(im => im.onclick = () => openViewer(im.dataset.full, im.dataset.vid === '1'));
    // long-press any bubble -> message actions (WhatsApp style)
    body.querySelectorAll('.bub[data-id]').forEach(b => {
      let t = null, moved = false;
      const open = () => { const m = _cache.find(x => x.id === b.dataset.id); if (m && !m.deleted) msgMenu(b.dataset.id, m); };
      b.addEventListener('pointerdown', () => { moved = false; t = setTimeout(() => { if (!moved) open(); }, 430); });
      b.addEventListener('pointermove', () => { moved = true; clearTimeout(t); });
      b.addEventListener('pointerup', () => clearTimeout(t));
      b.addEventListener('pointercancel', () => clearTimeout(t));
      b.addEventListener('contextmenu', e => { e.preventDefault(); clearTimeout(t); open(); });
    });
  }

  /* ---------- send / media / voice / location ---------- */
  async function pushMsg(obj) {
    const mid = Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    const now = Date.now();
    // optimistic: show the message instantly (same id as the server doc, so no duplicate on next poll)
    const m = { id: mid, from: me.uid, at: now, hiddenFor: [], type: 'text', delivered: false, read: false, _pending: true, ...obj };
    _cache = _cache.concat([m]).sort((a, b) => (a.at || 0) - (b.at || 0));
    const body = document.getElementById('chatBody'); if (body) { lastSig = '_opt' + mid; paint(body, _cache, true); }
    try {
      await setDoc(`/chats/${curChat}/messages/${mid}`, { from: me.uid, at: now, hiddenFor: [], type: 'text', delivered: false, read: false, ...obj });
      await setDoc('/chats/' + curChat, { lastText: obj.text || '', lastType: obj.type || 'text', lastAt: now, lastFrom: me.uid });
    } catch (e) { toast && toast('Not sent — check internet'); }
    lastSig = ''; refresh(true);
  }
  async function send() {
    const inp = document.getElementById('chatText'); if (!inp) return;
    const text = inp.value.trim(); if (!text) return;
    inp.value = ''; toggleSendMic(); setTyping('');
    inp.focus();                                   // keep the keyboard open after sending (WhatsApp)
    try { await pushMsg({ type: 'text', text }); } catch (e) { toast && toast('Could not send — check internet'); inp.value = text; toggleSendMic(); }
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
  function sendFile(f, kind) {
    if (f.size > 60 * 1024 * 1024) { toast && toast('File too big (max 60 MB)'); return; }
    if (kind === 'media' && (f.type.startsWith('image') || f.type.startsWith('video'))) previewMedia(f);
    else doUpload(f, 'file', '');
  }
  // WhatsApp-style preview before sending a photo/video, with an optional caption
  function previewMedia(f) {
    const isVid = f.type.startsWith('video');
    const url = URL.createObjectURL(f);
    let p = document.getElementById('mediaPrev');
    if (!p) { p = document.createElement('div'); p.id = 'mediaPrev'; p.className = 'media-prev'; document.body.appendChild(p); }
    p.innerHTML = `
      <div class="mp-top"><button class="mp-x" id="mpX" aria-label="Close">✕</button></div>
      <div class="mp-body">${isVid ? `<video src="${url}" controls playsinline class="mp-media"></video>` : `<img src="${url}" class="mp-media">`}</div>
      <div class="mp-in"><input id="mpCap" class="mp-cap" placeholder="Add a caption…" enterkeyhint="send"><button class="mp-send" id="mpSend" aria-label="Send">${sendIcon()}</button></div>`;
    p.style.display = 'flex';
    const close = () => { p.style.display = 'none'; try { URL.revokeObjectURL(url); } catch (_) {} };
    document.getElementById('mpX').onclick = close;
    const go2 = async () => { const cap = (document.getElementById('mpCap').value || '').trim(); close(); await doUpload(f, isVid ? 'video' : 'image', cap); };
    document.getElementById('mpSend').onclick = go2;
    const cap = document.getElementById('mpCap'); if (cap) cap.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go2(); } });
  }
  async function doUpload(f, type, caption) {
    toast && toast('Uploading…');
    try {
      let blob = f, mime = f.type, name = f.name;
      if (type === 'image') { const d = await downscaleImage(f); if (d) { blob = d; mime = 'image/jpeg'; } }  // shrink before upload (saves memory + data)
      const url = await vpsUpload(blob, mime, name);
      await pushMsg({ type, url, mime, name, size: blob.size, text: caption || '' });
    } catch (e) { toast && toast('Upload failed — check internet'); }
  }
  // downscale a photo to max 1600px / JPEG — big reduction in upload size and decode memory
  function downscaleImage(file) {
    return new Promise(resolve => {
      try {
        const img = new Image(); const url = URL.createObjectURL(file);
        img.onload = () => {
          try {
            const MAX = 1600; let { width: w, height: h } = img;
            if (w <= MAX && h <= MAX && file.size < 600 * 1024) { URL.revokeObjectURL(url); return resolve(null); }
            const s = Math.min(1, MAX / Math.max(w, h)); w = Math.round(w * s); h = Math.round(h * s);
            const c = document.createElement('canvas'); c.width = w; c.height = h;
            c.getContext('2d').drawImage(img, 0, 0, w, h);
            c.toBlob(b => { URL.revokeObjectURL(url); resolve(b); }, 'image/jpeg', 0.82);
          } catch (e) { URL.revokeObjectURL(url); resolve(null); }
        };
        img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
        img.src = url;
      } catch (e) { resolve(null); }
    });
  }
  function shareLocation() {
    if (!navigator.geolocation) { toast && toast('Location not available'); return; }
    
    navigator.geolocation.getCurrentPosition(
      p => pushMsg({ type: 'location', lat: p.coords.latitude, lng: p.coords.longitude, text: '' }),
      () => toast && toast('Could not get location (allow location permission)'),
      { enableHighAccuracy: true, timeout: 12000 });
  }

  /* voice: hold the mic button */
  async function micDown(btn) {
    if (recState) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
      let opts = {}; try { if (window.MediaRecorder && MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) opts = { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 96000 }; } catch (e) {}
      const mr = new MediaRecorder(stream, opts); const chunks = [];
      mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
      mr.start();
      const tk = setInterval(() => { const el = document.getElementById('recTime'); if (el && recState) { const s = Math.floor((Date.now() - recState.t0) / 1000); el.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); } }, 250);
      recState = { mr, stream, chunks, t0: Date.now(), cancel: false, tk };
      btn.classList.add('rec'); setTyping('rec');
      const bar = document.getElementById('recBar'); if (bar) bar.style.display = 'flex';
      const rt = document.getElementById('recTime'); if (rt) rt.textContent = '0:00';
      const pill = document.querySelector('.cv-pill'); if (pill) pill.style.visibility = 'hidden';
    } catch (e) { toast && toast('Mic permission needed'); }
  }
  async function micUp() {
    const st = recState; recState = null; setTyping('');
    if (st && st.tk) clearInterval(st.tk);
    const btn = document.getElementById('cvSend'); if (btn) btn.classList.remove('rec');
    const bar = document.getElementById('recBar'); if (bar) bar.style.display = 'none';
    const pill = document.querySelector('.cv-pill'); if (pill) pill.style.visibility = '';
    if (!st) return;
    const dur = Math.round((Date.now() - st.t0) / 1000);
    const done = new Promise(r => st.mr.onstop = r); try { st.mr.stop(); } catch (e) {} await done;
    st.stream.getTracks().forEach(t => t.stop());
    if (st.cancel || dur < 1) return;
    
    try {
      const blob = new Blob(st.chunks, { type: 'audio/webm' });
      const url = await vpsUpload(blob, 'audio/webm', 'voice.webm');
      await pushMsg({ type: 'audio', url, mime: 'audio/webm', dur, text: '' });
    } catch (e) { toast && toast('Voice send failed — check internet'); }
  }
  const el2 = (t, c) => { const e = document.createElement(t); if (c) e.className = c; return e; };

  /* ---------- message menu ---------- */
  function msgMenu(mid, m) {
    if (!m) return;
    const mine = m.from === me.uid;
    const canCopy = m.type === 'text' && m.text;
    Sheet.open('Message', `
      ${canCopy ? `<button class="menu-item" data-act="msg-copy" data-mid="${mid}">${I('copy') || ''}Copy</button>` : ''}
      ${mine && m.type === 'text' ? `<button class="menu-item" data-act="msg-edit" data-mid="${mid}">${I('edit')}Edit</button>` : ''}
      <button class="menu-item" data-act="msg-delme" data-mid="${mid}">Delete for me</button>
      ${mine ? `<button class="menu-item danger" data-act="msg-delall" data-mid="${mid}">${I('trash')}Delete for everyone</button>` : ''}`);
  }
  function copyMsg(mid) {
    const m = _cache.find(x => x.id === mid); if (!m) return;
    const txt = m.text || '';
    try { navigator.clipboard.writeText(txt); } catch (e) { const t = document.createElement('textarea'); t.value = txt; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (_) {} t.remove(); }
    toast && toast('Copied');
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
    try { await setDoc('/chats/' + cid, { members: [me.uid, uid], emails: [me.email, found.email || ''], lastAt: Date.now(), lastText: '', ['hidden_' + me.uid]: false }); } catch (e) {}
    Sheet.close && Sheet.close(); go('chat/' + encodeURIComponent(cid));
  }

  /* ---------- lifecycle ---------- */
  function ensurePoll() { if (poll) return; poll = setInterval(() => { if (document.hidden) return; if (!document.getElementById('chatBody')) { stopPoll(); return; } refresh(false); }, 5000); }
  // fully stop background work when hidden so the WebView can idle/trim; resume when visible
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { stopPoll2(); }
    else if (curChat && document.getElementById('chatBody')) { ensurePoll(); refresh(false); }
  });
  function stopPoll2() { if (poll) clearInterval(poll); poll = null; }
  function stopPoll() { stopPoll2(); curChat = null; }

  /* ---------- delegated clicks ---------- */
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-act]'); if (!a) return;
    const act = a.dataset.act, mid = a.dataset.mid;
    if (act === 'chat-new') { e.preventDefault(); newChat(); }
    else if (act === 'chat-open-user') openUser(a.dataset.uid);
    else if (act === 'chat-send') { e.preventDefault(); send(); }
    else if (act === 'chat-emoji') { e.preventDefault(); toggleEmoji(); }
    else if (act === 'chat-attach') { e.preventDefault(); hideEmoji(); attachMenu(); }
    else if (act === 'chat-camera') { e.preventDefault(); hideEmoji(); const c = document.getElementById('chatCam'); if (c) c.click(); }
    else if (act === 'att-media') { const el = document.getElementById('chatFile'); if (el) el.click(); setTimeout(() => Sheet.close && Sheet.close(), 0); }
    else if (act === 'att-file') { const el = document.getElementById('chatDoc'); if (el) el.click(); setTimeout(() => Sheet.close && Sheet.close(), 0); }
    else if (act === 'att-loc') { setTimeout(() => Sheet.close && Sheet.close(), 0); shareLocation(); }
    else if (act === 'chat-menu') { e.preventDefault(); hideEmoji(); chatMenu(); }
    else if (act === 'chat-clear') clearChat();
    else if (act === 'chat-delete') deleteChat();
    else if (act === 'lrow-mute') { Sheet.close && Sheet.close(); toggleMute(a.dataset.cid); }
    else if (act === 'lrow-clear') { Sheet.close && Sheet.close(); setDoc('/chats/' + a.dataset.cid, { ['cleared_' + me.uid]: Date.now() }).then(() => renderList()); }
    else if (act === 'lrow-del') { Sheet.close && Sheet.close(); setDoc('/chats/' + a.dataset.cid, { ['cleared_' + me.uid]: Date.now(), ['hidden_' + me.uid]: true }).then(() => renderList()); }
    else if (act === 'msg-copy') { Sheet.close && Sheet.close(); copyMsg(mid); }
    else if (act === 'msg-edit') { Sheet.close && Sheet.close(); editMsg(mid); }
    else if (act === 'msg-editsave') editSave(mid);
    else if (act === 'msg-delall') { Sheet.close && Sheet.close(); delAll(mid); }
    else if (act === 'msg-delme') { Sheet.close && Sheet.close(); delMe(mid); }
  });
  // voice: press & hold mic
  document.addEventListener('pointerdown', e => { const b = e.target.closest('[data-act="chat-mic"]'); if (b) { e.preventDefault(); micDown(b); } });
  document.addEventListener('pointerup', e => { if (recState) micUp(); });
  document.addEventListener('pointercancel', e => { if (recState) { recState.cancel = true; micUp(); } });
  document.addEventListener('pointermove', e => { if (recState && e.clientX < 80) recState.cancel = true; });

  // report JS heap so the real memory source can be seen in mem-log.txt (diagnostic)
  setInterval(() => { try { if (window.performance && performance.memory && window.AndroidBridge && AndroidBridge.memLog) AndroidBridge.memLog(Math.round(performance.memory.usedJSHeapSize / 1048576) + '/' + Math.round(performance.memory.jsHeapSizeLimit / 1048576)); } catch (e) {} }, 15000);

  // register profile as soon as signed in (so everyone shows up automatically)
  let _n = 0; const _w = setInterval(() => { _n++; const u = (window.MFCloud && MFCloud.user && MFCloud.user()); if (u) { clearInterval(_w); ensureMe().catch(() => {}); } if (_n > 180) clearInterval(_w); }, 1000);

  return { view, mount };
})();
function vChat(id) { return ChatMod.view(id); }
