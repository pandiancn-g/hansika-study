(function () {
  'use strict';

  // Cloudflare Worker URL for cloud sync, e.g. 'https://hansika-sync.<account>.workers.dev'.
  // Empty = progress stays on this phone only (no network calls).
  var SYNC_URL = 'https://hansika-sync.pandiancn.workers.dev';
  var SYNC_SALT = 'hansika-sync-v1';

  var D = window.STUDY_DATA;
  var KEY = 'hansikaStudy.v1';
  var AUTH_KEY = 'hansikaStudy.auth';
  var DEVICE_KEY = 'hansikaStudy.device';
  var APP_VERSION = 'v10';
  // Light lock only: anyone reading this public code can bypass it. Keys are
  // SHA-256 of username + ':' + password + ':' + SALT; no passwords are stored.
  var SALT = 'hansika-study:v1:9f3c2a';
  var USERS = {
    '928d5f2f11511597a6f49f695b631e52f3408817211a9e0c9591ddbffea587ac': { user: 'hansika', role: 'student' },
    '7200c65d25c19a25bd7a4d4b46640e1617a8a55e8973daff11c11845576d527a': { user: 'admin', role: 'admin' }
  };
  var TZ = 'Asia/Dubai';
  var TARGET = 75;
  var LEVELS = [[0, 'Beginner'], [200, 'Bronze'], [500, 'Silver'], [900, 'Gold'], [1200, 'Topper']];
  var COLORS = {
    'Mathematics': '#F2734B', 'Science': '#22A386', 'Social Science': '#8A6BD1',
    'English': '#3A8DDE', 'French': '#E0518A', 'AI': '#E39400',
    'Arabic': '#6B8E23', 'MSCS': '#B5651D', 'MST': '#4F6D7A'
  };
  // Study tips (trusted HTML written here, shown on the Tips screen). 'how' = one line in each chapter's panel.
  var SUBJECT_TIPS = [
    { subject: 'Mathematics', how: 'Do every NCERT example and exercise, then past board questions. Write every step – steps get marks.', tips: [
      'Do all NCERT examples and exercises first, then previous board questions (PYQs).',
      'Solve 10 questions every day – even on days with no Maths.',
      'Write every step – you get marks for steps, even if the answer is wrong.',
      'Keep a one-page formula sheet and read it every morning.'] },
    { subject: 'Science', how: 'Read NCERT line by line. Practise labelled diagrams, balance equations and write units in numericals.', tips: [
      'Read NCERT line by line – most questions come from it.',
      'Practise labelled diagrams: eye, heart, nephron, digestive system, flower and ray diagrams.',
      'Always balance chemical equations.',
      'Write the units in every numerical answer.'] },
    { subject: 'Social Science', how: 'Write answers in points with keywords (5 marks = intro line + 4–5 points + conclusion). Do the map work.', tips: [
      'Practise map work every week.',
      'Write answers in points, with keywords.',
      '5-mark answer = intro line + 4–5 points + a conclusion.'] },
    { subject: 'English', how: 'Learn the exact formats and word limits. For literature, note the theme, characters and message.', tips: [
      'Learn the formats exactly – letter, analytical paragraph.',
      'Do a little grammar every day.',
      'Literature: know the theme, characters and message of each chapter.',
      'Keep to the word limits.'] },
    { subject: 'French', how: 'Practise verb conjugations daily (always 5 marks) and make a vocab list for this lesson.', tips: [
      'Practise verb conjugations every day – they are 5 marks every time.',
      'Learn the letter and message formats.',
      'Keep a vocab list for each lesson.'] },
    { subject: 'AI', how: 'Part A (Employability Skills) is easy marks – learn it well. Keep the practical file complete (50 of 100 marks).', tips: [
      'Part A (Employability Skills) is easy marks – don\'t skip it.',
      'The practical file is 50 of the 100 marks – keep it complete and neat.'] }
  ];
  var HOW_TO = {};
  SUBJECT_TIPS.forEach(function (s) { HOW_TO[s.subject] = s.how; });
  var TIP_GROUPS = [
    { id: 'method', title: '⏱️ The 1-hour method for every chapter', ordered: true, items: [
      '<b>5 min</b> – Look at the chapter\'s Topics &amp; key points in this app.',
      '<b>25–30 min</b> – Study from NCERT. Underline definitions, formulas and keywords.',
      '<b>10 min</b> – Close the book. Write the key points, formulas and one diagram from memory. Restudy what you couldn\'t remember.',
      '<b>10 min</b> – Do 3–5 previous board questions.',
      'Tick ✓ in the app. 🎉'] },
    { id: 'subjects' },
    { id: 'exam', title: '✍️ Writing the exam', items: [
      'Use the 15-minute reading time to plan: which questions, in which order.',
      'Attempt every question – even part of an answer gets step marks.',
      'Practise with the CBSE sample paper and its marking scheme (<a href="https://cbseacademic.nic.in" target="_blank" rel="noopener">cbseacademic.nic.in</a>) to learn the keywords examiners look for.',
      'Neat presentation: underline keywords, leave a line between answers, draw diagrams in pencil with labels.'] },
    { id: 'habits', title: '🌱 Daily habits', items: [
      'Study 40 min, then a 10 min break. Phone in another room – except this app.',
      'Every morning, a 5-minute recap of yesterday.',
      'Keep a mistakes notebook and reread it every Sunday.',
      'Sleep 8 hours – your memory gets stronger while you sleep.',
      'From January: a full timed sample paper every weekend, then restudy only the marks you lost.'] },
    { id: 'papa', admin: true, title: '👨‍👧 For Papa', items: [
      'Check the app each evening and praise the ticks.',
      'Do a 2-minute quiz on one ticked chapter (Chapters → ❓ Ask me → Show answers).',
      'Stay calm on bad days – being steady every day matters more than any one day.'] }
  ];
  var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
    'September', 'October', 'November', 'December'];

  var SUBJ = {};
  D.subjects.forEach(function (s) { SUBJ[s.name] = s; });
  var CH = {};
  D.chapters.forEach(function (c) { CH[c.id] = c; });
  var PLAN = {};
  D.plan.forEach(function (p) { PLAN[p.date] = p; });
  // Official CBSE board papers use the same 'test:<id>' marks as the December practice tests.
  var BOARD_PAPERS = D.boardPapers || [];
  var ALL_TESTS = D.tests.concat(BOARD_PAPERS);
  var TEST = {};
  ALL_TESTS.forEach(function (t) { TEST[t.id] = t; });
  // Optional chapters (school-only subjects and lessons outside the board syllabus) stay tickable
  // on the Chapters screen but are left out of Today, Catch up, points and board progress.
  var BOARD_CH = D.chapters.filter(function (c) { return !c.optional; });
  var OPT_CH = D.chapters.filter(function (c) { return !!c.optional; });
  var BOARD_SUBJECTS = D.subjects.filter(function (s) { return s.board; });
  var DUE = {};
  BOARD_CH.forEach(function (c) { (DUE[c.due] = DUE[c.due] || []).push(c.id); });
  var PLAN_START = D.plan[0].date;
  var PLAN_END = D.plan[D.plan.length - 1].date;

  var ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
  var ITEM_RE = /^(tick|test|start):[A-Za-z0-9_.-]{1,150}$/;
  var sync = { state: 'start', at: null, busy: false, again: false, timer: null, lastRun: 0 };
  var renderPending = false;

  var today = todayISO();
  var S = load();
  var auth = loadAuth();
  var ui = { tab: 'today', subject: sessionGet('subject') || BOARD_SUBJECTS[0].name, ask: {}, answers: {}, kp: {}, optOpen: sessionGet('optOpen') === '1', backupCode: '', restoreMsg: null, tipsOpen: { method: true } };
  var hist = { items: null, at: 0, loading: false, error: false };

  // ---------- storage ----------
  // Every editable value is an item: 'tick:<chapterId>' (date string), 'test:<testId>' (mark) or
  // 'start:<chapterId>' (ms when studying began; kept when the chapter is ticked).
  // stamps[key] = ms of the last change (0 = from before sync existed); a removed value keeps its
  // stamp so the removal also syncs. dirty[key] = changed here and not yet confirmed by the server.
  // by[key] = role ('student' / 'admin') that made the last change, as recorded by the server.
  // recovered = pending changes from before v10 have been re-stamped and sent once (see restampPending).
  function blank() { return { v: 1, done: {}, marks: {}, started: {}, stamps: {}, dirty: {}, by: {}, recovered: false, updated: null, lastBackup: null }; }
  function validRole(r) { return r === 'student' || r === 'admin'; }

  function normalise(s) {
    if (!s || typeof s !== 'object' || s.v !== 1) return null;
    var out = blank();
    if (s.done && typeof s.done === 'object') {
      Object.keys(s.done).forEach(function (id) {
        var v = s.done[id];
        if (typeof v === 'string' && ISO_RE.test(v)) out.done[id] = v;
        else if (v === true) out.done[id] = today;
      });
    }
    if (s.marks && typeof s.marks === 'object') {
      Object.keys(s.marks).forEach(function (id) {
        var m = Number(s.marks[id]);
        if (s.marks[id] !== '' && s.marks[id] !== null && isFinite(m) && m >= 0) out.marks[id] = m;
      });
    }
    if (s.started && typeof s.started === 'object') {
      Object.keys(s.started).forEach(function (id) {
        if (validItem('start:' + id, s.started[id])) out.started[id] = s.started[id];
      });
    }
    var hasStamps = !!s.stamps && typeof s.stamps === 'object';
    if (hasStamps) {
      Object.keys(s.stamps).forEach(function (k) {
        var t = Number(s.stamps[k]);
        if (ITEM_RE.test(k) && isFinite(t) && t >= 0) out.stamps[k] = Math.floor(t);
      });
    }
    if (s.dirty && typeof s.dirty === 'object') {
      Object.keys(s.dirty).forEach(function (k) { if (ITEM_RE.test(k)) out.dirty[k] = true; });
    }
    if (s.by && typeof s.by === 'object') {
      Object.keys(s.by).forEach(function (k) { if (ITEM_RE.test(k) && validRole(s.by[k])) out.by[k] = s.by[k]; });
    }
    if (!hasStamps) itemKeys(out).forEach(function (k) { out.dirty[k] = true; });
    out.recovered = s.recovered === true;
    out.updated = typeof s.updated === 'string' ? s.updated : null;
    out.lastBackup = typeof s.lastBackup === 'string' ? s.lastBackup : null;
    return out;
  }

  function itemKeys(state) {
    var seen = {};
    Object.keys(state.done).forEach(function (id) { seen['tick:' + id] = true; });
    Object.keys(state.marks).forEach(function (id) { seen['test:' + id] = true; });
    Object.keys(state.started).forEach(function (id) { seen['start:' + id] = true; });
    Object.keys(state.stamps).forEach(function (k) { seen[k] = true; });
    return Object.keys(seen).filter(function (k) { return ITEM_RE.test(k); });
  }

  function itemMap(state, key) {
    var kind = key.slice(0, key.indexOf(':'));
    return kind === 'tick' ? state.done : kind === 'start' ? state.started : state.marks;
  }

  function getItem(state, key) {
    var v = itemMap(state, key)[key.slice(key.indexOf(':') + 1)];
    return v === undefined ? null : v;
  }

  function setItem(state, key, value) {
    var map = itemMap(state, key);
    var id = key.slice(key.indexOf(':') + 1);
    if (value === null) delete map[id];
    else map[id] = value;
  }

  function validItem(key, value) {
    if (value === null) return true;
    if (key.indexOf('tick:') === 0) return typeof value === 'string' && ISO_RE.test(value);
    if (key.indexOf('start:') === 0) return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
    return typeof value === 'number' && isFinite(value) && value >= 0;
  }

  // Record a local change to one item (call after changing S.done / S.marks).
  function touch(key) {
    S.stamps[key] = Math.max(Date.now(), (S.stamps[key] || 0) + 1);
    S.dirty[key] = true;
    if (auth) S.by[key] = auth.role;
  }

  function hasDirty() { return Object.keys(S.dirty).length > 0; }

  function load() {
    try {
      var s = normalise(JSON.parse(localStorage.getItem(KEY)));
      if (s) return s;
    } catch (e) { /* fall through */ }
    return blank();
  }

  function writeLocal() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); }
    catch (e) { toast('Could not save on this phone – storage is full or blocked.'); }
  }

  function save() {
    S.updated = new Date().toISOString();
    writeLocal();
    if (hasDirty()) schedulePush();
  }

  function loadAuth() {
    try {
      var a = JSON.parse(localStorage.getItem(AUTH_KEY));
      if (a && (a.role === 'student' || a.role === 'admin') && typeof a.user === 'string') {
        if (typeof a.token !== 'string' || !/^[0-9a-f]{64}$/.test(a.token)) delete a.token;
        return a;
      }
    } catch (e) { /* fall through */ }
    return null;
  }

  // ---------- cloud sync (Cloudflare Worker + D1; off when SYNC_URL is empty) ----------
  function syncOn() { return !!SYNC_URL; }
  // 'auth' = server refused the token; 'mismatch' = token belongs to the other login. Both need a fresh login.
  function syncBroken() { return syncOn() && !!auth && (!auth.token || sync.state === 'auth' || sync.state === 'mismatch'); }
  function canSync() { return syncOn() && !!auth && !syncBroken(); }
  function waitingCount() { return Object.keys(S.dirty).length; }

  function deviceId() {
    var id = null;
    try { id = localStorage.getItem(DEVICE_KEY); } catch (e) { /* private mode */ }
    if (!id || !/^d-[0-9a-f]{16}$/.test(id)) {
      var b = new Uint8Array(8);
      crypto.getRandomValues(b);
      id = 'd-' + Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
      try { localStorage.setItem(DEVICE_KEY, id); } catch (e) { /* new id next time */ }
    }
    return id;
  }

  function syncHeaders() {
    return { 'Authorization': 'Bearer ' + auth.token, 'X-Device': deviceId(), 'X-App': APP_VERSION };
  }

  // Pending changes made while this phone could not sync (or before this version) would lose to newer
  // changes from the other phone under last-write-wins; give them a fresh time so they win once sent.
  function restampPending() {
    Object.keys(S.dirty).forEach(function (k) {
      if (getItem(S, k) !== null) S.stamps[k] = Math.max(Date.now(), (S.stamps[k] || 0) + 1);
    });
  }

  function syncText() {
    if (!syncOn() || !auth) return '';
    if (!auth.token) return 'Not syncing – log in again';
    if (sync.state === 'auth') return 'Not syncing – log in again';
    if (sync.state === 'mismatch') return 'Not syncing – wrong login on this phone, log in again';
    if (sync.state === 'saving' || (hasDirty() && sync.state !== 'offline')) return 'Saving…';
    if (sync.state === 'offline') return 'Offline – will sync later';
    if (sync.state === 'ok' && sync.at) {
      return 'Synced ✓ ' + new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(sync.at);
    }
    return 'Connecting…';
  }

  function syncLine(cls) {
    if (!syncOn()) return '';
    return '<p class="syncline' + (cls ? ' ' + cls : '') + '" data-sync aria-live="polite">' + esc(syncText()) + '</p>';
  }

  function setSync(state) {
    var before = bannerKind();
    sync.state = state;
    var text = syncText();
    document.querySelectorAll('[data-sync]').forEach(function (el) { el.textContent = text; });
    document.querySelectorAll('[data-syncdiag]').forEach(function (el) { el.textContent = syncDiagText(); });
    if (bannerKind() !== before) safeRender();
  }

  // Shown at the top of every screen: 'login' = this phone is not syncing; 'waiting' = offline with unsent changes.
  function bannerKind() {
    if (!auth || !syncOn()) return '';
    if (syncBroken()) return 'login';
    if (sync.state === 'offline' && hasDirty()) return 'waiting';
    return '';
  }

  function syncBanner() {
    var kind = bannerKind();
    var n = waitingCount();
    if (kind === 'login') {
      return '<div class="card syncwarn"><b>⚠️ This phone is not syncing</b><p>' +
        (n ? plural(n, 'change') + ' are saved only on this phone. ' : '') +
        'Log in again once – nothing on this phone is lost.</p>' +
        '<button type="button" class="btn block" data-action="relogin">🔄 Log in again</button></div>';
    }
    if (kind === 'waiting') {
      return '<div class="card syncwarn amber"><b>⏳ ' + plural(n, 'change') + ' waiting to sync</b>' +
        '<p>Check the internet. They are saved on this phone and will sync by themselves.</p></div>';
    }
    return '';
  }

  // Progress: 'Logged in as Hansika · Synced ✓ 11:30 AM · 0 waiting'
  function syncDiagText() {
    if (!auth) return '';
    var who = 'Logged in as ' + (isAdmin() ? 'Admin' : 'Hansika');
    if (!syncOn()) return who + ' · sync is off';
    return who + ' · ' + syncText() + ' · ' + waitingCount() + ' waiting';
  }

  function schedulePush() {
    if (!canSync()) return;
    setSync('saving');
    clearTimeout(sync.timer);
    sync.timer = setTimeout(runSync, 1500);
  }

  // Apply server items that are at least as new as ours. Returns true if anything visible changed.
  function mergeRemote(items) {
    var changed = false;
    Object.keys(items || {}).forEach(function (key) {
      var r = items[key];
      if (!ITEM_RE.test(key) || !r || typeof r !== 'object') return;
      var t = Number(r.updatedAt);
      var value = r.value === undefined ? null : r.value;
      if (!isFinite(t) || t < 0 || t < (S.stamps[key] || 0) || !validItem(key, value)) return;
      if (getItem(S, key) !== value) { setItem(S, key, value); changed = true; }
      if (validRole(r.by) && S.by[key] !== r.by) { S.by[key] = r.by; changed = true; }
      if (S.stamps[key] !== t) changed = true;
      S.stamps[key] = t;
      delete S.dirty[key];
    });
    return changed;
  }

  // Push unsent changes (POST) or just fetch (GET); both responses carry the full server state.
  function runSync(opts) {
    if (!canSync()) return;
    if (sync.busy) { sync.again = true; return; }
    clearTimeout(sync.timer);
    sync.timer = null;
    sync.busy = true;
    sync.lastRun = Date.now();

    if (!S.recovered) restampPending();
    var keys = Object.keys(S.dirty);
    var sent = {};
    var body = null;
    if (keys.length) {
      var items = {};
      keys.forEach(function (k) {
        sent[k] = S.stamps[k] || 0;
        items[k] = { value: getItem(S, k), updatedAt: sent[k] };
      });
      body = JSON.stringify({ items: items });
      setSync('saving');
    }

    var ctrl = window.AbortController ? new AbortController() : null;
    var killer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 15000);
    var req = {
      method: body ? 'POST' : 'GET',
      headers: syncHeaders(),
      cache: 'no-store',
      signal: ctrl ? ctrl.signal : undefined
    };
    if (body) {
      req.headers['Content-Type'] = 'application/json';
      req.body = body;
      if (opts && opts.keepalive && body.length < 60000) req.keepalive = true;
    }

    fetch(SYNC_URL.replace(/\/+$/, '') + '/items', req)
      .then(function (res) {
        if (res.status === 401 || res.status === 403) throw { auth: true };
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        // The server reports which login the token belongs to; never keep syncing under the other login.
        if (data && validRole(data.role) && data.role !== auth.role) throw { mismatch: true };
        keys.forEach(function (k) { if ((S.stamps[k] || 0) === sent[k]) delete S.dirty[k]; });
        var changed = mergeRemote(data && data.items);
        S.recovered = true;
        writeLocal();
        sync.at = new Date();
        setSync('ok');
        if (changed) safeRender();
        if (ui.tab === 'progress' && (changed || keys.length)) loadHistory(true);
      }).catch(function (err) {
        setSync(err && err.mismatch ? 'mismatch' : err && err.auth ? 'auth' : 'offline');
      })
      .then(function () {
        clearTimeout(killer);
        sync.busy = false;
        if (sync.again) { sync.again = false; runSync(); }
        else if (hasDirty() && sync.state === 'ok') schedulePush();
        else if (sync.onIdle) { var f = sync.onIdle; sync.onIdle = null; f(); }
      });
  }

  // Send pending changes before fn (used by log out); gives up after a few seconds and keeps them on the phone.
  function flushThen(fn) {
    var done = false;
    var once = function () { if (!done) { done = true; sync.onIdle = null; fn(); } };
    if (!hasDirty() || !canSync()) { once(); return; }
    sync.onIdle = once;
    setTimeout(once, 6000);
    runSync();
  }

  function pullSoon() {
    if (canSync() && Date.now() - sync.lastRun > 3000) runSync();
  }

  // History and phones (admin only): the server keeps one log row per accepted change and one row per phone.
  function getJSON(path) {
    return fetch(SYNC_URL.replace(/\/+$/, '') + path, { headers: syncHeaders(), cache: 'no-store' }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    });
  }

  function loadHistory(force) {
    if (!canSync() || !isAdmin() || hist.loading) return;
    if (!force && Date.now() - hist.at < 15000) return;
    hist.loading = true;
    Promise.all([getJSON('/log?limit=50'), getJSON('/devices').catch(function () { return null; })])
      .then(function (r) {
        hist.items = r[0] && Array.isArray(r[0].log) ? r[0].log : [];
        hist.devices = r[1] && Array.isArray(r[1].devices) ? r[1].devices : null;
        hist.error = false;
      }, function () {
        hist.error = true;
      })
      .then(function () {
        hist.loading = false;
        hist.at = Date.now();
        if (ui.tab === 'progress') safeRender();
      });
  }

  // Don't redraw under someone typing a mark or a restore code; redraw when they leave the field.
  function safeRender() {
    var a = document.activeElement;
    if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA') && app.contains(a)) { renderPending = true; return; }
    renderPending = false;
    render();
  }
  function isAdmin() { return !!auth && auth.role === 'admin'; }

  function sha256Hex(text) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    });
  }

  function sessionGet(k) { try { return sessionStorage.getItem('hs.' + k); } catch (e) { return null; } }
  function sessionSet(k, v) { try { sessionStorage.setItem('hs.' + k, v); } catch (e) { /* ignore */ } }

  // ---------- dates (all ISO yyyy-mm-dd, Asia/Dubai calendar) ----------
  function todayISO() {
    var q = new URLSearchParams(location.search).get('date');
    if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) return q;
    var parts = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(new Date());
    var get = function (t) { return parts.filter(function (p) { return p.type === t; })[0].value; };
    return get('year') + '-' + get('month') + '-' + get('day');
  }
  function toUTC(iso) { var p = iso.split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2])); }
  function addDays(iso, n) { var d = toUTC(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function diffDays(from, to) { return Math.round((toUTC(to) - toUTC(from)) / 86400000); }
  function fmtShort(iso) { var d = toUTC(iso); return DAYS[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()]; }
  function fmtLong(iso) { var d = toUTC(iso); return DAYS_LONG[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MONTHS_LONG[d.getUTCMonth()]; }
  function fmtYear(iso) { return fmtShort(iso) + ' ' + iso.slice(0, 4); }
  function inDays(n) {
    if (n === 0) return 'today';
    if (n === 1) return 'tomorrow';
    if (n === -1) return 'yesterday';
    return n > 0 ? 'in ' + n + ' days' : -n + ' days ago';
  }

  // ---------- helpers ----------
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }
  function short(subject) { return SUBJ[subject] ? SUBJ[subject].short : subject; }
  function color(subject) { return COLORS[subject] || '#F2734B'; }
  function isDone(id) { return !!S.done[id]; }
  function whoName(role) { return role === 'admin' ? 'Admin' : role === 'student' ? 'Hansika' : ''; }
  var stampFmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  function fmtStamp(ms) {
    var p = {};
    stampFmt.formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = x.value; });
    return p.day + ' ' + p.month + ' ' + p.hour + ':' + p.minute + ' ' + String(p.dayPeriod || '').toUpperCase();
  }
  // e.g. '✓ Hansika · 4 Dec 3:10 PM'; ticks from before sync have no time, so show their date.
  function doneText(id) {
    var key = 'tick:' + id;
    var who = whoName(S.by[key]);
    var t = S.stamps[key];
    return '✓ ' + (who ? who + ' · ' : '') + (t ? fmtStamp(t) : 'done ' + fmtShort(S.done[id]));
  }
  function isStarted(id) { return !!S.started[id]; }
  var timeFmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });
  var isoFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
  // Time only for today ('3:30 PM'), otherwise with the date ('3 Dec 3:30 PM').
  function fmtWhen(ms) { return isoFmt.format(new Date(ms)) === today ? timeFmt.format(new Date(ms)) : fmtStamp(ms); }
  function fmtDuration(ms) {
    var m = Math.max(1, Math.round(ms / 60000));
    if (m < 60) return m + ' min';
    if (m < 1440) return Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '');
    return plural(Math.round(m / 1440), 'day');
  }
  // e.g. '📖 Started · Hansika · 3:30 PM'
  function startText(id) {
    var who = whoName(S.by['start:' + id]);
    return '📖 Started · ' + (who ? who + ' · ' : '') + fmtWhen(S.started[id]);
  }
  // For a done chapter that was started: '⏱️ Started 3:30 PM · Done 4:25 PM · 55 min'.
  function timingText(id) {
    var s = S.started[id];
    var d = S.stamps['tick:' + id];
    if (!s || !isDone(id)) return '';
    return '⏱️ Started ' + fmtWhen(s) + (d && d > s ? ' · Done ' + fmtWhen(d) + ' · ' + fmtDuration(d - s) : '');
  }
  function studyingNow() {
    return D.chapters.filter(function (c) { return isStarted(c.id) && !isDone(c.id); })
      .sort(function (a, b) { return S.started[b.id] - S.started[a.id]; });
  }
  function fmtMarks(n) { return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, ''); }

  function testPct(t) {
    var m = S.marks[t.id];
    if (m === undefined) return null;
    return Math.round(m / t.outOf * 100);
  }
  function pctClass(p) { return p === null ? '' : p >= 75 ? 'g' : p >= 55 ? 'a' : 'r'; }

  // ---------- calculations ----------
  function dayComplete(date) {
    var ids = DUE[date] || [];
    return ids.length > 0 && ids.every(isDone);
  }

  function streak() {
    var n = 0;
    var d = addDays(today, -1);
    while (d >= PLAN_START && d <= PLAN_END) {
      var ids = DUE[d] || [];
      if (ids.length) {
        if (ids.every(isDone)) n++;
        else break;
      }
      d = addDays(d, -1);
    }
    if (dayComplete(today)) n++;
    return n;
  }

  function level(points) {
    var i = 0;
    while (i + 1 < LEVELS.length && points >= LEVELS[i + 1][0]) i++;
    var next = LEVELS[i + 1] || null;
    return {
      name: LEVELS[i][1],
      floor: LEVELS[i][0],
      next: next ? next[0] : null,
      nextName: next ? next[1] : null,
      toNext: next ? next[0] - points : 0
    };
  }

  function stats() {
    var doneCount = BOARD_CH.filter(function (c) { return isDone(c.id); }).length;
    var planned = BOARD_CH.filter(function (c) { return c.due <= today; });
    var plannedDone = planned.filter(function (c) { return isDone(c.id); }).length;
    var overdue = BOARD_CH.filter(function (c) { return c.due < today && !isDone(c.id); })
      .sort(function (a, b) { return a.due < b.due ? -1 : a.due > b.due ? 1 : 0; });
    var marked = ALL_TESTS.filter(function (t) { return S.marks[t.id] !== undefined; });
    var testPoints = 0;
    var pctSum = 0;
    marked.forEach(function (t) {
      var p = testPct(t);
      pctSum += p;
      testPoints += p >= 75 ? 20 : p >= 55 ? 10 : 0;
    });
    var points = doneCount * 10 + testPoints;
    var byDate = function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; };
    var nextPaper = ALL_TESTS.filter(function (t) { return t.date && t.date >= today && S.marks[t.id] === undefined; })
      .sort(byDate)[0] || null;
    var lastTest = marked.filter(function (t) { return t.date; }).sort(byDate).pop() || null;
    var nextBoard = D.boards.filter(function (b) { return b.date >= today; })[0] || null;
    return {
      doneCount: doneCount,
      total: BOARD_CH.length,
      optDone: OPT_CH.filter(function (c) { return isDone(c.id); }).length,
      optTotal: OPT_CH.length,
      planned: planned.length,
      plannedDone: plannedDone,
      behind: Math.max(0, planned.length - plannedDone),
      overdue: overdue,
      streak: streak(),
      points: points,
      level: level(points),
      marked: marked,
      average: marked.length ? Math.round(pctSum / marked.length) : null,
      nextPaper: nextPaper,
      lastTest: lastTest,
      nextBoard: nextBoard
    };
  }

  function message(st) {
    if (st.doneCount === 0) return "💪 Start with today's first chapter.";
    if (st.behind === 0) {
      return st.streak >= 3 ? '💪 Excellent! You are ahead – keep the streak going.'
        : "💪 On track. Finish today's work and tick it off.";
    }
    if (st.overdue.length === 0) {
      return "💪 On track. " + plural(st.behind, 'chapter') + ' left for today – you can do it!';
    }
    if (st.behind <= 5) return '💪 Only ' + plural(st.behind, 'chapter') + ' behind – catch up today.';
    return '💪 ' + st.behind + ' chapters behind. Do 2 extra chapters a day this week.';
  }

  function nextPaperText(t) {
    if (!t) return 'All papers done';
    return short(t.subject) + ' – ' + fmtShort(t.date) + ' (' + inDays(diffDays(today, t.date)) + ')';
  }

  function shareText() {
    var st = stats();
    var lines = [
      "📚 Hansika's study update – " + fmtShort(today),
      '✅ Board chapters done: ' + st.doneCount + ' / ' + st.total,
      st.behind ? '⏳ Behind by: ' + plural(st.behind, 'chapter') : '⏳ Behind by: 0 – on track 👍',
      '🔥 Streak: ' + plural(st.streak, 'day'),
      '⭐ Points: ' + st.points + ' (' + st.level.name + ')'
    ];
    if (st.lastTest) {
      var t = st.lastTest;
      lines.push('📝 Last test: ' + short(t.subject) + ' ' + fmtMarks(S.marks[t.id]) + '/' + t.outOf +
        ' (' + testPct(t) + '%) on ' + fmtShort(t.date));
    } else {
      lines.push('📝 Last test: no marks yet');
    }
    var studying = studyingNow();
    if (studying.length) {
      lines.push('📖 Studying now: ' + studying.map(function (c) { return short(c.subject) + ' ' + c.name; }).join(', '));
    }
    return lines.join('\n');
  }

  // ---------- rendering ----------
  var app = document.getElementById('app');

  function render() {
    today = todayISO();
    document.body.classList.toggle('locked', !auth);
    if (!auth) {
      app.innerHTML = viewLogin();
      return;
    }
    var tab = ui.tab;
    document.querySelectorAll('.tabbar a').forEach(function (a) {
      if (a.getAttribute('data-tab') === tab) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    var html = tab === 'chapters' ? viewChapters() : tab === 'tests' ? viewTests() : tab === 'progress' ? viewProgress() :
      tab === 'tips' ? viewTips() : viewToday();
    app.innerHTML = syncBanner() + html;
  }

  function viewLogin() {
    return '<section class="login"><div class="hero login-hero"><h1>📚 Study Tracker</h1>' +
      '<div class="date">Log in to see the plan</div></div>' +
      '<form class="card login-card" id="loginform" novalidate>' +
      '<label for="lu">Username</label>' +
      '<input id="lu" name="username" type="text" autocomplete="username" autocapitalize="off" autocorrect="off" spellcheck="false" required>' +
      '<label for="lp">Password</label>' +
      '<input id="lp" name="password" type="password" autocomplete="current-password" required>' +
      '<p class="err-msg" id="loginerr" role="alert"' + (ui.loginError ? '' : ' hidden') + '>' + esc(ui.loginError || '') + '</p>' +
      '<button class="btn block" type="submit">Log in</button></form></section>';
  }

  function doLogin(form) {
    var user = form.username.value.trim().toLowerCase();
    var pass = form.password.value;
    var err = document.getElementById('loginerr');
    if (!window.crypto || !crypto.subtle) {
      err.textContent = 'Please open this page over https.';
      err.hidden = false;
      return;
    }
    sha256Hex(user + ':' + pass + ':' + SALT).then(function (hash) {
      var match = USERS[hash];
      if (!match || match.user !== user) {
        ui.loginError = 'Wrong username or password';
        err.textContent = ui.loginError;
        err.hidden = false;
        form.password.value = '';
        form.password.focus();
        return null;
      }
      return sha256Hex(user + ':' + pass + ':' + SYNC_SALT).then(function (token) {
        // The sync token is always derived from this login, never reused from an earlier one.
        auth = { user: match.user, role: match.role, token: token };
        try { localStorage.setItem(AUTH_KEY, JSON.stringify(auth)); } catch (e) { /* stays logged in until reload */ }
        ui.loginError = null;
        ui.answers = {};
        hist = { items: null, at: 0, loading: false, error: false };
        sync.state = 'start';
        sync.at = null;
        restampPending();
        writeLocal();
        location.hash = '#today';
        render();
        window.scrollTo(0, 0);
        runSync();
      });
    });
  }

  function doLogout(skipConfirm) {
    if (!skipConfirm && !window.confirm('Log out on this phone? Ticks and marks stay saved.')) return;
    if (hasDirty() && canSync()) toast('Saving your changes first…');
    flushThen(finishLogout);
  }

  // Unsent changes stay on the phone and are sent (and win) after the next login.
  function finishLogout() {
    clearTimeout(sync.timer);
    sync.timer = null;
    auth = null;
    try { localStorage.removeItem(AUTH_KEY); } catch (e) { /* ignore */ }
    ui.answers = {};
    ui.ask = {};
    ui.backupCode = '';
    ui.restoreMsg = null;
    ui.loginError = null;
    hist = { items: null, at: 0, loading: false, error: false };
    render();
    window.scrollTo(0, 0);
  }

  function tickButton(c) {
    var done = isDone(c.id);
    return '<button class="tick" type="button" data-tick="' + c.id + '" aria-pressed="' + done + '" aria-label="' +
      (done ? 'Done – tap to undo: ' : 'Mark done: ') + esc(c.name) + '">✓</button>';
  }

  // Tapping the chapter text (not the tick) opens its topics and key points. Shown/hidden in place, no re-render.
  function kpAttrs(c) {
    return ' data-kp="' + c.id + '" role="button" tabindex="0" aria-expanded="' + !!ui.kp[c.id] + '"';
  }

  function kpHint() {
    return '<div class="kp-hint">📖 Topics &amp; key points <span class="kp-arrow" aria-hidden="true">▾</span></div>';
  }

  function kpList(c) {
    var topics = (c.topics || []).map(function (t) {
      var m = /^(.*) \(not for board\)$/.exec(t);
      return m ? '<li class="not-board">' + esc(m[1]) + ' <small>(not for board)</small></li>' : '<li>' + esc(t) + '</li>';
    }).join('');
    var points = (c.points || []).map(function (p) {
      var star = p.indexOf('⭐') === 0;
      return '<li' + (star ? ' class="star"' : '') + '>' + esc(star ? p.replace(/^⭐\s*/, '') : p) + '</li>';
    }).join('');
    return '<div class="kp-list" data-kplist="' + c.id + '"' + (ui.kp[c.id] ? '' : ' hidden') + '>' +
      (topics ? '<div class="kp-sec">📖 Topics</div><ul class="topic-chips">' + topics + '</ul>' : '') +
      '<div class="kp-sec">📌 Key points</div><ul class="kp-points">' + points + '</ul>' +
      (HOW_TO[c.subject] ? '<div class="kp-sec">💡 How to study</div><p class="kp-tip">' + esc(HOW_TO[c.subject]) + '</p>' : '') + '</div>';
  }

  function toggleKeyPoints(id) {
    ui.kp[id] = !ui.kp[id];
    document.querySelectorAll('[data-kp="' + id + '"]').forEach(function (el) { el.setAttribute('aria-expanded', String(!!ui.kp[id])); });
    document.querySelectorAll('[data-kplist="' + id + '"]').forEach(function (el) { el.hidden = !ui.kp[id]; });
  }

  function stateClass(c) { return isDone(c.id) ? ' is-done' : isStarted(c.id) ? ' is-started' : ''; }
  function startedBadge(c) { return !isDone(c.id) && isStarted(c.id) ? '<span class="badge started">📖 Started</span>' : ''; }

  function statusLines(c) {
    if (isDone(c.id)) {
      var tm = timingText(c.id);
      return '<div class="doneby">' + esc(doneText(c.id)) + '</div>' + (tm ? '<div class="timing">' + esc(tm) + '</div>' : '');
    }
    return isStarted(c.id) ? '<div class="startby">' + esc(startText(c.id)) + '</div>' : '';
  }

  function startButton(c) {
    if (isDone(c.id)) return '';
    var on = isStarted(c.id);
    return '<button type="button" class="startbtn" data-start="' + c.id + '" aria-pressed="' + on + '" aria-label="' +
      (on ? 'Stop studying: ' : 'Start studying: ') + esc(c.name) + '">' + (on ? '⏹ Stop' : '▶ Start') + '</button>';
  }

  function chapterCard(c, extra) {
    var meta = [esc(c.marks)];
    if (extra) meta.push(extra);
    var sb = startButton(c);
    return '<div class="card chap big' + stateClass(c) + '" style="--c:' + color(c.subject) + '">' +
      '<div class="body"' + kpAttrs(c) + '><span class="tag">' + esc(short(c.subject)) + '</span>' + startedBadge(c) +
      '<div class="name">' + esc(c.name) + '</div>' +
      '<div class="meta">' + meta.join(' · ') + '</div>' +
      statusLines(c) + kpHint() + '</div>' + tickButton(c) +
      (sb ? '<div class="row-actions">' + sb + '</div>' : '') + kpList(c) + '</div>';
  }

  function studyingList(list) {
    return '<div class="card"><ul class="history">' + list.map(function (c) {
      return '<li><span class="tag" style="--c:' + color(c.subject) + '">' + esc(short(c.subject)) + '</span>' +
        (c.optional ? '<span class="badge">optional</span>' : '') + '<br><b>' + esc(c.name) + '</b>' +
        '<div class="startby">' + esc(startText(c.id)) + '</div></li>';
    }).join('') + '</ul></div>';
  }

  function paperCard(t) {
    var p = testPct(t);
    var right = p === null
      ? '<a class="btn small' + (isAdmin() ? '' : ' secondary') + '" href="#tests">' + (isAdmin() ? 'Enter marks' : 'See tests') + '</a>'
      : '<span class="pct ' + pctClass(p) + '">' + p + '%</span>';
    return '<div class="card paper-card"><div class="body"><span class="tag" style="--c:#E39400">📝 Paper</span>' +
      '<div class="name" style="font-weight:800;font-size:18px">' + esc(short(t.subject)) + (t.paper ? ' ' + t.n : '') + '</div>' +
      '<div class="meta small muted">' + esc(t.chapters) + ' · out of ' + t.outOf + '</div>' + paperLinks(t, isAdmin()) + '</div>' + right + '</div>';
  }

  function viewToday() {
    var st = stats();
    var lv = st.level;
    var plan = PLAN[today];
    var h = '';

    h += '<section class="hero"><h1>' + (isAdmin() ? 'Parent view 👀' : 'Hi Hansika 👋') + '</h1><div class="date">' + esc(fmtLong(today)) + '</div>' + syncLine('onhero') +
      '<div class="pills"><span>🔥 ' + plural(st.streak, 'day') + '</span><span>⭐ ' + plural(st.points, 'point') + '</span>' +
      '<span>🏅 ' + esc(lv.name) + '</span></div>' +
      '<div class="msg">' + esc(message(st)) + '</div></section>';

    var studying = studyingNow();
    if (studying.length) h += '<h2 class="section">📖 Studying now <small>started, not finished</small></h2>' + studyingList(studying);

    h += todayList(st, plan);

    h += '<h2 class="section">🌟 Streak and points</h2>';
    var lvPct = lv.next ? Math.round((st.points - lv.floor) / (lv.next - lv.floor) * 100) : 100;
    h += '<div class="stats">' +
      '<div class="stat"><div class="lbl">🔥 Streak</div><div class="big">' + st.streak + '</div><div class="sub">' +
        (st.streak ? plural(st.streak, 'day') + ' in a row' : 'Start your streak today') + '</div></div>' +
      '<div class="stat"><div class="lbl">⭐ Points</div><div class="big">' + st.points + '</div><div class="sub">10 a chapter · tests add more</div></div>' +
      '<div class="stat"><div class="lbl">🏅 Level</div><div class="big">' + esc(lv.name) + '</div>' +
        '<div class="levelbar"><i style="width:' + lvPct + '%"></i></div><div class="sub">' +
        (lv.next ? 'Next level in ' + plural(lv.toNext, 'point') : 'Top level! 🏆') + '</div></div>' +
      '<div class="stat"><div class="lbl">🎓 Board exams</div>' +
        (st.nextBoard
          ? '<div class="big">' + diffDays(today, st.nextBoard.date) + '</div><div class="sub">days to ' + esc(short(st.nextBoard.subject)) + ' (' + esc(fmtShort(st.nextBoard.date)) + ')</div>'
          : '<div class="big">🎉</div><div class="sub">Board exams finished</div>') +
      '</div></div>';

    h += '<div class="card nextpaper" style="margin-top:12px"><span class="emoji">📝</span><div><span class="muted small">Next paper</span>' +
      '<b>' + esc(nextPaperText(st.nextPaper)) + '</b>' +
      (st.nextPaper ? '<span class="small muted">' + esc(st.nextPaper.chapters) + '</span>' : '') + '</div></div>';
    return h;
  }

  function todayList(st, plan) {
    var h = '';
    if (plan) {
      var ids = plan.chapters.filter(function (id) { return CH[id] && !CH[id].optional; });
      var left = ids.filter(function (id) { return !isDone(id); }).length;
      h += '<h2 class="section">📚 What to learn today <small>' + esc(plan.label) + '</small></h2>';
      if (plan.note) h += '<div class="card empty">' + esc(plan.note) + '</div>';
      if (left === 0 && ids.length) h += '<div class="done-all">🎉 All done for today – brilliant!</div>';
      plan.tests.forEach(function (tid) { h += paperCard(TEST[tid]); });
      ids.forEach(function (id) {
        var c = CH[id];
        var extra = c.due !== today ? 'study on ' + esc(c.studyOn) : (c.studyOn.indexOf('Dec') === -1 ? esc(c.studyOn) : '');
        h += chapterCard(c, extra);
      });
      if (plan.practice) h += '<p class="tip">✍️ ' + esc(plan.practice) + '</p>';
      if (D.planNote) h += '<p class="tip">💡 ' + esc(D.planNote) + '</p>';
    } else {
      var papersToday = BOARD_PAPERS.filter(function (t) { return t.date === today; });
      h += '<h2 class="section">📚 What to do today</h2>';
      if (papersToday.length) {
        papersToday.forEach(function (t) { h += paperCard(t); });
        h += '<p class="tip">⏱️ Write it in 3 hours with no book, like the real exam. Then learn every question you lost.</p>';
      } else {
        h += '<div class="card empty">No paper or new chapter today.</div>';
      }
      var upcoming = D.plan.filter(function (p) { return p.date > today; })[0];
      var nextBp = BOARD_PAPERS.filter(function (t) { return t.date && t.date > today; })
        .sort(function (a, b) { return a.date < b.date ? -1 : 1; })[0];
      if (upcoming) {
        h += '<h2 class="section">⏭️ Coming up <small>' + esc(fmtShort(upcoming.date)) + ' (' + inDays(diffDays(today, upcoming.date)) + ')</small></h2>';
        upcoming.tests.forEach(function (tid) { h += paperCard(TEST[tid]); });
        upcoming.chapters.forEach(function (id) { if (CH[id] && !CH[id].optional) h += chapterCard(CH[id], ''); });
      } else {
        if (!papersToday.length) h += '<p class="tip">The December plan is finished. Revise the questions you lost in the last paper and tick anything left below. 🌟</p>';
        if (nextBp) {
          h += '<h2 class="section">⏭️ Next board paper <small>' + esc(fmtShort(nextBp.date)) + ' (' + inDays(diffDays(today, nextBp.date)) + ')</small></h2>';
          h += paperCard(nextBp);
        }
      }
    }

    h += '<h2 class="section">⏰ Catch up <small>' + (st.overdue.length ? st.overdue.length + ' left' : '') + '</small></h2>';
    if (st.overdue.length) {
      st.overdue.forEach(function (c) { h += chapterCard(c, 'was due ' + esc(fmtShort(c.due))); });
    } else {
      h += '<div class="card empty">Nothing to catch up on. 🙌</div>';
    }
    return h;
  }

  function viewChapters() {
    var subj = SUBJ[ui.subject] && SUBJ[ui.subject].board ? ui.subject : BOARD_SUBJECTS[0].name;
    var h = '<header class="pagehead"><h1>Chapters</h1><p>Tap a chapter for its topics and key points. Tap ▶ Start when you begin it and ✓ when it is done.</p>' + syncLine() + '</header>';
    h += '<div class="chips" role="group" aria-label="Subject">';
    BOARD_SUBJECTS.forEach(function (s) {
      var list = BOARD_CH.filter(function (c) { return c.subject === s.name; });
      var done = list.filter(function (c) { return isDone(c.id); }).length;
      h += '<button type="button" class="chip" data-subj="' + esc(s.name) + '" aria-pressed="' + (s.name === subj) +
        '" style="--c:' + color(s.name) + '">' + esc(s.short) + ' <small>' + done + '/' + list.length + '</small></button>';
    });
    h += '</div>';

    var list = BOARD_CH.filter(function (c) { return c.subject === subj; });
    var done = list.filter(function (c) { return isDone(c.id); }).length;
    var board = D.boards.filter(function (b) { return b.subject === subj; })[0];
    h += '<div class="card subjsum"><div><b>' + esc(subj) + '</b>' +
      '<div class="small muted">' + (board ? 'Board exam ' + esc(fmtYear(board.date)) : '') + '</div></div>' +
      '<div class="center"><b>' + done + '/' + list.length + '</b><div class="small muted">done</div></div></div>';
    list.forEach(function (c) { h += chapterItem(c); });

    h += optionalSection();
    return h;
  }

  function chapterItem(c) {
    var open = !!ui.ask[c.id];
    return '<div class="card chapter-item' + stateClass(c) + '" style="--c:' + color(c.subject) + '">' +
      '<div class="top"><div class="body"' + kpAttrs(c) + '>' +
      '<span class="tag">' + esc(short(c.subject)) + '</span>' + (c.optional ? '<span class="badge">optional</span>' : '') + startedBadge(c) +
      '<div class="name" style="font-weight:700;font-size:18px">' + esc(c.name) + '</div>' +
      '<div class="small muted">' + (c.optional ? esc(c.optional) : 'Board marks (about): ' + esc(c.marks)) + '</div>' +
      '<div class="small muted">📅 Study on ' + esc(c.studyOn) + '</div>' +
      statusLines(c) +
      kpHint() + '</div>' + tickButton(c) + '</div>' + kpList(c) +
      '<div class="row-actions">' + startButton(c) + '<button type="button" class="askbtn" data-ask="' + c.id + '" aria-expanded="' + open + '">' +
      (open ? 'Hide questions' : '❓ Ask me') + '</button></div>' +
      (open ? askBox(c) : '') + '</div>';
  }

  function optionalSection() {
    if (!OPT_CH.length) return '';
    var done = OPT_CH.filter(function (c) { return isDone(c.id); }).length;
    var h = '<button type="button" class="card opt-toggle" data-action="optional" aria-expanded="' + ui.optOpen + '">' +
      '<span><b>📘 Optional – school tests only</b><span class="small muted">Not in the board exam · ' + done + '/' + OPT_CH.length + ' done</span></span>' +
      '<span class="kp-arrow" aria-hidden="true">▾</span></button>';
    if (!ui.optOpen) return h;
    var subjects = [];
    OPT_CH.forEach(function (c) { if (subjects.indexOf(c.subject) === -1) subjects.push(c.subject); });
    subjects.forEach(function (name) {
      h += '<h3 class="opt-subj" style="--c:' + color(name) + '">' + esc(name) + '</h3>';
      OPT_CH.filter(function (c) { return c.subject === name; }).forEach(function (c) { h += chapterItem(c); });
    });
    return h;
  }

  function askBox(c) {
    var admin = isAdmin();
    var show = admin && !!ui.answers[c.id];
    var items = c.ask.map(function (segs) {
      return '<li>' + segs.filter(function (s) { return admin || !s[1]; }).map(function (s) {
        return s[1] ? '<span class="ans">' + esc(s[0]) + '</span>' : esc(s[0]);
      }).join(' ') + '</li>';
    }).join('');
    return '<div class="ask' + (show ? '' : ' hide-answers') + '"><div class="ask-head"><span>Quiz time 🧠</span>' +
      (admin ? '<button type="button" class="btn small ghost" data-answers="' + c.id + '">' + (show ? 'Hide answers' : 'Show answers') + '</button>' : '') +
      '</div><ol>' + items + '</ol></div>';
  }

  function testSummaryHTML() {
    var st = stats();
    var avg = st.average;
    var cls = pctClass(avg);
    var fill = avg === null ? 0 : Math.min(100, avg);
    var bg = cls === 'g' ? 'var(--green)' : cls === 'a' ? 'var(--amber)' : 'var(--red)';
    var line = avg === null ? (isAdmin() ? 'No marks yet – type the mark from each corrected paper.' : 'No marks yet.')
      : avg >= TARGET ? 'Above the 75% target – great going! 🎉'
        : (TARGET - avg) + '% below the 75% target – you can close the gap.';
    return '<div class="subjsum"><div><b>Average so far</b><div class="small muted">' +
      plural(st.marked.length, 'paper') + ' marked of ' + ALL_TESTS.length + '</div></div>' +
      '<span class="pct ' + cls + '">' + (avg === null ? '–' : avg + '%') + '</span></div>' +
      '<div class="avgbar"><i style="width:' + fill + '%;background:' + bg + '"></i>' +
      '<div class="target" style="left:' + TARGET + '%"><span>Target 75%</span></div></div>' +
      '<div class="small">' + esc(line) + '</div>' + boardChartHTML();
  }

  function boardChartHTML() {
    if (!BOARD_PAPERS.some(function (t) { return S.marks[t.id] !== undefined; })) return '';
    var h = '<div class="bpchart"><div class="small muted" style="margin-bottom:4px"><b>Board papers by subject</b> · dashed line = 75%</div>';
    BOARD_SUBJECTS.forEach(function (s) {
      var papers = BOARD_PAPERS.filter(function (t) { return t.subject === s.name; });
      if (!papers.length) return;
      h += '<div class="bprow"><span class="nm" style="color:' + color(s.name) + '">' + esc(short(s.name)) + '</span>';
      papers.forEach(function (t) {
        var p = testPct(t);
        h += '<span class="bpcol" title="Paper ' + t.n + '"><i class="' + pctClass(p) + '" style="height:' + (p === null ? 0 : Math.min(100, p)) + '%"></i>' +
          '<b>' + (p === null ? t.n : p + '%') + '</b></span>';
      });
      h += '</div>';
    });
    return h + '</div>';
  }

  function viewTests() {
    var admin = isAdmin();
    var h = '<header class="pagehead"><h1>Tests</h1><p>' +
      (admin ? 'Type the mark from the corrected paper.' : 'Marks are entered by your parent.') + '</p>' + syncLine() + '</header>';
    h += '<div class="card" id="testsummary">' + testSummaryHTML() + '</div>';
    h += '<p class="tip">Points: 75% or more = +20 ⭐ · 55–74% = +10 ⭐</p>';
    h += '<h2 class="section">📝 December practice tests</h2>';
    D.tests.forEach(function (t) { h += testCard(t, admin); });
    if (BOARD_PAPERS.length) {
      h += '<h2 class="section">📄 Official CBSE board papers</h2>' +
        '<p class="tip">Print the paper and write it in 3 hours, like the real exam. ' +
        (admin ? 'Mark it with the Answers file, then type the mark here.' : 'Papa marks it with the official answers.') + '</p>';
      BOARD_PAPERS.filter(function (t) { return t.date; }).forEach(function (t) { h += testCard(t, admin); });
      var extra = BOARD_PAPERS.filter(function (t) { return !t.date; });
      if (extra.length) {
        h += '<h3 class="opt-subj">Extra papers – any free day</h3>';
        extra.forEach(function (t) { h += testCard(t, admin); });
      }
    }
    return h;
  }

  function paperLinks(t, admin) {
    if (!t.paper) return '';
    return '<div class="paperlinks"><a class="btn small secondary" href="' + esc(t.paper) + '" target="_blank" rel="noopener">📄 Open paper</a>' +
      (admin && t.answers ? '<a class="btn small ghost" href="' + esc(t.answers) + '" target="_blank" rel="noopener">✅ Answers</a>' : '') +
      '</div>';
  }

  function testCard(t, admin) {
    var m = S.marks[t.id];
    var p = testPct(t);
    var status = '';
    if (m === undefined && t.date) {
      var n = diffDays(today, t.date);
      status = '<span class="pill">' + (n >= 0 ? inDays(n) : 'waiting for mark') + '</span>';
    }
    var label = t.paper ? short(t.subject) + ' ' + t.n : t.subject;
    return '<div class="card test" style="border-left:7px solid ' + color(t.subject) + '">' +
      '<div><div class="when">' + (t.date ? esc(fmtShort(t.date)) : 'Any day') + '</div><div class="subj">' + esc(label) + '</div></div>' +
      '<div>' + status + '</div>' +
      '<div class="chs">' + esc(t.chapters) + '</div>' +
      paperLinks(t, admin) +
      '<div class="markrow">' +
      (admin
        ? '<input type="number" inputmode="decimal" min="0" max="' + t.outOf + '" step="0.5" ' +
          'data-mark="' + t.id + '" aria-label="Marks for ' + esc(label) + '" placeholder="–" value="' +
          (m === undefined ? '' : fmtMarks(m)) + '">'
        : '<span class="markval" data-markval="' + t.id + '">' + (m === undefined ? '–' : fmtMarks(m)) + '</span>') +
      '<span class="outof">/ ' + t.outOf + '</span>' +
      '<span class="pct ' + pctClass(p) + '" data-pct="' + t.id + '">' + (p === null ? '–' : p + '%') + '</span></div>' +
      '<div class="markerr" data-err="' + t.id + '" hidden></div>' +
      '<div class="markby small muted" data-markby="' + t.id + '">' + esc(markByText(t.id)) + '</div></div>';
  }

  function tipGroup(id, title, body) {
    return '<details class="card tipgroup" data-tips="' + id + '"' + (ui.tipsOpen[id] ? ' open' : '') + '>' +
      '<summary><b>' + esc(title) + '</b><span class="kp-arrow" aria-hidden="true">▾</span></summary><div class="tipbody">' + body + '</div></details>';
  }

  function viewTips() {
    var h = '<header class="pagehead"><h1>💡 Tips</h1><p>Simple ways to study smarter. Tap a group to open it.</p></header>';
    TIP_GROUPS.forEach(function (g) {
      if (g.admin && !isAdmin()) return;
      if (g.id === 'subjects') {
        var body = SUBJECT_TIPS.map(function (s) {
          return '<h3 class="tipsubj" style="--c:' + color(s.subject) + '">' + esc(s.subject) + '</h3><ul class="kp-points" style="--c:' + color(s.subject) + '">' +
            s.tips.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>';
        }).join('');
        h += tipGroup('subjects', '📚 Subject tips', body);
        return;
      }
      var tag = g.ordered ? 'ol' : 'ul';
      h += tipGroup(g.id, g.title, '<' + tag + ' class="' + (g.ordered ? 'tipsteps' : 'kp-points') + '">' +
        g.items.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</' + tag + '>');
    });
    return h;
  }

  function markByText(id) {
    var key = 'test:' + id;
    if (S.marks[id] === undefined || !S.by[key]) return '';
    return 'Entered by ' + whoName(S.by[key]) + (S.stamps[key] ? ' · ' + fmtStamp(S.stamps[key]) : '');
  }

  function historyRow(e) {
    if (!e || typeof e.key !== 'string' || !isFinite(Number(e.at))) return '';
    var i = e.key.indexOf(':');
    var kind = e.key.slice(0, i);
    var id = e.key.slice(i + 1);
    var what;
    if (kind === 'tick' && CH[id]) {
      var c = CH[id];
      what = (e.value === null ? '↩️ Unticked ' : '✓ Ticked ') + short(c.subject) + ' – ' + c.name;
    } else if (kind === 'start' && CH[id]) {
      what = (e.value === null ? '⏹ Stopped ' : '📖 Started ') + short(CH[id].subject) + ' – ' + CH[id].name;
    } else if (kind === 'test' && TEST[id]) {
      var t = TEST[id];
      var paper = short(t.subject) + ' paper ' + fmtShort(t.date);
      what = typeof e.value === 'number' ? '📝 Mark ' + fmtMarks(e.value) + '/' + t.outOf + ' – ' + paper : '📝 Mark cleared – ' + paper;
    } else {
      return '';
    }
    var who = whoName(e.by);
    return '<li><b>' + esc(what) + '</b><div class="small muted">' + esc((who ? who + ' · ' : '') + fmtStamp(Number(e.at))) + '</div></li>';
  }

  function historySection() {
    var h = '<h2 class="section">🕘 History <small>who did what</small></h2><div class="card">';
    if (!canSync()) {
      h += '<p class="small muted" style="margin:0">History needs sync – log in again on this phone.</p></div>';
      return h;
    }
    if (hist.items === null) {
      h += '<p class="small muted" style="margin:0">' + (hist.error ? 'Could not load the history – check the internet.' : 'Loading…') + '</p></div>';
      return h;
    }
    var rows = hist.items.map(historyRow).join('');
    h += rows ? '<ul class="history">' + rows + '</ul>' : '<p class="small muted" style="margin:0">No changes yet.</p>';
    h += '<p class="note">Newest first (last 50). Ticked by mistake? Tap the ✓ on that chapter again to untick it.</p>' +
      '<button type="button" class="btn small ghost" data-action="history">🔄 Refresh</button></div>';
    return h;
  }

  function viewProgress() {
    var st = stats();
    var h = '<header class="pagehead"><h1>Progress</h1><p>' + esc(fmtLong(today)) + '</p>' +
      (syncOn() ? '<p class="syncline syncdiag" data-syncdiag aria-live="polite">' + esc(syncDiagText()) + '</p>' : '') + '</header>';

    var overallPct = Math.round(st.doneCount / st.total * 100);
    h += '<div class="card"><div class="subjsum"><div><b>Board chapters done</b><div class="small muted">' + BOARD_SUBJECTS.length + ' board subjects</div></div>' +
      '<b>' + st.doneCount + ' / ' + st.total + '</b></div><div class="bar" style="margin-top:10px"><i style="width:' + overallPct + '%"></i></div>' +
      '<div class="small muted" style="margin-top:4px">' + overallPct + '% done</div></div>';

    h += '<h2 class="section">🧭 On track?</h2><div class="card"><div class="track">' +
      '<div><b>' + st.planned + '</b><span>planned up to today</span></div>' +
      '<div class="ok"><b>' + st.plannedDone + '</b><span>of those done</span></div>' +
      '<div class="' + (st.behind ? 'behind' : 'ok') + '"><b>' + st.behind + '</b><span>behind by</span></div></div>' +
      '<p class="note">' + (st.behind ? 'Behind by = chapters due on or before today that are not ticked yet.' : 'Not behind at all – well done! 🌟') + '</p></div>';

    var studying = studyingNow();
    h += '<h2 class="section">📖 Started, not finished</h2>' + (studying.length ? studyingList(studying)
      : '<div class="card empty">Nothing in progress. Tap ▶ Start on a chapter when you begin it.</div>');

    h += '<h2 class="section">📊 By subject</h2><div class="card bars">';
    BOARD_SUBJECTS.forEach(function (s) {
      var list = BOARD_CH.filter(function (c) { return c.subject === s.name; });
      var done = list.filter(function (c) { return isDone(c.id); }).length;
      var pct = Math.round(done / list.length * 100);
      h += '<div class="barrow" style="--c:' + color(s.name) + '"><div class="lab"><span>' + esc(s.name) +
        '</span><span>' + done + '/' + list.length + ' · ' + pct + '%</span></div>' +
        '<div class="bar"><i style="width:' + pct + '%"></i></div></div>';
    });
    if (st.optTotal) {
      h += '<p class="note">Optional (school tests only, not counted above): ' + st.optDone + '/' + st.optTotal + ' done.</p>';
    }
    h += '</div>';

    h += '<h2 class="section">🎯 Board marks covered</h2><div class="card bars">';
    BOARD_SUBJECTS.forEach(function (s) {
      var covered = BOARD_CH.filter(function (c) { return c.subject === s.name && isDone(c.id); })
        .reduce(function (a, c) { return a + c.mid; }, 0);
      var pct = Math.min(100, Math.round(covered / s.outOf * 100));
      h += '<div class="barrow" style="--c:' + color(s.name) + '"><div class="lab"><span>' + esc(s.name) + '</span><span>' +
        fmtMarks(covered) + ' / ' + s.outOf + ' · ' + pct + '%</span></div><div class="bar"><i style="width:' + pct + '%"></i></div></div>';
    });
    var frenchTotal = BOARD_CH.filter(function (c) { return c.subject === 'French'; })
      .reduce(function (a, c) { return a + c.mid; }, 0);
    h += '<p class="note">Approximate theory marks of the ticked chapters (middle of each "about" range). Out of 80; AI out of 50 theory. ' +
      'French chapters add up to about ' + fmtMarks(frenchTotal) + ' (a rough guide – only 5 of the 8 grammar topics come); the reading and short-writing marks are not chapters.</p></div>';

    h += '<h2 class="section">🎓 Board exams 2027</h2><div class="card"><ul class="countdown">';
    D.boards.forEach(function (b) {
      var n = diffDays(today, b.date);
      h += '<li><span><b>' + esc(b.subject) + '</b><br><span class="small muted">' + esc(fmtYear(b.date)) + '</span></span>' +
        '<span class="d">' + (n > 0 ? plural(n, 'day') : n === 0 ? 'Today!' : 'Done') + '</span></li>';
    });
    h += '</ul></div>';

    if (isAdmin()) h += historySection();

    h += '<h2 class="section">💬 Share progress</h2><div class="card stack">' +
      '<button type="button" class="btn block" data-action="share">📤 Share progress</button>' +
      '<pre class="sharepreview" id="sharepreview">' + esc(shareText()) + '</pre></div>';

    h += '<h2 class="section">💾 Backup</h2><div class="card stack">' +
      (syncOn()
        ? '<p class="small" style="margin:0">Progress is saved on this phone and synced online, so Hansika and her parent see the same ticks and marks. A backup code is an extra copy you can keep on WhatsApp.</p>'
        : '<p class="small" style="margin:0">Progress is saved only on this phone. Safari can sometimes clear it, so copy a backup code now and then and send it to yourself (for example on WhatsApp).</p>') +
      '<p class="small muted" style="margin:0">Last backup code: ' + (S.lastBackup ? esc(fmtShort(S.lastBackup)) : 'never') + '</p>' +
      '<button type="button" class="btn block secondary" data-action="backup">📋 Copy backup code</button>' +
      (ui.backupCode ? '<textarea id="backupcode" readonly aria-label="Backup code">' + esc(ui.backupCode) + '</textarea>' : '') +
      (isAdmin()
        ? '<label class="small" for="restorecode"><b>Restore from code</b></label>' +
          '<textarea id="restorecode" placeholder="Paste a backup code here" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea>' +
          '<button type="button" class="btn block ghost" data-action="restore">♻️ Restore from code</button>' +
          (ui.restoreMsg ? '<p class="' + (ui.restoreMsg.ok ? 'ok-msg' : 'err-msg') + '" id="restoremsg">' + esc(ui.restoreMsg.text) + '</p>' : '')
        : '<p class="small muted" style="margin:0">To restore a backup, ask your parent to log in.</p>') +
      '</div>';

    h += syncSection();

    h += '<h2 class="section">👤 Account</h2><div class="card subjsum"><div><b>' + esc(auth.user) + '</b>' +
      '<div class="small muted">' + (isAdmin() ? 'Parent' : 'Student') + ' · logged in on this phone</div></div>' +
      '<button type="button" class="btn small ghost" data-action="logout">Log out</button></div>';
    return h;
  }

  function uaLabel(ua) {
    ua = String(ua || '');
    var os = /Android/.test(ua) ? 'Android' : /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' :
      /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : 'Other';
    var br = /EdgA?\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /CriOS|Chrome\//.test(ua) ? 'Chrome' :
      /FxiOS|Firefox/.test(ua) ? 'Firefox' : /Safari/.test(ua) ? 'Safari' : '';
    return os + (br ? ' ' + br : '');
  }

  function agoText(ms) {
    var m = Math.round((Date.now() - ms) / 60000);
    if (m < 2) return 'just now';
    if (m < 60) return m + ' min ago';
    if (m < 1440) return Math.round(m / 60) + ' h ago';
    return plural(Math.round(m / 1440), 'day') + ' ago';
  }

  // Sync status for this phone (both logins) and, for the admin, the last contact of every phone.
  function syncSection() {
    if (!syncOn()) return '';
    var h = '<h2 class="section">🔄 Sync</h2><div class="card"><p class="syncdiag" style="margin:0" data-syncdiag>' + esc(syncDiagText()) + '</p>';
    if (isAdmin() && hist.devices && hist.devices.length) {
      h += '<ul class="history">' + hist.devices.map(function (d) {
        var who = d.role === 'student' ? 'Hansika' : d.role === 'admin' ? 'Admin' : 'Wrong or old login';
        var ok = d.status === 200;
        return '<li><b>' + (ok ? '✅ ' : '⚠️ ') + esc(who) + ' · ' + esc(uaLabel(d.ua)) + '</b><div class="small muted">' +
          esc((d.app ? 'app ' + d.app : 'old app – reload it') + ' · last contact ' + agoText(Number(d.lastSeen)) +
            (ok ? '' : ' · refused (' + d.status + ') – log in again on that phone')) + '</div></li>';
      }).join('') + '</ul><p class="note">Phones that contacted the sync server in the last 30 days. A phone that never appears here is not syncing.</p>';
    }
    return h + '</div>';
  }

  // ---------- backup ----------
  function encodeBackup() {
    var json = JSON.stringify(S, function (k, v) { return k === 'dirty' ? undefined : v; });
    var bytes = new TextEncoder().encode(json);
    var bin = '';
    bytes.forEach(function (b) { bin += String.fromCharCode(b); });
    return btoa(bin);
  }

  function decodeBackup(code) {
    var text = code.trim();
    if (text.charAt(0) !== '{') {
      var bin = atob(text.replace(/\s+/g, ''));
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      text = new TextDecoder().decode(bytes);
    }
    return normalise(JSON.parse(text));
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }

  function legacyCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }

  // ---------- actions ----------
  function toggleTick(id) {
    var wasComplete = dayComplete(today);
    if (S.done[id]) {
      delete S.done[id];
      touch('tick:' + id);
      save();
      render();
      toast('Unticked');
      return;
    }
    S.done[id] = today;
    touch('tick:' + id);
    save();
    render();
    var again = document.querySelector('[data-tick="' + id + '"]');
    if (again) again.classList.add('pop');
    if (CH[id] && CH[id].optional) toast('✓ Optional chapter done');
    else if (!wasComplete && dayComplete(today)) toast('🔥 Day complete! +10 ⭐');
    else toast(['+10 ⭐ Nice work!', '+10 ⭐ Well done!', '+10 ⭐ Keep going!', '+10 ⭐ Super!'][Math.floor(Math.random() * 4)]);
  }

  // Starting is optional and doesn't change points; ticking keeps the start time for the duration.
  function toggleStart(id) {
    if (!CH[id] || isDone(id)) return;
    if (S.started[id]) {
      delete S.started[id];
      touch('start:' + id);
      save();
      render();
      toast('Stopped');
      return;
    }
    S.started[id] = Date.now();
    touch('start:' + id);
    save();
    render();
    toast(['📖 Started – you can do it! 💪', '📖 Started – focus mode on! 🎧', '📖 Started – good luck! 🍀'][Math.floor(Math.random() * 3)]);
  }

  function onMarkInput(input) {
    if (!isAdmin()) return;
    var id = input.getAttribute('data-mark');
    var t = TEST[id];
    var err = document.querySelector('[data-err="' + id + '"]');
    var raw = input.value.trim();
    var bad = '';
    var before = getItem(S, 'test:' + id);
    if (raw === '') {
      delete S.marks[id];
    } else {
      var m = Number(raw);
      if (!isFinite(m) || m < 0) bad = 'Please type a number.';
      else if (m > t.outOf) bad = 'The mark cannot be more than ' + t.outOf + '.';
      else S.marks[id] = Math.round(m * 2) / 2;
    }
    input.classList.toggle('bad', !!bad);
    err.hidden = !bad;
    err.textContent = bad;
    if (bad) return;
    if (getItem(S, 'test:' + id) !== before) touch('test:' + id);
    save();
    var p = testPct(t);
    var pctEl = document.querySelector('[data-pct="' + id + '"]');
    pctEl.className = 'pct ' + pctClass(p);
    pctEl.textContent = p === null ? '–' : p + '%';
    var byEl = document.querySelector('[data-markby="' + id + '"]');
    if (byEl) byEl.textContent = markByText(id);
    document.getElementById('testsummary').innerHTML = testSummaryHTML();
  }

  function doShare() {
    var text = shareText();
    if (navigator.share) {
      navigator.share({ text: text }).catch(function (e) {
        if (e && e.name === 'AbortError') return;
        fallbackShare(text);
      });
    } else {
      fallbackShare(text);
    }
  }

  function fallbackShare(text) {
    copyText(text).then(function (ok) {
      toast(ok ? 'Copied – paste it into WhatsApp' : 'Select the text below and copy it');
    });
  }

  function doBackup() {
    ui.backupCode = encodeBackup();
    S.lastBackup = today;
    save();
    render();
    var ta = document.getElementById('backupcode');
    copyText(ui.backupCode).then(function (ok) {
      toast(ok ? 'Backup code copied 📋' : 'Select the code and copy it');
      if (!ok && ta) { ta.focus(); ta.select(); }
    });
  }

  function doRestore() {
    if (!isAdmin()) return;
    var code = (document.getElementById('restorecode') || {}).value || '';
    if (!code.trim()) { ui.restoreMsg = { ok: false, text: 'Paste a backup code first.' }; render(); return; }
    var next = null;
    try { next = decodeBackup(code); } catch (e) { next = null; }
    if (!next) { ui.restoreMsg = { ok: false, text: 'That code did not work. Check it was copied completely.' }; render(); return; }
    var n = Object.keys(next.done).length;
    var m = Object.keys(next.marks).length;
    var where = syncOn() ? 'on both phones' : 'on this phone';
    if (!window.confirm('Replace the progress ' + where + ' with the backup (' + plural(n, 'chapter') + ' ticked, ' + plural(m, 'test mark') + ')?')) return;
    // Replace = every item takes the backup's value (or is cleared) as a new change, so it wins the sync too.
    var keys = itemKeys(S).concat(itemKeys(next));
    keys.forEach(function (k) {
      setItem(S, k, getItem(next, k));
      touch(k);
    });
    S.lastBackup = S.lastBackup || next.lastBackup;
    save();
    ui.restoreMsg = { ok: true, text: 'Restored: ' + plural(n, 'chapter') + ' ticked, ' + plural(m, 'test mark') + '.' };
    ui.backupCode = '';
    render();
  }

  var toastTimer = null;
  function toast(text) {
    var el = document.getElementById('toast');
    el.textContent = text;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 1800);
  }

  // ---------- events ----------
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-tick],[data-start],[data-kp],[data-ask],[data-answers],[data-subj],[data-action]');
    if (!el) return;
    if (el.hasAttribute('data-tick')) { toggleTick(el.getAttribute('data-tick')); return; }
    if (el.hasAttribute('data-start')) { toggleStart(el.getAttribute('data-start')); return; }
    if (el.hasAttribute('data-kp')) { toggleKeyPoints(el.getAttribute('data-kp')); return; }
    if (el.hasAttribute('data-ask')) {
      var id = el.getAttribute('data-ask');
      ui.ask[id] = !ui.ask[id];
      render();
      return;
    }
    if (el.hasAttribute('data-answers')) {
      if (!isAdmin()) return;
      var aid = el.getAttribute('data-answers');
      ui.answers[aid] = !ui.answers[aid];
      render();
      return;
    }
    if (el.hasAttribute('data-subj')) {
      ui.subject = el.getAttribute('data-subj');
      sessionSet('subject', ui.subject);
      render();
      return;
    }
    var action = el.getAttribute('data-action');
    if (action === 'optional') {
      ui.optOpen = !ui.optOpen;
      sessionSet('optOpen', ui.optOpen ? '1' : '0');
      render();
      return;
    }
    if (action === 'share') doShare();
    else if (action === 'backup') doBackup();
    else if (action === 'restore') doRestore();
    else if (action === 'logout') doLogout();
    else if (action === 'relogin') doLogout(true);
    else if (action === 'history') loadHistory(true);
  });

  document.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[data-kp]')) {
      e.preventDefault();
      toggleKeyPoints(e.target.getAttribute('data-kp'));
    }
  });

  // <details> 'toggle' doesn't bubble, so listen in the capture phase; keeps groups open across re-renders.
  document.addEventListener('toggle', function (e) {
    var id = e.target.getAttribute && e.target.getAttribute('data-tips');
    if (id) ui.tipsOpen[id] = e.target.open;
  }, true);

  document.addEventListener('submit', function (e) {
    if (e.target.id !== 'loginform') return;
    e.preventDefault();
    doLogin(e.target);
  });

  document.addEventListener('input', function (e) {
    if (e.target.matches('[data-mark]')) onMarkInput(e.target);
  });

  function route() {
    var tab = (location.hash || '#today').slice(1);
    if (['today', 'chapters', 'tests', 'progress', 'tips'].indexOf(tab) === -1) tab = 'today';
    if (tab !== ui.tab) { ui.restoreMsg = null; ui.backupCode = ''; }
    var changed = tab !== ui.tab;
    ui.tab = tab;
    render();
    if (changed) window.scrollTo(0, 0);
    if (changed && tab === 'progress') loadHistory(true);
  }

  window.addEventListener('hashchange', route);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && todayISO() !== today) render();
  });

  if (syncOn()) {
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') pullSoon();
      else if (hasDirty() && canSync()) runSync({ keepalive: true });
    });
    window.addEventListener('focus', pullSoon);
    window.addEventListener('online', function () { if (canSync()) runSync(); });
    window.addEventListener('pagehide', function () { if (hasDirty() && canSync()) runSync({ keepalive: true }); });
    document.addEventListener('focusout', function () {
      setTimeout(function () { if (renderPending) safeRender(); }, 0);
    });
    setInterval(function () {
      if (document.visibilityState === 'visible') runSync();
    }, 20000);
  }

  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persist().catch(function () { /* best effort */ });
  }

  window.App = {
    shareText: shareText,
    stats: stats,
    encodeBackup: encodeBackup,
    decodeBackup: decodeBackup,
    today: function () { return today; }
  };

  ui.tab = null;
  route();
  runSync();
})();
