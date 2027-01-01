// Testserver: serverar webbversionen från repot och en minimal fejkad Supabase-backend i minnet.
// Används bara för att testa att supabase-shim.js och app.js hänger ihop i webbläsaren.
// Behörighetsreglerna (RLS) testas separat mot den riktiga databasen (supabase/tests/rls_test.sql).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const PORT = 8879;
const ADMINS = ['admin@joxat.test'];
const docs = new Map(); const codes = new Map(); const files = new Map();
const users = new Map(); // email -> {id, pw}
const testers = new Set();
const changes = []; let seq = 0;
const touch = p => { changes.push({ seq: ++seq, path: p }); if (changes.length > 5000) changes.shift(); };
const parentOf = p => p.split('/').slice(0, -1).join('/');
const sha = s => crypto.createHash('sha256').update(s).digest('hex');

function guard(p, d, uid) {   // samma flytt som triggern joxat_listing_guard
  if (parentOf(p) !== 'listings') return d;
  const id = p.split('/').pop(); const sec = {};
  for (const k of ['address', 'instr']) if (k in d) { sec[k] = d[k]; delete d[k]; }
  if (Object.keys(sec).length) { docs.set('lsecret/' + id, { ...(docs.get('lsecret/' + id) || {}), ...sec }); touch('lsecret/' + id); }
  for (const k of ['codeHashC', 'codeHashW']) if (k in d) {
    if (typeof d[k] === 'string') { codes.set(id + k.slice(-1), d[k]); d[k] = true; }
    else if (d[k] == null || d[k] === false) codes.delete(id + k.slice(-1));
  }
  if (d.workerId && d.workerId === d.customerId) throw { status: 403, message: 'Du kan inte boka ditt eget jobb.' };
  return d;
}

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  const send = (code, obj, type = 'application/json') => { res.writeHead(code, { 'content-type': type }); res.end(type === 'application/json' ? JSON.stringify(obj) : obj); };
  if (!u.pathname.startsWith('/fake/')) {
    const f = path.join(ROOT, u.pathname === '/' ? 'index.html' : u.pathname);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return send(404, fs.readFileSync(path.join(ROOT, '404.html')), 'text/html');   // som GitHub Pages
    return send(200, fs.readFileSync(f), MIME[path.extname(f)] || 'application/octet-stream');
  }
  const chunks = []; for await (const c of req) chunks.push(c); const raw = Buffer.concat(chunks);
  const uid = req.headers['x-fake-uid'] || null; const email = req.headers['x-fake-email'] || '';
  const body = () => JSON.parse(raw.toString() || '{}');
  try {
    const op = u.pathname.slice(6);
    if (op === 'signup') { const b = body(); if (users.has(b.email)) return send(400, { message: 'User already registered' }); const id = crypto.randomUUID(); users.set(b.email, { id, pw: b.password }); return send(200, { id, email: b.email }); }
    if (op === 'login') { const b = body(); const x = users.get(b.email); if (!x || x.pw !== b.password) return send(400, { message: 'Invalid login credentials' }); return send(200, { id: x.id, email: b.email }); }
    if (op === 'select') { const b = body(); const rows = [...docs].filter(([p]) => b.path ? p === b.path : parentOf(p) === b.parent).map(([p, d]) => ({ path: p, id: p.split('/').pop(), data: d })); return send(200, rows); }
    if (op === 'upsert') { const b = body(); docs.set(b.path, guard(b.path, b.data, uid)); touch(b.path); return send(200, null); }
    if (op === 'delete') { const b = body(); docs.delete(b.path); touch(b.path); return send(200, null); }
    if (op === 'changes') { const since = +u.searchParams.get('since'); return send(200, { seq, paths: changes.filter(c => c.seq > since).map(c => c.path) }); }
    if (op === 'upload') { files.set(u.searchParams.get('name'), { type: req.headers['content-type'], raw }); return send(200, { path: u.searchParams.get('name') }); }
    if (op.startsWith('file/')) { const f = files.get(decodeURIComponent(op.slice(5))); return f ? send(200, f.raw, f.type) : send(404, 'nope', 'text/plain'); }
    if (op === 'fn/didit-start') return send(503, { error: 'Automatisk ID-kontroll är inte aktiverad än. Skicka bilderna så länge.' });
    if (op === 'fn/schedule-scan') { const b = body(); if (!b.image || !/^image\//.test(b.mime || '')) return send(400, { error: 'Välj en bild.' }); return send(200, { ok: true, blocks: [1, 2, 3, 4, 5].map(d => ({ d, f: '08:10', t: d === 5 ? '13:00' : '15:30' })) }); }
    if (op === 'rpc/is_admin') return send(200, ADMINS.includes(email));
    if (op === 'rpc/joxat_am_tester') return send(200, testers.has(email));
    if (op === 'rpc/joxat_testers') { if (!ADMINS.includes(email)) return send(403, { message: 'Bara admin.', code: '42501' }); return send(200, [...testers].map(e => ({ email: e, at: new Date().toISOString(), registered: users.has(e) }))); }
    if (op === 'rpc/joxat_set_tester') { if (!ADMINS.includes(email)) return send(403, { message: 'Bara admin.', code: '42501' }); const b = body(); const e = String(b.p_email || '').trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return send(400, { message: 'Ogiltig e-postadress.' }); b.p_on ? testers.add(e) : testers.delete(e); return send(200, null); }
    if (op === 'rpc/joxat_update') { const b = body(); if (!docs.has(b.p)) return send(404, { message: 'Dokumentet finns inte eller så saknas behörighet.' }); { const cur = docs.get(b.p), nx = { ...cur, ...b.patch }; if (parentOf(b.p) === 'listings' && uid && !ADMINS.includes(email) && !testers.has(email) && cur.status === 'arrived' && nx.status === 'verified') return send(403, { message: 'Kundens kod måste anges för att jobbet ska bli verifierat.', code: '42501' }); if (cur.ph && b.patch.ph && typeof cur.ph === 'object' && typeof b.patch.ph === 'object') nx.ph = { ...cur.ph, ...b.patch.ph }; docs.set(b.p, guard(b.p, nx, uid)); } touch(b.p); return send(200, null); }
    if (op === 'rpc/joxat_verify_code') {
      const { lid, code } = body(); const p = 'listings/' + lid; const x = docs.get(p);
      if (!x) return send(200, { ok: false, message: 'Jobbet finns inte.' });
      const who = x.workerId === uid ? 'joxare' : x.customerId === uid ? 'kund' : null;
      if (!who) return send(403, { message: 'Du är inte part i jobbet.' });
      if (x.status !== 'arrived') return send(200, { ok: false, message: 'Koden kan bara anges när joxaren är framme.' });
      const h = sha('joxat:' + lid + ':' + code);
      if (who !== 'joxare') return send(200, { ok: false, message: 'Det är joxaren som matar in kundens kod.' });
      if ((x.attW || 0) >= 5) return send(200, { ok: false, locked: true, message: 'För många försök.' });
      if (codes.get(lid + 'C') === h) { Object.assign(x, { status: 'verified', verifiedAt: Date.now(), codeStep: 2, events: [...(x.events || []), { kind: 'verified', by: uid, at: Date.now() }] }); touch(p); return send(200, { ok: true, step: 2 }); }
      x.attW = (x.attW || 0) + 1; touch(p); return send(200, { ok: false, step: 0, message: 'Fel kod.' });
    }
    if (op === 'rpc/joxat_finalize_price') {
      const { lid } = body(); const p = 'listings/' + lid; const x = docs.get(p);
      if (!x || x.customerId !== uid) return send(403, { message: 'Bara kunden kan godkänna slutpriset.' });
      if (x.billing !== 'job' || (x.pay && x.pay.final)) return send(200, x.pay);
      const mins = Math.max(60, Math.ceil(((x.endReqAt || Date.now()) - x.startedAt) / 60000)); const price = Math.round(x.pay.rate * mins / 60), fee = Math.round(price * 0.15);
      x.pay = { ...x.pay, price, fee, payout: price - fee, minutes: mins, final: true }; touch(p); return send(200, x.pay);
    }
    return send(404, { message: 'okänd operation ' + op });
  } catch (e) { return send(e.status || 500, { message: e.message || String(e), code: e.status === 403 ? '42501' : 'error' }); }
}).listen(PORT, () => console.log('fake supabase on', PORT));
