# Skolschemasystemet (arkiverat tills vidare)

Skolschemasystemet är avstängt i appen. Det består av två delar: **skolschemat** och **loven**. Koden finns kvar i `app.js` och slås på med `SCHEDULE_ON = true`.

## Skolschema
- När flaggan är `false` är kravet på schema för att jobba av, liksom lektions- och rastregeln (1,5 h) och schemakortet.
- Edge Function `supabase/functions/schedule-scan` läser en bild av schemat med Claude. Den ligger kvar och är deployad, och den kräver hemligheten `ANTHROPIC_API_KEY` i Supabase.
- `schedule-code.js.txt` är ett utdrag av koden som den såg ut före avstängningen.
- Planerad ersättning: gratis läsning i telefonen (Tesseract.js) med bekräftelse, och Claude-läsning när nyckeln finns.

## Lov
- Joxare lägger inte in lov själva. Appen använder Växjö kommuns skollov för grundskola och kommunal gymnasieskola: jullov, sportlov, påsklov, höstlov, sommarlov och lovdagar. Under ett lov räknas ingen dag som skoltid.
- **Avstängt just nu, också på servern.** Den årliga körningen är borttagen, och den deployade funktionen `lov-sync` svarar bara "avstängd" (410).
- `lov-sync.ts` innehåller den riktiga funktionen. Den hämtar kommunens läsårstider från vaxjo.se och sparar loven i `docs`: `config/lov`. Jullov och sommarlov räknas ut som dagarna mellan terminerna, och hittas för få datum sparas inget.
- `lov-sync-cron.sql` lägger in körningen en gång om året, den 1 juli kl 05:17 UTC (pg_cron-jobbet `joxat-lov-sync`).
- I appen finns `LOV_FALLBACK` (läsåret 2026/27), `lovOn()` och `lovCard()`. De används bara när `SCHEDULE_ON = true`. Senast hämtade lov (2026/27 och 2027/28) ligger kvar i `config/lov`.

### Slå på loven igen
1. Deploya `archive/skolschemasystemet/lov-sync.ts` som Edge Function `lov-sync` (verify_jwt av).
2. Kör `archive/skolschemasystemet/lov-sync-cron.sql`.
3. Sätt `SCHEDULE_ON = true` i `app.js`. Då slås hela Skolschemasystemet på, alltså även skolschemat.
