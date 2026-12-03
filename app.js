(function () {
  'use strict';

  var D = window.STUDY_DATA;
  var KEY = 'hansikaStudy.v1';
  var AUTH_KEY = 'hansikaStudy.auth';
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
  var TEST = {};
  D.tests.forEach(function (t) { TEST[t.id] = t; });
  var DUE = {};
  D.chapters.forEach(function (c) { (DUE[c.due] = DUE[c.due] || []).push(c.id); });
  var PLAN_START = D.plan[0].date;
  var PLAN_END = D.plan[D.plan.length - 1].date;

  var S = load();
  var auth = loadAuth();
  var ui = { tab: 'today', subject: sessionGet('subject') || D.subjects[0].name, ask: {}, answers: {}, backupCode: '', restoreMsg: null };
  var today = todayISO();

  // ---------- storage ----------
  function blank() { return { v: 1, done: {}, marks: {}, updated: null, lastBackup: null }; }

  function normalise(s) {
    if (!s || typeof s !== 'object' || s.v !== 1) return null;
    var out = blank();
    if (s.done && typeof s.done === 'object') {
      Object.keys(s.done).forEach(function (id) {
        var v = s.done[id];
        if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) out.done[id] = v;
        else if (v === true) out.done[id] = today;
      });
    }
    if (s.marks && typeof s.marks === 'object') {
      Object.keys(s.marks).forEach(function (id) {
        var m = Number(s.marks[id]);
        if (s.marks[id] !== '' && s.marks[id] !== null && isFinite(m) && m >= 0) out.marks[id] = m;
      });
    }
    out.updated = typeof s.updated === 'string' ? s.updated : null;
    out.lastBackup = typeof s.lastBackup === 'string' ? s.lastBackup : null;
    return out;
  }

  function load() {
    try {
      var s = normalise(JSON.parse(localStorage.getItem(KEY)));
      if (s) return s;
    } catch (e) { /* fall through */ }
    return blank();
  }

  function save() {
    S.updated = new Date().toISOString();
    try { localStorage.setItem(KEY, JSON.stringify(S)); }
    catch (e) { toast('Could not save on this phone – storage is full or blocked.'); }
  }

  function loadAuth() {
    try {
      var a = JSON.parse(localStorage.getItem(AUTH_KEY));
      if (a && (a.role === 'student' || a.role === 'admin') && typeof a.user === 'string') return a;
    } catch (e) { /* fall through */ }
    return null;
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
    var doneCount = D.chapters.filter(function (c) { return isDone(c.id); }).length;
    var planned = D.chapters.filter(function (c) { return c.due <= today; });
    var plannedDone = planned.filter(function (c) { return isDone(c.id); }).length;
    var overdue = D.chapters.filter(function (c) { return c.due < today && !isDone(c.id); })
      .sort(function (a, b) { return a.due < b.due ? -1 : a.due > b.due ? 1 : 0; });
    var marked = D.tests.filter(function (t) { return S.marks[t.id] !== undefined; });
    var testPoints = 0;
    var pctSum = 0;
    marked.forEach(function (t) {
      var p = testPct(t);
      pctSum += p;
      testPoints += p >= 75 ? 20 : p >= 55 ? 10 : 0;
    });
    var points = doneCount * 10 + testPoints;
    var nextPaper = D.tests.filter(function (t) { return t.date >= today && S.marks[t.id] === undefined; })[0] || null;
    var lastTest = marked.slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }).pop() || null;
    var nextBoard = D.boards.filter(function (b) { return b.date >= today; })[0] || null;
    return {
      doneCount: doneCount,
      total: D.chapters.length,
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
    if (!t) return 'All December papers done';
    return short(t.subject) + ' – ' + fmtShort(t.date) + ' (' + inDays(diffDays(today, t.date)) + ')';
  }

  function shareText() {
    var st = stats();
    var lines = [
      "📚 Hansika's study update – " + fmtShort(today),
      '✅ Chapters done: ' + st.doneCount + ' / ' + st.total,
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
    var html = tab === 'chapters' ? viewChapters() : tab === 'tests' ? viewTests() : tab === 'progress' ? viewProgress() : viewToday();
    app.innerHTML = html;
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
        return;
      }
      auth = { user: match.user, role: match.role };
      try { localStorage.setItem(AUTH_KEY, JSON.stringify(auth)); } catch (e) { /* stays logged in until reload */ }
      ui.loginError = null;
      ui.answers = {};
      location.hash = '#today';
      render();
      window.scrollTo(0, 0);
    });
  }

  function doLogout() {
    if (!window.confirm('Log out on this phone? Ticks and marks stay saved.')) return;
    auth = null;
    try { localStorage.removeItem(AUTH_KEY); } catch (e) { /* ignore */ }
    ui.answers = {};
    ui.ask = {};
    ui.backupCode = '';
    ui.restoreMsg = null;
    ui.loginError = null;
    render();
    window.scrollTo(0, 0);
  }

  function tickButton(c) {
    var done = isDone(c.id);
    return '<button class="tick" type="button" data-tick="' + c.id + '" aria-pressed="' + done + '" aria-label="' +
      (done ? 'Done – tap to undo: ' : 'Mark done: ') + esc(c.name) + '">✓</button>';
  }

  function chapterCard(c, extra) {
    var done = isDone(c.id);
    var meta = [esc(c.marks)];
    if (extra) meta.push(extra);
    if (done) meta.push('✅ done ' + esc(fmtShort(S.done[c.id])));
    return '<div class="card chap big' + (done ? ' is-done' : '') + '" style="--c:' + color(c.subject) + '">' +
      '<div class="body"><span class="tag">' + esc(short(c.subject)) + '</span>' +
      '<div class="name">' + esc(c.name) + '</div>' +
      '<div class="meta">' + meta.join(' · ') + '</div></div>' + tickButton(c) + '</div>';
  }

  function paperCard(t) {
    var p = testPct(t);
    var right = p === null
      ? '<a class="btn small' + (isAdmin() ? '' : ' secondary') + '" href="#tests">' + (isAdmin() ? 'Enter marks' : 'See tests') + '</a>'
      : '<span class="pct ' + pctClass(p) + '">' + p + '%</span>';
    return '<div class="card paper-card"><div class="body"><span class="tag" style="--c:#E39400">📝 Paper</span>' +
      '<div class="name" style="font-weight:800;font-size:18px">' + esc(short(t.subject)) + '</div>' +
      '<div class="meta small muted">' + esc(t.chapters) + ' · out of ' + t.outOf + '</div></div>' + right + '</div>';
  }

  function viewToday() {
    var st = stats();
    var lv = st.level;
    var plan = PLAN[today];
    var h = '';

    h += '<section class="hero"><h1>' + (isAdmin() ? 'Parent view 👀' : 'Hi Hansika 👋') + '</h1><div class="date">' + esc(fmtLong(today)) + '</div>' +
      '<div class="pills"><span>🔥 ' + plural(st.streak, 'day') + '</span><span>⭐ ' + plural(st.points, 'point') + '</span>' +
      '<span>🏅 ' + esc(lv.name) + '</span></div>' +
      '<div class="msg">' + esc(message(st)) + '</div></section>';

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
      var ids = plan.chapters;
      var left = ids.filter(function (id) { return !isDone(id); }).length;
      h += '<h2 class="section">📚 What to learn today <small>' + esc(plan.label) + '</small></h2>';
      if (left === 0 && ids.length) h += '<div class="done-all">🎉 All done for today – brilliant!</div>';
      plan.tests.forEach(function (tid) { h += paperCard(TEST[tid]); });
      ids.forEach(function (id) {
        var c = CH[id];
        var extra = c.due !== today ? 'study on ' + esc(c.studyOn) : (c.studyOn.indexOf('Dec') === -1 ? esc(c.studyOn) : '');
        h += chapterCard(c, extra);
      });
      if (D.planNote) h += '<p class="tip">💡 ' + esc(D.planNote) + '</p>';
    } else {
      h += '<h2 class="section">📚 What to learn today</h2><div class="card empty">No plan for today.</div>';
      var upcoming = D.plan.filter(function (p) { return p.date > today; })[0];
      if (upcoming) {
        h += '<h2 class="section">⏭️ Coming up <small>' + esc(fmtShort(upcoming.date)) + ' (' + inDays(diffDays(today, upcoming.date)) + ')</small></h2>';
        upcoming.tests.forEach(function (tid) { h += paperCard(TEST[tid]); });
        upcoming.chapters.forEach(function (id) { h += chapterCard(CH[id], ''); });
      } else {
        h += '<p class="tip">The December plan is finished. Keep revising and tick anything left below. 🌟</p>';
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
    var subj = SUBJ[ui.subject] ? ui.subject : D.subjects[0].name;
    var h = '<header class="pagehead"><h1>Chapters</h1><p>Tap ✓ when a chapter is done.</p></header>';
    h += '<div class="chips" role="group" aria-label="Subject">';
    D.subjects.forEach(function (s) {
      var list = D.chapters.filter(function (c) { return c.subject === s.name; });
      var done = list.filter(function (c) { return isDone(c.id); }).length;
      h += '<button type="button" class="chip" data-subj="' + esc(s.name) + '" aria-pressed="' + (s.name === subj) +
        '" style="--c:' + color(s.name) + '">' + esc(s.short) + ' <small>' + done + '/' + list.length + '</small></button>';
    });
    h += '</div>';

    var s = SUBJ[subj];
    var list = D.chapters.filter(function (c) { return c.subject === subj; });
    var done = list.filter(function (c) { return isDone(c.id); }).length;
    var board = D.boards.filter(function (b) { return b.subject === subj; })[0];
    h += '<div class="card subjsum"><div><b>' + esc(subj) + '</b>' + (s.board ? '' : '<span class="badge">school exam</span>') +
      '<div class="small muted">' + (board ? 'Board exam ' + esc(fmtYear(board.date)) : 'School exam – not a CBSE board paper') + '</div></div>' +
      '<div class="center"><b>' + done + '/' + list.length + '</b><div class="small muted">done</div></div></div>';

    list.forEach(function (c) {
      var isD = isDone(c.id);
      var open = !!ui.ask[c.id];
      h += '<div class="card chapter-item' + (isD ? ' is-done' : '') + '" style="--c:' + color(c.subject) + '">' +
        '<div class="top"><div class="body">' +
        '<span class="tag">' + esc(short(c.subject)) + '</span>' + (s.board ? '' : '<span class="badge">school exam</span>') +
        '<div class="name" style="font-weight:700;font-size:18px">' + esc(c.name) + '</div>' +
        '<div class="small muted">' + (s.board ? 'Board marks (about): ' : '') + esc(c.marks) + '</div>' +
        '<div class="small muted">📅 Study on ' + esc(c.studyOn) + (isD ? ' · ✅ done ' + esc(fmtShort(S.done[c.id])) : '') + '</div>' +
        '</div>' + tickButton(c) + '</div>' +
        '<div class="row-actions"><button type="button" class="askbtn" data-ask="' + c.id + '" aria-expanded="' + open + '">' +
        (open ? 'Hide questions' : '❓ Ask me') + '</button></div>' +
        (open ? askBox(c) : '') + '</div>';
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
      plural(st.marked.length, 'paper') + ' marked of ' + D.tests.length + '</div></div>' +
      '<span class="pct ' + cls + '">' + (avg === null ? '–' : avg + '%') + '</span></div>' +
      '<div class="avgbar"><i style="width:' + fill + '%;background:' + bg + '"></i>' +
      '<div class="target" style="left:' + TARGET + '%"><span>Target 75%</span></div></div>' +
      '<div class="small">' + esc(line) + '</div>';
  }

  function viewTests() {
    var admin = isAdmin();
    var h = '<header class="pagehead"><h1>Tests</h1><p>' +
      (admin ? 'Type the mark from the corrected paper.' : 'Marks are entered by your parent.') + '</p></header>';
    h += '<div class="card" id="testsummary">' + testSummaryHTML() + '</div>';
    h += '<p class="tip">Points: 75% or more = +20 ⭐ · 55–74% = +10 ⭐</p>';
    D.tests.forEach(function (t) {
      var m = S.marks[t.id];
      var p = testPct(t);
      var n = diffDays(today, t.date);
      var status = m === undefined ? (n >= 0 ? '<span class="pill">' + inDays(n) + '</span>' : '<span class="pill">waiting for mark</span>') : '';
      h += '<div class="card test" style="border-left:7px solid ' + color(t.subject) + '">' +
        '<div><div class="when">' + esc(fmtShort(t.date)) + '</div><div class="subj">' + esc(t.subject) + '</div></div>' +
        '<div>' + status + '</div>' +
        '<div class="chs">' + esc(t.chapters) + '</div>' +
        '<div class="markrow">' +
        (admin
          ? '<input type="number" inputmode="decimal" min="0" max="' + t.outOf + '" step="0.5" ' +
            'data-mark="' + t.id + '" aria-label="Marks for ' + esc(t.subject) + ' ' + esc(fmtShort(t.date)) + '" placeholder="–" value="' +
            (m === undefined ? '' : fmtMarks(m)) + '">'
          : '<span class="markval" data-markval="' + t.id + '">' + (m === undefined ? '–' : fmtMarks(m)) + '</span>') +
        '<span class="outof">/ ' + t.outOf + '</span>' +
        '<span class="pct ' + pctClass(p) + '" data-pct="' + t.id + '">' + (p === null ? '–' : p + '%') + '</span></div>' +
        '<div class="markerr" data-err="' + t.id + '" hidden></div></div>';
    });
    return h;
  }

  function viewProgress() {
    var st = stats();
    var h = '<header class="pagehead"><h1>Progress</h1><p>' + esc(fmtLong(today)) + '</p></header>';

    var overallPct = Math.round(st.doneCount / st.total * 100);
    h += '<div class="card"><div class="subjsum"><div><b>Chapters done</b><div class="small muted">all 9 subjects</div></div>' +
      '<b>' + st.doneCount + ' / ' + st.total + '</b></div><div class="bar" style="margin-top:10px"><i style="width:' + overallPct + '%"></i></div>' +
      '<div class="small muted" style="margin-top:4px">' + overallPct + '% done</div></div>';

    h += '<h2 class="section">🧭 On track?</h2><div class="card"><div class="track">' +
      '<div><b>' + st.planned + '</b><span>planned up to today</span></div>' +
      '<div class="ok"><b>' + st.plannedDone + '</b><span>of those done</span></div>' +
      '<div class="' + (st.behind ? 'behind' : 'ok') + '"><b>' + st.behind + '</b><span>behind by</span></div></div>' +
      '<p class="note">' + (st.behind ? 'Behind by = chapters due on or before today that are not ticked yet.' : 'Not behind at all – well done! 🌟') + '</p></div>';

    h += '<h2 class="section">📊 By subject</h2><div class="card bars">';
    D.subjects.forEach(function (s) {
      var list = D.chapters.filter(function (c) { return c.subject === s.name; });
      var done = list.filter(function (c) { return isDone(c.id); }).length;
      var pct = Math.round(done / list.length * 100);
      h += '<div class="barrow" style="--c:' + color(s.name) + '"><div class="lab"><span>' + esc(s.name) +
        (s.board ? '' : ' <span class="badge">school exam</span>') + '</span><span>' + done + '/' + list.length + ' · ' + pct + '%</span></div>' +
        '<div class="bar"><i style="width:' + pct + '%"></i></div></div>';
    });
    h += '</div>';

    h += '<h2 class="section">🎯 Board marks covered</h2><div class="card bars">';
    D.subjects.filter(function (s) { return s.board; }).forEach(function (s) {
      var covered = D.chapters.filter(function (c) { return c.subject === s.name && isDone(c.id); })
        .reduce(function (a, c) { return a + c.mid; }, 0);
      var pct = Math.min(100, Math.round(covered / s.outOf * 100));
      h += '<div class="barrow" style="--c:' + color(s.name) + '"><div class="lab"><span>' + esc(s.name) + '</span><span>' +
        fmtMarks(covered) + ' / ' + s.outOf + ' · ' + pct + '%</span></div><div class="bar"><i style="width:' + pct + '%"></i></div></div>';
    });
    h += '<p class="note">Approximate theory marks of the ticked chapters (middle of each "about" range). Out of 80; AI out of 50 theory. ' +
      'French chapters add up to about 59 – the 10 reading and 10 short-writing marks are not chapters.</p></div>';

    h += '<h2 class="section">🎓 Board exams 2027</h2><div class="card"><ul class="countdown">';
    D.boards.forEach(function (b) {
      var n = diffDays(today, b.date);
      h += '<li><span><b>' + esc(b.subject) + '</b><br><span class="small muted">' + esc(fmtYear(b.date)) + '</span></span>' +
        '<span class="d">' + (n > 0 ? plural(n, 'day') : n === 0 ? 'Today!' : 'Done') + '</span></li>';
    });
    h += '</ul></div>';

    h += '<h2 class="section">💬 Share progress</h2><div class="card stack">' +
      '<button type="button" class="btn block" data-action="share">📤 Share progress</button>' +
      '<pre class="sharepreview" id="sharepreview">' + esc(shareText()) + '</pre></div>';

    h += '<h2 class="section">💾 Backup</h2><div class="card stack">' +
      '<p class="small" style="margin:0">Progress is saved only on this phone. Safari can sometimes clear it, so copy a backup code now and then and send it to yourself (for example on WhatsApp).</p>' +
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

    h += '<h2 class="section">👤 Account</h2><div class="card subjsum"><div><b>' + esc(auth.user) + '</b>' +
      '<div class="small muted">' + (isAdmin() ? 'Parent' : 'Student') + ' · logged in on this phone</div></div>' +
      '<button type="button" class="btn small ghost" data-action="logout">Log out</button></div>';
    return h;
  }

  // ---------- backup ----------
  function encodeBackup() {
    var json = JSON.stringify(S);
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
      save();
      render();
      toast('Unticked');
      return;
    }
    S.done[id] = today;
    save();
    render();
    var again = document.querySelector('[data-tick="' + id + '"]');
    if (again) again.classList.add('pop');
    if (!wasComplete && dayComplete(today)) toast('🔥 Day complete! +10 ⭐');
    else toast(['+10 ⭐ Nice work!', '+10 ⭐ Well done!', '+10 ⭐ Keep going!', '+10 ⭐ Super!'][Math.floor(Math.random() * 4)]);
  }

  function onMarkInput(input) {
    if (!isAdmin()) return;
    var id = input.getAttribute('data-mark');
    var t = TEST[id];
    var err = document.querySelector('[data-err="' + id + '"]');
    var raw = input.value.trim();
    var bad = '';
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
    save();
    var p = testPct(t);
    var pctEl = document.querySelector('[data-pct="' + id + '"]');
    pctEl.className = 'pct ' + pctClass(p);
    pctEl.textContent = p === null ? '–' : p + '%';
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
    if (!window.confirm('Replace the progress on this phone with the backup (' + plural(n, 'chapter') + ' ticked, ' + plural(m, 'test mark') + ')?')) return;
    var lastBackup = S.lastBackup;
    S = next;
    S.lastBackup = S.lastBackup || lastBackup;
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
    var el = e.target.closest('[data-tick],[data-ask],[data-answers],[data-subj],[data-action]');
    if (!el) return;
    if (el.hasAttribute('data-tick')) { toggleTick(el.getAttribute('data-tick')); return; }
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
    if (action === 'share') doShare();
    else if (action === 'backup') doBackup();
    else if (action === 'restore') doRestore();
    else if (action === 'logout') doLogout();
  });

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
    if (['today', 'chapters', 'tests', 'progress'].indexOf(tab) === -1) tab = 'today';
    if (tab !== ui.tab) { ui.restoreMsg = null; ui.backupCode = ''; }
    var changed = tab !== ui.tab;
    ui.tab = tab;
    render();
    if (changed) window.scrollTo(0, 0);
  }

  window.addEventListener('hashchange', route);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && todayISO() !== today) render();
  });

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
})();
