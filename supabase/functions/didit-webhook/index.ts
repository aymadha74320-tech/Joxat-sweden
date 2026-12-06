// Tar emot resultatet från Didit och sätter ID-verifieringen automatiskt. Deployas utan JWT-krav (Didit anropar den);
// äktheten säkras med HMAC-signaturen. Kräver hemligheten DIDIT_WEBHOOK_SECRET (Didit → Webhooks → Secret).
import { createClient } from 'npm:@supabase/supabase-js@2';

const sortKeys = (v: unknown): unknown => Array.isArray(v) ? v.map(sortKeys)
  : v && typeof v === 'object' ? Object.keys(v as object).sort().reduce((a: Record<string, unknown>, k) => (a[k] = sortKeys((v as Record<string, unknown>)[k]), a), {}) : v;
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const same = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

async function valid(raw: string, h: Headers, secret: string) {
  const ts = Number(h.get('x-timestamp'));
  if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > 300) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sign = async (s: string) => hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(s)));
  let canonical: string; try { canonical = JSON.stringify(sortKeys(JSON.parse(raw))); } catch { return false; }
  const expected = await sign(canonical);
  const sigs = [h.get('x-signature-v2'), h.get('x-signature-v2-previous')].filter(Boolean) as string[];
  return sigs.some((s) => same(expected, s));
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Bara POST', { status: 405 });
  const secret = Deno.env.get('DIDIT_WEBHOOK_SECRET');
  if (!secret) return new Response('Inte konfigurerad', { status: 503 });
  const raw = await req.text();
  if (!(await valid(raw, req.headers, secret))) return new Response('Ogiltig signatur', { status: 401 });

  const ev = JSON.parse(raw);
  // Avstängd om DIDIT_MODE saknas. I läget 'live' ignoreras testhändelser (sandbox).
  const mode = Deno.env.get('DIDIT_MODE');
  if (!['live', 'sandbox'].includes(mode ?? '')) return new Response('ok', { status: 200 });
  if (mode === 'live' && /sandbox/i.test(String(ev.environment || ''))) return new Response('ok', { status: 200 });
  const uid = String(ev.vendor_data || ''); const status = String(ev.status || ''); const eventId = String(ev.event_id || ev.session_id + ':' + status);
  if (!/^[0-9a-f-]{36}$/i.test(uid)) return new Response('ok', { status: 200 });
  if (!['Approved', 'Declined', 'In Review', 'Abandoned', 'Expired'].includes(status)) return new Response('ok', { status: 200 });

  const svc = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  // Samma händelse får bara behandlas en gång.
  const seen = await svc.from('docs').select('path').eq('path', 'idvevent/' + eventId).maybeSingle();
  if (seen.data) return new Response('ok', { status: 200 });
  await svc.from('docs').upsert({ path: 'idvevent/' + eventId, data: { at: Date.now(), uid, status } }, { onConflict: 'path' });

  // Bara joxare (har en workers-post) kan bli verifierade den här vägen.
  const w = await svc.from('docs').select('path').eq('path', 'workers/' + uid).maybeSingle();
  if (!w.data) return new Response('ok', { status: 200 });

  const path = 'verifications/' + uid;
  const { data: cur } = await svc.from('docs').select('data').eq('path', path).maybeSingle();
  const v = { ...(cur?.data || {}) }; const t = Date.now();
  if (status === 'Approved') Object.assign(v, { idVerified: true, idVerifiedAt: t, idVerifiedBy: 'didit', idRejected: null, idRejectedAt: null });
  else if (status === 'Declined') Object.assign(v, { idVerified: false, idRejected: 'ID-kontrollen godkändes inte. Försök igen med en tydlig, giltig legitimation.', idRejectedAt: t });
  else if (status === 'Abandoned' || status === 'Expired') Object.assign(v, { idRejected: 'ID-kontrollen blev inte klar. Starta om den när du har legitimationen framme.', idRejectedAt: t });
  else Object.assign(v, { idReview: true });
  await svc.from('docs').upsert({ path, data: v }, { onConflict: 'path' });

  await svc.from('docs').upsert({ path: 'notifications/n' + t + Math.random().toString(36).slice(2, 7), data: { to: uid, app: 'joxare', at: t, read: false, lid: null,
    text: status === 'Approved' ? 'Ditt ID är verifierat. Tack!' : status === 'In Review' ? 'Din ID-kontroll granskas manuellt. Vi hör av oss.' : 'ID-kontrollen blev inte godkänd. Försök igen i appen.' } }, { onConflict: 'path' });
  return new Response('ok', { status: 200 });
});
