// Hämtar Växjö kommuns läsårstider (grundskola) och sparar skolloven i docs: config/lov.
// Del av Skolschemasystemet (arkiverat i appen, se archive/skolschemasystemet). Körs automatiskt en gång om året, 1 juli (pg_cron), och kan köras när som helst – den hämtar högst en gång per 6 timmar.
// Jullov och sommarlov räknas ut som dagarna mellan terminerna. Hittas inte tillräckligt med datum sparas inget (gamla listan ligger kvar).
import { createClient } from 'npm:@supabase/supabase-js@2';

const SRC = 'https://www.vaxjo.se/sidor/forskola-och-skola/skola-6---16-ar/lasarstider-grundskola.html';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, GET, OPTIONS' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const MON: Record<string, number> = { januari: 1, februari: 2, mars: 3, april: 4, maj: 5, juni: 6, juli: 7, augusti: 8, september: 9, oktober: 10, november: 11, december: 12 };
const DAY = '(?:måndag|tisdag|onsdag|torsdag|fredag|lördag|söndag)';
const M = '(januari|februari|mars|april|maj|juni|juli|augusti|september|oktober|november|december)';
const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const shift = (s: string, n: number) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

type Lov = { n: string; from: string; to: string; open?: boolean };

export function parse(html: string) {
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, '\n').replace(/&nbsp;/g, ' ').replace(/&ndash;|&#8211;/g, '–').replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ');
  const terms: { from: string; to: string }[] = []; const lov: Lov[] = []; const seen = new Set<string>();
  const range = new RegExp(`${DAY}\\s+(\\d{1,2})\\s+${M}(?:\\s+(\\d{4}))?\\s*(?:till|–|-)\\s*${DAY}\\s+(\\d{1,2})\\s+${M}\\s+(\\d{4})[ \\t]*[–-]?[ \\t]*([^\\n]*)`, 'gi');
  for (const m of text.matchAll(range)) {
    const y2 = +m[6]; const m1 = MON[m[2].toLowerCase()], m2 = MON[m[5].toLowerCase()];
    const y1 = m[3] ? +m[3] : (m1 > m2 ? y2 - 1 : y2);
    const from = iso(y1, m1, +m[1]), to = iso(y2, m2, +m[4]); const label = m[7].toLowerCase();
    const days = (Date.parse(to) - Date.parse(from)) / 864e5;
    if (days > 60) { if (!terms.some(t => t.from === from)) terms.push({ from, to }); continue; }
    let n = '';
    if (/höstlov/.test(label)) n = 'Höstlov'; else if (/sportlov|februarilov/.test(label)) n = 'Sportlov'; else if (/påsklov/.test(label)) n = 'Påsklov';
    else if (/kristi/.test(label)) n = 'Kristi himmelsfärd'; else if (/lov|helgdag|klämdag/.test(label)) n = 'Lovdagar';
    if (!n || seen.has(from)) continue; seen.add(from); lov.push({ n, from, to });
  }
  const single = new RegExp(`${DAY}\\s+(\\d{1,2})\\s+${M}\\s+(\\d{4})\\s*[–-]\\s*(helgdag|lovdag|klämdag)`, 'gi');
  for (const m of text.matchAll(single)) {
    const d = iso(+m[3], MON[m[2].toLowerCase()], +m[1]); if (seen.has(d) || lov.some(l => d >= l.from && d <= l.to)) continue; seen.add(d);
    const md = d.slice(5); lov.push({ n: md === '05-01' ? 'Första maj' : md === '06-06' ? 'Nationaldagen' : 'Lovdag', from: d, to: d });
  }
  terms.sort((a, b) => a.from.localeCompare(b.from));
  for (let i = 0; i < terms.length; i++) {
    const t = terms[i], nx = terms[i + 1]; const autumn = +t.from.slice(5, 7) >= 7;
    if (autumn && nx) lov.push({ n: 'Jullov', from: shift(t.to, 1), to: shift(nx.from, -1) });
    if (!autumn) lov.push(nx ? { n: 'Sommarlov', from: shift(t.to, 1), to: shift(nx.from, -1) } : { n: 'Sommarlov', from: shift(t.to, 1), to: t.to.slice(0, 4) + '-08-13', open: true });
  }
  lov.sort((a, b) => a.from.localeCompare(b.from));
  return { terms, lov };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const svc = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: cur } = await svc.from('docs').select('data').eq('path', 'config/lov').maybeSingle();
  const last = cur?.data?.checkedAt || 0;
  if (Date.now() - last < 6 * 3600e3) return json(200, { ok: true, skipped: 'nyligen kontrollerad', count: (cur?.data?.lov || []).length });
  let html = '';
  try { const r = await fetch(SRC, { headers: { 'User-Agent': 'JoxatSweden/1.0 (+https://joxat.se)' } }); if (!r.ok) throw new Error('HTTP ' + r.status); html = await r.text(); }
  catch (e) { return json(502, { ok: false, error: 'Kunde inte hämta kommunens sida: ' + (e as Error).message }); }
  const { terms, lov } = parse(html);
  const named = lov.filter(l => ['Höstlov', 'Sportlov', 'Påsklov'].includes(l.n)).length;
  if (terms.length < 2 || named < 2) {
    await svc.from('docs').upsert({ path: 'config/lov', data: { ...(cur?.data || {}), checkedAt: Date.now(), lastError: 'Hittade för få datum på kommunens sida' } }, { onConflict: 'path' });
    return json(422, { ok: false, error: 'Hittade för få datum – den gamla listan ligger kvar.', terms, lov });
  }
  const data = { lov, terms, source: SRC, at: Date.now(), checkedAt: Date.now() };
  const { error } = await svc.from('docs').upsert({ path: 'config/lov', data }, { onConflict: 'path' });
  if (error) return json(500, { ok: false, error: error.message });
  return json(200, { ok: true, count: lov.length, lov, terms });
});
