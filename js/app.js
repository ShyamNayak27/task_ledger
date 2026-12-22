/*
 * Verdant Watch: the interface.
 *
 * One plain script, no framework and no build step. Sections, in order:
 *   helpers, areas, state, storage and sync, goals, render, wrapped,
 *   clock and appearance, screen saver, sheets (forms), actions, boot.
 * Storage lives in js/store.js and the wallpaper in js/scene.js.
 */
(function () {
  'use strict';
  const VW = window.VW,
    Store = VW.Store,
    Scene = VW.Scene,
    Footage = VW.Footage;
  /* ---------- helpers ---------- */
  const $ = (s, r) => (r || document).querySelector(s),
    $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) =>
    String(s == null ? '' : s).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  const pad = (n) => String(n).padStart(2, '0');
  const dstr = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parseD = (s) => {
    const a = String(s).split('-').map(Number);
    return new Date(a[0], (a[1] || 1) - 1, a[2] || 1);
  };
  const addDays = (s, n) => {
    const d = parseD(s);
    d.setDate(d.getDate() + n);
    return dstr(d);
  };
  const today = () => dstr(new Date());
  const nowHM = () => {
    const d = new Date();
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
  };
  /* Money in the currency chosen in Settings. Rupees keep Indian digit grouping. */
  const inr = (n) => {
    const c = cfg().currency || '\u20B9';
    return c + Math.round(n || 0).toLocaleString(c === '\u20B9' ? 'en-IN' : undefined);
  };
  const fmtMin = (m) => {
    m = Math.round(m || 0);
    return m >= 60 ? Math.floor(m / 60) + 'h ' + pad(m % 60) + 'm' : m + 'm';
  };
  const sum = (L, f) => L.reduce((a, e) => a + (Number(e[f]) || 0), 0);
  const mean = (L) => (L.length ? L.reduce((a, b) => a + b, 0) / L.length : 0);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const clone = (o) => JSON.parse(JSON.stringify(o || {}));
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    DOWL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    MONL = [
      'January',
      'February',
      'March',
      'April',
      'May',
      'June',
      'July',
      'August',
      'September',
      'October',
      'November',
      'December',
    ];
  const niceDate = (s) => {
    const d = parseD(s);
    return DOW[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear();
  };
  const shortDate = (s) => {
    const d = parseD(s);
    return (
      d.getDate() +
      ' ' +
      MON[d.getMonth()] +
      (d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : '')
    );
  };
  const dayDiff = (a, b) => Math.round((parseD(a) - parseD(b)) / 864e5);
  const lower = (s) => String(s == null ? '' : s).toLowerCase();

  /* ---------- areas ---------- */
  const ICON = {
    workout: 'M6 8v8M3 10v4M18 8v8M21 10v4M6 12h12',
    eat: 'M4 11h16a8 8 0 0 1-16 0zM9 4c0 1.5 1 1.5 1 3M14 4c0 1.5 1 1.5 1 3',
    spend: 'M7 5h10M7 9h10M7 5h3c5 0 5 8 0 8H7l7 6',
    study: 'M4 5c3-1 5-1 8 1 3-2 5-2 8-1v13c-3-1-5-1-8 1-3-2-5-2-8-1zM12 6v13',
    work: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16',
    social:
      'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2.5 19c.5-3.5 3-5 5.5-5s5 1.5 5.5 5M16.5 11a2.5 2.5 0 1 0 0-5M17 14c2.3.3 4 1.8 4.5 5',
    skill: 'M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z',
    sleep: 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z',
  };
  const ico = (k) =>
    '<span class="ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    ICON[k] +
    '"/></svg></span>';
  const TR = [
    { k: 'workout', name: 'Workout', timed: true, verb: 'Log a workout' },
    { k: 'eat', name: 'Eating', verb: 'Log a meal' },
    { k: 'spend', name: 'Spending', verb: 'Log spending' },
    { k: 'study', name: 'Studying', timed: true, verb: 'Log study time' },
    { k: 'work', name: 'Working', timed: true, verb: 'Log work time' },
    { k: 'social', name: 'Socialising', timed: true, verb: 'Log social time' },
    { k: 'skill', name: 'Skill', timed: true, verb: 'Log skill practice' },
    { k: 'sleep', name: 'Sleep', verb: 'Log sleep' },
  ];
  const TRK = Object.fromEntries(TR.map((t) => [t.k, t]));
  const Q_MIN = [15, 30, 45, 60, 90];
  const FORMS = {
    workout: [
      {
        n: 'type',
        t: 'chips',
        l: 'Type',
        o: ['Strength', 'Cardio', 'Mobility', 'Sport', 'Walk'],
        d: 'Strength',
      },
      { n: 'min', t: 'num', l: 'Minutes', q: Q_MIN },
      { n: 'effort', t: 'scale', l: 'Effort, from 1 easy to 5 all out', d: 3 },
      { n: 'note', t: 'text', l: 'What you trained' },
    ],
    eat: [
      { n: 'slot', t: 'chips', l: 'Meal', o: ['Breakfast', 'Lunch', 'Dinner', 'Snack'], d: 'Lunch' },
      { n: 'what', t: 'text', l: 'What you ate' },
      { n: 'quality', t: 'chips', l: 'Quality', o: ['Clean', 'Okay', 'Junk'], d: 'Okay' },
      { n: 'source', t: 'chips', l: 'Where from', o: ['Home', 'Mess', 'Outside'], d: 'Mess' },
      { n: 'protein', t: 'num', l: 'Protein in grams, optional' },
      { n: 'kcal', t: 'num', l: 'Calories, optional' },
    ],
    spend: [
      { n: 'amt', t: 'num', l: 'Amount', q: [50, 100, 200, 500, 1000] },
      {
        n: 'cat',
        t: 'chips',
        l: 'Category',
        o: ['Food', 'Travel', 'Bills', 'Shopping', 'Fun', 'Learning', 'Health', 'Other'],
        d: 'Food',
      },
      { n: 'need', t: 'chips', l: 'Kind', o: ['Need', 'Want'], d: 'Need' },
      { n: 'note', t: 'text', l: 'Note' },
    ],
    study: [
      { n: 'min', t: 'num', l: 'Minutes', q: Q_MIN },
      { n: 'topic', t: 'text', l: 'Subject or topic' },
      { n: 'focus', t: 'scale', l: 'Focus, from 1 scattered to 5 locked in', d: 3 },
    ],
    work: [
      { n: 'min', t: 'num', l: 'Minutes', q: Q_MIN },
      { n: 'topic', t: 'text', l: 'Project or task' },
      { n: 'focus', t: 'scale', l: 'Focus, from 1 scattered to 5 locked in', d: 3 },
    ],
    social: [
      { n: 'min', t: 'num', l: 'Minutes', q: Q_MIN },
      { n: 'who', t: 'text', l: 'Who with' },
      { n: 'kind', t: 'chips', l: 'Kind', o: ['Friends', 'Family', 'Team', 'New people'], d: 'Friends' },
      { n: 'after', t: 'chips', l: 'How you felt after', o: ['Drained', 'Neutral', 'Charged'], d: 'Neutral' },
    ],
    skill: [
      { n: 'min', t: 'num', l: 'Minutes', q: Q_MIN },
      { n: 'topic', t: 'text', l: 'What you practised' },
      { n: 'focus', t: 'scale', l: 'Focus, from 1 scattered to 5 locked in', d: 3 },
    ],
    sleep: [
      { n: 'bed', t: 'time', l: 'Went to bed', d: '23:30' },
      { n: 'wake', t: 'time', l: 'Woke up', d: '07:00' },
      { n: 'quality', t: 'scale', l: 'Quality, from 1 rough to 5 rested', d: 3 },
      {
        n: 'factors',
        t: 'multi',
        l: 'What affected it',
        o: ['Late screen', 'Caffeine', 'Late meal', 'Stress', 'Nap', 'Trained today'],
      },
    ],
  };
  const SLOTS = [
    { k: 'dawn', l: 'Dawn, 5 to 8' },
    { k: 'day', l: 'Day, 8 to 4:30' },
    { k: 'sunset', l: 'Sunset, 4:30 to 7:20' },
    { k: 'night', l: 'Night' },
  ];
  const sessionClips = {};
  const DEFAULTS = {
    targets: { workout: 45, eat: 3, spend: 500, study: 120, work: 240, social: 45, skill: 30, sleep: 7.5 },
    protein: 100,
    kcal: 2200,
    water: 8,
    monthBudget: 15000,
    skillName: '',
    look: 'auto',
    motion: 'full',
    omens: 'on',
    scene: 'meadow',
    saver: 3,
    currency: '\u20B9',
    awake: 'off',
    timer: { k: '', start: 0 },
  };

  /* ---------- state ---------- */
  const S = { days: {}, goals: {}, settings: {} };
  const ui = {
    view: 'today',
    day: today(),
    follow: true,
    sheet: null,
    armed: null,
    sceneHour: null,
    open: null,
    win: 'normal',
    flash: null,
    omenPreview: null,
  };
  const cfg = () => {
    const s = S.settings || {};
    return Object.assign({}, DEFAULTS, s, {
      targets: Object.assign({}, DEFAULTS.targets, s.targets || {}),
      timer: Object.assign({}, DEFAULTS.timer, s.timer || {}),
      wrapSeen: Object.assign({}, s.wrapSeen || {}),
      footage: Object.assign({}, s.footage || {}),
    });
  };
  /* Backdrop clips and photos are kept on this device only: they are too large to sync. */
  function clipOf(k) {
    const sc = sessionClips[k];
    if (!sc) return null;
    return {
      url: sc.url,
      kind: sc.kind,
      note:
        (sc.kind === 'image' ? 'Photo' : 'Clip') +
        (sc.saved ? ' saved on this device' : ' added for this session only') +
        (sc.size ? ', ' + (sc.size / 1048576).toFixed(1) + ' MB' : ''),
    };
  }
  async function loadClips() {
    try {
      (await Store.blobs.all()).forEach((b) => {
        sessionClips[b.k] = { url: URL.createObjectURL(b.blob), kind: b.kind, size: b.size, saved: true };
      });
    } catch (e) {}
  }
  const redrawSettings = () => {
    if (ui.sheet && ui.sheet.type === 'settings') drawSheet();
  };
  async function addClip(k, file) {
    const lab = SLOTS.find((x) => x.k === k).l.split(',')[0];
    const kind = /^video\/(mp4|webm)$/.test(file.type)
      ? 'video'
      : /^image\/(jpeg|png|webp)$/.test(file.type)
        ? 'image'
        : '';
    if (!kind) return toast('Choose an MP4 or WebM video, or a JPEG, PNG or WebP photo.');
    if (file.size > 64 * 1048576) return toast('That file is over 64 MB. Trim or compress it and try again.');
    let saved = true;
    try {
      await Store.blobs.put(k, file, kind);
    } catch (e) {
      saved = false;
    }
    if (sessionClips[k]) URL.revokeObjectURL(sessionClips[k].url);
    sessionClips[k] = { url: URL.createObjectURL(file), kind: kind, size: file.size, saved: saved };
    applySettings();
    redrawSettings();
    toast(
      lab + (kind === 'image' ? ' photo' : ' clip') + (saved ? ' added' : ' added for this session only')
    );
  }
  async function delClip(k) {
    if (sessionClips[k]) {
      URL.revokeObjectURL(sessionClips[k].url);
      delete sessionClips[k];
    }
    await Store.blobs.del(k);
    applySettings();
    redrawSettings();
    toast('Backdrop removed');
  }
  const ents = (day, k) => {
    const d = S.days[day];
    if (!d || !d.entries) return [];
    return Object.values(d.entries)
      .filter((e) => e && !e.del && e.k && (!k || e.k === k))
      .sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')));
  };
  const val = (day, k) => {
    const L = ents(day, k);
    if (k === 'eat') return L.filter((e) => e.slot !== 'Snack').length;
    if (k === 'spend') return sum(L, 'amt');
    if (k === 'sleep') return sum(L, 'hrs');
    return sum(L, 'min');
  };
  const target = (k) => Number(cfg().targets[k]) || 0;
  const pct = (day, k) => {
    const t = target(k),
      v = val(day, k);
    if (!t) return 0;
    if (k === 'spend') return v <= t ? 1 : Math.max(0, 1 - (v - t) / t);
    return Math.min(1, v / t);
  };
  const fmtVal = (k, v) =>
    k === 'eat'
      ? v + (v === 1 ? ' meal' : ' meals')
      : k === 'spend'
        ? inr(v)
        : k === 'sleep'
          ? Math.round(v * 10) / 10 + ' h'
          : fmtMin(v);
  const fmtTarget = (k, t) =>
    k === 'eat' ? String(t) : k === 'spend' ? inr(t) : k === 'sleep' ? t + ' h' : fmtMin(t);
  const fmtCell = (k, v) =>
    k === 'eat'
      ? String(Math.round(v * 10) / 10)
      : k === 'spend'
        ? inr(v)
        : k === 'sleep'
          ? String(Math.round(v * 10) / 10)
          : v >= 60
            ? Math.floor(v / 60) + 'h' + pad(Math.round(v) % 60)
            : Math.round(v) + 'm';
  const monthSpend = (day) => {
    const p = day.slice(0, 7);
    let s = 0;
    Object.keys(S.days).forEach((d) => {
      if (d.slice(0, 7) === p) s += val(d, 'spend');
    });
    return s;
  };
  const sleepHrs = (bed, wake) => {
    if (!bed || !wake) return 0;
    const a = bed.split(':').map(Number),
      b = wake.split(':').map(Number);
    let m = b[0] * 60 + b[1] - (a[0] * 60 + a[1]);
    if (m <= 0) m += 1440;
    return Math.round(m / 6) / 10;
  };
  const areaName = (k) => (k === 'skill' && cfg().skillName ? cfg().skillName : TRK[k].name);
  function statusOf(day, k) {
    const v = val(day, k),
      t = target(k),
      tm = cfg().timer;
    if (tm.k === k && tm.start && day === today()) return { s: 'live', l: 'Timing now' };
    if (k === 'spend')
      return v > t
        ? { s: 'over', l: 'Over budget' }
        : v > 0
          ? { s: 'done', l: 'Within budget' }
          : { s: 'idle', l: 'Nothing spent' };
    if (t && v >= t) return { s: 'done', l: 'Target met' };
    return v > 0 ? { s: 'prog', l: 'In progress' } : { s: 'idle', l: 'Not started' };
  }
  function latest(day, k) {
    const L = ents(day, k),
      e = L[L.length - 1],
      c = cfg();
    if (k === 'spend') return 'This month ' + inr(monthSpend(day)) + ' of ' + inr(c.monthBudget);
    if (!e) return '';
    if (k === 'workout')
      return esc(e.type) + ', effort ' + esc(e.effort) + '/5' + (e.note ? ', ' + esc(e.note) : '');
    if (k === 'eat') {
      const pr = sum(L, 'protein'),
        kc = sum(L, 'kcal');
      return (
        (pr ? Math.round(pr) + ' of ' + c.protein + ' g protein' : '') +
          (pr && kc ? ', ' : '') +
          (kc ? Math.round(kc) + ' of ' + c.kcal + ' kcal' : '') ||
        esc(e.slot) + (e.what ? ', ' + esc(e.what) : '')
      );
    }
    if (k === 'social') return esc(e.who || e.kind) + ', felt ' + esc(lower(e.after));
    if (k === 'sleep') return esc(e.bed) + ' to ' + esc(e.wake) + ', quality ' + esc(e.quality) + '/5';
    return esc(e.topic || 'Session') + ', focus ' + esc(e.focus) + '/5';
  }

  /* ---------- storage: this device first, synced once devices are linked (see js/store.js) ---------- */
  let ready = false;
  const queue = [];
  let syncInfo = { s: 'link', on: false, hasBackend: false, backendUrl: '', waiting: 0, last: 0, error: '' };
  const STATUS = {
    link: ['Opening', 'Opening your saved data'],
    local: ['This device only', 'Saved on this device. Link your devices in Settings to sync between them.'],
    sync: ['Synced', 'Saved on this device and shared with your linked devices'],
    pending: ['Syncing', 'Saved on this device. Sending the latest changes to your other devices.'],
    offline: ['Offline', 'Saved on this device. Changes sync when you are back online.'],
    error: ['Sync problem', 'Saved on this device, but the sync database could not be reached.'],
    mem: ['Not saved', 'This browser blocks storage, so changes last until you close the page.'],
  };
  function syncLine() {
    const st = syncInfo,
      n = st.waiting,
      wait = n + ' change' + (n === 1 ? '' : 's');
    if (st.s === 'mem') return 'This browser blocks storage, so nothing is kept after you close the page.';
    if (!st.on) return 'Saved on this device only.';
    if (st.s === 'offline') return 'Offline. ' + wait + ' will sync when you are back online.';
    if (st.s === 'error')
      return (st.error || 'The sync database could not be reached.') + ' ' + wait + ' waiting.';
    if (st.s === 'pending') return 'Syncing now.';
    return (
      'Synced with your linked devices.' +
      (st.last
        ? ' Last checked at ' +
          pad(new Date(st.last).getHours()) +
          ':' +
          pad(new Date(st.last).getMinutes()) +
          '.'
        : '')
    );
  }
  function setStatus(info) {
    syncInfo = Object.assign({}, syncInfo, typeof info === 'string' ? { s: info } : info);
    const el = $('#status'),
      s = syncInfo.s,
      t = STATUS[s] || [s, ''];
    el.dataset.s = s;
    el.textContent =
      t[0] +
      (syncInfo.waiting && (s === 'offline' || s === 'error') ? ', ' + syncInfo.waiting + ' waiting' : '');
    el.title = t[1];
    const line = $('#sync-line');
    if (line) line.textContent = syncLine();
  }
  function persist(op) {
    if (ready) Store.apply(op);
    else queue.push(op);
  }
  function adopt(data) {
    S.days = data.days;
    S.goals = data.goals;
    S.settings = data.settings;
  }
  async function initStore() {
    try {
      await Store.open({
        onChange: (data) => {
          adopt(data);
          applySettings();
          render();
        },
        onStatus: setStatus,
      });
    } catch (e) {
      setStatus('mem');
    }
    ready = true;
    queue.splice(0).forEach((op) => Store.apply(op)); // anything logged in the moment before storage opened
    adopt(Store.data());
    await loadClips();
    applySettings();
    render();
    if (incoming) {
      ui.sheet = { type: 'sync', draft: {}, incoming: incoming, fromUrl: true };
      incoming = null;
      drawSheet();
    } else if (openNew) {
      ui.sheet = { type: 'pick', draft: {} };
      drawSheet();
    }
  }

  /* ---------- sync, pairing and backup ---------- */
  const pairUrl = () => location.origin + location.pathname + '#pair=' + Store.sync.pairingCode();
  /* A setup or pairing link opened on this device: remember it, and take the secret out of the address bar. */
  function takeLink() {
    if (!/^#(setup|pair)=/.test(location.hash)) return null;
    const code = Store.sync.readCode(location.hash);
    history.replaceState(null, '', location.pathname + location.search);
    return code;
  }
  let incoming = takeLink();
  /* The installed app's "Log something" shortcut opens the page at #new. */
  const openNew = location.hash === '#new';
  if (openNew) history.replaceState(null, '', location.pathname + location.search);
  function syncSheetHTML() {
    const sh = ui.sheet,
      d = sh.draft,
      st = syncInfo,
      inc = sh.incoming,
      host = (u) => esc(String(u || '').replace(/^https?:\/\//, ''));
    let h = '<h2 id="sheet-h">Sync between devices</h2>';
    if (inc) {
      return (
        h +
        '<p class="hint">' +
        (inc.kind === 'pair'
          ? 'Link this device to the tracker that made this link? Anything already logged here is kept and merged in.'
          : 'Start syncing from this device? A copy of your tracker will be kept in the database at ' +
            host(inc.url) +
            ', so your other devices can link to it.') +
        '</p>' +
        (st.on ? '<p class="hint">This device already syncs. Going ahead replaces that link.</p>' : '') +
        '<p class="ferr" id="ferr" role="alert"></p><div class="sheet-foot"><button type="button" class="btn" data-act="sync-decline">Not now</button><button type="button" class="btn pri" data-act="sync-accept">' +
        (inc.kind === 'pair' ? 'Link this device' : 'Start syncing') +
        '</button></div>'
      );
    }
    h +=
      '<p class="hint">Everything you log is saved on this device first and works offline. Linking devices keeps them the same through a small database that you control.</p><p class="syncline" id="sync-line">' +
      esc(syncLine()) +
      '</p>';
    if (st.on) {
      h +=
        '<div class="fld"><span class="lab">Pair another device: scan this with its camera, or open the link on it</span><div class="qr" id="qr" role="img" aria-label="QR code of the pairing link"></div><input id="f-pair" type="text" readonly aria-label="Pairing link" value="' +
        esc(pairUrl()) +
        '"><div class="chips"><button type="button" class="btn" data-act="sync-copy">Copy pairing link</button><button type="button" class="btn" data-act="sync-now">Sync now</button></div><p class="hint">Anyone who has this link can read and change your tracker, so only use it on your own devices.</p></div><div class="fld"><span class="lab">This device</span><div class="chips"><button type="button" class="btn quiet danger" data-act="sync-stop">' +
        (ui.armed === 'sync-stop' ? 'Confirm: stop syncing here' : 'Stop syncing on this device') +
        '</button></div></div>';
    } else {
      h +=
        fieldHTML(
          { n: 'code', t: 'text', max: 900, l: 'Have a setup link or a pairing link? Paste it here' },
          d.code
        ) +
        '<div class="chips"><button type="button" class="btn pri" data-act="sync-code">Use this link</button></div>';
      if (st.hasBackend)
        h +=
          '<div class="fld"><span class="lab">Database connected: ' +
          host(st.backendUrl) +
          '</span><div class="chips"><button type="button" class="btn" data-act="sync-start">Start syncing from this device</button></div></div>';
      h +=
        '<details class="own"><summary>Connect your own database</summary><p class="hint">Create a free Supabase project, run supabase/schema.sql from this app\u2019s repository in its SQL editor, then paste the project URL and its publishable key here.</p>' +
        fieldHTML({ n: 'url', t: 'text', max: 200, l: 'Project URL' }, d.url) +
        fieldHTML({ n: 'key', t: 'text', max: 400, l: 'Publishable key' }, d.key) +
        '<div class="chips"><button type="button" class="btn" data-act="sync-backend">Connect and start syncing</button></div></details>';
    }
    return (
      h +
      '<p class="ferr" id="ferr" role="alert"></p><div class="sheet-foot"><button type="button" class="btn pri" data-act="sheet-close">Done</button></div>'
    );
  }
  function drawQR() {
    const el = $('#qr');
    if (!el) return;
    try {
      const q = window.qrcode(0, 'M');
      q.addData(pairUrl());
      q.make();
      el.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
    } catch (e) {
      el.hidden = true;
    }
  }
  /* Runs one sync action from the sheet, with its buttons held and any failure shown in the sheet. */
  async function syncDo(fn, done) {
    const say = (msg) => {
      const el = $('#ferr');
      if (el) el.textContent = msg;
    };
    say('');
    $$('#sheet button').forEach((b) => (b.disabled = true));
    try {
      await fn();
      if (ui.sheet && ui.sheet.type === 'sync') {
        ui.sheet.incoming = null;
        drawSheet();
      }
      if (done) toast(done);
    } catch (e) {
      $$('#sheet button').forEach((b) => (b.disabled = false));
      say((e && e.message) || 'That did not work. Check your connection and try again.');
    }
  }
  function syncAct(a) {
    const sh = ui.sheet,
      d = (sh && sh.draft) || {};
    if (a === 'sync-open') {
      ui.sheet = { type: 'sync', draft: {} };
      drawSheet();
    } else if (a === 'sync-code') {
      const c = Store.sync.readCode(d.code);
      if (!c) {
        $('#ferr').textContent = 'That is not a Verdant Watch setup link or pairing link.';
        return;
      }
      sh.incoming = c;
      drawSheet();
    } else if (a === 'sync-accept') {
      const c = sh.incoming;
      syncDo(
        async () => {
          if (c.kind === 'pair') await Store.sync.join(c);
          else {
            await Store.sync.setBackend(c.url, c.key);
            await Store.sync.start();
          }
        },
        c.kind === 'pair' ? 'This device is linked' : 'Sync is on'
      );
    } else if (a === 'sync-decline') {
      if (sh.fromUrl) closeSheet();
      else {
        sh.incoming = null;
        drawSheet();
      }
    } else if (a === 'sync-backend') {
      syncDo(async () => {
        await Store.sync.setBackend(d.url, d.key);
        await Store.sync.start();
      }, 'Sync is on');
    } else if (a === 'sync-start') {
      syncDo(() => Store.sync.start(), 'Sync is on');
    } else if (a === 'sync-copy') {
      const done = () => toast('Pairing link copied'),
        byHand = () => {
          const el = $('#f-pair');
          el.focus();
          el.select();
          toast('Press Ctrl+C to copy the link');
        };
      if (navigator.clipboard && navigator.clipboard.writeText)
        navigator.clipboard.writeText(pairUrl()).then(done, byHand);
      else byHand();
    } else if (a === 'sync-now') {
      Store.sync.now();
      toast('Checking for changes');
    } else if (a === 'sync-stop') {
      if (ui.armed === 'sync-stop') {
        ui.armed = null;
        syncDo(() => Store.sync.stop(), 'Sync is off on this device');
      } else {
        ui.armed = 'sync-stop';
        drawSheet();
      }
    }
  }
  function exportBackup() {
    const blob = new Blob([JSON.stringify(Store.backup.export())], { type: 'application/json' }),
      a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'verdant-watch-backup-' + today() + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast('Backup downloaded');
  }
  async function restoreBackup(file) {
    try {
      const n = await Store.backup.import(JSON.parse(await file.text()));
      toast(n ? n + ' record' + (n === 1 ? '' : 's') + ' restored' : 'Nothing new in that backup');
    } catch (e) {
      toast(
        e && e.message && !/JSON/.test(e.message) ? e.message : 'That file is not a Verdant Watch backup.'
      );
    }
  }
  /* The row at the top of Settings: where the data lives, and what can be done with it. */
  function deviceBlock() {
    return (
      '<div class="fld"><span class="lab">Your data. ' +
      esc(syncLine()) +
      '</span><div class="chips"><button type="button" class="btn" data-act="sync-open">' +
      (syncInfo.on ? 'Sync and pairing' : 'Sync between devices') +
      '</button><button type="button" class="btn" data-act="backup-export">Download a backup</button><label class="btn">Restore a backup<input type="file" accept="application/json,.json" data-backup="1" class="sr"></label>' +
      (installEvt ? '<button type="button" class="btn" data-act="install">Install as an app</button>' : '') +
      '</div></div>'
    );
  }
  /* Installing: browsers that can install this page as an app announce it with this event. */
  let installEvt = null;
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installEvt = e;
  });
  addEventListener('appinstalled', () => {
    installEvt = null;
  });
  /* Optionally keep the screen on while the tracker is showing. */
  let wake = null;
  async function applyWake() {
    const want = cfg().awake === 'on' && document.visibilityState === 'visible';
    try {
      if (want && !wake && navigator.wakeLock) {
        wake = await navigator.wakeLock.request('screen');
        wake.addEventListener('release', () => {
          wake = null;
        });
      } else if (!want && wake) {
        const w = wake;
        wake = null;
        await w.release();
      }
    } catch (e) {}
  }
  document.addEventListener('visibilitychange', applyWake);

  /* mutations: change memory first, then persist */
  function putEntry(day, e) {
    const was = e.k !== 'spend' && pct(day, e.k) >= 1;
    const d = S.days[day] || { day: day, entries: {} };
    S.days = Object.assign({}, S.days, {
      [day]: Object.assign({}, d, { day: day, entries: Object.assign({}, d.entries, { [e.id]: e }) }),
    });
    persist({ t: 'day', day: day, patch: { day: day, entries: { [e.id]: e } } });
    const met = !e.del && !was && e.k !== 'spend' && pct(day, e.k) >= 1 && day === today();
    if (!e.del) ui.flash = { k: e.k, until: Date.now() + 1800 };
    render();
    if (met) {
      Scene.gust();
      const rr = $('#frond');
      rr.classList.remove('pulse');
      void rr.getBoundingClientRect();
      rr.classList.add('pulse');
      toast(areaName(e.k) + ' target met');
    }
    return met;
  }
  function delEntry(day, id) {
    const d = S.days[day];
    if (!d || !d.entries || !d.entries[id]) return;
    putEntry(day, Object.assign({}, d.entries[id], { del: true }));
  }
  function setWater(day, n) {
    const d = S.days[day] || { day: day, entries: {} };
    S.days = Object.assign({}, S.days, { [day]: Object.assign({}, d, { day: day, water: n }) });
    persist({ t: 'day', day: day, patch: { day: day, water: n } });
    render();
  }
  function saveSettings(patch) {
    const s = clone(S.settings);
    Object.keys(patch).forEach((k) => {
      s[k] =
        patch[k] && typeof patch[k] === 'object' && !Array.isArray(patch[k])
          ? Object.assign({}, s[k], patch[k])
          : patch[k];
    });
    S.settings = s;
    persist({ t: 'settings', patch: patch });
    applySettings();
    render();
  }
  function saveGoal(g) {
    S.goals = Object.assign({}, S.goals, { [g.id]: g });
    persist({ t: 'goal', goal: g });
    render();
  }
  function delGoal(id) {
    const m = Object.assign({}, S.goals);
    delete m[id];
    S.goals = m;
    persist({ t: 'goaldel', id: id });
    render();
  }

  /* ---------- goals ---------- */
  const LINKS = {
    '': { l: 'Count by hand' },
    workout: { l: 'Workout sessions, from your log', unit: 'sessions' },
    study: { l: 'Study hours, from your log', unit: 'h' },
    work: { l: 'Work hours, from your log', unit: 'h' },
    skill: { l: 'Skill hours, from your log', unit: 'h' },
    social: { l: 'Social hours, from your log', unit: 'h' },
    spend: { l: 'Spending limit, from your log', unit: '\u20B9' },
  };
  const HZ = [
    { h: 'month', l: 'This month', tag: 'Month' },
    { h: 'half', l: 'Six months', tag: '6 months' },
    { h: 'year', l: 'Year', tag: 'Year' },
    { h: 'trip', l: 'Trips', tag: 'Trip' },
  ];
  const HZK = Object.fromEntries(HZ.map((x) => [x.h, x]));
  function defaultDue(h) {
    const d = new Date();
    if (h === 'month') return dstr(new Date(d.getFullYear(), d.getMonth() + 1, 0));
    if (h === 'half') return dstr(new Date(d.getFullYear(), d.getMonth() + 7, 0));
    if (h === 'year') return (d.getMonth() >= 11 ? d.getFullYear() + 1 : d.getFullYear()) + '-12-31';
    return dstr(new Date(d.getFullYear(), d.getMonth() + 3, d.getDate()));
  }
  function defaultStart(h) {
    const d = new Date();
    return h === 'month' ? dstr(new Date(d.getFullYear(), d.getMonth(), 1)) : today();
  }
  function goalProg(g) {
    let cur = Number(g.progress) || 0;
    const tgt = Number(g.target) || 0;
    let unit = g.unit || '';
    if (g.link && LINKS[g.link]) {
      unit = LINKS[g.link].unit;
      cur = 0;
      Object.keys(S.days).forEach((d) => {
        if (d >= g.start && d <= g.due) {
          cur +=
            g.link === 'workout'
              ? ents(d, 'workout').length
              : g.link === 'spend'
                ? val(d, 'spend')
                : val(d, g.link) / 60;
        }
      });
      if (g.link !== 'workout' && g.link !== 'spend') cur = Math.round(cur * 10) / 10;
    }
    const limit = g.link === 'spend';
    return {
      cur: cur,
      tgt: tgt,
      unit: unit,
      limit: limit,
      frac: tgt ? Math.min(1, cur / tgt) : 0,
      done: !limit && tgt > 0 && cur >= tgt,
      over: limit && tgt > 0 && cur > tgt,
    };
  }
  const fmtG = (n, unit) => (unit === '\u20B9' ? inr(n) : Math.round(n * 10) / 10 + (unit ? ' ' + unit : ''));
  function dueText(g) {
    const n = dayDiff(g.due, today());
    const trip = g.h === 'trip';
    if (n > 1) return n + (trip ? ' days to go' : ' days left');
    if (n === 1) return trip ? 'tomorrow' : '1 day left';
    if (n === 0) return trip ? 'today' : 'due today';
    return trip ? -n + ' days ago' : -n + ' days overdue';
  }
  const stepFor = (g) => {
    const t = Number(g.target) || 0;
    return t >= 10000 ? 1000 : t >= 1000 ? 100 : t >= 100 ? 10 : 1;
  };
  const SUGG = {
    month: [
      { title: 'Study hours this month', link: 'study', target: 60 },
      { title: 'Workout sessions this month', link: 'workout', target: 16 },
      { title: 'Stay under budget this month', link: 'spend', target: 15000 },
    ],
    half: [{ title: 'Skill milestone', link: '', target: 1, unit: 'milestone' }],
    year: [{ title: 'Year goal', link: '', target: 1, unit: 'done' }],
    trip: [
      { title: 'Trip 1', link: '', target: 0, unit: '\u20B9' },
      { title: 'Trip 2', link: '', target: 0, unit: '\u20B9' },
    ],
  };

  /* ---------- render ---------- */
  const VIEWS = { today: 'Today', activity: 'Activity', goals: 'Goals', review: 'Review' };
  const reduceM = matchMedia('(prefers-reduced-motion: reduce)'),
    barPrev = {},
    arcPrev = {};
  function animateBars() {
    if (reduceM.matches) return;
    $$('.bar>i[data-bar]').forEach((el) => {
      const key = el.dataset.bar,
        cur = parseFloat(el.style.width) || 0,
        prev = barPrev[key];
      barPrev[key] = cur;
      const from = prev == null ? 0 : prev;
      if (Math.abs(from - cur) > 0.3)
        el.animate([{ width: from + '%' }, { width: cur + '%' }], {
          duration: prev == null ? 1000 : 650,
          delay: prev == null ? 350 : 0,
          easing: 'cubic-bezier(.2,.8,.2,1)',
          fill: 'backwards',
        });
    });
    $$('#ring [data-arc]').forEach((el) => {
      const key = el.dataset.arc,
        cur = parseFloat(el.dataset.len) || 0,
        prev = arcPrev[key];
      arcPrev[key] = cur;
      const from = prev == null ? 0 : prev;
      if (Math.abs(from - cur) > 0.5)
        el.animate([{ strokeDasharray: Math.max(0.1, from) + ' 999' }, { strokeDasharray: cur + ' 999' }], {
          duration: prev == null ? 1100 : 700,
          delay: prev == null ? 450 : 0,
          easing: 'cubic-bezier(.2,.8,.2,1)',
          fill: 'backwards',
        });
    });
    TR.forEach((t) => {
      if (!$('#ring [data-arc="' + t.k + '"]')) arcPrev[t.k] = 0;
    });
  }
  function render() {
    renderChrome();
    if (ui.view === 'today') renderToday();
    else if (ui.view === 'activity') renderActivity();
    else if (ui.view === 'goals') renderGoals();
    else renderReview();
    renderDrawer();
    animateBars();
    renderWrapChip();
  }
  function arc(cx, cy, r, a0, a1) {
    const p = (a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    const s = p(a0),
      e = p(a1);
    return (
      'M' +
      s[0].toFixed(2) +
      ' ' +
      s[1].toFixed(2) +
      'A' +
      r +
      ' ' +
      r +
      ' 0 0 1 ' +
      e[0].toFixed(2) +
      ' ' +
      e[1].toFixed(2)
    );
  }
  function metCount(day) {
    return TR.filter((t) => pct(day, t.k) >= 1).length;
  }
  const NUMW = ['None', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'];
  /* the day drawn as a fern: one leaf per area, as long and as full as that area's progress */
  function frondSVG(day) {
    const P0 = [94, 232],
      P1 = [84, 120],
      P2 = [120, 16];
    const pt = (t) => [
      (1 - t) * (1 - t) * P0[0] + 2 * (1 - t) * t * P1[0] + t * t * P2[0],
      (1 - t) * (1 - t) * P0[1] + 2 * (1 - t) * t * P1[1] + t * t * P2[1],
    ];
    const tan = (t) => {
      const x = 2 * (1 - t) * (P1[0] - P0[0]) + 2 * t * (P2[0] - P1[0]),
        y = 2 * (1 - t) * (P1[1] - P0[1]) + 2 * t * (P2[1] - P1[1]),
        l = Math.hypot(x, y);
      return [x / l, y / l];
    };
    let out = '<path class="rachis" d="M' + P0.join(' ') + 'Q' + P1.join(' ') + ' ' + P2.join(' ') + '"/>';
    TR.forEach((tr, i) => {
      const k = tr.k,
        t = 0.14 + i * 0.108,
        p = pt(t),
        tg = tan(t),
        side = i % 2 ? 1 : -1,
        ang = Math.atan2(tg[1], tg[0]) + side * 1.12,
        dx = Math.cos(ang),
        dy = Math.sin(ang),
        deg = (ang * 180) / Math.PI;
      const v = val(day, k),
        tgt = target(k),
        st = statusOf(day, k),
        frac = k === 'spend' ? (tgt ? Math.min(1, v / tgt) : 0) : pct(day, k),
        L = 82 * (1 - t * 0.6),
        len = L * (0.16 + 0.84 * frac),
        n = Math.max(2, Math.round(len / 6.5)),
        f = (x) => x.toFixed(1);
      let g =
        '<line class="ghost" x1="' +
        f(p[0]) +
        '" y1="' +
        f(p[1]) +
        '" x2="' +
        f(p[0] + dx * L) +
        '" y2="' +
        f(p[1] + dy * L) +
        '"/><line class="mid" x1="' +
        f(p[0]) +
        '" y1="' +
        f(p[1]) +
        '" x2="' +
        f(p[0] + dx * len) +
        '" y2="' +
        f(p[1] + dy * len) +
        '"/>';
      for (let j = 1; j <= n; j++) {
        const u = j / (n + 0.6),
          cx = p[0] + dx * len * u,
          cy = p[1] + dy * len * u,
          rx = (2.4 + 6.2 * (1 - u)) * (0.55 + 0.45 * frac) + 1;
        for (const sd of [58, -58])
          g +=
            '<ellipse class="lf" cx="' +
            f(cx) +
            '" cy="' +
            f(cy) +
            '" rx="' +
            f(rx) +
            '" ry="' +
            f(rx * 0.42) +
            '" transform="rotate(' +
            (deg + sd).toFixed(0) +
            ' ' +
            f(cx) +
            ' ' +
            f(cy) +
            ') translate(' +
            f(rx * 0.9) +
            ' 0)"/>';
      }
      out +=
        '<g class="' +
        (st.s === 'over'
          ? 'over'
          : st.s === 'live'
            ? 'live'
            : st.s === 'done' && k !== 'spend'
              ? 'done'
              : '') +
        '"><title>' +
        esc(areaName(k)) +
        ': ' +
        esc(st.l) +
        '</title>' +
        g +
        '</g>';
    });
    return out;
  }
  function renderChrome() {
    const day = ui.day,
      isToday = day === today(),
      tm = cfg().timer,
      met = metCount(day);
    $('#frond').innerHTML = frondSVG(day);
    $('#frond').setAttribute('aria-label', met + ' of 8 targets met');
    $('#hero-h').textContent =
      met === 8
        ? 'All eight targets met.'
        : met === 0
          ? isToday
            ? 'The day is still open.'
            : 'No targets were met.'
          : NUMW[met] + ' of eight targets met.';
    const none = TR.filter((t) => t.k !== 'spend' && val(day, t.k) === 0).map((t) => lower(areaName(t.k))),
      open = TR.filter((t) => pct(day, t.k) < 1).map((t) => lower(areaName(t.k)));
    const list = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0]);
    $('#hero-sub').textContent =
      (isToday ? '' : 'Looking back at ' + niceDate(day) + '. ') +
      (met === 8
        ? 'Every area reached its target.'
        : none.length
          ? 'Nothing logged yet for ' + list(none) + '.'
          : 'Still open: ' + list(open) + '.');
    const sl = val(day, 'sleep');
    $('#hero-stats').innerHTML =
      '<div class="stat"><span>Study and work</span><b>' +
      fmtMin(val(day, 'study') + val(day, 'work')) +
      '</b></div><div class="stat"><span>Spent</span><b>' +
      inr(val(day, 'spend')) +
      ' of ' +
      inr(target('spend')) +
      '</b></div><div class="stat"><span>Sleep</span><b>' +
      (sl ? Math.round(sl * 10) / 10 + ' h' : 'Not logged') +
      '</b></div>';
    const tw = $('#w-timer');
    tw.hidden = !(tm.k && tm.start && TRK[tm.k]);
    if (!tw.hidden) $('#w-timer-name').textContent = areaName(tm.k) + ' timer';
    const G = Object.values(S.goals)
      .filter((g) => g && g.id && !goalProg(g).done)
      .sort((a, b) => String(a.due).localeCompare(String(b.due)))
      .slice(0, 3);
    $('#w-goals').innerHTML = G.length
      ? G.map((g) => {
          const p = goalProg(g);
          return (
            '<div class="grow"><span>' +
            esc(g.title) +
            '</span>' +
            (p.tgt
              ? '<div class="bar"><i data-bar="w:' +
                esc(g.id) +
                '" class="' +
                (p.over ? 'over' : '') +
                '" style="width:' +
                (p.frac * 100).toFixed(1) +
                '%"></i></div>'
              : '') +
            '<span class="m">' +
            (p.tgt ? fmtG(p.cur, p.unit) + ' of ' + fmtG(p.tgt, p.unit) + ', ' : '') +
            esc(dueText(g)) +
            '</span></div>'
          );
        }).join('') +
        '<button class="btn" data-act="nav" data-v="goals" style="margin-top:8px">Open goals</button>'
      : '<p class="dim" style="margin-bottom:10px">No goals yet. Add a month, six-month or year goal, or your two trips.</p><button class="btn pri" data-act="goal-add" data-h="month">Add a goal</button>';
    $('#sv-segs').innerHTML = TR.map((t) => {
      const v = val(day, t.k),
        tg = target(t.k),
        p = t.k === 'spend' ? (tg ? Math.min(1, v / tg) : 0) : pct(day, t.k);
      return '<i><b style="width:' + (p * 100).toFixed(0) + '%"></b></i>';
    }).join('');
    tickTimer();
  }
  function last7(end) {
    const a = [];
    for (let i = 6; i >= 0; i--) a.push(addDays(end, -i));
    return a;
  }
  function spark(k, end) {
    const t = target(k) || 1;
    return (
      '<svg class="spark" viewBox="0 0 70 22" role="img" aria-label="Last 7 days">' +
      last7(end)
        .map((d, i) => {
          const v = val(d, k),
            h = Math.max(1.5, (Math.min(1.25, v / t) / 1.25) * 20);
          return (
            '<rect x="' +
            (i * 10 + 1) +
            '" y="' +
            (21 - h).toFixed(1) +
            '" width="7" height="' +
            h.toFixed(1) +
            '" rx="1.5" class="' +
            (v > 0 ? 'has' : '') +
            (i === 6 ? ' now' : '') +
            (k === 'spend' ? (v > t ? ' over' : '') : v >= t ? ' met' : '') +
            '"><title>' +
            esc(shortDate(d) + ': ' + fmtVal(k, v)) +
            '</title></rect>'
          );
        })
        .join('') +
      '</svg>'
    );
  }
  function renderToday() {
    const day = ui.day,
      isToday = day === today(),
      tm = cfg().timer,
      c = cfg();
    $('#today-h').textContent = (isToday ? 'Today' : DOWL[parseD(day).getDay()]) + '.';
    $('#today-date').textContent = niceDate(day);
    $('#daynext').disabled = isToday;
    $('#areas').innerHTML = TR.map((t) => {
      const k = t.k,
        v = val(day, k),
        tg = target(k),
        p = pct(day, k),
        st = statusOf(day, k),
        over = k === 'spend' && v > tg,
        done = k !== 'spend' && p >= 1,
        running = st.s === 'live';
      const w = k === 'spend' ? (tg ? Math.min(100, (v / tg) * 100) : 0) : p * 100;
      let acts = '<button class="btn" data-act="log" data-k="' + k + '">Log</button>';
      if (t.timed && isToday)
        acts += running
          ? ' <button class="btn pri" data-act="timer-stop">Stop</button>'
          : ' <button class="btn quiet" data-act="timer" data-k="' +
            k +
            '"' +
            (tm.k && tm.start ? ' disabled title="Stop the running timer first"' : '') +
            '>Start timer</button>';
      if (k === 'eat') {
        const water = (S.days[day] && S.days[day].water) || 0;
        acts +=
          ' <button class="btn quiet" data-act="water" data-d="1" title="Add a glass of water">Water ' +
          water +
          '/' +
          c.water +
          ' +</button>';
      }
      const fl = ui.flash && ui.flash.k === k && Date.now() < ui.flash.until;
      return (
        '<tr data-act="open" data-k="' +
        k +
        '" class="' +
        (ui.open === k ? 'sel' : '') +
        (fl ? ' flash' : '') +
        '"' +
        (fl ? ' style="animation-delay:-' + (1800 - (ui.flash.until - Date.now())) + 'ms"' : '') +
        '><td class="c-name"><button class="namebtn" data-act="open" data-k="' +
        k +
        '">' +
        ico(k) +
        esc(areaName(k)) +
        '</button></td>' +
        '<td class="c-val"><b>' +
        (running ? '<span data-timer></span>' : fmtVal(k, v)) +
        '</b> <span class="of">of ' +
        fmtTarget(k, tg) +
        '</span></td>' +
        '<td class="c-bar"><div class="bar"><i data-bar="a:' +
        k +
        '" class="' +
        (over ? 'over' : done ? 'done' : '') +
        '" style="width:' +
        w.toFixed(1) +
        '%"></i></div></td>' +
        '<td class="c-status"><span class="chip-s" data-s="' +
        st.s +
        '">' +
        st.l +
        '</span></td><td class="c-spark">' +
        spark(k, day) +
        '</td><td class="c-last">' +
        latest(day, k) +
        '</td><td class="acts">' +
        acts +
        '</td></tr>'
      );
    }).join('');
    tickTimer();
  }
  function entryLine(e) {
    const k = e.k;
    if (k === 'workout')
      return (
        esc(e.type) +
        ', ' +
        fmtMin(e.min) +
        ', effort ' +
        esc(e.effort) +
        '/5' +
        (e.note ? ', ' + esc(e.note) : '')
      );
    if (k === 'eat')
      return (
        esc(e.slot) +
        (e.what ? ': ' + esc(e.what) : '') +
        ', ' +
        esc(lower(e.quality)) +
        ', ' +
        esc(lower(e.source)) +
        (e.protein ? ', ' + esc(e.protein) + ' g protein' : '') +
        (e.kcal ? ', ' + esc(e.kcal) + ' kcal' : '')
      );
    if (k === 'spend')
      return inr(e.amt) + ', ' + esc(e.cat) + ', ' + esc(lower(e.need)) + (e.note ? ', ' + esc(e.note) : '');
    if (k === 'social')
      return (
        fmtMin(e.min) +
        (e.who ? ' with ' + esc(e.who) : '') +
        ', ' +
        esc(lower(e.kind)) +
        ', felt ' +
        esc(lower(e.after))
      );
    if (k === 'sleep')
      return (
        esc(e.hrs) +
        ' h, ' +
        esc(e.bed) +
        ' to ' +
        esc(e.wake) +
        ', quality ' +
        esc(e.quality) +
        '/5' +
        ((e.factors || []).length ? ', ' + lower(e.factors.map(esc).join(', ')) : '')
      );
    return fmtMin(e.min) + (e.topic ? ', ' + esc(e.topic) : '') + ', focus ' + esc(e.focus) + '/5';
  }
  function plain(html) {
    const d = document.createElement('div');
    d.innerHTML = html;
    return d.textContent;
  }
  function renderActivity() {
    const day = ui.day,
      L = ents(day);
    $('#act-date').textContent = day === today() ? 'Today, ' + shortDate(day) : niceDate(day);
    $('#loglist').innerHTML = L.length
      ? '<table class="rec"><thead><tr><th>Time</th><th>Area</th><th>Details</th><th><span class="sr">Actions</span></th></tr></thead><tbody>' +
        L.map(
          (e) =>
            '<tr><td class="c-name" style="color:var(--muted)">' +
            esc(e.at || '') +
            '</td><td class="c-status"><span class="namebtn" style="font-weight:500">' +
            ico(e.k) +
            esc(areaName(e.k)) +
            '</span></td><td class="c-det">' +
            entryLine(e) +
            '</td><td class="acts"><button class="btn quiet" data-act="entry-edit" data-id="' +
            esc(e.id) +
            '">Edit</button> <button class="btn quiet danger" data-act="entry-del" data-id="' +
            esc(e.id) +
            '">' +
            (ui.armed === e.id ? 'Confirm delete' : 'Delete') +
            '</button></td></tr>'
        ).join('') +
        '</tbody></table>'
      : '<p class="empty">Nothing logged for this day. Use New entry, or step back a day to fill in what you missed.</p>';
  }
  function renderGoals() {
    $('#board').innerHTML = HZ.map((z) => {
      const G = Object.values(S.goals)
        .filter((g) => g && g.id && g.h === z.h)
        .sort((a, b) => String(a.due).localeCompare(String(b.due)));
      let body = G.map((g) => {
        const p = goalProg(g),
          manual = !g.link;
        return (
          '<div class="card"><div class="t">' +
          esc(g.title) +
          '</div><div class="m">' +
          (z.h === 'trip' ? 'Leaves ' : 'By ') +
          esc(shortDate(g.due)) +
          ', ' +
          esc(dueText(g)) +
          '</div>' +
          (p.tgt
            ? '<div class="bar"><i data-bar="g:' +
              esc(g.id) +
              '" class="' +
              (p.over ? 'over' : p.done ? 'done' : '') +
              '" style="width:' +
              (p.frac * 100).toFixed(1) +
              '%"></i></div>'
            : '') +
          '<div class="v"><span>' +
          (p.done
            ? '<span class="chip-s" data-s="done">Complete</span>'
            : p.tgt
              ? fmtG(p.cur, p.unit) +
                ' of ' +
                fmtG(p.tgt, p.unit) +
                (z.h === 'trip' ? ' saved' : p.limit ? ' spent' : '')
              : z.h === 'trip'
                ? 'No fund target'
                : 'No target') +
          '</span><span class="gb">' +
          (manual && p.tgt
            ? '<button class="btn" data-act="goal-step" data-id="' +
              esc(g.id) +
              '" data-d="-1" aria-label="Decrease progress">&minus;</button><button class="btn" data-act="goal-step" data-id="' +
              esc(g.id) +
              '" data-d="1" aria-label="Increase progress">+' +
              (stepFor(g) > 1 ? stepFor(g) : '') +
              '</button>'
            : '') +
          '<button class="btn quiet" data-act="goal-edit" data-id="' +
          esc(g.id) +
          '">Edit</button></span></div>' +
          (g.note ? '<div class="m">' + esc(g.note) + '</div>' : '') +
          '</div>'
        );
      }).join('');
      if (!G.length)
        body =
          '<div class="sugg"><p>' +
          (z.h === 'trip'
            ? 'No trips yet. Start from one of these:'
            : 'Nothing here yet. Start from one of these:') +
          '</p>' +
          SUGG[z.h]
            .map(
              (s, i) =>
                '<button class="btn" data-act="goal-sugg" data-h="' +
                z.h +
                '" data-i="' +
                i +
                '">' +
                esc(s.title) +
                '</button>'
            )
            .join('') +
          '</div>';
      return (
        '<section class="lane"><header><h2>' +
        z.l +
        '</h2><span class="n">' +
        G.length +
        '</span><button class="btn" data-act="goal-add" data-h="' +
        z.h +
        '">Add</button></header>' +
        body +
        '</section>'
      );
    }).join('');
  }
  function renderReview() {
    const days = last7(today());
    $('#matrix').innerHTML =
      '<table class="rec mx"><thead><tr><th>Area</th>' +
      days
        .map((d) => '<th class="r">' + DOW[parseD(d).getDay()] + ' ' + parseD(d).getDate() + '</th>')
        .join('') +
      '<th class="r">Daily average</th><th class="r">Target</th></tr></thead><tbody>' +
      TR.map((t) => {
        const k = t.k,
          tg = target(k),
          logged = days.filter((d) => ents(d).length);
        return (
          '<tr><td><span class="namebtn" style="font-weight:500">' +
          ico(k) +
          esc(areaName(k)) +
          '</span></td>' +
          days
            .map((d) => {
              const any = ents(d).length > 0,
                v = val(d, k),
                over = k === 'spend' && v > tg,
                h = !any ? 0 : k === 'spend' ? (v > 0 && !over ? 0.6 : 0) : pct(d, k);
              return (
                '<td class="cell' +
                (over ? ' over' : '') +
                (any && v > 0 ? '' : ' none') +
                '" style="--h:' +
                h.toFixed(2) +
                '">' +
                (any ? fmtCell(k, v) : '\u2013') +
                '</td>'
              );
            })
            .join('') +
          '<td class="r">' +
          (logged.length ? fmtCell(k, mean(logged.map((d) => val(d, k)))) : '\u2013') +
          '</td><td class="r" style="color:var(--muted)">' +
          fmtTarget(k, tg) +
          '</td></tr>'
        );
      }).join('') +
      '</tbody></table>';
    $('#wbtns').innerHTML = [
      ['week', -1, 'Last week'],
      ['week', 0, 'This week so far'],
      ['month', -1, 'Last month'],
      ['month', 0, 'This month so far'],
      ['year', -1, 'Last year'],
      ['year', 0, 'This year so far'],
    ]
      .map(
        (x) =>
          '<button class="btn" data-act="wrap-open" data-kind="' +
          x[0] +
          '" data-off="' +
          x[1] +
          '">' +
          x[2] +
          '</button>'
      )
      .join('');
    const P = patterns();
    $('#patterns').innerHTML =
      P === null
        ? '<p class="empty">Patterns appear once you have logged on 5 of the last 14 days. They compare sleep with study and work, sleep quality with what affected it, and needs with wants.</p>'
        : P.length
          ? '<ul class="pat">' + P.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>'
          : '<p class="empty">Enough days logged, but no clear pattern yet. Log sleep and what affected it to see more.</p>';
  }
  function patterns() {
    const days = [];
    for (let i = 0; i < 14; i++) {
      const d = addDays(today(), -i);
      if (ents(d).length) days.push(d);
    }
    if (days.length < 5) return null;
    const out = [],
      st = target('sleep'),
      hi = [],
      lo = [];
    days.forEach((d) => {
      const s = val(d, 'sleep');
      if (!s) return;
      (s >= st - 0.5 ? hi : lo).push(val(d, 'study') + val(d, 'work'));
    });
    if (hi.length >= 2 && lo.length >= 2)
      out.push(
        'After ' +
          (st - 0.5) +
          ' h or more of sleep you logged ' +
          fmtMin(mean(hi)) +
          ' of study and work a day, against ' +
          fmtMin(mean(lo)) +
          ' after shorter nights.'
      );
    const sl = [];
    days.forEach((d) => ents(d, 'sleep').forEach((e) => sl.push(e)));
    let best = null;
    FORMS.sleep[3].o.forEach((f) => {
      const w = sl.filter((e) => (e.factors || []).includes(f)).map((e) => Number(e.quality) || 0),
        wo = sl.filter((e) => !(e.factors || []).includes(f)).map((e) => Number(e.quality) || 0);
      if (w.length >= 2 && wo.length >= 2) {
        const diff = mean(wo) - mean(w);
        if (diff > 0.3 && (!best || diff > best.diff))
          best = { f: f, diff: diff, w: mean(w), wo: mean(wo), n: w.length };
      }
    });
    if (best)
      out.push(
        'Sleep quality averaged ' +
          best.w.toFixed(1) +
          '/5 on the ' +
          best.n +
          ' nights marked "' +
          best.f +
          '", against ' +
          best.wo.toFixed(1) +
          '/5 on the others.'
      );
    const sp = [];
    days.forEach((d) => ents(d, 'spend').forEach((e) => sp.push(e)));
    if (sp.length >= 3) {
      const tot = sum(sp, 'amt'),
        wants = sum(
          sp.filter((e) => e.need === 'Want'),
          'amt'
        ),
        cats = {};
      sp.forEach((e) => {
        cats[e.cat] = (cats[e.cat] || 0) + (Number(e.amt) || 0);
      });
      const top = Object.keys(cats).sort((a, b) => cats[b] - cats[a])[0];
      if (tot > 0)
        out.push(
          Math.round((wants / tot) * 100) +
            '% of the ' +
            inr(tot) +
            ' you spent went on wants. The largest category was ' +
            top +
            ' at ' +
            inr(cats[top]) +
            '.'
        );
    }
    const wk = [],
      nw = [];
    days.forEach((d) => {
      const nx = ents(addDays(d, 1), 'sleep')[0];
      if (!nx) return;
      (ents(d, 'workout').length ? wk : nw).push(Number(nx.quality) || 0);
    });
    if (wk.length >= 2 && nw.length >= 2 && Math.abs(mean(wk) - mean(nw)) > 0.3)
      out.push(
        'The night after a workout your sleep quality averaged ' +
          mean(wk).toFixed(1) +
          '/5, against ' +
          mean(nw).toFixed(1) +
          '/5 after rest days.'
      );
    return out;
  }
  function renderDrawer() {
    const el = $('#drawer'),
      k = ui.open;
    if (!k || ui.view !== 'today' || !TRK[k]) {
      el.hidden = true;
      return;
    }
    const day = ui.day,
      isToday = day === today(),
      t = TRK[k],
      v = val(day, k),
      tg = target(k),
      p = pct(day, k),
      st = statusOf(day, k),
      over = k === 'spend' && v > tg,
      c = cfg(),
      tm = c.timer,
      L = ents(day, k),
      running = st.s === 'live';
    const w = k === 'spend' ? (tg ? Math.min(100, (v / tg) * 100) : 0) : p * 100;
    let h =
      '<div class="dh">' +
      ico(k) +
      '<h2>' +
      esc(areaName(k)) +
      '</h2><button class="btn quiet" data-act="drawer-close" aria-label="Close details">Close</button></div>';
    h +=
      '<div><div class="dbig"><b>' +
      (running ? '<span data-timer></span>' : fmtVal(k, v)) +
      '</b><span class="of">of ' +
      fmtTarget(k, tg) +
      (isToday ? ' today' : '') +
      '</span></div><div class="bar" style="margin:8px 0"><i data-bar="d:' +
      k +
      '" class="' +
      (over ? 'over' : k !== 'spend' && p >= 1 ? 'done' : '') +
      '" style="width:' +
      w.toFixed(1) +
      '%"></i></div><span class="chip-s" data-s="' +
      st.s +
      '">' +
      st.l +
      '</span></div>';
    h +=
      '<div class="dacts"><button class="btn pri" data-act="log" data-k="' +
      k +
      '">' +
      t.verb +
      '</button>' +
      (t.timed && isToday
        ? running
          ? '<button class="btn" data-act="timer-stop">Stop and log</button>'
          : '<button class="btn" data-act="timer" data-k="' +
            k +
            '"' +
            (tm.k && tm.start ? ' disabled title="Stop the running timer first"' : '') +
            '>Start timer</button>'
        : '') +
      '</div>';
    if (k === 'eat') {
      const water = (S.days[day] && S.days[day].water) || 0;
      h +=
        '<div class="dsec"><h3>Nutrition</h3><dl class="kv"><dt>Protein</dt><dd>' +
        Math.round(sum(L, 'protein')) +
        ' of ' +
        c.protein +
        ' g</dd><dt>Calories</dt><dd>' +
        Math.round(sum(L, 'kcal')) +
        ' of ' +
        c.kcal +
        ' kcal</dd><dt>Water</dt><dd>' +
        water +
        ' of ' +
        c.water +
        ' glasses <button class="btn" data-act="water" data-d="-1" aria-label="Remove a glass" style="min-height:24px;padding:0 8px">&minus;</button> <button class="btn" data-act="water" data-d="1" aria-label="Add a glass" style="min-height:24px;padding:0 8px">+</button></dd></dl></div>';
    }
    if (k === 'spend') {
      const ms = monthSpend(day),
        mb = c.monthBudget,
        wants = sum(
          L.filter((e) => e.need === 'Want'),
          'amt'
        );
      h +=
        '<div class="dsec"><h3>' +
        MONL[parseD(day).getMonth()] +
        '</h3><dl class="kv"><dt>Spent</dt><dd>' +
        inr(ms) +
        ' of ' +
        inr(mb) +
        '</dd><dt>Left</dt><dd>' +
        (mb - ms >= 0 ? inr(mb - ms) : inr(ms - mb) + ' over') +
        '</dd><dt>Wants today</dt><dd>' +
        inr(wants) +
        '</dd></dl><div class="bar" style="margin-top:8px"><i class="' +
        (ms > mb ? 'over' : '') +
        '" style="width:' +
        (mb ? Math.min(100, (ms / mb) * 100) : 0).toFixed(1) +
        '%"></i></div></div>';
    }
    /* 7-day chart */
    const days = last7(day),
      vals = days.map((d) => val(d, k)),
      mx = Math.max(tg, Math.max.apply(null, vals)) * 1.12 || 1,
      X = 28,
      Wd = 300,
      Hh = 92,
      bw = (Wd - X) / 7;
    let ch =
      '<svg class="chart" viewBox="0 0 ' +
      Wd +
      ' 122" role="img" aria-label="' +
      esc(areaName(k)) +
      ' over the last 7 days">';
    vals.forEach((x, i) => {
      const bh = (x / mx) * Hh,
        d = days[i];
      ch +=
        '<rect class="b' +
        (k === 'spend' ? (x > tg ? ' over' : '') : x >= tg && tg ? ' met' : '') +
        '" x="' +
        (X + i * bw + 5).toFixed(1) +
        '" y="' +
        (8 + Hh - bh).toFixed(1) +
        '" width="' +
        (bw - 10).toFixed(1) +
        '" height="' +
        Math.max(x > 0 ? 2 : 0, bh).toFixed(1) +
        '" rx="3"><title>' +
        esc(shortDate(d) + ': ' + fmtVal(k, x)) +
        '</title></rect><text x="' +
        (X + i * bw + bw / 2).toFixed(1) +
        '" y="116" text-anchor="middle">' +
        DOW[parseD(d).getDay()] +
        '</text>';
    });
    if (tg) {
      const y = (8 + Hh - (tg / mx) * Hh).toFixed(1);
      ch +=
        '<line class="tl" x1="' +
        X +
        '" x2="' +
        Wd +
        '" y1="' +
        y +
        '" y2="' +
        y +
        '"/><text x="0" y="' +
        (Number(y) + 3.5) +
        '">' +
        esc(fmtCell(k, tg)) +
        '</text>';
    }
    ch +=
      '<line x1="' +
      X +
      '" x2="' +
      Wd +
      '" y1="' +
      (8 + Hh) +
      '" y2="' +
      (8 + Hh) +
      '" stroke="var(--line)"/></svg>';
    const lg = days.filter((d) => ents(d).length);
    h +=
      '<div class="dsec"><h3>Last 7 days</h3><div class="plate">' +
      ch +
      '</div><p class="figcap" style="margin-top:6px"><span class="caps">Fig. 03</span><i></i><span>Daily totals, dashed line at target</span></p><p class="note">' +
      (lg.length
        ? 'Average ' +
          fmtVal(
            k,
            k === 'eat'
              ? Math.round(mean(lg.map((d) => val(d, k))) * 10) / 10
              : mean(lg.map((d) => val(d, k)))
          ) +
          ' a day over ' +
          lg.length +
          ' logged ' +
          (lg.length === 1 ? 'day' : 'days') +
          '.'
        : 'No days logged yet.') +
      '</p></div>';
    h +=
      '<div class="dsec"><h3>' +
      (isToday ? 'Entries today' : 'Entries on ' + shortDate(day)) +
      '</h3>' +
      (L.length
        ? L.map(
            (e) =>
              '<div class="erow"><time>' +
              esc(e.at || '') +
              '</time><div>' +
              entryLine(e) +
              '</div><span class="x"><button class="btn quiet" data-act="entry-edit" data-id="' +
              esc(e.id) +
              '">Edit</button><button class="btn quiet danger" data-act="entry-del" data-id="' +
              esc(e.id) +
              '">' +
              (ui.armed === e.id ? 'Confirm' : 'Delete') +
              '</button></span></div>'
          ).join('')
        : '<p class="of">None yet.</p>') +
      '</div>';
    el.innerHTML = h;
    el.hidden = false;
    tickTimer();
  }

  /* ---------- wrapped: what a week, month or year added up to ---------- */
  function isoWeek(d) {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())),
      dn = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - dn);
    return Math.ceil(((t - new Date(Date.UTC(t.getUTCFullYear(), 0, 1))) / 864e5 + 1) / 7);
  }
  function period(kind, off) {
    const d = new Date();
    if (kind === 'week') {
      const mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7) + off * 7),
        end = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
      return {
        kind: kind,
        id: dstr(mon),
        start: dstr(mon),
        end: dstr(end),
        short: 'Week ' + isoWeek(mon),
        label: 'Week ' + isoWeek(mon) + ', ' + shortDate(dstr(mon)) + ' to ' + shortDate(dstr(end)),
      };
    }
    if (kind === 'month') {
      const a = new Date(d.getFullYear(), d.getMonth() + off, 1),
        b = new Date(a.getFullYear(), a.getMonth() + 1, 0);
      return {
        kind: kind,
        id: a.getFullYear() + '-' + pad(a.getMonth() + 1),
        start: dstr(a),
        end: dstr(b),
        short: MONL[a.getMonth()],
        label: MONL[a.getMonth()] + ' ' + a.getFullYear(),
      };
    }
    const y = d.getFullYear() + off;
    return {
      kind: kind,
      id: String(y),
      start: y + '-01-01',
      end: y + '-12-31',
      short: String(y),
      label: String(y),
    };
  }
  function wrapStats(r) {
    const endEff = r.end > today() ? today() : r.end,
      days = [];
    for (let d = r.start; d <= endEff; d = addDays(d, 1)) days.push(d);
    const logged = days.filter((d) => ents(d).length),
      n = logged.length;
    const A = TR.map((t) => {
      const k = t.k,
        tg = target(k),
        tot = logged.reduce((a, d) => a + val(d, k), 0),
        goal = tg * n;
      return {
        k: k,
        tot: tot,
        avg: n ? tot / n : 0,
        goal: goal,
        tg: tg,
        ratio: goal ? tot / goal : 0,
        met: logged.filter((d) => (k === 'spend' ? val(d, k) <= tg : pct(d, k) >= 1)).length,
      };
    });
    let best = null,
      worst = null,
      entries = 0;
    const sp = [];
    logged.forEach((d) => {
      const m = metCount(d),
        L = ents(d);
      if (!best || m > best.m) best = { d: d, m: m };
      if (!worst || m < worst.m) worst = { d: d, m: m };
      entries += L.length;
      L.forEach((e) => {
        if (e.k === 'spend') sp.push(e);
      });
    });
    const cats = {};
    sp.forEach((e) => {
      cats[e.cat] = (cats[e.cat] || 0) + (Number(e.amt) || 0);
    });
    const topCat = Object.keys(cats).sort((a, b) => cats[b] - cats[a])[0];
    return {
      days: days.length,
      n: n,
      A: A,
      score: n ? mean(logged.map((d) => mean(TR.map((t) => pct(d, t.k))))) : 0,
      best: best,
      worst: worst,
      entries: entries,
      spTot: sum(sp, 'amt'),
      wants: sum(
        sp.filter((e) => e.need === 'Want'),
        'amt'
      ),
      topCat: topCat,
      topCatAmt: topCat ? cats[topCat] : 0,
    };
  }
  const r1 = (x) => Math.round(x * 10) / 10,
    meals = (v) => r1(v) + (r1(v) === 1 ? ' meal' : ' meals');
  const fmtTot = (k, a) =>
    k === 'sleep'
      ? r1(a.avg) + ' h a night'
      : k === 'eat'
        ? meals(a.avg) + ' a day'
        : k === 'spend'
          ? inr(a.tot)
          : fmtMin(a.tot);
  const fmtAvg = (k, v) =>
    k === 'sleep' ? r1(v) + ' h' : k === 'eat' ? meals(v) : k === 'spend' ? inr(v) : fmtMin(v);
  let wrapN = 0,
    wrapI = 0;
  function openWrap(kind, off) {
    const r = period(kind, off),
      st = wrapStats(r),
      prev = wrapStats(period(kind, off - 1)),
      done = r.end < today(),
      nm = (k) => esc(areaName(k)),
      pc = (x) => Math.round(x * 100) + '%';
    if (done && st.n && (cfg().wrapSeen || {})[kind] !== r.id) saveSettings({ wrapSeen: { [kind]: r.id } });
    const bar = (ratio, cls) =>
        '<div class="bar"><i class="' +
        cls +
        '" style="width:' +
        Math.min(100, ratio * 100).toFixed(0) +
        '%"></i></div>',
      SL = [];
    if (!st.n)
      SL.push(
        '<span class="caps dim">Wrapped</span><h2>' +
          esc(r.label) +
          '.</h2><p class="wlead">Nothing was logged in this ' +
          kind +
          '. A wrapped needs at least one logged day.</p><button class="btn pri" data-act="wrap-close">Close</button>'
      );
    else {
      const others = st.A.filter((a) => a.k !== 'spend'),
        byR = others.slice().sort((a, b) => b.ratio - a.ratio),
        top = byR.filter((a) => a.ratio >= 1),
        low = byR
          .slice()
          .reverse()
          .filter((a) => a.ratio < 0.8)
          .slice(0, 3),
        spend = st.A.find((a) => a.k === 'spend');
      const timed = st.A.filter((a) => TRK[a.k].timed),
        over = st.A.filter((a) => (TRK[a.k].timed || a.k === 'sleep') && a.ratio > 1.2),
        under = timed.filter((a) => a.ratio < 0.6),
        tt = timed.reduce((a, x) => a + x.tot, 0);
      const delta = prev.n ? Math.round((st.score - prev.score) * 100) : null;
      SL.push(
        '<span class="caps dim">' +
          (done ? 'Wrapped' : 'So far') +
          '</span><h2>' +
          esc(r.label) +
          '.</h2><div class="wbig">' +
          pc(st.score) +
          '</div><p class="wlead">of your daily targets reached, on average.' +
          (delta == null
            ? ''
            : ' That is ' +
              (delta > 0
                ? 'up ' + delta + ' points on'
                : delta < 0
                  ? 'down ' + -delta + ' points on'
                  : 'level with') +
              ' the ' +
              kind +
              ' before.') +
          '</p><p class="wnote">Logged on ' +
          st.n +
          ' of ' +
          st.days +
          ' days, ' +
          st.entries +
          ' entries.</p>'
      );
      SL.push(
        '<span class="caps dim">What you did</span><h2>The totals.</h2><div class="wgrid">' +
          st.A.map(
            (a) =>
              '<div class="wstat">' +
              ico(a.k) +
              '<div><span>' +
              nm(a.k) +
              '</span><b>' +
              fmtTot(a.k, a) +
              '</b><span class="wnote">' +
              (a.k === 'spend' ? 'Within budget' : 'Target met') +
              ' on ' +
              a.met +
              ' of ' +
              st.n +
              ' days</span></div></div>'
          ).join('') +
          '</div>'
      );
      SL.push(
        '<span class="caps dim">Where you excelled</span><h2>' +
          (top.length ? 'Past the target.' : 'Closest to the target.') +
          '</h2>' +
          (top.length ? top : byR.slice(0, 2))
            .slice(0, 4)
            .map(
              (a) =>
                '<div class="wrow"><div class="wrl"><b>' +
                nm(a.k) +
                '</b><span>' +
                pc(a.ratio) +
                ' of target, ' +
                fmtTot(a.k, a) +
                '</span></div>' +
                bar(a.ratio, 'done') +
                '</div>'
            )
            .join('') +
          (spend.goal
            ? '<p class="wnote">Spending stayed within budget on ' + spend.met + ' of ' + st.n + ' days.</p>'
            : '')
      );
      SL.push(
        '<span class="caps dim">Where you lacked</span><h2>' +
          (low.length ? 'What you could have had.' : 'Nothing fell far short.') +
          '</h2>' +
          (low.length
            ? low
                .map((a) => {
                  const per = a.k === 'sleep' || a.k === 'eat';
                  return (
                    '<div class="wrow"><div class="wrl"><b>' +
                    nm(a.k) +
                    '</b><span>' +
                    pc(a.ratio) +
                    ' of target. ' +
                    fmtAvg(a.k, (a.goal - a.tot) / (per ? st.n : 1)) +
                    (a.k === 'sleep' ? ' more a night' : a.k === 'eat' ? ' more a day' : ' more') +
                    ' would have covered it.</span></div>' +
                    bar(a.ratio, 'over') +
                    '</div>'
                  );
                })
                .join('')
            : '<p class="wlead">Every area reached at least 80% of its target.</p>') +
          (st.n < st.days
            ? '<p class="wnote">' + (st.days - st.n) + ' of ' + st.days + ' days have no log at all.</p>'
            : '')
      );
      SL.push(
        '<span class="caps dim">Where the time went</span><h2>' +
          fmtMin(tt) +
          ' logged.</h2>' +
          (tt
            ? '<div class="wstack">' +
              timed
                .filter((a) => a.tot > 0)
                .map(
                  (a, i) =>
                    '<i style="flex:' +
                    a.tot +
                    ';opacity:' +
                    (1 - i * 0.15) +
                    '" title="' +
                    nm(a.k) +
                    ': ' +
                    fmtMin(a.tot) +
                    '"></i>'
                )
                .join('') +
              '</div><div class="wlegend">' +
              timed
                .map((a) => '<span>' + nm(a.k) + ' ' + Math.round((a.tot / tt) * 100) + '%</span>')
                .join('') +
              '</div>'
            : '') +
          '<div class="wcols"><div><h3>Too much</h3>' +
          (over.length || spend.ratio > 1
            ? over
                .map(
                  (a) =>
                    '<p>' +
                    nm(a.k) +
                    ' ran ' +
                    Math.round((a.ratio - 1) * 100) +
                    '% over: ' +
                    fmtTot(a.k, a) +
                    ' against ' +
                    (a.k === 'sleep' ? a.tg + ' h a night' : fmtMin(a.goal)) +
                    '.</p>'
                )
                .join('') +
              (spend.ratio > 1
                ? '<p>Spending ran ' +
                  Math.round((spend.ratio - 1) * 100) +
                  '% over: ' +
                  inr(spend.tot) +
                  ' against ' +
                  inr(spend.goal) +
                  '.</p>'
                : '')
            : '<p>Nothing ran far past its target.</p>') +
          '</div><div><h3>Too little</h3>' +
          (under.length
            ? under
                .map((a) => '<p>' + nm(a.k) + ' got ' + fmtMin(a.tot) + ' of ' + fmtMin(a.goal) + '.</p>')
                .join('')
            : '<p>No area was starved of time.</p>') +
          '</div></div>'
      );
      SL.push(
        '<span class="caps dim">Days</span><h2>Best and hardest.</h2><div class="wcols"><div><h3>Best day</h3><p>' +
          esc(niceDate(st.best.d)) +
          ', ' +
          st.best.m +
          ' of 8 targets met.</p></div><div><h3>Hardest day</h3><p>' +
          esc(niceDate(st.worst.d)) +
          ', ' +
          st.worst.m +
          ' of 8 targets met.</p></div></div>' +
          (function () {
            const G = Object.values(S.goals)
              .filter((g) => g && !g.del && g.due >= r.start && (g.start || '') <= r.end)
              .slice(0, 5);
            return G.length
              ? '<div><span class="caps dim">Goals in play</span>' +
                  G.map((g) => {
                    const p = goalProg(g);
                    return (
                      '<div class="wrow"><div class="wrl"><b>' +
                      esc(g.title) +
                      '</b><span>' +
                      fmtG(p.cur, p.unit) +
                      ' of ' +
                      fmtG(p.tgt, p.unit) +
                      (p.done ? ', done' : p.over ? ', over the limit' : '') +
                      '</span></div>' +
                      bar(p.frac, p.over ? 'over' : p.done ? 'done' : '') +
                      '</div>'
                    );
                  }).join('') +
                  '</div>'
              : '';
          })() +
          (st.spTot
            ? '<p class="wlead">' +
              Math.round((st.wants / st.spTot) * 100) +
              '% of the ' +
              inr(st.spTot) +
              ' spent went on wants. ' +
              esc(st.topCat) +
              ' took the most at ' +
              inr(st.topCatAmt) +
              '.</p>'
            : '')
      );
      const aims = [];
      byR
        .slice()
        .reverse()
        .filter((a) => a.ratio < 1)
        .slice(0, 3)
        .forEach((a) => {
          const step = a.avg + (a.tg - a.avg) * 0.5,
            per = a.k === 'sleep' || a.k === 'eat';
          aims.push(
            '<b>' +
              nm(a.k) +
              '</b>: aim for ' +
              fmtAvg(a.k, per ? step : Math.ceil(step / 5) * 5) +
              ' a day. You averaged ' +
              fmtAvg(a.k, a.avg) +
              '.'
          );
        });
      if (spend.ratio > 1)
        aims.push(
          '<b>Spending</b>: aim for ' +
            inr(Math.max(spend.tg, spend.avg * 0.85)) +
            ' a day. You averaged ' +
            inr(spend.avg) +
            '.'
        );
      if (st.n < st.days)
        aims.push(
          '<b>Logging</b>: log every day. ' + (st.days - st.n) + ' of ' + st.days + ' went unrecorded.'
        );
      if (!aims.length) aims.push('Every target was met. Raise one in Settings and hold the rest.');
      SL.push(
        '<span class="caps dim">Aim for more</span><h2>Next ' +
          kind +
          '.</h2><ul class="waims">' +
          aims.map((x) => '<li>' + x + '</li>').join('') +
          '</ul><button class="btn pri" data-act="wrap-close" style="margin-top:6px">Done</button>'
      );
    }
    wrapN = SL.length;
    wrapI = 0;
    $('#wrap-track').innerHTML = SL.map(
      (h, i) =>
        '<section class="wslide" id="ws' +
        i +
        '" aria-label="Slide ' +
        (i + 1) +
        ' of ' +
        SL.length +
        '"><div class="wcard">' +
        h +
        '</div></section>'
    ).join('');
    $('#wrap-title').textContent = (done ? 'Wrapped' : 'So far') + ' \u2013 ' + r.short;
    $('#wrap').hidden = false;
    $('#wrap-track').scrollLeft = 0;
    wrapGo(0, true);
    renderWrapChip(true);
  }
  function wrapGo(i, quiet) {
    wrapI = Math.max(0, Math.min(wrapN - 1, i));
    $('#wrap-dots').textContent = wrapI + 1 + ' / ' + wrapN;
    if (!quiet) {
      const el = $('#ws' + wrapI);
      if (el)
        el.scrollIntoView({
          behavior: reduceM.matches ? 'auto' : 'smooth',
          inline: 'center',
          block: 'nearest',
        });
    }
  }
  $('#wrap-track').addEventListener(
    'scroll',
    () => {
      const t = $('#wrap-track'),
        i = Math.round(t.scrollLeft / Math.max(1, t.clientWidth));
      if (i !== wrapI) {
        wrapI = Math.max(0, Math.min(wrapN - 1, i));
        $('#wrap-dots').textContent = wrapI + 1 + ' / ' + wrapN;
      }
    },
    { passive: true }
  );
  function wrapPending() {
    const seen = cfg().wrapSeen || {};
    for (const kind of ['year', 'month', 'week']) {
      const r = period(kind, -1);
      if (seen[kind] !== r.id && wrapStats(r).n)
        return { kind: kind, off: -1, label: r.short + ' wrapped is ready', alert: true };
    }
    const d = new Date(),
      last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    if (d.getMonth() === 11 && d.getDate() === 31)
      return { kind: 'year', off: 0, label: 'The year wraps tonight', alert: false };
    if (d.getDate() === last)
      return { kind: 'month', off: 0, label: 'The month wraps tonight', alert: false };
    if (d.getDay() === 0) return { kind: 'week', off: 0, label: 'The week wraps tonight', alert: false };
    return null;
  }
  function renderWrapChip() {
    const w = wrapPending(),
      el = $('#wrapchip');
    el.hidden = !w;
    if (!w) return;
    el.classList.toggle('alert', w.alert);
    el.dataset.kind = w.kind;
    el.dataset.off = w.off;
    $('#wrapchip-l').textContent = w.label;
  }

  /* ---------- clock, timer, day rollover, appearance ---------- */
  function sceneName(t) {
    return t < 4.6
      ? 'Fireflies over the water'
      : t < 6.6
        ? 'First light on the lake'
        : t < 11
          ? 'Leaves on the wind'
          : t < 14.5
            ? 'High sun over the lake'
            : t < 17
              ? 'Leaves in long light'
              : t < 18.8
                ? 'Golden hour'
                : t < 20
                  ? 'Dusk settling'
                  : 'Fireflies over the water';
  }
  let lastMinute = -1;
  function tick() {
    const d = new Date(),
      h = d.getHours(),
      m = d.getMinutes();
    tickTimer();
    if (m !== lastMinute) {
      lastMinute = m;
      const hm = pad(h) + ':' + pad(m);
      $('#hero-time').textContent = hm;
      $('#sv-time').textContent = hm;
      const long = DOWL[d.getDay()] + ', ' + d.getDate() + ' ' + MONL[d.getMonth()];
      $('#sv-date').textContent = long;
      const t = ui.sceneHour == null ? h + m / 60 : ui.sceneHour;
      $('#hero-date').textContent =
        DOW[d.getDay()] +
        ' ' +
        d.getDate() +
        ' ' +
        MON[d.getMonth()] +
        ' \u2013 ' +
        sceneName(t) +
        (ui.sceneHour == null ? '' : ' (preview)');
      Footage.update(t);
      updateOmens();
      renderWrapChip(true);
      if (ui.follow && ui.day !== today()) {
        ui.day = today();
        render();
      }
    }
  }
  function tickTimer() {
    const tm = cfg().timer,
      note = $('#sv-note');
    if (!(tm.k && tm.start)) {
      if (note.textContent) note.textContent = '';
      return;
    }
    const s = Math.max(0, Math.floor((Date.now() - tm.start) / 1000)),
      txt = pad(Math.floor(s / 3600)) + ':' + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60);
    $$('[data-timer]').forEach((el) => {
      el.textContent = txt;
    });
    if (TRK[tm.k]) note.textContent = areaName(tm.k) + ' timer ' + txt;
  }
  function omensNow() {
    const d = new Date(),
      dayMs = 864e5,
      sod = new Date(d.getFullYear(), d.getMonth(), d.getDate()),
      inDay = (d - sod) / dayMs;
    let w = (((d.getDay() + 6) % 7) + inDay) / 7,
      dim = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(),
      m = (d.getDate() - 1 + inDay) / dim;
    const y0 = new Date(d.getFullYear(), 0, 1),
      y1 = new Date(d.getFullYear() + 1, 0, 1);
    let y = (d - y0) / (y1 - y0),
      n = d.getDate() - 1;
    if (ui.omenPreview != null) {
      w = m = y = ui.omenPreview;
      n = Math.round(ui.omenPreview * dim);
    }
    return {
      on: cfg().omens !== 'off',
      w: w,
      m: m,
      y: y,
      n: n,
      dim: dim,
      month: MONL[d.getMonth()],
      year: d.getFullYear(),
    };
  }
  function updateOmens(sceneNow) {
    const o = omensNow(),
      md = (sceneNow || cfg().scene) !== 'forest';
    Scene.setOmens({ on: o.on, w: o.w, m: o.m, y: o.y, n: o.n });
    const card = $('#w-omens');
    card.hidden = !o.on;
    if (!o.on) return;
    const wk = md
      ? o.w < 0.14
        ? 'Something has appeared at the cliff edge.'
        : o.w < 0.43
          ? 'It has started across the meadow.'
          : o.w < 0.62
            ? 'It is halfway across the meadow.'
            : o.w < 0.8
              ? 'It is standing in the tall grass.'
              : o.w < 0.93
                ? 'It is almost upon you.'
                : 'It has reached you.'
      : o.w < 0.14
        ? 'Something has appeared on the far shore.'
        : o.w < 0.43
          ? 'It has started across the lake.'
          : o.w < 0.62
            ? 'It is halfway across the lake.'
            : o.w < 0.8
              ? 'It is standing in the shallows.'
              : o.w < 0.93
                ? 'It is almost at your shore.'
                : 'It has reached your shore.';
    const r = 1 - o.m,
      mo =
        r >= 0.9
          ? 'The lake is still full.'
          : r >= 0.7
            ? 'Three quarters of the lake remain.'
            : r >= 0.58
              ? 'Two thirds of the lake remain.'
              : r >= 0.42
                ? 'Half the lake remains.'
                : r >= 0.29
                  ? 'A third of the lake remains.'
                  : r >= 0.17
                    ? 'A quarter of the lake remains.'
                    : r >= 0.05
                      ? 'One last pool remains.'
                      : 'The lake bed is dry.';
    const q = 1 - o.y,
      land = md ? 'meadow' : 'forest',
      yr =
        q >= 0.9
          ? 'The ' + land + ' is whole.'
          : q >= 0.7
            ? 'A quarter of the ' + land + ' is dead.'
            : q >= 0.45
              ? 'Half the ' + land + ' is dead.'
              : q >= 0.2
                ? 'Three quarters of the ' + land + ' is dead.'
                : q >= 0.012
                  ? md
                    ? 'The last flowers are going.'
                    : 'The last trees are going.'
                  : 'The ' + land + ' is dead.';
    const row = (lab, txt, tip) =>
      '<div class="grow" title="' +
      esc(tip) +
      '"><span class="caps dim">' +
      lab +
      '</span><span>' +
      txt +
      '</span></div>';
    $('#omens').innerHTML =
      row('This week', wk, Math.round(o.w * 100) + '% of the week is gone') +
      row(esc(o.month), mo, Math.round(o.m * 100) + '% of ' + o.month + ' is gone') +
      row(String(o.year), yr, Math.round(o.y * 100) + '% of ' + o.year + ' is gone');
  }
  let dayNow = 1;
  function applyLook() {
    const l = cfg().look,
      night = l === 'night' || (l === 'auto' && dayNow < 0.45);
    document.documentElement.dataset.look = night ? 'night' : 'day';
  }
  function applySettings() {
    const c = cfg();
    applyLook();
    Scene.setCalm(c.motion === 'calm');
    Scene.setScene(c.scene);
    const m = {};
    SLOTS.forEach((sl) => {
      const cl = clipOf(sl.k);
      if (cl) m[sl.k] = { url: cl.url, kind: cl.kind };
    });
    Footage.set(m);
    updateOmens();
    armIdle(true);
    applyWake();
  }
  let toastT = 0;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(() => el.classList.remove('on'), 2600);
  }
  function setView(v, fromHash) {
    v = { deck: 'today', log: 'activity', objectives: 'goals' }[v] || v;
    if (!VIEWS[v]) v = 'today';
    ui.view = v;
    $$('.view').forEach((el) => {
      el.hidden = el.id !== 'view-' + v;
    });
    $$('[data-act="nav"]').forEach((b) => {
      if (b.dataset.v === v && b.classList.contains('seg')) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    if (!fromHash) {
      try {
        history.replaceState(null, '', '#' + v);
      } catch (e) {
        location.hash = v;
      }
    }
    $('#content').scrollTop = 0;
    render();
  }
  function setWin(w) {
    ui.win = w;
    document.body.dataset.win = w;
    const l = $('#lakelabel');
    if (l) l.textContent = w === 'min' ? 'Show the ledger' : 'Show the lake';
  }

  /* ---------- screen saver ---------- */
  let idleT = 0,
    saverAt = 0,
    saverPos = null,
    lastArm = 0;
  const saverOn = () => document.body.classList.contains('saver-on');
  function armIdle(force) {
    const now = Date.now();
    if (!force && now - lastArm < 2000) return;
    lastArm = now;
    clearTimeout(idleT);
    const m = Number(cfg().saver) || 0;
    if (m > 0 && !saverOn())
      idleT = setTimeout(() => {
        if (ui.sheet) armIdle(true);
        else setSaver(true);
      }, m * 60000);
  }
  function setSaver(on) {
    document.body.classList.toggle('saver-on', on);
    saverAt = Date.now();
    saverPos = null;
    if (on) clearTimeout(idleT);
    else armIdle(true);
  }
  addEventListener(
    'pointermove',
    (e) => {
      if (!saverOn()) {
        armIdle();
        return;
      }
      if (Date.now() - saverAt < 700) return;
      if (!saverPos) {
        saverPos = [e.clientX, e.clientY];
        return;
      }
      if (Math.hypot(e.clientX - saverPos[0], e.clientY - saverPos[1]) > 16) setSaver(false);
    },
    { passive: true }
  );
  ['pointerdown', 'wheel', 'touchstart'].forEach((ev) =>
    addEventListener(
      ev,
      () => {
        if (saverOn()) {
          if (Date.now() - saverAt > 400) setSaver(false);
        } else armIdle();
      },
      { passive: true }
    )
  );

  /* ---------- sheets ---------- */
  function fieldHTML(f, v) {
    const id = 'f-' + f.n,
      lab = '<span class="lab" id="' + id + '-l">' + esc(f.l) + '</span>';
    if (f.t === 'chips' || f.t === 'multi')
      return (
        '<div class="fld">' +
        lab +
        '<div class="chips" role="group" aria-labelledby="' +
        id +
        '-l">' +
        f.o
          .map(
            (o) =>
              '<button type="button" class="chip" data-f="' +
              f.n +
              '" data-v="' +
              esc(o) +
              '"' +
              (f.t === 'multi' ? ' data-multi="1"' : '') +
              ' aria-pressed="' +
              (f.t === 'multi' ? (v || []).includes(o) : v === o) +
              '">' +
              esc(o) +
              '</button>'
          )
          .join('') +
        '</div></div>'
      );
    if (f.t === 'scale')
      return (
        '<div class="fld">' +
        lab +
        '<div class="chips" role="group" aria-labelledby="' +
        id +
        '-l">' +
        [1, 2, 3, 4, 5]
          .map(
            (o) =>
              '<button type="button" class="chip" data-f="' +
              f.n +
              '" data-v="' +
              o +
              '" data-num="1" aria-pressed="' +
              (Number(v) === o) +
              '">' +
              o +
              '</button>'
          )
          .join('') +
        '</div></div>'
      );
    if (f.t === 'num')
      return (
        '<label class="fld" for="' +
        id +
        '">' +
        lab +
        '<input id="' +
        id +
        '" data-f="' +
        f.n +
        '" type="number" inputmode="decimal" min="0" step="' +
        (f.step || 'any') +
        '" value="' +
        esc(v == null || v === 0 ? '' : v) +
        '">' +
        (f.q
          ? '<div class="chips">' +
            f.q
              .map(
                (q) =>
                  '<button type="button" class="chip q" data-q="' +
                  q +
                  '" data-f="' +
                  f.n +
                  '">' +
                  q +
                  '</button>'
              )
              .join('') +
            '</div>'
          : '') +
        '</label>'
      );
    if (f.t === 'select')
      return (
        '<label class="fld" for="' +
        id +
        '">' +
        lab +
        '<select id="' +
        id +
        '" data-f="' +
        f.n +
        '">' +
        f.o
          .map(
            (o) =>
              '<option value="' +
              esc(o[0]) +
              '"' +
              (o[0] === (v || '') ? ' selected' : '') +
              '>' +
              esc(o[1]) +
              '</option>'
          )
          .join('') +
        '</select></label>'
      );
    return (
      '<label class="fld" for="' +
      id +
      '">' +
      lab +
      '<input id="' +
      id +
      '" data-f="' +
      f.n +
      '" type="' +
      (f.t === 'time' ? 'time' : f.t === 'date' ? 'date' : 'text') +
      '" value="' +
      esc(v || '') +
      '"' +
      (f.t === 'text' ? ' maxlength="' + (f.max || 120) + '" autocomplete="off" spellcheck="false"' : '') +
      '></label>'
    );
  }
  function openEntry(k, preset, id, day) {
    day = day || ui.day;
    let draft = {};
    if (id && S.days[day] && S.days[day].entries && S.days[day].entries[id])
      draft = clone(S.days[day].entries[id]);
    else {
      FORMS[k].forEach((f) => {
        if (f.d !== undefined) draft[f.n] = f.d;
      });
      draft.at = day === today() ? nowHM() : '12:00';
      if (k === 'sleep') {
        let prev = null;
        Object.keys(S.days)
          .sort()
          .forEach((d) => {
            const e = ents(d, 'sleep')[0];
            if (e) prev = e;
          });
        if (prev) {
          draft.bed = prev.bed;
          draft.wake = prev.wake;
        }
        draft.at = draft.wake;
      }
    }
    ui.sheet = { type: 'entry', k: k, id: id || null, day: day, draft: Object.assign(draft, preset || {}) };
    drawSheet();
  }
  function openGoal(h, preset, id) {
    let d;
    if (id && S.goals[id]) d = clone(S.goals[id]);
    else
      d = Object.assign(
        {
          h: h,
          title: '',
          link: '',
          target: '',
          unit: h === 'trip' ? '\u20B9' : '',
          progress: 0,
          note: '',
          due: defaultDue(h),
          start: defaultStart(h),
        },
        preset || {}
      );
    ui.sheet = { type: 'goal', id: id || null, draft: d };
    drawSheet();
  }
  const SAVER_OPT = { 0: 'Off', 1: '1 minute', 3: '3 minutes', 10: '10 minutes' };
  const TOD = { Live: null, Morning: 8, Noon: 12.5, Dusk: 18.5, Night: 22 };
  const todName = () => Object.keys(TOD).find((k) => TOD[k] === ui.sceneHour) || '';
  function setTod(h) {
    ui.sceneHour = h;
    Scene.setHour(h);
    const o = $('#scene-out'),
      r = $('#f-scene');
    if (o) o.textContent = h == null ? 'live' : pad(Math.floor(h)) + ':' + pad(Math.round((h % 1) * 60));
    if (r && h != null) r.value = h;
    $$('.chip[data-f="tod"]').forEach((c) => c.setAttribute('aria-pressed', c.dataset.v === todName()));
    lastMinute = -1;
    tick();
  }
  function openSettings() {
    const c = cfg(),
      d = {
        skillName: c.skillName,
        protein: c.protein,
        kcal: c.kcal,
        water: c.water,
        monthBudget: c.monthBudget,
        look: { auto: 'Auto', day: 'Day', night: 'Night' }[c.look] || 'Auto',
        motion: c.motion === 'calm' ? 'Calm' : 'Full',
        omens: c.omens === 'off' ? 'Off' : 'On',
        scene: c.scene === 'forest' ? 'Forest lake' : 'Meadow above the sea',
        saver: SAVER_OPT[c.saver] || '3 minutes',
        currency: c.currency,
        awake: c.awake === 'on' ? 'On' : 'Off',
      };
    TR.forEach((t) => {
      d['t_' + t.k] = c.targets[t.k];
    });
    ui.sheet = { type: 'settings', draft: d };
    drawSheet();
  }
  function drawSheet() {
    const sh = ui.sheet,
      el = $('#sheet');
    if (!sh) {
      $('#sheetwrap').hidden = true;
      return;
    }
    let h = '';
    const d = sh.draft;
    if (sh.type === 'sync') {
      el.innerHTML = syncSheetHTML();
      $('#sheetwrap').hidden = false;
      drawQR();
      return;
    }
    if (sh.type === 'pick') {
      h =
        '<h2 id="sheet-h">New entry</h2><p class="hint">Choose what to log for ' +
        esc(ui.day === today() ? 'today' : niceDate(ui.day)) +
        '.</p><div class="pick">' +
        TR.map(
          (t) =>
            '<button type="button" data-act="log" data-k="' +
            t.k +
            '">' +
            ico(t.k) +
            esc(areaName(t.k)) +
            '</button>'
        ).join('') +
        '</div><div class="sheet-foot"><button type="button" class="btn" data-act="sheet-close">Cancel</button></div>';
      el.innerHTML = h;
      $('#sheetwrap').hidden = false;
      return;
    }
    if (sh.type === 'entry') {
      const t = TRK[sh.k];
      h =
        '<h2 id="sheet-h">' +
        (sh.id ? 'Edit entry' : esc(t.verb)) +
        '</h2><p class="hint">' +
        esc(sh.day === today() ? 'Today' : niceDate(sh.day)) +
        '. Fill in what you know and skip the rest.</p>';
      h += FORMS[sh.k].map((f) => fieldHTML(f, d[f.n])).join('');
      if (sh.k === 'sleep') h += '<p class="hint" id="sleep-out"></p>';
      else h += fieldHTML({ n: 'at', t: 'time', l: 'Time' }, d.at);
    } else if (sh.type === 'goal') {
      const trip = d.h === 'trip',
        manual = !d.link;
      h =
        '<h2 id="sheet-h">' +
        (sh.id ? 'Edit goal' : 'New goal') +
        '</h2><p class="hint">Pick how far out it is, set a target, and choose whether your log fills it in.</p>';
      h += fieldHTML({ n: 'h', t: 'chips', l: 'How far out', o: HZ.map((z) => z.tag) }, HZK[d.h].tag);
      h += fieldHTML({ n: 'title', t: 'text', l: trip ? 'Destination or trip name' : 'Goal' }, d.title);
      h +=
        '<div class="frow">' +
        fieldHTML({ n: 'due', t: 'date', l: trip ? 'Leaving on' : 'Due' }, d.due) +
        (trip ? '' : fieldHTML({ n: 'start', t: 'date', l: 'Counts from' }, d.start)) +
        '</div>';
      if (!trip)
        h += fieldHTML(
          { n: 'link', t: 'select', l: 'Track by', o: Object.keys(LINKS).map((k) => [k, LINKS[k].l]) },
          d.link
        );
      h +=
        '<div class="frow">' +
        fieldHTML(
          {
            n: 'target',
            t: 'num',
            l: trip
              ? 'Trip fund target'
              : 'Target' + (manual || LINKS[d.link].unit === '\u20B9' ? '' : ' in ' + LINKS[d.link].unit),
          },
          d.target
        ) +
        (manual
          ? fieldHTML({ n: 'progress', t: 'num', l: trip ? 'Saved so far' : 'Progress so far' }, d.progress)
          : '') +
        (manual && !trip ? fieldHTML({ n: 'unit', t: 'text', l: 'Unit, such as books or km' }, d.unit) : '') +
        '</div>';
      h += fieldHTML({ n: 'note', t: 'text', l: 'Note' }, d.note);
    } else {
      h =
        '<h2 id="sheet-h">Settings</h2>' +
        deviceBlock() +
        '<p class="hint">Daily targets drive the table, the frond and the review.</p><div class="frow">';
      h += TR.map((t) =>
        fieldHTML(
          {
            n: 't_' + t.k,
            t: 'num',
            l:
              t.k === 'spend'
                ? 'Daily budget'
                : t.k === 'eat'
                  ? 'Meals a day'
                  : t.k === 'sleep'
                    ? 'Sleep in hours'
                    : t.name + ' in minutes',
          },
          d['t_' + t.k]
        )
      ).join('');
      h +=
        fieldHTML({ n: 'monthBudget', t: 'num', l: 'Monthly budget' }, d.monthBudget) +
        fieldHTML({ n: 'protein', t: 'num', l: 'Protein in grams a day' }, d.protein) +
        fieldHTML({ n: 'kcal', t: 'num', l: 'Calories a day' }, d.kcal) +
        fieldHTML({ n: 'water', t: 'num', l: 'Glasses of water a day' }, d.water) +
        '</div>';
      h += fieldHTML({ n: 'skillName', t: 'text', l: 'The extra skill you are learning' }, d.skillName);
      h += fieldHTML({ n: 'currency', t: 'text', max: 4, l: 'Currency symbol' }, d.currency);
      h +=
        fieldHTML(
          {
            n: 'look',
            t: 'chips',
            l: 'Appearance. Auto follows the time of day',
            o: ['Auto', 'Day', 'Night'],
          },
          d.look
        ) +
        fieldHTML(
          {
            n: 'saver',
            t: 'chips',
            l: 'Start the screen saver after',
            o: ['Off', '1 minute', '3 minutes', '10 minutes'],
          },
          d.saver
        ) +
        fieldHTML(
          { n: 'awake', t: 'chips', l: 'Keep the screen awake while this is open', o: ['Off', 'On'] },
          d.awake
        ) +
        fieldHTML({ n: 'motion', t: 'chips', l: 'Wallpaper motion', o: ['Full', 'Calm'] }, d.motion) +
        fieldHTML(
          {
            n: 'omens',
            t: 'chips',
            l: 'Time running out: the week sends something towards you, the month drains the lake, the year kills the land',
            o: ['On', 'Off'],
          },
          d.omens
        );
      h +=
        '<label class="fld" for="f-omen"><span class="lab">Preview how it looks as time runs out: <span id="omen-out">' +
        (ui.omenPreview == null ? 'live' : Math.round(ui.omenPreview * 100) + '% gone') +
        '</span></span><input id="f-omen" type="range" min="0" max="1" step="0.01" value="' +
        (ui.omenPreview == null ? omensNow().w : ui.omenPreview) +
        '"></label>';
      h +=
        '<div class="fld"><span class="lab">Real backdrops. Add your own video clips (MP4 or WebM) or photos (JPEG, PNG or WebP), up to 32 MB each. They get the same cursor ripples, mist and leaves. A time of day without one borrows the nearest and tints it.</span><div class="clips">' +
        SLOTS.map((sl) => {
          const c = clipOf(sl.k);
          return (
            '<div class="clip"><b>' +
            sl.l +
            '</b><span class="of" id="clip-n-' +
            sl.k +
            '">' +
            (c ? c.note : 'Drawn scene') +
            '</span><label class="btn">' +
            (c ? 'Replace' : 'Add clip or photo') +
            '<input type="file" accept="video/mp4,video/webm,image/jpeg,image/png,image/webp" data-clip="' +
            sl.k +
            '" class="sr"></label>' +
            (c
              ? '<button type="button" class="btn quiet danger" data-act="clip-del" data-k="' +
                sl.k +
                '">Remove</button>'
              : '') +
            '</div>'
          );
        }).join('') +
        '</div></div>';
      h += fieldHTML(
        { n: 'scene', t: 'chips', l: 'Scene', o: ['Meadow above the sea', 'Forest lake'] },
        d.scene
      );
      h += fieldHTML(
        {
          n: 'tod',
          t: 'chips',
          l: 'Time of day shown. Live follows your clock; the others stay until you switch back',
          o: Object.keys(TOD),
        },
        todName()
      );
      h +=
        '<label class="fld" for="f-scene"><span class="lab">Or pick an exact hour: <span id="scene-out">' +
        (ui.sceneHour == null
          ? 'live'
          : pad(Math.floor(ui.sceneHour)) + ':' + pad(Math.round((ui.sceneHour % 1) * 60))) +
        '</span></span><input id="f-scene" type="range" min="0" max="23.75" step="0.25" value="' +
        (ui.sceneHour == null ? new Date().getHours() : ui.sceneHour) +
        '"></label><button type="button" class="btn" data-act="scene-live">Back to live time</button>';
    }
    h +=
      '<p class="ferr" id="ferr" role="alert"></p><div class="sheet-foot">' +
      (sh.type === 'goal' && sh.id
        ? '<button type="button" class="btn danger" data-act="goal-del" style="margin-right:auto">' +
          (ui.armed === 'goal' ? 'Confirm delete' : 'Delete goal') +
          '</button>'
        : '') +
      '<button type="button" class="btn" data-act="sheet-close">Cancel</button><button type="submit" class="btn pri">' +
      (sh.type === 'entry'
        ? sh.id
          ? 'Save entry'
          : 'Log it'
        : sh.type === 'goal'
          ? 'Save goal'
          : 'Save settings') +
      '</button></div>';
    el.innerHTML = h;
    $('#sheetwrap').hidden = false;
    updateSleepOut();
  }
  function updateSleepOut() {
    const sh = ui.sheet,
      el = $('#sleep-out');
    if (!el || !sh) return;
    const hrs = sleepHrs(sh.draft.bed, sh.draft.wake);
    el.textContent = hrs ? 'That is ' + hrs + ' h of sleep, counted on the day you woke up.' : '';
  }
  function closeSheet() {
    if (ui.sheet && ui.sheet.type === 'settings') applySettings();
    ui.sheet = null;
    ui.armed = null;
    $('#sheetwrap').hidden = true;
  }
  function fail(msg) {
    $('#ferr').textContent = msg;
  }
  function saveSheet() {
    const sh = ui.sheet,
      d = sh.draft;
    if (sh.type === 'pick' || sh.type === 'sync') return;
    if (sh.type === 'entry') {
      const k = sh.k,
        e = { id: sh.id || uid(), k: k, at: d.at || nowHM() };
      FORMS[k].forEach((f) => {
        let v = d[f.n];
        if (f.t === 'num' || f.t === 'scale') v = Number(v) || 0;
        else if (f.t === 'multi') v = Array.isArray(v) ? v : [];
        else v = v == null ? '' : String(v).trim();
        e[f.n] = v;
      });
      if (k === 'sleep') {
        e.hrs = sleepHrs(e.bed, e.wake);
        e.at = e.wake;
        if (!e.hrs) return fail('Enter both a bedtime and a wake time.');
      } else if (k === 'spend') {
        if (!(e.amt > 0)) return fail('Enter the amount you spent.');
      } else if (k !== 'eat' && !(e.min > 0)) return fail('Enter how many minutes it took.');
      ui.sheet = null;
      $('#sheetwrap').hidden = true;
      if (!putEntry(sh.day, e)) toast(sh.id ? 'Entry saved' : 'Logged');
    } else if (sh.type === 'goal') {
      const g = {
        id: sh.id || uid(),
        h: d.h,
        title: String(d.title || '').trim(),
        due: d.due,
        start: d.start || defaultStart(d.h),
        link: d.h === 'trip' ? '' : d.link || '',
        target: Number(d.target) || 0,
        unit: d.h === 'trip' ? '\u20B9' : String(d.unit || '').trim(),
        progress: Number(d.progress) || 0,
        note: String(d.note || '').trim(),
      };
      if (!g.title) return fail('Give the goal a name.');
      if (!g.due) return fail('Pick a date.');
      if (g.link && !g.target) return fail('Set a target so your log has something to count towards.');
      ui.sheet = null;
      ui.armed = null;
      $('#sheetwrap').hidden = true;
      saveGoal(g);
      toast('Goal saved');
    } else {
      const targets = {};
      TR.forEach((t) => {
        targets[t.k] = Number(d['t_' + t.k]) || 0;
      });
      const sv = Object.keys(SAVER_OPT).find((k) => SAVER_OPT[k] === d.saver);
      ui.sheet = null;
      $('#sheetwrap').hidden = true;
      saveSettings({
        targets: targets,
        monthBudget: Number(d.monthBudget) || 0,
        protein: Number(d.protein) || 0,
        kcal: Number(d.kcal) || 0,
        water: Number(d.water) || 0,
        skillName: String(d.skillName || '').trim(),
        look: lower(d.look || 'Auto'),
        motion: lower(d.motion || 'Full'),
        omens: lower(d.omens || 'On'),
        scene: d.scene === 'Forest lake' ? 'forest' : 'meadow',
        saver: Number(sv == null ? 3 : sv),
        currency:
          String(d.currency || '')
            .trim()
            .slice(0, 4) || '\u20B9',
        awake: lower(d.awake || 'Off'),
      });
      toast('Settings saved');
    }
  }
  $('#sheet').addEventListener('submit', (e) => {
    e.preventDefault();
    saveSheet();
  });
  $('#sheet').addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset && t.dataset.clip && t.files && t.files[0]) addClip(t.dataset.clip, t.files[0]);
    if (t.dataset && t.dataset.backup && t.files && t.files[0]) restoreBackup(t.files[0]);
  });
  $('#sheet').addEventListener('input', (e) => {
    const t = e.target,
      sh = ui.sheet;
    if (!sh) return;
    if (t.id === 'f-omen') {
      ui.omenPreview = Number(t.value);
      $('#omen-out').textContent = Math.round(ui.omenPreview * 100) + '% gone';
      updateOmens();
      return;
    }
    if (t.id === 'f-scene') {
      setTod(Number(t.value));
      return;
    }
    if (t.dataset.f) {
      sh.draft[t.dataset.f] = t.value;
      if (sh.type === 'goal' && t.dataset.f === 'link') drawSheet();
      updateSleepOut();
    }
  });
  $('#sheet').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || !ui.sheet) return;
    const sh = ui.sheet,
      f = b.dataset.f;
    if (b.dataset.q) {
      const inp = $('#f-' + f);
      inp.value = b.dataset.q;
      sh.draft[f] = b.dataset.q;
      return;
    }
    if (b.classList.contains('chip') && f) {
      if (b.dataset.multi) {
        const cur = Array.isArray(sh.draft[f]) ? sh.draft[f].slice() : [];
        const i = cur.indexOf(b.dataset.v);
        if (i >= 0) cur.splice(i, 1);
        else cur.push(b.dataset.v);
        sh.draft[f] = cur;
        b.setAttribute('aria-pressed', i < 0);
      } else {
        const v = b.dataset.num ? Number(b.dataset.v) : b.dataset.v;
        if (sh.type === 'goal' && f === 'h') {
          const z = HZ.find((x) => x.tag === v),
            old = sh.draft.h;
          sh.draft.h = z.h;
          if (!sh.id && sh.draft.due === defaultDue(old)) {
            sh.draft.due = defaultDue(z.h);
            sh.draft.start = defaultStart(z.h);
          }
          if (z.h === 'trip') {
            sh.draft.link = '';
            sh.draft.unit = '\u20B9';
          }
          drawSheet();
          return;
        }
        sh.draft[f] = v;
        $$('.chip[data-f="' + f + '"]', $('#sheet')).forEach((c) => c.setAttribute('aria-pressed', c === b));
        if (sh.type === 'settings' && f === 'look') {
          const l = lower(v);
          document.documentElement.dataset.look =
            l === 'night' || (l === 'auto' && dayNow < 0.45) ? 'night' : 'day';
        }
        if (sh.type === 'settings' && f === 'tod') {
          setTod(TOD[v]);
          return;
        }
        if (sh.type === 'settings' && f === 'scene') {
          Scene.setScene(v === 'Forest lake' ? 'forest' : 'meadow');
          updateOmens(v === 'Forest lake' ? 'forest' : 'meadow');
        }
        if (sh.type === 'settings' && f === 'motion') Scene.setCalm(v === 'Calm');
        if (sh.type === 'settings' && f === 'omens') {
          Scene.setOmens({ on: v === 'On' });
          $('#w-omens').hidden = v !== 'On';
        }
      }
    }
  });
  $('#sheetwrap').addEventListener('mousedown', (e) => {
    if (e.target.id === 'sheetwrap') closeSheet();
  });
  addEventListener('keydown', (e) => {
    if (saverOn()) {
      setSaver(false);
      e.preventDefault();
      return;
    }
    armIdle();
    if (!$('#wrap').hidden) {
      if (e.key === 'Escape') {
        $('#wrap').hidden = true;
        renderWrapChip(true);
      } else if (e.key === 'ArrowRight') wrapGo(wrapI + 1);
      else if (e.key === 'ArrowLeft') wrapGo(wrapI - 1);
      return;
    }
    if (e.key === 'Escape') {
      if (ui.sheet) closeSheet();
      else if (ui.open) {
        ui.open = null;
        render();
      }
      return;
    }
    const tag = (e.target.tagName || '').toLowerCase();
    if (
      e.key.toLowerCase() === 'n' &&
      !ui.sheet &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey &&
      tag !== 'input' &&
      tag !== 'select' &&
      tag !== 'textarea'
    ) {
      e.preventDefault();
      ui.sheet = { type: 'pick', draft: {} };
      drawSheet();
    }
  });

  /* ---------- actions ---------- */
  function stopTimer() {
    const tm = cfg().timer;
    if (!(tm.k && tm.start)) return;
    const min = Math.max(1, Math.round((Date.now() - tm.start) / 60000)),
      k = tm.k;
    saveSettings({ timer: { k: '', start: 0 } });
    openEntry(k, { min: min }, null, today());
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const a = b.dataset.act;
    if (a !== 'entry-del' && a !== 'goal-del' && a !== 'sync-stop') ui.armed = null;
    if (a === 'nav') setView(b.dataset.v);
    else if (a === 'open') {
      const k = b.dataset.k;
      if (ui.view !== 'today') {
        ui.open = k;
        setView('today');
      } else {
        ui.open = ui.open === k && b.tagName === 'TR' ? null : k;
        render();
      }
    } else if (a === 'drawer-close') {
      ui.open = null;
      render();
    } else if (a === 'new') {
      ui.sheet = { type: 'pick', draft: {} };
      drawSheet();
    } else if (a === 'log') openEntry(b.dataset.k);
    else if (a === 'timer') {
      if (!cfg().timer.k) saveSettings({ timer: { k: b.dataset.k, start: Date.now() } });
    } else if (a === 'timer-stop') stopTimer();
    else if (a === 'water') {
      const cur = (S.days[ui.day] && S.days[ui.day].water) || 0;
      setWater(ui.day, Math.max(0, cur + Number(b.dataset.d)));
    } else if (a === 'day') {
      const n = addDays(ui.day, Number(b.dataset.d));
      if (n <= today()) {
        ui.day = n;
        ui.follow = n === today();
        render();
      }
    } else if (a === 'look') {
      const o = ['auto', 'day', 'night'],
        c = cfg().look;
      saveSettings({ look: o[(o.indexOf(c) + 1) % 3] });
    } else if (a === 'win') {
      setWin(ui.win === b.dataset.w && b.dataset.w !== 'normal' ? 'normal' : b.dataset.w);
    } else if (a === 'saver') setSaver(true);
    else if (a === 'fullscreen') {
      try {
        if (document.fullscreenElement) document.exitFullscreen();
        else {
          const p = document.documentElement.requestFullscreen();
          if (p && p.catch) p.catch(() => toast('Full screen is not available here'));
        }
      } catch (err) {
        toast('Full screen is not available here');
      }
    } else if (a === 'settings') openSettings();
    else if (a === 'sheet-close') closeSheet();
    else if (a === 'wrap-open') {
      if (b.dataset.kind) openWrap(b.dataset.kind, Number(b.dataset.off) || 0);
    } else if (a === 'wrap-close') {
      $('#wrap').hidden = true;
      renderWrapChip(true);
    } else if (a === 'wrap-prev') wrapGo(wrapI - 1);
    else if (a === 'wrap-next') wrapGo(wrapI + 1);
    else if (a === 'clip-del') delClip(b.dataset.k);
    else if (a.indexOf('sync-') === 0) syncAct(a);
    else if (a === 'backup-export') exportBackup();
    else if (a === 'install') {
      if (installEvt) installEvt.prompt();
    } else if (a === 'scene-live') {
      ui.omenPreview = null;
      const oo = $('#omen-out');
      if (oo) oo.textContent = 'live';
      setTod(null);
      updateOmens();
    } else if (a === 'entry-edit') {
      const en = ((S.days[ui.day] && S.days[ui.day].entries) || {})[b.dataset.id];
      if (en) openEntry(en.k, null, en.id, ui.day);
    } else if (a === 'entry-del') {
      if (ui.armed === b.dataset.id) {
        ui.armed = null;
        delEntry(ui.day, b.dataset.id);
        toast('Entry deleted');
      } else {
        ui.armed = b.dataset.id;
        render();
      }
    } else if (a === 'goal-add') openGoal(b.dataset.h);
    else if (a === 'goal-sugg') openGoal(b.dataset.h, clone(SUGG[b.dataset.h][Number(b.dataset.i)]));
    else if (a === 'goal-edit') openGoal(null, null, b.dataset.id);
    else if (a === 'goal-step') {
      const g = S.goals[b.dataset.id];
      if (g)
        saveGoal(
          Object.assign({}, g, {
            progress: Math.max(0, (Number(g.progress) || 0) + Number(b.dataset.d) * stepFor(g)),
          })
        );
    } else if (a === 'goal-del') {
      if (ui.armed === 'goal') {
        const id = ui.sheet && ui.sheet.id;
        ui.sheet = null;
        ui.armed = null;
        $('#sheetwrap').hidden = true;
        if (id) {
          delGoal(id);
          toast('Goal deleted');
        }
      } else {
        ui.armed = 'goal';
        b.textContent = 'Confirm delete';
      }
    }
  });
  addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse' || reduceM.matches) return;
      const w = $('#herocards').style;
      w.setProperty('--px', ((e.clientX / innerWidth - 0.5) * 7).toFixed(1) + 'px');
      w.setProperty('--py', ((e.clientY / innerHeight - 0.5) * 5).toFixed(1) + 'px');
    },
    { passive: true }
  );
  addEventListener('hashchange', () => {
    const code = takeLink();
    if (code) {
      ui.sheet = { type: 'sync', draft: {}, incoming: code, fromUrl: true };
      drawSheet();
    } else setView(location.hash.slice(1), true);
  });

  Scene.onDay((d) => {
    if (Math.abs(d - dayNow) > 0.02 || d === 0 || d === 1) {
      dayNow = d;
      if (!(ui.sheet && ui.sheet.type === 'settings')) applyLook();
    }
  });

  /* ---------- boot ---------- */
  function start(saved) {
    saved = saved || {};
    if (saved.day && saved.day <= today()) {
      ui.day = saved.day;
      ui.follow = saved.day === today();
    }
    if (saved.open && TRK[saved.open]) ui.open = saved.open;
    if (saved.win) setWin(saved.win);
    setView(saved.view || location.hash.slice(1) || 'today', true);
    applySettings();
    tick();
    setInterval(tick, 1000);
    if (saved.sheet) {
      ui.sheet = saved.sheet;
      drawSheet();
    }
    initStore();
  }
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol))
    navigator.serviceWorker.register('sw.js').catch(() => {});
  start({});
})();
