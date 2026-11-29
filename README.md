# Joxat Sweden

Marknadsplats i Växjö där kunder lägger upp vardagsjobb och studenter ("ryckare") utför dem. Webbversionen körs som en statisk sajt med Supabase som backend.

## Filer

| Fil | Vad |
|---|---|
| `index.html` | Startsidan. Laddar supabase-js, `config.js` och `supabase-shim.js`. |
| `config.js` | Publik klientkonfiguration: projektets adress och publishable key. Inga hemligheter. |
| `supabase-shim.js` | Inloggning (Google och e-post), databas, realtid och fillagring mot Supabase. Ger appen samma `window.claude.use(...)` som i Claude-versionen och laddar sedan `app.js`. |
| `app.js`, `app.css` | Själva appen: kund, ryckare och admin. |
| `supabase/migrations/` | Databasschema, behörighetsregler (RLS), triggers och funktioner. |
| `supabase/tests/rls_test.sql` | Säkerhetstest av reglerna. Körs i en transaktion som rullas tillbaka. |
| `test/` | Webbläsartest av webbversionen mot en fejkad Supabase i minnet. |

## Säkerhet

Allt skydd ligger i databasen, inte i webbläsaren:

- Okända sökvägar nekas. Varje samling har egna regler (`joxat_can`).
- Annonser skapas bara av kunden själv. De ändras bara av kunden, den bokade ryckaren eller admin.
- Kund-id kan aldrig ändras. Priset är låst när det har satts. Man kan inte boka sig själv.
- Adress och portinstruktioner flyttas till `lsecret/<id>`, som bara kunden, den bokade ryckaren och admin kan läsa.
- Säkerhetskodernas hashar ligger i `listing_codes`, som ingen klient kan läsa. Koden kontrolleras på servern med `joxat_verify_code`, max 5 försök.
- Notiser kan bara läsas av mottagaren. Chattar kan bara läsas av parterna i jobbet.
- Admin är den som har bekräftad e-post i tabellen `admins`.

## Sätta upp Supabase

1. Kör `supabase/migrations/20261129220000_joxat_init.sql`, via `supabase db push` eller i SQL-editorn i Supabase.
2. Valfritt: kör `supabase/tests/rls_test.sql` i SQL-editorn. Svaret ska vara ett fel med texten `TESTRESULTAT: 24 ok, 0 fel`. Felet är avsiktligt, så att inget av testdatat sparas.
3. Under **Authentication → Providers**:
   - Aktivera **Google** med Client ID och Client secret från Google Cloud.
   - Låt **Email** vara på och **Confirm email** vara påslaget.
4. Under **Authentication → URL Configuration**: sätt **Site URL** till sajtens adress, till exempel `https://joxat.se`, och lägg till samma adress under **Redirect URLs**.

## Testa lokalt

```bash
node test/serve-fake-supabase.mjs &           # serverar sajten + fejkad Supabase på port 8879
PW=$(npm root -g)/playwright node test/e2e-supabase.js
```

## Kvar att göra

- Statusflödet och prisberäkningen räknas fortfarande ut i webbläsaren. Servern låser priset när det har satts, men det första priset räknas fram av klienten. Det bör flyttas till en serverfunktion.
- Uppladdade filer, som profilbild och CV, ligger i en publik bucket med slumpade, oförutsägbara namn. CV och ID bör flyttas till en privat bucket med signerade länkar.
- Import av data från Claude-versionen finns inte ännu.
- Testgenvägen för admin (`SKIP_EMAIL` i `app.js`) ska tas bort före lansering.
