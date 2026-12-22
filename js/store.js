/*
 * Verdant Watch: storage and sync.
 *
 * Everything you log is written to this device first (IndexedDB), so the app
 * works with no connection at all. Sync is optional: when a device is linked
 * to a vault, changes are pushed to and pulled from a small Postgres database
 * through two functions (see supabase/schema.sql).
 *
 * The unit of storage is a record: { k, v, m, x }
 *   k  key          "e:2026-12-22:abc12"  one log entry on one day
 *                   "d:2026-12-22"        per-day extras (glasses of water)
 *                   "g:abc12"             one goal
 *                   "s:targets"           one settings value
 *   v  value        any JSON; a deleted entry or goal keeps a { del: true } marker
 *   m  modified     milliseconds; the newest write to a key wins on every device
 *   x  1 while the record still has to be sent to the vault
 */
(function () {
  'use strict';
  const VW = (window.VW = window.VW || {});

  const DB_NAME = 'verdant-watch';
  const PUSH_BATCH = 300; // records sent per request
  const POLL_MS = 30000; // how often an open, visible app checks for changes
  const RETRY_MS = [5000, 15000, 60000, 300000];

  let db = null; // IndexedDB handle; null when the browser blocks storage
  const recs = new Map(); // key -> record
  let link = null; // { url, key, vault, seq } once this device syncs
  let backend = null; // { url, key } of a database this device may use
  let clock = 0; // highest modification time seen so far
  let handlers = { onChange() {}, onStatus() {} };
  let busy = false,
    again = false,
    timer = 0,
    failures = 0,
    lastOk = 0,
    lastError = '';

  /* ---------- IndexedDB ---------- */
  function openDb() {
    return new Promise((resolve) => {
      let req;
      try {
        req = indexedDB.open(DB_NAME, 1);
      } catch (e) {
        return resolve(null);
      }
      req.onupgradeneeded = () => {
        const d = req.result;
        d.createObjectStore('rec', { keyPath: 'k' });
        d.createObjectStore('meta');
        d.createObjectStore('blob');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    });
  }
  /* Runs fn(objectStore) in one transaction and resolves with the request's result. */
  function tx(store, mode, fn) {
    return new Promise((resolve, reject) => {
      if (!db) return resolve(undefined);
      let t;
      try {
        t = db.transaction(store, mode);
      } catch (e) {
        return reject(e);
      }
      const req = fn(t.objectStore(store));
      t.oncomplete = () => resolve(req && req.result);
      t.onerror = t.onabort = () => reject(t.error || new Error('storage failed'));
    });
  }
  const putRecs = (list) =>
    tx('rec', 'readwrite', (s) => {
      list.forEach((r) => s.put(r));
    }).catch(() => {
      lastError = 'This browser could not save to disk.';
      report();
    });
  const setMeta = (name, value) =>
    tx('meta', 'readwrite', (s) => (value == null ? s.delete(name) : s.put(value, name))).catch(() => {});
  const getMeta = (name) => tx('meta', 'readonly', (s) => s.get(name)).catch(() => undefined);

  /* ---------- records ---------- */
  function nextM() {
    clock = Math.max(Date.now(), clock + 1);
    return clock;
  }
  function write(k, v, out) {
    const r = { k: k, v: v, m: nextM(), x: 1 };
    recs.set(k, r);
    out.push(r);
  }
  const isObj = (o) => o && typeof o === 'object' && !Array.isArray(o);

  /* The shape the interface reads: { days, goals, settings }. */
  function view() {
    const days = {},
      goals = {},
      settings = {};
    const dayOf = (day) => days[day] || (days[day] = { day: day, entries: {} });
    recs.forEach((r) => {
      const k = r.k,
        kind = k[0],
        rest = k.slice(2);
      if (kind === 'e') {
        const cut = rest.indexOf(':');
        if (cut > 0 && r.v) dayOf(rest.slice(0, cut)).entries[rest.slice(cut + 1)] = r.v;
      } else if (kind === 'd') {
        if (r.v && typeof r.v.water === 'number') dayOf(rest).water = r.v.water;
      } else if (kind === 'g') {
        if (r.v && !r.v.del) goals[rest] = r.v;
      } else if (kind === 's') {
        settings[rest] = r.v;
      }
    });
    return { days: days, goals: goals, settings: settings };
  }

  /*
   * Applies one change from the interface:
   *   { t: 'day', day, patch: { entries: { id: entry } } }   add, edit or delete entries
   *   { t: 'day', day, patch: { water: n } }
   *   { t: 'settings', patch: { name: value } }              objects merge one level deep
   *   { t: 'goal', goal }   { t: 'goaldel', id }
   */
  function apply(op) {
    const out = [];
    if (op.t === 'day') {
      const p = op.patch || {};
      Object.keys(p.entries || {}).forEach((id) => write('e:' + op.day + ':' + id, p.entries[id], out));
      if (typeof p.water === 'number') write('d:' + op.day, { water: p.water }, out);
    } else if (op.t === 'settings') {
      Object.keys(op.patch || {}).forEach((name) => {
        const old = recs.get('s:' + name),
          val = op.patch[name];
        write('s:' + name, isObj(val) && old && isObj(old.v) ? Object.assign({}, old.v, val) : val, out);
      });
    } else if (op.t === 'goal') {
      write('g:' + op.goal.id, op.goal, out);
    } else if (op.t === 'goaldel') {
      write('g:' + op.id, { id: op.id, del: true }, out);
    }
    if (!out.length) return;
    putRecs(out);
    report();
    kick(1200);
  }

  /* ---------- status ---------- */
  const waiting = () => {
    let n = 0;
    recs.forEach((r) => {
      if (r.x) n++;
    });
    return n;
  };
  function status() {
    const n = link ? waiting() : 0;
    let s = 'local';
    if (!db) s = 'mem';
    else if (link)
      s = navigator.onLine === false ? 'offline' : failures ? 'error' : busy || n ? 'pending' : 'sync';
    return {
      s: s,
      on: !!link,
      hasBackend: !!backend,
      backendUrl: backend ? backend.url : '',
      waiting: n,
      last: lastOk,
      error: lastError,
    };
  }
  function report() {
    try {
      handlers.onStatus(status());
    } catch (e) {}
  }

  /* ---------- sync ---------- */
  async function rpc(cfg, fn, body) {
    const ctl = new AbortController(),
      t = setTimeout(() => ctl.abort(), 20000);
    try {
      const res = await fetch(cfg.url.replace(/\/+$/, '') + '/rest/v1/rpc/' + fn, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: cfg.key },
        body: JSON.stringify(body),
        signal: ctl.signal,
      });
      const text = await res.text();
      let json = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch (e) {}
      if (!res.ok) {
        const msg = (json && (json.message || json.error)) || 'HTTP ' + res.status;
        const err = new Error(msg);
        err.code = (/VW_[A-Z_]+/.exec(msg) || [''])[0] || (res.status === 404 ? 'VW_NO_SCHEMA' : '');
        throw err;
      }
      return json;
    } finally {
      clearTimeout(t);
    }
  }
  const EXPLAIN = {
    VW_NO_VAULT: 'That pairing code does not match a tracker in this database.',
    VW_FULL: 'This database has reached its limit of trackers.',
    VW_VAULT_FULL: 'This tracker has reached the size limit of its database.',
    VW_BAD_KEY: 'That pairing code is not valid.',
    VW_NO_SCHEMA: 'This database has not been set up for Verdant Watch yet. Run supabase/schema.sql in it.',
  };
  const explain = (e) =>
    EXPLAIN[e && e.code] ||
    (navigator.onLine === false ? 'You are offline.' : 'The database could not be reached.');

  /* One round trip: send what changed here, receive what changed elsewhere. */
  async function round() {
    const dirty = [];
    recs.forEach((r) => {
      if (r.x && dirty.length < PUSH_BATCH) dirty.push(r);
    });
    const res = await rpc(link, 'vw_sync', {
      p_key: link.vault,
      p_since: link.seq || 0,
      p_changes: dirty.map((r) => ({ k: r.k, v: r.v, m: r.m })),
    });
    const touched = [];
    dirty.forEach((sent) => {
      const cur = recs.get(sent.k);
      if (cur && cur.m === sent.m) {
        cur.x = 0;
        touched.push(cur);
      }
    });
    let changed = false;
    ((res && res.rows) || []).forEach((row) => {
      const cur = recs.get(row.k);
      if (row.m > clock) clock = row.m;
      if (cur && cur.m >= row.m) return; // this device already has that write, or a newer one
      const r = { k: row.k, v: row.v, m: row.m, x: 0 };
      recs.set(row.k, r);
      touched.push(r);
      changed = true;
    });
    if (touched.length) await putRecs(touched);
    if (res && typeof res.seq === 'number') link.seq = res.seq;
    await setMeta('link', link);
    if (changed) {
      try {
        handlers.onChange(view());
      } catch (e) {}
    }
    return !!(res && res.more) || waiting() > 0;
  }
  async function syncNow() {
    if (!link) return;
    if (busy) {
      again = true;
      return;
    }
    busy = true;
    clearTimeout(timer);
    report();
    try {
      let more = true,
        guard = 0;
      while (more && link && guard++ < 200) more = await round();
      failures = 0;
      lastError = '';
      lastOk = Date.now();
    } catch (e) {
      failures++;
      lastError = explain(e);
      if (e && e.code === 'VW_NO_VAULT')
        failures = 99; // do not keep retrying a dead link
      else timer = setTimeout(syncNow, RETRY_MS[Math.min(failures, RETRY_MS.length) - 1]);
    } finally {
      busy = false;
      report();
      if (again) {
        again = false;
        kick(300);
      }
    }
  }
  function kick(delay) {
    if (!link) return;
    clearTimeout(timer);
    timer = setTimeout(syncNow, delay || 0);
  }
  function markAllDirty() {
    const all = [];
    recs.forEach((r) => {
      r.x = 1;
      all.push(r);
    });
    return putRecs(all);
  }

  /* ---------- pairing codes ---------- */
  const b64u = {
    enc: (obj) =>
      btoa(unescape(encodeURIComponent(JSON.stringify(obj))))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, ''),
    dec: (s) => {
      s = String(s).replace(/-/g, '+').replace(/_/g, '/');
      while (s.length % 4) s += '=';
      return JSON.parse(decodeURIComponent(escape(atob(s))));
    },
  };
  function newVaultKey() {
    const bytes = crypto.getRandomValues(new Uint8Array(20)),
      abc = '0123456789abcdefghjkmnpqrstvwxyz';
    let bits = 0,
      acc = 0,
      out = '';
    bytes.forEach((b) => {
      acc = (acc << 8) | b;
      bits += 8;
      while (bits >= 5) {
        out += abc[(acc >> (bits - 5)) & 31];
        bits -= 5;
      }
    });
    return out; // 32 characters, 160 bits
  }
  const cleanUrl = (u) =>
    String(u || '')
      .trim()
      .replace(/\/+$/, '');
  /* https everywhere, or plain http for a database running on this machine (local development) */
  const okBackend = (b) =>
    b &&
    /^(https:\/\/[a-z0-9.-]+(:\d+)?|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/i.test(cleanUrl(b.u)) &&
    String(b.k || '').trim().length > 20;
  /*
   * Reads a setup link (database only) or a pairing link (database and vault).
   * Accepts the whole link or just the code after "#setup=" or "#pair=".
   */
  function readCode(text) {
    const m = /(?:#|^)(setup|pair)=([A-Za-z0-9_-]+)/.exec(String(text || '').trim());
    let kind = m ? m[1] : '',
      obj = null;
    try {
      obj = b64u.dec(m ? m[2] : String(text || '').trim());
    } catch (e) {
      return null;
    }
    if (!okBackend(obj)) return null;
    if (!kind) kind = obj.v ? 'pair' : 'setup';
    if (kind === 'pair' && !(typeof obj.v === 'string' && obj.v.length >= 24)) return null;
    return {
      kind: kind,
      url: cleanUrl(obj.u),
      key: String(obj.k).trim(),
      vault: kind === 'pair' ? obj.v : '',
    };
  }

  async function connect(cfg, create) {
    if (create) await rpc(cfg, 'vw_create', { p_key: cfg.vault });
    else await rpc(cfg, 'vw_sync', { p_key: cfg.vault, p_since: 0, p_changes: [] }); // proves the vault exists
    backend = { url: cfg.url, key: cfg.key };
    link = { url: cfg.url, key: cfg.key, vault: cfg.vault, seq: 0 };
    failures = 0;
    lastError = '';
    await setMeta('backend', backend);
    await setMeta('link', link);
    await markAllDirty(); // what is already on this device joins the vault; the newest write to each key wins
    report();
    await syncNow();
  }

  const sync = {
    readCode: readCode,
    /* Remember which database this device may use, without syncing yet. */
    async setBackend(url, key) {
      const b = { u: url, k: key };
      if (!okBackend(b)) throw new Error('Enter the project URL (https://...) and its publishable key.');
      backend = { url: cleanUrl(url), key: String(key).trim() };
      await setMeta('backend', backend);
      report();
    },
    /* Start a new vault from this device. */
    async start() {
      if (!backend) throw new Error('Connect a database first.');
      try {
        await connect({ url: backend.url, key: backend.key, vault: newVaultKey() }, true);
      } catch (e) {
        throw new Error(explain(e));
      }
    },
    /* Link this device to the vault in a pairing code. */
    async join(code) {
      const c = typeof code === 'string' ? readCode(code) : code;
      if (!c || c.kind !== 'pair') throw new Error('That is not a pairing link.');
      try {
        await connect(c, false);
      } catch (e) {
        throw new Error(explain(e));
      }
    },
    /* A link that pairs another device. Anyone holding it can read and change the tracker. */
    pairingCode() {
      return link ? b64u.enc({ u: link.url, k: link.key, v: link.vault }) : '';
    },
    setupCode() {
      return backend ? b64u.enc({ u: backend.url, k: backend.key }) : '';
    },
    /* Stop syncing on this device. What is stored here stays. */
    async stop() {
      link = null;
      clearTimeout(timer);
      failures = 0;
      lastError = '';
      await setMeta('link', null);
      report();
    },
    now: () => kick(0),
  };

  /* ---------- backup ---------- */
  const backup = {
    export() {
      const records = [];
      recs.forEach((r) => records.push({ k: r.k, v: r.v, m: r.m }));
      return { app: 'verdant-watch', version: 1, exported: new Date().toISOString(), records: records };
    },
    /* Merges a backup into this device: for each key the newest write wins. Returns how many records changed. */
    async import(obj) {
      let list = [];
      if (obj && Array.isArray(obj.records)) list = obj.records;
      else if (obj && (obj.days || obj.goals || obj.settings)) {
        // the older single-object format: { days, goals, settings }
        const m = 1;
        Object.keys(obj.days || {}).forEach((day) => {
          const d = obj.days[day] || {};
          Object.keys(d.entries || {}).forEach((id) =>
            list.push({ k: 'e:' + day + ':' + id, v: d.entries[id], m: m })
          );
          if (typeof d.water === 'number') list.push({ k: 'd:' + day, v: { water: d.water }, m: m });
        });
        Object.keys(obj.goals || {}).forEach((id) => list.push({ k: 'g:' + id, v: obj.goals[id], m: m }));
        Object.keys(obj.settings || {}).forEach((name) =>
          list.push({ k: 's:' + name, v: obj.settings[name], m: m })
        );
      } else throw new Error('That file is not a Verdant Watch backup.');
      const out = [];
      list.forEach((row) => {
        if (!row || typeof row.k !== 'string' || !/^[edgs]:./.test(row.k)) return;
        const m = Number(row.m) || 1,
          cur = recs.get(row.k);
        if (cur && cur.m >= m) return;
        if (m > clock) clock = m;
        const r = { k: row.k, v: row.v, m: m, x: 1 };
        recs.set(row.k, r);
        out.push(r);
      });
      if (out.length) {
        await putRecs(out);
        handlers.onChange(view());
        report();
        kick(500);
      }
      return out.length;
    },
  };

  /* ---------- backdrop clips and photos: kept on this device only ---------- */
  const blobs = {
    async all() {
      if (!db) return [];
      const keys = (await tx('blob', 'readonly', (s) => s.getAllKeys()).catch(() => [])) || [],
        out = [];
      for (const k of keys) {
        const v = await tx('blob', 'readonly', (s) => s.get(k)).catch(() => null);
        if (v && v.blob) out.push({ k: k, blob: v.blob, kind: v.kind, size: v.blob.size });
      }
      return out;
    },
    put: (k, blob, kind) => tx('blob', 'readwrite', (s) => s.put({ blob: blob, kind: kind }, k)),
    del: (k) => tx('blob', 'readwrite', (s) => s.delete(k)).catch(() => {}),
  };

  /* ---------- start ---------- */
  async function open(h) {
    handlers = Object.assign(handlers, h || {});
    db = await openDb();
    if (db) {
      const all = (await tx('rec', 'readonly', (s) => s.getAll()).catch(() => [])) || [];
      all.forEach((r) => {
        recs.set(r.k, r);
        if (r.m > clock) clock = r.m;
      });
      backend = (await getMeta('backend')) || null;
      link = (await getMeta('link')) || null;
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    }
    addEventListener('online', () => kick(0));
    addEventListener('offline', report);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') kick(0);
    });
    setInterval(() => {
      if (link && document.visibilityState === 'visible' && !busy) kick(0);
    }, POLL_MS);
    report();
    kick(0);
    return view();
  }

  VW.Store = {
    open: open,
    apply: apply,
    data: view,
    status: status,
    sync: sync,
    backup: backup,
    blobs: blobs,
  };
})();
