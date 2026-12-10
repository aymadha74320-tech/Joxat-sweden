// Skolschemasystemet – lov är arkiverat tills vidare. Den riktiga koden finns i repot: archive/skolschemasystemet/lov-sync.ts
// Den här versionen gör ingenting.
Deno.serve(() => new Response(JSON.stringify({ ok: false, error: 'lov-sync är avstängd (Skolschemasystemet är arkiverat).' }), { status: 410, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } }));
