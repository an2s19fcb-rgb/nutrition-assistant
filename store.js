/* On-device encrypted storage. IndexedDB + AES-GCM (key derived from the PIN with PBKDF2).
   Nothing leaves the device. Each record: { id, exp, iv, ct } where exp is the auto-delete time
   (null = saved permanently) and ct is the encrypted assessment. */
(function (root) {
  'use strict';
  const DB = 'nutrition-assistant', VER = 1, ITER = 210000, TTL = 72 * 3600 * 1000;
  const enc = new TextEncoder(), dec = new TextDecoder();
  let db = null, key = null, mem = null; // mem: fallback when IndexedDB is unavailable
  const cache = new Map();

  const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  function open() {
    return new Promise((res, rej) => {
      let rq; try { rq = indexedDB.open(DB, VER); } catch (e) { return rej(e); }
      rq.onupgradeneeded = () => { const d = rq.result; d.createObjectStore('meta'); d.createObjectStore('rec', { keyPath: 'id' }); };
      rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error);
    });
  }
  function tx(store, mode, fn) {
    if (mem) return Promise.resolve(fn(mem[store]));
    return new Promise((res, rej) => {
      const t = db.transaction(store, mode), s = t.objectStore(store); let out;
      const rq = fn(s); if (rq && 'onsuccess' in rq) rq.onsuccess = () => { out = rq.result; };
      t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
  }
  // tiny in-memory object store with the same calls we use
  function memStore() {
    const m = new Map();
    return { get: (k) => ({ result: m.get(k) }), put: (v, k) => { m.set(k !== undefined ? k : v.id, v); return {}; },
      delete: (k) => { m.delete(k); return {}; }, getAll: () => ({ result: [...m.values()] }), clear: () => { m.clear(); return {}; } };
  }
  const memGet = (s, k) => (mem ? s.get(k).result : undefined);

  async function getMeta() { return tx('meta', 'readonly', (s) => (mem ? { result: memGet(s, 'meta') } : s.get('meta'))).then((r) => (mem ? r.result : r)); }
  async function allRaw() { return tx('rec', 'readonly', (s) => s.getAll()).then((r) => (mem ? r.result : r)) || []; }

  async function derive(pin, salt) {
    const base = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, base,
      { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function seal(k, obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, enc.encode(JSON.stringify(obj)));
    return { iv: b64(iv), ct: b64(ct) };
  }
  async function open_(k, box) {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, k, unb64(box.ct));
    return JSON.parse(dec.decode(pt));
  }

  const Store = {
    TTL,
    persistent: true,
    async init() {
      try { db = await open(); } catch (e) { mem = { meta: memStore(), rec: memStore() }; this.persistent = false; }
      try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) {}
      await this.purgeExpired();
      return { hasPin: !!(await getMeta()) };
    },
    async setupPin(pin, auto) {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      key = await derive(pin, salt);
      const check = await seal(key, { ok: 'nutrition-assistant' });
      await tx('meta', 'readwrite', (s) => s.put({ salt: b64(salt), iter: ITER, check, ...(auto ? { auto: pin } : {}) }, 'meta'));
      cache.clear(); return true;
    },
    async unlock(pin) {
      const m = await getMeta(); if (!m) return false;
      const k = await derive(pin, unb64(m.salt));
      try { const c = await open_(k, m.check); if (c.ok !== 'nutrition-assistant') return false; } catch (e) { return false; }
      key = k; cache.clear();
      for (const raw of await allRaw()) { try { cache.set(raw.id, await open_(key, raw)); } catch (e) { /* unreadable entry skipped */ } }
      return true;
    },
    // PIN switched off for now: a random device key is created once and used automatically.
    async autoOpen() {
      const m = await getMeta();
      if (!m) { const sec = b64(crypto.getRandomValues(new Uint8Array(24))); await this.setupPin(sec, true); return true; }
      if (m.auto) return this.unlock(m.auto);
      return false; // a PIN was set earlier
    },
    // Switch a device that set a PIN earlier to no-PIN mode (after one successful unlock).
    async convertToAuto() {
      if (!key) return false;
      const recs = this.list();
      const sec = b64(crypto.getRandomValues(new Uint8Array(24)));
      await this.setupPin(sec, true);
      for (const r of recs) await this.save(r);
      return true;
    },
    lock() { key = null; cache.clear(); },
    get unlocked() { return !!key; },
    list() { return [...cache.values()].sort((a, b) => b.createdAt - a.createdAt); },
    get(id) { return cache.get(id) || null; },
    async save(rec) {
      if (!key) throw new Error('locked');
      rec.updatedAt = Date.now();
      rec.expiresAt = rec.permanent ? null : rec.createdAt + TTL;
      const box = await seal(key, rec);
      await tx('rec', 'readwrite', (s) => s.put({ id: rec.id, exp: rec.expiresAt, ...box }));
      cache.set(rec.id, JSON.parse(JSON.stringify(rec)));
      return rec;
    },
    async remove(id) { await tx('rec', 'readwrite', (s) => s.delete(id)); cache.delete(id); },
    async purgeExpired(now = Date.now()) {
      let n = 0;
      for (const raw of await allRaw()) if (raw.exp !== null && raw.exp <= now) { await this.remove(raw.id); n++; }
      return n;
    },
    async exportBackup() {
      return JSON.stringify({ app: 'nutrition-assistant', v: 2, plain: true, at: Date.now(), records: this.list() });
    },
    async importBackup(text) {
      const b = JSON.parse(text);
      if (b.app !== 'nutrition-assistant' || !b.plain || !Array.isArray(b.records)) throw new Error('format');
      let n = 0;
      for (const rec of b.records) {
        if (!rec || !rec.id || !rec.a || !rec.createdAt) continue;
        if (!rec.permanent && rec.createdAt + TTL <= Date.now()) continue;
        if (!cache.has(rec.id)) { await this.save(rec); n++; }
      }
      return n;
    },
    async wipe() {
      await tx('rec', 'readwrite', (s) => s.clear()); await tx('meta', 'readwrite', (s) => s.clear());
      key = null; cache.clear();
    }
  };
  root.Store = Store;
})(typeof self !== 'undefined' ? self : this);
