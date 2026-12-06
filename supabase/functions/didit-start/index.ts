// Startar en ID-verifiering hos Didit (legitimation + selfie) och returnerar länken som joxaren skickas till.
// Kräver hemligheterna DIDIT_API_KEY, DIDIT_WORKFLOW_ID och DIDIT_MODE ('live' eller 'sandbox'; saknas den är funktionen avstängd).
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const LIMIT = 6;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'Bara POST.' });
  // Av som standard: DIDIT_MODE måste vara 'live' (riktiga kontroller) eller 'sandbox' (bara för test).
  const key = Deno.env.get('DIDIT_API_KEY'); const wf = Deno.env.get('DIDIT_WORKFLOW_ID'); const mode = Deno.env.get('DIDIT_MODE');
  if (!key || !wf || !['live', 'sandbox'].includes(mode ?? '')) return json(503, { error: 'Automatisk ID-kontroll är inte aktiverad än. Skicka bilderna så länge.' });

  const url = Deno.env.get('SUPABASE_URL')!;
  const user = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
  const { data: u } = await user.auth.getUser();
  if (!u?.user) return json(401, { error: 'Logga in igen.' });
  const uid = u.user.id;

  let body: { returnTo?: string } = {};
  try { body = await req.json(); } catch { /* ingen kropp är okej */ }
  let callback: string | undefined;
  try { const r = new URL(String(body.returnTo || '')); if (['joxat.se', 'www.joxat.se'].includes(r.hostname) || r.hostname.endsWith('.workers.dev')) callback = r.origin + '/?idv=klar'; } catch { /* ingen callback */ }

  // Redan verifierad? Då behövs ingen ny kontroll (och ingen kostnad).
  const svc = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: ver } = await svc.from('docs').select('data').eq('path', 'verifications/' + uid).maybeSingle();
  if (ver?.data?.idVerified) return json(200, { already: true });

  // Gräns per dygn så att ingen kan köra upp kostnaden.
  const day = new Date().toISOString().slice(0, 10); const path = 'idvstart/' + uid;
  const { data: row } = await svc.from('docs').select('data').eq('path', path).maybeSingle();
  const n = row?.data?.day === day ? Number(row.data.n || 0) : 0;
  if (n >= LIMIT) return json(429, { error: 'Du har försökt många gånger i dag. Försök igen i morgon.' });
  await svc.from('docs').upsert({ path, data: { day, n: n + 1 } }, { onConflict: 'path' });

  const r = await fetch('https://verification.didit.me/v3/session/', {
    method: 'POST',
    headers: { 'x-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ workflow_id: wf, vendor_data: uid, language: 'sv', ...(callback ? { callback, callback_method: 'initiator' } : {}) }),
  });
  if (!r.ok) { console.error('didit', r.status, (await r.text()).slice(0, 300)); return json(502, { error: 'Kunde inte starta ID-kontrollen just nu. Försök igen om en stund.' }); }
  const s = await r.json();
  if (!s?.url) return json(502, { error: 'Kunde inte starta ID-kontrollen just nu.' });
  await svc.from('docs').upsert({ path: 'idvsession/' + uid, data: { sessionId: s.session_id, at: Date.now() } }, { onConflict: 'path' });
  return json(200, { url: s.url });
});
