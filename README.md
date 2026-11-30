# Joxat Sweden

Marknadsplats i Växjö där kunder lägger upp vardagsjobb och studenter ("ryckare") utför dem. Webbversionen körs som en statisk sajt med Supabase som backend.

## Filer

| Fil | Vad |
|---|---|
| `index.html` | Laddar supabase-js, `config.js` och `supabase-shim.js`. Sätter upp riktiga adresser (se nedan). |
| `404.html` | Gör att djupa adresser som `/kund/schema` fungerar på statisk hosting. |
| `config.js` | Publik klientkonfiguration: projektets adress och publishable key. Inga hemligheter. |
| `supabase-shim.js` | Inloggning (Google och e-post), databas, realtid och fillagring mot Supabase. Ger appen samma `window.claude.use(...)` som i Claude-versionen och laddar sedan `app.js`. |
| `app.js`, `app.css` | Själva appen: kund, ryckare och admin. |
| `supabase/migrations/` | Databasschema, behörighetsregler (RLS), triggers och funktioner, i fyra steg (se nedan). |
| `supabase/tests/` | Säkerhetstester i SQL. Varje test avslutas med ett avsiktligt fel som visar resultatet, så att inget sparas. |
| `test/` | Webbläsartest av webbversionen mot en fejkad Supabase i minnet. |

## Adresser

Det finns ingen startsida där man väljer roll. Man hamnar automatiskt rätt: den som har en ryckarprofil kommer till ryckarsidan, alla andra till kundsidan. På inloggningssidorna finns länkar för att bli ryckare eller gå till kundsidan.

| Adress | Sida |
|---|---|
| `joxat.se` | Skickar vidare efter roll |
| `joxat.se/kund`, `/kund/schema`, `/kund/settings` … | Kundappen |
| `joxat.se/ryckare`, `/ryckare/schema`, `/ryckare/wallet` … | Ryckarappen |
| `admin.joxat.se` (eller `joxat.se/admin`) | Adminpanelen |
| `joxat.se/faq`, `/villkor`, `/integritet` | Infosidor |

Gamla länkar som `joxat.se/#kund-schema` skickas vidare till `joxat.se/kund/schema`.

**Hosting:** GitHub Pages kan bara ha en egen domän per repo. För `admin.joxat.se` behövs en hosting som klarar flera domäner på samma sajt, till exempel Cloudflare Pages, eller en kopia av sajten på admin-domänen. Fram till dess fungerar `joxat.se/admin`. Logga in separat på admin-domänen, eftersom inloggningen sparas per domän.

**Supabase:** under **Authentication → URL Configuration**, lägg till `https://joxat.se/**` och `https://admin.joxat.se/**` under Redirect URLs. Det behövs för att man efter Google-inloggningen ska komma tillbaka till samma sida.

## Säkerhet

Allt skydd ligger i databasen, inte i webbläsaren:

- Okända sökvägar nekas. Varje samling har egna regler (`joxat_can`).
- Annonser skapas bara av kunden själv. De ändras bara av kunden, den bokade ryckaren eller admin.
- Kund-id kan aldrig ändras. Priset är låst när det har satts. Man kan inte boka sig själv.
- Adress och portinstruktioner flyttas till `lsecret/<id>`, som bara kunden, den bokade ryckaren och admin kan läsa.
- Säkerhetskodernas hashar ligger i `listing_codes`, som ingen klient kan läsa. Koden kontrolleras på servern med `joxat_verify_code`, max 5 försök.
- Notiser kan bara läsas av mottagaren. Chattar kan bara läsas av parterna i jobbet.
- Admin är den som har bekräftad e-post i tabellen `admins`.
- Priset räknas fram av servern när kunden bokar: timpris × timmar, 15 % till Joxat. Det är låst så länge ryckaren är bokad.
- Omdömen kan bara skrivas av parterna i ett klart jobb, om den andra parten, med 1–5 stjärnor.
- CV och jobbfoton ligger i den privata bucketen `private`. CV kan bara öppnas av inloggade, via länkar som gäller en timme. Jobbfoton kan bara öppnas av den som tog dem och av admin.

## Migrationer

| Fil | Innehåll |
|---|---|
| `20261130004322_joxat_init.sql` | Dokumenttabell, behörighetsregler, annonsskydd, kodkontroll, realtid, publik bildlagring |
| `20261130004735_joxat_server_price.sql` | Serverpris vid bokning, ombokning efter avbokning, skydd för omdömen, behörighetsfunktionen flyttad ur det publika API:t |
| `20261130004940_joxat_private_files.sql` | Privat lagring för CV och jobbfoton |
| `20261130005406_joxat_import.sql` | Import från Claude-versionen, med konton som kopplas via e-post |
| `20261130010001_joxat_test_accounts.sql` | Testkonton som admin hanterar själv |

Alla fem är körda i Supabase-projektet Joxat (`nkdbfssulryhhuiihfff`).

## Sätta upp Supabase

1. Kör migrationerna i ordning, via `supabase db push` eller i SQL-editorn i Supabase. I projektet Joxat är de redan körda.
2. Valfritt: kör filerna i `supabase/tests/` i SQL-editorn. Svaret ska vara ett fel med texten `TESTRESULTAT: … ok, 0 fel`. Felet är avsiktligt, så att inget av testdatat sparas.
3. Under **Authentication → Providers**:
   - Aktivera **Google** med Client ID och Client secret från Google Cloud.
   - Låt **Email** vara på och **Confirm email** vara påslaget.
4. Under **Authentication → URL Configuration**: sätt **Site URL** till sajtens adress, till exempel `https://joxat.se`, och lägg till samma adress under **Redirect URLs**.

## Testa lokalt

```bash
node test/serve-fake-supabase.mjs &           # serverar sajten + fejkad Supabase på port 8879
PW=$(npm root -g)/playwright node test/e2e-supabase.js
```

## Testkonton

Under **Admin → Inställningar → Testkonton** lägger du till eller tar bort e-postadresser när du vill. Registrera dig sedan med adressen på inloggningssidan och bekräfta e-posten.
- Listan visar om kontot är skapat.
- Testkonton får knappen **Hoppa över steg** i jobb.
- Servern godtar genvägen bara när både kunden och ryckaren i jobbet är testkonton, så riktiga användares jobb påverkas aldrig.
- Din adress (aymad.ha74320@gmail.com) är testkonto från början.

## Importera data från Claude-versionen

Logga in som admin och gå till **Admin → Inställningar → Importera data**. Välj `joxat-export.json`.
- Konton med samma e-post kopplas direkt.
- Övriga konton kopplas när användaren skapar konto och bekräftar sin e-post.
- Bilder från Claude-versionen följer inte med, eftersom de ligger kvar i Claude.

## Kvar att göra

- Aktivera Google och sätt Site URL i Supabase (se ovan). Det görs i Supabases panel.
- Statusflödet (på väg, framme, klar) sätts fortfarande av klienten. Servern skyddar kund, ryckare, pris och koder, men inte varje statusövergång.
- `SKIP_EMAIL` i `app.js` används bara i Claude-versionen. I webbversionen styrs genvägen av testkontona.
