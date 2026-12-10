# Skolschemasystemet (arkiverat tills vidare)

Skolschemasystemet är avstängt i appen. Det består av två delar: **skolschemat** och **loven**. Koden finns kvar i `app.js` och slås på med `SCHEDULE_ON = true`.

## Skolschema
- När flaggan är `false` är kravet på schema för att jobba av, liksom lektions- och rastregeln (1,5 h) och schemakortet.
- Edge Function `supabase/functions/schedule-scan` läser en bild av schemat med Claude. Den ligger kvar och är deployad, och den kräver hemligheten `ANTHROPIC_API_KEY` i Supabase.
- `schedule-code.js.txt` är ett utdrag av koden som den såg ut före avstängningen.
- Planerad ersättning: gratis läsning i telefonen (Tesseract.js) med bekräftelse, och Claude-läsning när nyckeln finns.

## Lov
- Joxare lägger inte in lov själva. Appen använder Växjö kommuns skollov för grundskola och kommunal gymnasieskola: jullov, sportlov, påsklov, höstlov, sommarlov och lovdagar. Under ett lov räknas ingen dag som skoltid.
- Edge Function `supabase/functions/lov-sync` hämtar kommunens läsårstider från vaxjo.se och sparar loven i `docs`: `config/lov`. Jullov och sommarlov räknas ut som dagarna mellan terminerna.
- Funktionen körs automatiskt **en gång om året, den 1 juli** (pg_cron-jobbet `joxat-lov-sync`, se `supabase/migrations/20261210030000_joxat_lov_sync_cron.sql`). Hittas för få datum sparas inget, och den gamla listan ligger kvar.
- Om `config/lov` saknas använder appen den inbyggda listan `LOV_FALLBACK` för läsåret 2026/27.
- Lovkortet i joxarens inställningar (`lovCard()`) visar bara det pågående läsåret. Det döljs när `SCHEDULE_ON = false`.
