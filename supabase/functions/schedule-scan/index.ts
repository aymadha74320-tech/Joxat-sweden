// Läser av en bild av ett skolschema med Claude och returnerar skoltiden per veckodag.
// Kräver hemligheten ANTHROPIC_API_KEY (Supabase → Edge Functions → Secrets). Max 8 bilder per användare och dygn.
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const LIMIT = 8;
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;

const PROMPT = `Bilden ska vara ett skolschema för en elev (t.ex. från Skola24, SchoolSoft, Vklass, InfoMentor eller ett foto av ett papper).
Lista varje lektion/block för måndag–fredag som en egen post med start och slut. Slå inte ihop lektioner med håltimmar emellan.
Lektioner som ligger direkt efter varandra får vara separata poster. Ignorera lunch som egen post.
Om en dag saknar lektioner: utelämna den. Skriv tider som HH:MM (24-timmars).
Om bilden inte är ett skolschema, eller är för suddig för att läsas säkert: sätt ok=false och förklara kort på svenska i reason.
Svara bara genom verktyget save_schedule.`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'Bara POST.' });
  const key = Deno.env.get('ANTHROPIC_API_KEY');
  if (!key) return json(503, { error: 'Schemaläsningen är inte aktiverad än. Fyll i schemat själv så länge.' });

  const url = Deno.env.get('SUPABASE_URL')!;
  const user = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
  const { data: u } = await user.auth.getUser();
  if (!u?.user) return json(401, { error: 'Logga in igen.' });
  const uid = u.user.id;

  let body: { image?: string; mime?: string };
  try { body = await req.json(); } catch { return json(400, { error: 'Felaktig förfrågan.' }); }
  const mime = String(body.mime || ''); const image = String(body.image || '');
  if (!MIMES.includes(mime) || !image || image.length > 7_000_000 || !/^[A-Za-z0-9+/=]+$/.test(image)) return json(400, { error: 'Välj en bild (JPG eller PNG) under 5 MB.' });

  // Enkel gräns per dygn, sparad med service-nyckeln (syns inte för klienter).
  const svc = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const day = new Date().toISOString().slice(0, 10); const path = 'schedscan/' + uid;
  const { data: row } = await svc.from('docs').select('data').eq('path', path).maybeSingle();
  const n = row?.data?.day === day ? Number(row.data.n || 0) : 0;
  if (n >= LIMIT) return json(429, { error: 'Du har läst in många bilder i dag. Försök igen i morgon eller fyll i själv.' });
  await svc.from('docs').upsert({ path, data: { day, n: n + 1 } }, { onConflict: 'path' });

  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: Deno.env.get('SCHEDULE_MODEL') || 'claude-sonnet-5-5',
      max_tokens: 1024,
      tools: [{
        name: 'save_schedule',
        description: 'Spara skoltiden per veckodag.',
        input_schema: {
          type: 'object',
          properties: {
            ok: { type: 'boolean' },
            reason: { type: 'string' },
            days: { type: 'array', items: { type: 'object', properties: {
              day: { type: 'integer', minimum: 1, maximum: 5, description: '1=måndag … 5=fredag' },
              start: { type: 'string', description: 'HH:MM' }, end: { type: 'string', description: 'HH:MM' } },
              required: ['day', 'start', 'end'] } },
          },
          required: ['ok', 'days'],
        },
      }],
      tool_choice: { type: 'tool', name: 'save_schedule' },
      messages: [{ role: 'user', content: [
        { type: 'image', source: { type: 'base64', media_type: mime, data: image } },
        { type: 'text', text: PROMPT },
      ] }],
    }),
  });
  if (!r.ok) { console.error('anthropic', r.status, await r.text()); return json(502, { error: 'Kunde inte läsa schemat just nu. Försök igen om en stund.' }); }
  const out = await r.json();
  const use = (out.content || []).find((c: { type: string }) => c.type === 'tool_use');
  const res = use?.input || {};
  if (!res.ok) return json(200, { ok: false, reason: String(res.reason || 'Det gick inte att läsa schemat. Ta en tydligare bild.').slice(0, 200), blocks: [] });
  type B = { d: number; f: string; t: string };
  const raw: B[] = (Array.isArray(res.days) ? res.days : [])
    .map((x: { day: number; start: string; end: string }) => ({ d: Number(x.day), f: String(x.start), t: String(x.end) }))
    .filter((x: B) => x.d >= 1 && x.d <= 5 && HM.test(x.f) && HM.test(x.t) && x.f < x.t)
    .sort((a: B, b: B) => a.d - b.d || a.f.localeCompare(b.f));
  const mins = (v: string) => +v.slice(0, 2) * 60 + +v.slice(3);
  const blocks: B[] = [];
  for (const x of raw.slice(0, 60)) {   // lektioner med under 15 min emellan slås ihop
    const l = blocks[blocks.length - 1];
    if (l && l.d === x.d && mins(x.f) - mins(l.t) < 15) { if (x.t > l.t) l.t = x.t; } else blocks.push({ ...x });
  }
  if (!blocks.length) return json(200, { ok: false, reason: 'Hittade inga lektioner i bilden. Ta en tydligare bild av hela veckan.', blocks: [] });
  return json(200, { ok: true, blocks });
});
