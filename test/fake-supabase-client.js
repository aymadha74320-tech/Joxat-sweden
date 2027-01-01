// Fejkad supabase-js för tester: samma anrop som supabase-shim.js använder, mot serve-fake-supabase.mjs.
(() => {
  const KEY = 'fake-sb-session';
  const getSess = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
  const call = async (op, body, opts = {}) => {
    const s = getSess();
    const r = await fetch('/fake/' + op, { method: 'POST', headers: { 'content-type': opts.type || 'application/json', ...(s ? { 'x-fake-uid': s.user.id, 'x-fake-email': s.user.email } : {}) }, body: opts.raw ? body : JSON.stringify(body ?? {}) });
    const j = await r.json().catch(() => null);
    return r.ok ? { data: j, error: null } : { data: null, error: { message: (j && j.message) || 'fel', code: (j && j.code) || String(r.status) } };
  };
  function q() {
    const st = { op: 'select', f: {}, single: false };
    const b = {
      select() { st.op = st.op === 'delete' ? 'delete' : 'select'; return b; },
      eq(k, v) { st.f[k] = v; return b; }, limit() { return b; },
      maybeSingle() { st.single = true; return b; },
      upsert(row) { st.op = 'upsert'; st.row = row; return b; },
      delete() { st.op = 'delete'; return b; },
      then(res, rej) {
        let p;
        if (st.op === 'select') p = call('select', st.f).then(r => r.error ? r : { data: st.single ? (r.data[0] || null) : r.data, error: null });
        else if (st.op === 'upsert') p = call('upsert', st.row);
        else p = call('delete', { path: st.f.path });
        return p.then(res, rej);
      }
    };
    return b;
  }
  const listeners = new Set();
  window.__oauth = null;
  // Som Supabase med CAPTCHA påslaget: varje svar krävs och gäller bara en gång.
  const used = new Set();
  const robot = o => { const t = o && o.captchaToken; if (!t || used.has(t)) return { data: null, error: { message: 'captcha protection: request disallowed', code: 'captcha_failed' } }; used.add(t); return null; };
  window.supabase = {
    createClient() {
      const fire = (ev, s) => listeners.forEach(f => setTimeout(() => f(ev, s), 0));
      const login = (u) => { const s = { user: { id: u.id, email: u.email }, access_token: 'fake' }; localStorage.setItem(KEY, JSON.stringify(s)); fire('SIGNED_IN', s); return { data: { session: s, user: s.user }, error: null }; };
      return {
        from: () => q(),
        rpc: (name, args) => call('rpc/' + name, args),
        functions: { invoke: (name, o) => call('fn/' + name, (o || {}).body) },
        storage: { from: () => ({
          upload: (name, blob, o) => fetch('/fake/upload?name=' + encodeURIComponent(name), { method: 'POST', headers: { 'content-type': o.contentType }, body: blob }).then(r => r.ok ? { data: { path: name }, error: null } : { data: null, error: { message: 'upload' } }),
          getPublicUrl: name => ({ data: { publicUrl: '/fake/file/' + encodeURIComponent(name) } }),
          createSignedUrl: async name => ({ data: { signedUrl: '/fake/file/' + encodeURIComponent(name) + '?signed=1' }, error: null })
        }) },
        auth: {
          getSession: async () => ({ data: { session: getSess() }, error: null }),
          onAuthStateChange(f) { listeners.add(f); return { data: { subscription: { unsubscribe: () => listeners.delete(f) } } }; },
          async signUp({ email, password, options }) { const no = robot(options); if (no) return no; const r = await call('signup', { email, password }); return r.error ? { data: null, error: r.error } : login(r.data); },
          async signInWithPassword({ email, password, options }) { const no = robot(options); if (no) return no; const r = await call('login', { email, password }); return r.error ? { data: null, error: r.error } : login(r.data); },
          async signOut() { localStorage.removeItem(KEY); fire('SIGNED_OUT', null); return { error: null }; },
          async signInWithOAuth(o) { window.__oauth = o; return { data: {}, error: null }; },
          async resetPasswordForEmail(m, o) { const no = robot(o); if (no) return no; return { data: {}, error: null }; },
          async updateUser() { return { data: {}, error: null }; }
        },
        channel() {
          const ch = { cbs: [], on(t, f, cb) { ch.cbs.push(cb); return ch; }, subscribe() {
            let since = 0; const tick = async () => { try { const r = await fetch('/fake/changes?since=' + since, { method: 'POST' }).then(r => r.json()); if (since) r.paths.forEach(p => ch.cbs.forEach(cb => cb({ new: { path: p } }))); since = r.seq; } catch (e) {} setTimeout(tick, 600); };
            tick(); return ch; } };
          return ch;
        }
      };
    }
  };
})();
