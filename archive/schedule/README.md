# Skolschema (arkiverat tills vidare)

Skolschemat är avstängt i appen vid start. Koden finns kvar och slås på med `SCHEDULE_ON = true` i `app.js`.

- Krav på schema för att jobba, lektions- och rastregeln (1,5 h) och schemakortet är av när flaggan är `false`.
- Edge Function `supabase/functions/schedule-scan` (läsning av bild med Claude) ligger kvar och är deployad. Den kräver hemligheten `ANTHROPIC_API_KEY` i Supabase.
- `schedule-code.js.txt` är ett utdrag av koden som den såg ut före avstängningen.
- Planerad ersättning: gratis läsning i telefonen (Tesseract.js) med bekräftelse, och Claude-läsning när nyckeln finns.
