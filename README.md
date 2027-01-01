# Joxat Sweden

Marknadsplats i Växjö där kunder lägger upp vardagsjobb och studenter ("joxare") utför dem. Webbversionen körs som en statisk sajt med Supabase som backend.

Små ändringar kan beställas via Jarvis och kommer alltid som en pull request.

## Filer

| Fil | Vad |
|---|---|
| `index.html` | Laddar supabase-js, `config.js` och `supabase-shim.js`. Sätter upp riktiga adresser (se nedan). |
| `404.html` | Gör att djupa adresser som `/kund/schema` fungerar på statisk hosting. |
| `config.js` | Publik klientkonfiguration: projektets adress och publishable key. Inga hemligheter. |
| `supabase-shim.js` | Inloggning (Google och e-post), databas, realtid och fillagring mot Supabase. Ger appen samma `window.claude.use(...)` som i Claude-versionen och laddar sedan `app.js`. |
| `app.js`, `app.css` | Själva appen: kund, joxare och admin. |
| `supabase/migrations/` | Databasschema, behörighetsregler (RLS), triggers och funktioner, i fyra steg (se nedan). |
| `supabase/tests/` | Säkerhetstester i SQL. Varje test avslutas med ett avsiktligt fel som visar resultatet, så att inget sparas. |
| `test/` | Webbläsartest av webbversionen mot en fejkad Supabase i minnet. |

## Adresser

Det finns ingen startsida där man väljer roll. Man hamnar automatiskt rätt: den som har en joxarprofil kommer till joxarsidan, alla andra till kundsidan. På inloggningssidorna finns länkar för att bli joxare eller gå till kundsidan.

| Adress | Sida |
|---|---|
| `joxat.se` | Skickar vidare efter roll |
| `joxat.se/kund`, `/kund/schema`, `/kund/settings` … | Kundappen |
| `joxat.se/joxare`, `/joxare/schema`, `/joxare/wallet` … | Joxarappen |
| `joxat.se/admin` | Adminpanelen (bara för admin-konton) |
| `joxat.se/faq`, `/villkor`, `/integritet` | Infosidor |

Gamla länkar som `joxat.se/#kund-schema` skickas vidare till `joxat.se/kund/schema`.

**Hosting (Cloudflare Workers, statiska filer):** Build command `sh build.sh`, Deploy command `npx wrangler deploy` (inställningar i `wrangler.jsonc`); på Cloudflare Pages i stället Build output directory `public`; produktionsgren `supabase-backend` (senare `main`). `build.sh` kopierar bara de publika filerna, så test/ och supabase/ publiceras inte, och utan 404.html visar Cloudflare appen för alla adresser. Säkerhetsrubrikerna ligger i `_headers`. Allt ligger på en domän, joxat.se. Adminpanelen nås via `joxat.se/admin`; ingen egen admin-domän används.

**Supabase:** under **Authentication → URL Configuration**, sätt Site URL till `https://joxat.se` och lägg till `https://joxat.se/**` under Redirect URLs. Det behövs för att man efter Google-inloggningen ska komma tillbaka till samma sida.

## Säkerhet

Allt skydd ligger i databasen, inte i webbläsaren:

- Okända sökvägar nekas. Varje samling har egna regler (`joxat_can`).
- Annonser skapas bara av kunden själv. De ändras bara av kunden, den bokade joxaren eller admin.
- Kund-id kan aldrig ändras. Priset är låst när det har satts. Man kan inte boka sig själv.
- Adress och portinstruktioner flyttas till `lsecret/<id>`, som bara kunden, den bokade joxaren och admin kan läsa.
- Säkerhetskodernas hashar ligger i `listing_codes`, som ingen klient kan läsa. Koden kontrolleras på servern med `joxat_verify_code`, max 5 försök.
- Notiser kan bara läsas av mottagaren. Chattar kan bara läsas av parterna i jobbet.
- Admin är den som har bekräftad e-post i tabellen `admins`.
- Priset räknas fram av servern när kunden bokar: timpris × timmar, 15 % till Joxat. Det är låst så länge joxaren är bokad.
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
| `20261201181229_joxat_rename_joxare.sql` | Byter "ryckare" till "joxare" i databasfunktionerna (äldre omdömen godkänns fortfarande) |
| `20261201182455_joxat_id_verification_files.sql` | Privat mapp för ID-bilder (bara joxaren och admin kan se dem) |

Alla fem är körda i Supabase-projektet Joxat (`nkdbfssulryhhuiihfff`).

## Sätta upp Supabase

1. Kör migrationerna i ordning, via `supabase db push` eller i SQL-editorn i Supabase. I projektet Joxat är de redan körda.
2. Valfritt: kör filerna i `supabase/tests/` i SQL-editorn. Svaret ska vara ett fel med texten `TESTRESULTAT: … ok, 0 fel`. Felet är avsiktligt, så att inget av testdatat sparas.
3. Under **Authentication → Providers**:
   - Aktivera **Google** med Client ID och Client secret från Google Cloud.
   - Låt **Email** vara på och **Confirm email** vara påslaget.
4. Under **Authentication → URL Configuration**: sätt **Site URL** till sajtens adress, till exempel `https://joxat.se`, och lägg till samma adress under **Redirect URLs**.

5. **Robotskydd:** `config.js` har den publika Turnstile-nyckeln (Cloudflare → Turnstile → "Joxat inloggning"). Lägg den hemliga nyckeln i Supabase under **Authentication → Attack Protection** och slå på CAPTCHA där, men först när den här versionen ligger ute. Annars slutar inloggning med e-post att fungera.

## Testa lokalt

```bash
node test/serve-fake-supabase.mjs &           # serverar sajten + fejkad Supabase på port 8879
PW=$(npm root -g)/playwright node test/e2e-supabase.js
```

## Testkonton

Under **Admin → Inställningar → Testkonton** lägger du till eller tar bort e-postadresser när du vill. Registrera dig sedan med adressen på inloggningssidan och bekräfta e-posten.
- Listan visar om kontot är skapat.
- Testkonton får knappen **Hoppa över steg** i jobb.
- Servern godtar genvägen bara när både kunden och joxaren i jobbet är testkonton, så riktiga användares jobb påverkas aldrig.
- Din adress (aymad.ha74320@gmail.com) är testkonto från början.

## Importera data från Claude-versionen

Logga in som admin och gå till **Admin → Inställningar → Importera data**. Välj `joxat-export.json`.
- Konton med samma e-post kopplas direkt.
- Övriga konton kopplas när användaren skapar konto och bekräftar sin e-post.
- Bilder från Claude-versionen följer inte med, eftersom de ligger kvar i Claude.

## Kvar att göra

- Aktivera Google och sätt Site URL i Supabase (se ovan). Det görs i Supabases panel.
- Statusflödet (på väg, framme, klar) sätts fortfarande av klienten. Servern skyddar kund, joxare, pris och koder, men inte varje statusövergång.
- `SKIP_EMAIL` i `app.js` används bara i Claude-versionen. I webbversionen styrs genvägen av testkontona.

## E-postmallar (Supabase Auth)

`supabase/templates/` innehåller svenska mejl i Joxats stil: `confirm-signup.html`, `reset-password.html`, `magic-link.html`, `change-email.html`. Klistra in dem i Supabase under **Authentication → Emails → Templates** (en mall per flik). Föreslagna ämnesrader: "Bekräfta ditt Joxat-konto", "Återställ ditt lösenord", "Din inloggningslänk till Joxat", "Bekräfta din nya e-postadress".
