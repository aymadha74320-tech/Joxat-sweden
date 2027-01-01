/* Joxat Sweden – webbversionens körmiljö på Supabase.
   Ger appen samma window.claude.use('db' | 'user' | 'assets') som i Claude, men med
   riktig inloggning (Google eller e-post), databasen public.docs, realtid och fillagring.
   Kräver supabase-js (laddas i index.html) och config.js. */
(() => {
  'use strict';
  const CFG = window.JOXAT_CONFIG || {};
  const BASE = location.origin + (window.JOXAT_BASE || '/');
  const VERSION = window.JOXAT_VERSION || '1';
  const POLL_MS = 20000;

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  const rid = () => { const a = new Uint8Array(12); crypto.getRandomValues(a); return [...a].map(x => 'abcdefghijklmnopqrstuvwxyz0123456789'[x % 36]).join(''); };
  const parentOf = p => p.split('/').slice(0, -1).join('/');

  const root = () => document.getElementById('app');
  function fatal(msg) {
    const r = root(); r.dataset.app = 'portal';
    r.innerHTML = `<div class="shell"><main class="page stack" style="max-width:460px;margin:40px auto"><div class="note bad" role="alert">${esc(msg)}</div></main></div>`;
  }
  if (!window.supabase || !window.supabase.createClient || !CFG.url || !CFG.key) {
    return fatal('Joxat kunde inte starta: inloggningstjänsten gick inte att ladda. Kontrollera internetanslutningen och ladda om sidan.');
  }
  const sb = window.supabase.createClient(CFG.url, CFG.key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' }
  });

  // Felmeddelanden på svenska för appen (app.js visar e.message i webbversionen)
  function toErr(e) {
    const code = e && (e.code || e.status) || 'error';
    let message = (e && (e.message || e.error_description)) || 'Något gick fel – försök igen.';
    if (code === '42501' && /row-level security|permission denied/i.test(message)) message = 'Du har inte behörighet att göra det.';
    if (/Failed to fetch|NetworkError/i.test(message)) message = 'Ingen anslutning – kontrollera internet och försök igen.';
    return { code: String(code), message };
  }
  const must = r => { if (r.error) throw toErr(r.error); return r.data; };

  /* ------------------------------------------------------------------
     Dokumentdatabasen: samma gränssnitt som Claudes db
     ------------------------------------------------------------------ */
  const subs = new Map(); // path -> { kind, cache, ready, listeners:Set, busy, again }
  function sub(path, kind) {
    let s = subs.get(path);
    if (!s) { s = { kind, ready: false, cache: kind === 'doc' ? { exists: false, data: undefined } : new Map(), listeners: new Set() }; subs.set(path, s); }
    return s;
  }
  const emit = s => s.listeners.forEach(f => { try { f(); } catch (e) { console.error(e); } });

  async function refresh(path) {
    const s = subs.get(path); if (!s || !s.listeners.size) return;
    if (s.busy) { s.again = true; return; }
    s.busy = true;
    try {
      if (s.kind === 'doc') {
        const r = await sb.from('docs').select('data').eq('path', path).maybeSingle();
        if (r.error) throw r.error;
        s.cache = r.data ? { exists: true, data: r.data.data } : { exists: false, data: undefined };
      } else {
        const r = await sb.from('docs').select('id,data').eq('parent', path).limit(5000);
        if (r.error) throw r.error;
        s.cache = new Map(r.data.map(d => [d.id, d.data]));
      }
      s.ready = true; emit(s);
    } catch (e) {
      console.warn('joxat db', path, e);
      if (!s.ready) { s.ready = true; emit(s); }
    } finally {
      s.busy = false;
      if (s.again) { s.again = false; refresh(path); }
    }
  }
  function changed(path) {
    if (!path) return;
    const par = parentOf(path);
    for (const [p, s] of subs) {
      if (!s.listeners.size) continue;
      if (p === path || p === par) refresh(p);
      // när en annons ändras kan rätten att läsa dess privata uppgifter ha ändrats
      else if (p === 'lsecret' && par === 'listings') refresh(p);
    }
  }
  const refreshAll = () => { for (const p of subs.keys()) refresh(p); };
  let pollTimer = null;
  const schedulePoll = () => { clearTimeout(pollTimer); pollTimer = setTimeout(() => { if (!document.hidden) refreshAll(); schedulePoll(); }, POLL_MS); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshAll(); });
  addEventListener('online', refreshAll);

  // visa egna ändringar direkt; databasen bekräftar strax efter
  function local(path, op, data) {
    const s = subs.get(path);
    if (s && s.kind === 'doc') { s.cache = op === 'delete' ? { exists: false, data: undefined } : { exists: true, data: clone(data) }; emit(s); }
    const c = subs.get(parentOf(path)); const id = path.split('/').pop();
    if (c && c.kind === 'col') { if (op === 'delete') c.cache.delete(id); else c.cache.set(id, clone(data)); emit(c); }
  }

  const snapDoc = (path, exists, data) => ({ id: path.split('/').pop(), ref: docRef(path), exists: !!exists, data: () => exists ? clone(data) : undefined, metadata: { fromCache: false, hasPendingWrites: false } });
  const cmp = (x, op, v) => op === '==' ? x === v : op === '!=' ? x !== v : op === '<' ? x < v : op === '<=' ? x <= v : op === '>' ? x > v : op === '>=' ? x >= v
    : op === 'in' ? Array.isArray(v) && v.includes(x) : op === 'array-contains' ? Array.isArray(x) && x.includes(v) : true;
  function colSnap(path, entries, filters, order, lim) {
    let docs = entries.map(([id, d]) => snapDoc(path + '/' + id, true, d));
    for (const [f, op, v] of filters) docs = docs.filter(d => cmp((d.data() || {})[f], op, v));
    if (order) docs.sort((a, b) => { const x = a.data()[order[0]], y = b.data()[order[0]]; return (x > y ? 1 : x < y ? -1 : 0) * (order[1] === 'desc' ? -1 : 1); });
    docs = docs.slice(0, lim);
    return { docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: { fromCache: false }, forEach: f => docs.forEach(f) };
  }

  function docRef(path) {
    return {
      id: path.split('/').pop(), path,
      async get() { const d = must(await sb.from('docs').select('data').eq('path', path).maybeSingle()); return snapDoc(path, !!d, d && d.data); },
      async set(data) { must(await sb.from('docs').upsert({ path, data: clone(data) }, { onConflict: 'path' })); local(path, 'set', data); changed(path); },
      async update(data) { must(await sb.rpc('joxat_update', { p: path, patch: clone(data) })); changed(path); },
      async delete() { must(await sb.from('docs').delete().eq('path', path)); local(path, 'delete'); changed(path); },
      // kort lås mot dubbelklick i samma flik; servern skyddar själva annonsen (bara kunden väljer joxare)
      async acquire() { if (locks.has(path)) return { acquired: false }; locks.add(path); setTimeout(() => locks.delete(path), 3000); return { acquired: true, release() { locks.delete(path); } }; },
      onSnapshot(next, onErr) {
        const s = sub(path, 'doc'); const f = () => next(snapDoc(path, s.cache.exists, s.cache.data));
        s.listeners.add(f); if (s.ready) setTimeout(f, 0); else refresh(path);
        return () => s.listeners.delete(f);
      },
      collection(c) { return colRef(path + '/' + c); }
    };
  }
  function colRef(path, filters = [], order = null, lim = 10000) {
    return {
      path, id: path.split('/').pop(),
      where(f, op, v) { return colRef(path, [...filters, [f, op, v]], order, lim); },
      orderBy(f, d = 'asc') { return colRef(path, filters, [f, d], lim); },
      limit(n) { return colRef(path, filters, order, n); },
      async get() { const rows = must(await sb.from('docs').select('id,data').eq('parent', path).limit(5000)); return colSnap(path, rows.map(r => [r.id, r.data]), filters, order, lim); },
      onSnapshot(next, onErr) {
        const s = sub(path, 'col'); const f = () => next(colSnap(path, [...s.cache], filters, order, lim));
        s.listeners.add(f); if (s.ready) setTimeout(f, 0); else refresh(path);
        return () => s.listeners.delete(f);
      },
      doc(id) { return docRef(path + '/' + (id || rid())); },
      async add(d) { const r = this.doc(); await r.set(d); return r; }
    };
  }
  const locks = new Set();
  const db = { doc: docRef, collection: p => colRef(p) };

  /* ------------------------------------------------------------------
     Inloggning
     ------------------------------------------------------------------ */
  let me = null;
  let providers = { google: false, email: true };

  async function loadProviders() {
    try {
      const r = await fetch(CFG.url + '/auth/v1/settings', { headers: { apikey: CFG.key } });
      if (!r.ok) return;
      const s = await r.json();
      providers = { google: !!(s.external && s.external.google), email: !(s.external && s.external.email === false) };
    } catch (e) { /* visas som "inte tillgängligt" */ }
  }

  const GOOGLE_G = '<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
  const LOGO = '<svg viewBox="0 0 120 120" width="56" height="56" aria-hidden="true"><defs><radialGradient id="sjg" cx="30%" cy="18%" r="95%"><stop offset="0" stop-color="#FFC27A"/><stop offset=".45" stop-color="#F5821F"/><stop offset="1" stop-color="#B9460C"/></radialGradient></defs><rect width="120" height="120" rx="28" fill="url(#sjg)"/><g transform="translate(6 0) skewX(-8)"><path d="M26 56 H40 M20 68 H35" stroke="#fff" stroke-opacity=".7" stroke-width="6" stroke-linecap="round"/><circle cx="68" cy="30" r="9.5" fill="#fff"/><path d="M66 48 V78 Q66 94 50 94 Q42 94 37 89" fill="none" stroke="#fff" stroke-width="15" stroke-linecap="round"/></g></svg>';

  const BACK = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>';

  const MAIL = '<svg viewBox="0 0 120 120" width="120" height="120"><circle cx="60" cy="60" r="56" fill="#fff"/><g class="jxa-env"><rect x="24" y="38" width="72" height="50" rx="9" fill="#fff" stroke="#f5821f" stroke-width="4"/><path d="M27 43l33 25 33-25" fill="none" stroke="#f5821f" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/></g><circle class="jxa-dot" cx="92" cy="36" r="11" fill="#f5821f"/><path class="jxa-dot" d="M87 36l3.5 3.5L97 33" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function urlError() {
    const q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.replace(/^#/, ''));
    const m = q.get('error_description') || h.get('error_description');
    // ?code= lämnas åt supabase-js (PKCE-växlingen) – den städar själv adressen efteråt
    if (q.has('error') || h.has('error')) history.replaceState(null, '', location.pathname);
    if (!m) return '';
    if (/provider is not enabled/i.test(m)) return 'Google-inloggning är inte aktiverad för Joxat ännu.';
    return 'Inloggningen avbröts eller misslyckades. Försök igen.';
  }

  /* Skydd mot robotar (Cloudflare Turnstile). Syns bara när Cloudflare är osäker. Utan CFG.turnstile är allt som förut.
     Supabase kontrollerar svaret när CAPTCHA är påslaget under Authentication → Attack Protection. */
  let tsLoad = null;
  const loadTs = () => tsLoad || (tsLoad = new Promise((ok, no) => {
    if (window.turnstile) return ok(window.turnstile);
    const s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.async = true;
    s.onload = () => ok(window.turnstile); s.onerror = () => { tsLoad = null; s.remove(); no(new Error('turnstile')); }; document.head.append(s);
  }));
  // Lägger kontrollen före knappen. token() ger ett nytt svar för varje försök, eftersom ett svar bara gäller en gång.
  function robotCheck(before) {
    if (!CFG.turnstile || !before) return { token: async () => undefined };
    const box = document.createElement('div'); box.className = 'jxa-ts'; before.before(box);
    let id = null, val = '', wait = [], bad = false;
    const done = v => { val = v; bad = !v; wait.splice(0).forEach(f => f()); };
    const start = loadTs().then(t => { if (!box.isConnected) return; id = t.render(box, { sitekey: CFG.turnstile, language: 'sv', size: 'flexible', appearance: 'interaction-only', callback: done, 'expired-callback': () => { val = ''; t.reset(id); }, 'error-callback': () => { done(''); return true; } }); }).catch(() => done(''));
    return { async token() {
      await start;
      if (id === null) return undefined;   // gick inte att ladda: Supabase avgör om kontrollen krävs
      if (bad) { bad = false; window.turnstile.reset(id); }
      if (!val) await new Promise(f => { wait.push(f); setTimeout(f, 60000); });
      if (!val) return undefined;
      const v = val; val = ''; window.turnstile.reset(id); return v;
    } };
  }

  let forgotEmail = '', sentEmail = '';
  function screen(mode = 'login', msg = '', info = '') {
    const r = root(); r.dataset.app = 'portal';
    if (mode === 'sent') {   // länken är skickad
      r.innerHTML = `<div class="shell jxa"><main class="page jxa-main">
      <button class="jxa-back" id="jx-back" type="button" aria-label="Tillbaka">${BACK}</button>
      <div class="jxa-mail" aria-hidden="true">${MAIL}</div>
      <div class="jxa-head" id="jx-sent"><h1>Kolla din mejl</h1><p class="mute">Om det finns ett konto för <strong>${esc(sentEmail)}</strong> har vi skickat en länk för att välja nytt lösenord.</p></div>
      <ul class="jxa-tips"><li>Länken gäller en begränsad tid.</li><li>Hittar du inget? Kolla skräpposten.</li><li>Skrev du fel adress? Gå tillbaka och försök igen.</li></ul>
      <div class="jxa-form"><p class="err" role="alert" data-err>${esc(msg)}</p>
        <button class="btn pri big" id="jx-tologin" type="button">Tillbaka till inloggning</button>
        <button class="linkbtn jxa-forgot" id="jx-again" type="button">Skicka länken igen</button></div></main></div>`;
      document.getElementById('jx-back').onclick = () => screen('forgot');
      document.getElementById('jx-tologin').onclick = () => screen('login');
      document.getElementById('jx-again').onclick = () => { forgotEmail = sentEmail; screen('confirm'); };
      return;
    }
    if (mode === 'confirm') {   // bekräfta innan en återställningslänk skickas
      r.innerHTML = `<div class="shell jxa"><main class="page jxa-main">
      <button class="jxa-back" id="jx-back" type="button" aria-label="Tillbaka">${BACK}</button>
      <div class="jxa-mail sm" aria-hidden="true">${MAIL}</div><div class="jxa-head"><h1>Skicka länken?</h1><p class="mute">Vill du byta lösenord för kontot <strong>${esc(forgotEmail)}</strong>?</p></div>
      <section class="jxa-form" id="jx-confirm">
        <p class="mute small">Vi skickar en länk till den adressen. Länken är personlig och gäller en begränsad tid. När du har valt nytt lösenord loggas du ut på alla andra enheter. Har du inte begärt detta kan du strunta i mejlet.</p>
        <p class="err" role="alert" data-err>${esc(msg)}</p>
        <button class="btn pri big" id="jx-yes" type="button">Ja, skicka länken</button>
        <button class="btn jxa-alt" id="jx-no" type="button">Nej, tillbaka</button></section></main></div>`;
      document.getElementById('jx-back').onclick = () => screen('forgot');
      document.getElementById('jx-no').onclick = () => screen('forgot');
      const robot = robotCheck(document.getElementById('jx-yes'));
      document.getElementById('jx-yes').onclick = async e => {
        const er = r.querySelector('[data-err]'); er.textContent = '';
        let last = 0; try { last = +localStorage.getItem('jx_fg') || 0; } catch (x) {}
        if (Date.now() - last < 60000) { er.textContent = 'Vänta en minut innan du begär en ny länk.'; return; }
        e.target.disabled = true;
        try { must(await sb.auth.resetPasswordForEmail(forgotEmail, { redirectTo: BASE, captchaToken: await robot.token() })); try { localStorage.setItem('jx_fg', String(Date.now())); } catch (x) {} }
        catch (x) { e.target.disabled = false; er.textContent = /captcha/i.test(x.message) ? 'Säkerhetskontrollen gick inte igenom. Ladda om sidan, stäng av annonsblockerare och försök igen.' : toErr(x).message || x.message; return; }
        sentEmail = forgotEmail; forgotEmail = '';
        screen('sent');
      };
      return;
    }
    const reg = mode === 'register', forgot = mode === 'forgot', reset = mode === 'reset';
    const title = reg ? 'Skapa konto' : forgot ? 'Glömt lösenord' : reset ? 'Välj nytt lösenord' : 'Logga in';
    const sub = reg ? 'Det tar en minut. Med samma konto kan du vara både kund och joxare.' : forgot ? 'Ingen fara! Skriv din e-post två gånger, så mejlar vi en länk där du väljer ett nytt lösenord.' : reset ? 'Välj ett nytt lösenord för ditt konto.' : 'Studenter i Växjö som hjälper till med vardagsjobb.';
    r.innerHTML = `<div class="shell jxa"><main class="page jxa-main">
      ${reg || forgot ? `<button class="jxa-back" id="jx-back" type="button" aria-label="Tillbaka">${BACK}</button>` : `<span class="jxa-logo">${LOGO}</span>`}
      <div class="jxa-head"><h1>${title}</h1><p class="mute">${sub}</p></div>
      <form class="jxa-form" id="jx-auth" novalidate>
        ${reset ? '' : '<label class="f">E-post<input class="i" name="email" type="email" autocomplete="email" placeholder="namn@epost.se" required></label>'}
        ${forgot ? '<label class="f">Bekräfta e-post<input class="i" name="email2" type="email" autocomplete="off" placeholder="namn@epost.se" required></label>' : ''}
        ${forgot ? '' : `<label class="f">${reset ? 'Nytt lösenord' : 'Lösenord'}<input class="i" name="pw" type="password" autocomplete="${reg || reset ? 'new-password' : 'current-password'}" required></label>`}
        ${reg || reset ? '<label class="f">Bekräfta lösenord<input class="i" name="pw2" type="password" autocomplete="new-password" required></label><p class="mute small" id="jx-pwhint">Minst 8 tecken med både bokstav och siffra.</p>' : ''}
        <p class="err" role="alert" data-err>${esc(msg)}</p>
        ${info ? `<p class="note" role="status">${esc(info)}</p>` : ''}
        <button class="btn pri big">${reg ? 'Skapa konto' : forgot ? 'Skicka länk' : reset ? 'Spara lösenord' : 'Logga in'}</button>
        ${mode === 'login' ? '<button class="linkbtn jxa-forgot" id="jx-forgot" type="button">Glömt lösenord?</button>' : ''}
      </form>
      ${!forgot && !reset ? `<div class="or" role="separator"><span>Eller</span></div>
      <button class="jxa-row" id="jx-google" type="button" ${providers.google ? '' : 'disabled aria-describedby="jx-g-off"'}>${GOOGLE_G}<span>Fortsätt med Google</span></button>
      ${providers.google ? '' : '<p id="jx-g-off" class="mute small">Google-inloggning är inte aktiverad ännu.</p>'}` : ''}
      ${reset ? '' : `<div class="newacc jxa-new"><span>${reg ? 'Har du redan ett konto?' : forgot ? 'Kom du på det?' : 'Ny på Joxat?'}</span><button class="linkbtn" id="jx-switch" type="button">${reg || forgot ? 'Logga in' : 'Skapa konto'}</button></div>`}
      <div class="jxa-big"><button class="linkbtn" id="jx-big" type="button" aria-pressed="${document.documentElement.classList.contains('bigtext')}">${document.documentElement.classList.contains('bigtext') ? 'Normal textstorlek' : 'Aa  Större text'}</button></div>
    </main></div>`;
    const bk = document.getElementById('jx-back'); if (bk) bk.onclick = () => screen('login');
    const g = document.getElementById('jx-google');
    if (g) g.onclick = async () => {
      g.disabled = true;
      const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });   // tillbaka till samma sida
      if (error) { g.disabled = false; r.querySelector('[data-err]').textContent = toErr(error).message; }
    };
    const bg = document.getElementById('jx-big'); if (bg) bg.onclick = () => { const on = !document.documentElement.classList.contains('bigtext'); if (window.jxBigText) window.jxBigText(on); bg.textContent = on ? 'Normal textstorlek' : 'Aa  Större text'; bg.setAttribute('aria-pressed', on); };
    const sw = document.getElementById('jx-switch'); if (sw) sw.onclick = () => screen(reg || forgot ? 'login' : 'register');
    const fg = document.getElementById('jx-forgot'); if (fg) fg.onclick = () => screen('forgot');
    const f = document.getElementById('jx-auth'); (f.email || f.pw).focus();
    const robot = robotCheck(forgot || reset ? null : f.querySelector('button.pri'));
    f.onsubmit = async e => {
      e.preventDefault(); const er = f.querySelector('[data-err]'); er.textContent = '';
      const email = f.email ? f.email.value.trim() : '', pw = f.pw ? f.pw.value : '';
      if (f.email && !email) { er.textContent = 'Fyll i din e-post.'; return; }
      if (f.pw && !pw) { er.textContent = 'Fyll i lösenord.'; return; }
      if ((reg || reset) && !(pw.length >= 8 && /[A-Za-zÅÄÖåäö]/.test(pw) && /\d/.test(pw))) { er.textContent = 'Lösenordet behöver minst 8 tecken med både bokstav och siffra.'; const ph = document.getElementById('jx-pwhint'); if (ph) ph.hidden = true; return; }
      if ((reg || reset) && pw !== f.pw2.value) { er.textContent = 'Lösenorden matchar inte.'; return; }
      const b = f.querySelector('button.pri'); b.disabled = true;
      try {
        if (reg) {
          const d = must(await sb.auth.signUp({ email, password: pw, options: { emailRedirectTo: BASE, captchaToken: await robot.token() } }));
          // Supabase svarar "ok" men skickar inget mejl om adressen redan har ett konto (identities blir tom)
          if (d.user && Array.isArray(d.user.identities) && d.user.identities.length === 0)
            return screen('login', 'Det finns redan ett konto med ' + email + '. Logga in – med Google om du skapade kontot så – eller välj "Glömt lösenord?" för att sätta ett lösenord.');
          if (!d.session) return screen('login', '', 'Vi har skickat ett mejl till ' + email + '. Klicka på länken i mejlet för att bekräfta kontot och logga sedan in.');
        } else if (forgot) {
          if (email.toLowerCase() !== f.email2.value.trim().toLowerCase()) { er.textContent = 'E-postadresserna matchar inte.'; b.disabled = false; return; }
          forgotEmail = email; return screen('confirm');
        } else if (reset) {
          must(await sb.auth.updateUser({ password: pw }));
          try { await sb.auth.signOut({ scope: 'others' }); } catch (x) {}   // andra enheter loggas ut
        } else {
          must(await sb.auth.signInWithPassword({ email, password: pw, options: { captchaToken: await robot.token() } }));
        }
        // inloggningen fortsätter i onAuthStateChange
      } catch (x) {
        let m = x.message;
        if (/Invalid login credentials/i.test(m)) m = 'Fel e-post eller lösenord.';
        if (/Email not confirmed/i.test(m)) m = 'Bekräfta din e-post först – kolla inkorgen.';
        if (/captcha/i.test(m)) m = 'Säkerhetskontrollen gick inte igenom. Ladda om sidan, stäng av annonsblockerare och försök igen.';
        if (/already registered/i.test(m)) m = 'Det finns redan ett konto med den e-posten. Logga in i stället.';
        er.textContent = m; b.disabled = false;
      }
    };
  }

  /* ------------------------------------------------------------------
     Start
     ------------------------------------------------------------------ */
  let booted = false, recovering = false;
  async function boot(session) {
    if (booted) return; booted = true;
    const u = session.user;
    me = { id: u.id, email: u.email || '' };
    // finns databasen? (migrationen måste vara körd)
    const probe = await sb.from('docs').select('path').limit(1);
    if (probe.error && /docs|relation|schema cache/i.test(probe.error.message || '')) {
      return fatal('Databasen för Joxat är inte uppsatt ännu. Administratören behöver köra databasmigrationen (se README).');
    }
    const [adm, tst] = await Promise.all([sb.rpc('is_admin'), sb.rpc('joxat_am_tester')]);
    me.admin = !adm.error && adm.data === true;
    me.tester = !tst.error && tst.data === true;

    const user = { id: async () => me.id, canEdit: async () => me.admin, isOwner: async () => me.admin, email: async () => me.email };
    const bucket = CFG.bucket || 'uploads';
    const assets = {
      // scope: 'public' (profilbild, jobbild, chattbild), 'cv' (alla inloggade), 'private' och 'id' (bara ägaren och admin)
      async upload(blob, opts) {
        const type = blob.type || 'application/octet-stream';
        const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'application/pdf': 'pdf' }[type] || 'bin';
        const scope = (opts && opts.scope) || 'public';
        if (scope === 'cv' || scope === 'private' || scope === 'id') {
          const name = me.id + '/' + (scope === 'cv' ? 'cv' : scope === 'id' ? 'id' : 'job') + '/' + rid() + '.' + ext;
          must(await sb.storage.from('private').upload(name, blob, { contentType: type, upsert: false }));
          return { id: 'private:' + name };
        }
        const name = me.id + '/' + rid() + '.' + ext;
        must(await sb.storage.from(bucket).upload(name, blob, { contentType: type, upsert: false }));
        return { id: name };
      }
    };
    // privata filer visas via signerade länkar som gäller en timme; appen ritas om när länken finns
    const signed = new Map(); const pendingSign = new Set();
    const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    window.JOXAT_BLOB = id => {
      if (!String(id).startsWith('private:')) return sb.storage.from(bucket).getPublicUrl(id).data.publicUrl;
      const name = String(id).slice(8); const c = signed.get(name);
      if (c && c.exp > Date.now()) return c.url;
      if (!pendingSign.has(name)) {
        pendingSign.add(name);
        sb.storage.from('private').createSignedUrl(name, 3600).then(r => {
          pendingSign.delete(name);
          if (r.data && r.data.signedUrl) { signed.set(name, { url: r.data.signedUrl, exp: Date.now() + 50 * 60e3 }); dispatchEvent(new Event('joxat:rerender')); }
        }, () => pendingSign.delete(name));
      }
      return BLANK;
    };
    window.JOXAT_RPC = { async verifyCode(lid, code) { return must(await sb.rpc('joxat_verify_code', { lid, code })); }, async finalizePrice(lid) { return must(await sb.rpc('joxat_finalize_price', { lid })); } };
    window.JOXAT_HOSTED = {
      email: me.email, uid: me.id, admin: me.admin, tester: me.tester,
      async listTesters() { return must(await sb.rpc('joxat_testers')); },
      async setTester(email, on) { must(await sb.rpc('joxat_set_tester', { p_email: email, p_on: !!on })); },
      async logout() { await sb.auth.signOut(); location.replace(BASE); },
      async changePassword(oldPw, newPw) {
        const { data } = await sb.auth.getSession(); const u = (data.session || {}).user || {};
        const provs = (u.app_metadata && u.app_metadata.providers) || ['email'];
        if (!provs.includes('email')) throw new Error('Du loggar in med Google. Logga ut och välj "Glömt lösenord?" för att sätta ett lösenord.');
        if (!oldPw) throw new Error('Skriv ditt nuvarande lösenord.');
        // bekräfta att det är rätt person; kontrollen mot robotar läggs tillfälligt längst ner på skärmen
        const spot = document.createElement('div'), mark = document.createElement('i'); spot.style.cssText = 'position:fixed;left:0;right:0;bottom:90px;z-index:9999;display:grid;justify-content:center'; spot.append(mark); document.body.append(spot);
        let chk; try { chk = await sb.auth.signInWithPassword({ email: me.email, password: oldPw, options: { captchaToken: await robotCheck(mark).token() } }); } finally { spot.remove(); }
        if (chk.error) throw new Error(/captcha/i.test(chk.error.message) ? 'Säkerhetskontrollen gick inte igenom. Ladda om sidan och försök igen.' : 'Nuvarande lösenord stämmer inte.');
        if (oldPw === newPw) throw new Error('Det nya lösenordet måste skilja sig från det nuvarande.');
        must(await sb.auth.updateUser({ password: newPw }));
        try { await sb.auth.signOut({ scope: 'others' }); } catch (e) {}   // andra enheter loggas ut
      },
      async importData(data) { return must(await sb.rpc('joxat_import', { payload: data })); },
      async diditStart(returnTo) {
        const { data, error } = await sb.functions.invoke('didit-start', { body: { returnTo } });
        if (error) { let m = 'Kunde inte starta ID-kontrollen just nu.'; try { const j = await error.context.json(); if (j && j.error) m = j.error; } catch (e) {} throw new Error(m); }
        return data;
      },
      async scanSchedule(image, mime) {
        const { data, error } = await sb.functions.invoke('schedule-scan', { body: { image, mime } });
        if (error) { let m = 'Kunde inte läsa schemat just nu.'; try { const j = await error.context.json(); if (j && j.error) m = j.error; } catch (e) {} throw new Error(m); }
        return data;
      }
    };
    window.claude = { use: async n => ({ db, user, assets }[n] || null) };

    sb.channel('joxat-docs')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'docs' }, p => changed((p.new && p.new.path) || (p.old && p.old.path)))
      .subscribe();
    schedulePoll();

    const s = document.createElement('script'); s.src = 'app.js?v=' + encodeURIComponent(VERSION); document.body.appendChild(s);
  }

  async function start() {
    // Vänta tills supabase-js har tagit emot en ev. Google-retur (?code=) innan adressen rörs
    try { await sb.auth.getSession(); } catch (e) {}
    const msg = urlError();
    await loadProviders();
    sb.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') { recovering = true; return screen('reset'); }
      if (event === 'SIGNED_OUT' && booted) return location.replace(BASE);
      if (session && !recovering) boot(session);
      if (session && recovering && event === 'USER_UPDATED') { recovering = false; boot(session); }
    });
    const { data } = await sb.auth.getSession();
    if (data.session && !recovering) boot(data.session);
    else if (!recovering) screen('login', msg);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
